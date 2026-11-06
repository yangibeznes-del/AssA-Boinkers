import {
  and,
  count,
  eq,
  ilike,
  or,
  sql,
} from "drizzle-orm";
import { randomBytes, randomInt } from "node:crypto";
import {
  db,
  gameReferrals,
  gameSettings,
  gameTaskClaims,
  gameTasks,
  gameTransactions,
  gameUsers,
} from "@workspace/db";
import type { VerifiedTelegramUser } from "../middlewares/telegram-auth";

const LEVEL_XP = 500;
const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const REFERRAL_STREAK_WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_COINS = 2_000_000_000;

const DEFAULT_SETTINGS = [
  { key: "daily_bonus_reward", value: 300 },
  { key: "referral_reward", value: 500 },
  { key: "spin_cost", value: 100 },
] as const;

const DEFAULT_TASKS = [
  {
    key: "first-spin",
    title: "Первое вращение",
    description: "Сделай первое вращение",
    reward: 150,
    active: true,
    type: "first_spin",
  },
  {
    key: "three-spins",
    title: "На удачу",
    description: "Сделай три вращения",
    reward: 250,
    active: true,
    type: "three_spins",
  },
  {
    key: "daily-bonus",
    title: "Бонус дня",
    description: "Забери ежедневную награду",
    reward: 120,
    active: true,
    type: "daily_bonus",
  },
] as const;

let defaultsPromise: Promise<void> | null = null;

export class GameServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly extra?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "GameServiceError";
  }
}

export function currentLevel(experience: number): number {
  return Math.floor(experience / LEVEL_XP) + 1;
}

export function ensureGameDefaults(): Promise<void> {
  if (!defaultsPromise) {
    defaultsPromise = (async () => {
      await db
        .insert(gameSettings)
        .values([...DEFAULT_SETTINGS])
        .onConflictDoNothing();
      await db.insert(gameTasks).values([...DEFAULT_TASKS]).onConflictDoNothing();
    })().catch((error: unknown) => {
      defaultsPromise = null;
      throw error;
    });
  }

  return defaultsPromise;
}

function createReferralCode(): string {
  return randomBytes(9).toString("base64url");
}

function getReferralLink(code: string): string {
  const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  return username ? `https://t.me/${username}?startapp=${encodeURIComponent(code)}` : "";
}

async function getSetting(
  key: (typeof DEFAULT_SETTINGS)[number]["key"],
): Promise<number> {
  await ensureGameDefaults();
  const [setting] = await db
    .select({ value: gameSettings.value })
    .from(gameSettings)
    .where(eq(gameSettings.key, key))
    .limit(1);
  const fallback = DEFAULT_SETTINGS.find((item) => item.key === key)?.value ?? 0;
  return setting?.value ?? fallback;
}

async function createPlayer(
  identity: VerifiedTelegramUser,
): Promise<typeof gameUsers.$inferSelect> {
  await ensureGameDefaults();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(gameUsers)
      .where(eq(gameUsers.telegramId, identity.id))
      .for("update")
      .limit(1);

    if (existing) {
      const [updated] = await tx
        .update(gameUsers)
        .set({
          firstName: identity.firstName,
          lastName: identity.lastName,
          username: identity.username,
          updatedAt: new Date(),
        })
        .where(eq(gameUsers.id, existing.id))
        .returning();
      return updated;
    }

    const [created] = await tx
      .insert(gameUsers)
      .values({
        telegramId: identity.id,
        firstName: identity.firstName,
        lastName: identity.lastName,
        username: identity.username,
        referralCode: createReferralCode(),
      })
      .onConflictDoNothing({ target: gameUsers.telegramId })
      .returning();

    if (!created) {
      const [concurrentUser] = await tx
        .select()
        .from(gameUsers)
        .where(eq(gameUsers.telegramId, identity.id))
        .limit(1);
      if (!concurrentUser) {
        throw new Error("Could not create Telegram player");
      }
      return concurrentUser;
    }

    if (identity.startParam) {
      const [inviter] = await tx
        .select()
        .from(gameUsers)
        .where(eq(gameUsers.referralCode, identity.startParam))
        .for("update")
        .limit(1);

      if (inviter && inviter.id !== created.id) {
        const [referralSetting] = await tx
          .select({ value: gameSettings.value })
          .from(gameSettings)
          .where(eq(gameSettings.key, "referral_reward"))
          .limit(1);
        const reward = Math.min(
          referralSetting?.value ?? 500,
          Math.max(0, MAX_COINS - inviter.coins),
        );
        const [referral] = await tx
          .insert(gameReferrals)
          .values({
            inviterUserId: inviter.id,
            referredUserId: created.id,
            reward,
          })
          .onConflictDoNothing({ target: gameReferrals.referredUserId })
          .returning();

        if (referral) {
          await tx
            .update(gameUsers)
            .set({
              coins: inviter.coins + reward,
              updatedAt: new Date(),
            })
            .where(eq(gameUsers.id, inviter.id));
          await tx.insert(gameTransactions).values({
            userId: inviter.id,
            type: "referral_reward",
            delta: reward,
            reason: `Награда за приглашение игрока ${created.telegramId}`,
          });
        }
      }
    }

    return created;
  });
}

function taskIsComplete(
  taskType: string,
  spins: number,
  lastDailyBonusAt: Date | null,
): boolean {
  switch (taskType) {
    case "first_spin":
      return spins >= 1;
    case "three_spins":
      return spins >= 3;
    case "daily_bonus":
      return lastDailyBonusAt !== null;
    default:
      return false;
  }
}

export async function getGameState(identity: VerifiedTelegramUser) {
  const player = await createPlayer(identity);
  const [dailyBonusReward, spinCost] = await Promise.all([
    getSetting("daily_bonus_reward"),
    getSetting("spin_cost"),
  ]);
  const [taskRows, claimRows, referralCountRows] = await Promise.all([
    db
      .select()
      .from(gameTasks)
      .where(eq(gameTasks.active, true))
      .orderBy(gameTasks.key),
    db
      .select({ taskKey: gameTaskClaims.taskKey })
      .from(gameTaskClaims)
      .where(eq(gameTaskClaims.userId, player.id)),
    db
      .select({ total: count() })
      .from(gameReferrals)
      .where(eq(gameReferrals.inviterUserId, player.id)),
  ]);
  const claimedKeys = new Set(claimRows.map((claim) => claim.taskKey));
  const nextBonus = player.lastDailyBonusAt
    ? new Date(player.lastDailyBonusAt.getTime() + DAILY_COOLDOWN_MS)
    : null;
  const now = new Date();

  return {
    telegramId: player.telegramId,
    firstName: player.firstName,
    lastName: player.lastName,
    username: player.username,
    coins: player.coins,
    spins: player.spins,
    experience: player.experience,
    level: currentLevel(player.experience),
    streak: player.streak,
    lastDailyBonusAt: player.lastDailyBonusAt?.toISOString() ?? null,
    nextDailyBonusAt: nextBonus?.toISOString() ?? null,
    bonusAvailable: !nextBonus || nextBonus.getTime() <= now.getTime(),
    dailyBonusReward:
      player.lastDailyBonusAt &&
      now.getTime() - player.lastDailyBonusAt.getTime() <= REFERRAL_STREAK_WINDOW_MS
        ? dailyBonusReward + Math.min(Math.max(player.streak, 0), 6) * 100
        : dailyBonusReward,
    spinCost,
    referralCode: player.referralCode,
    referralLink: getReferralLink(player.referralCode),
    referralCount: referralCountRows[0]?.total ?? 0,
    isAdmin: (process.env.ADMIN_TELEGRAM_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .includes(identity.id),
    tasks: taskRows.map((task) => ({
      key: task.key,
      title: task.title,
      description: task.description,
      reward: task.reward,
      active: task.active,
      complete: taskIsComplete(
        task.type,
        player.spins,
        player.lastDailyBonusAt,
      ),
      claimed: claimedKeys.has(task.key),
    })),
  };
}

function selectPrize(): number {
  const roll = randomInt(100);
  if (roll < 7) return 0;
  if (roll < 25) return 50;
  if (roll < 55) return 100;
  if (roll < 78) return 200;
  if (roll < 94) return 500;
  if (roll < 99) return 1000;
  return 5000;
}

export async function spinGame(identity: VerifiedTelegramUser) {
  await ensureGameDefaults();
  return db.transaction(async (tx) => {
    const [player] = await tx
      .select()
      .from(gameUsers)
      .where(eq(gameUsers.telegramId, identity.id))
      .for("update")
      .limit(1);
    if (!player) throw new GameServiceError("Игрок не найден", 404);

    const [costSetting] = await tx
      .select({ value: gameSettings.value })
      .from(gameSettings)
      .where(eq(gameSettings.key, "spin_cost"))
      .limit(1);
    const cost = costSetting?.value ?? 100;
    if (player.coins < cost) {
      throw new GameServiceError("Не хватает монет для вращения", 409);
    }

    const coinsWon = selectPrize();
    const coins = player.coins - cost + coinsWon;
    if (coins > MAX_COINS) {
      throw new GameServiceError("Достигнут максимальный баланс монет", 409);
    }
    const experience = player.experience + 20;
    const spins = player.spins + 1;
    await tx
      .update(gameUsers)
      .set({ coins, spins, experience, updatedAt: new Date() })
      .where(eq(gameUsers.id, player.id));
    await tx.insert(gameTransactions).values({
      userId: player.id,
      type: "spin",
      delta: coinsWon - cost,
      reason: `Вращение: выигрыш ${coinsWon}, стоимость ${cost}`,
    });

    return {
      coins,
      spins,
      coinsWon,
      cost,
      experience,
      level: currentLevel(experience),
    };
  });
}

export async function claimDailyBonus(identity: VerifiedTelegramUser) {
  await ensureGameDefaults();
  return db.transaction(async (tx) => {
    const [player] = await tx
      .select()
      .from(gameUsers)
      .where(eq(gameUsers.telegramId, identity.id))
      .for("update")
      .limit(1);
    if (!player) throw new GameServiceError("Игрок не найден", 404);

    const now = new Date();
    const nextAvailableAt = player.lastDailyBonusAt
      ? new Date(player.lastDailyBonusAt.getTime() + DAILY_COOLDOWN_MS)
      : null;
    if (nextAvailableAt && nextAvailableAt.getTime() > now.getTime()) {
      throw new GameServiceError("Бонус ещё не готов", 429, {
        nextAvailableAt: nextAvailableAt.toISOString(),
      });
    }

    const [rewardSetting] = await tx
      .select({ value: gameSettings.value })
      .from(gameSettings)
      .where(eq(gameSettings.key, "daily_bonus_reward"))
      .limit(1);
    const streak =
      player.lastDailyBonusAt &&
      now.getTime() - player.lastDailyBonusAt.getTime() <=
        REFERRAL_STREAK_WINDOW_MS
        ? player.streak + 1
        : 1;
    const reward = (rewardSetting?.value ?? 300) + Math.min(streak - 1, 6) * 100;
    const coins = player.coins + reward;
    if (coins > MAX_COINS) {
      throw new GameServiceError("Достигнут максимальный баланс монет", 409);
    }
    const experience = player.experience + 25;
    const availableAt = new Date(now.getTime() + DAILY_COOLDOWN_MS);

    await tx
      .update(gameUsers)
      .set({
        coins,
        experience,
        streak,
        lastDailyBonusAt: now,
        updatedAt: now,
      })
      .where(eq(gameUsers.id, player.id));
    await tx.insert(gameTransactions).values({
      userId: player.id,
      type: "daily_bonus",
      delta: reward,
      reason: "Ежедневный бонус",
    });

    return {
      coins,
      reward,
      streak,
      nextAvailableAt: availableAt.toISOString(),
      experience,
      level: currentLevel(experience),
    };
  });
}

export async function claimTask(
  identity: VerifiedTelegramUser,
  taskKey: string,
) {
  await ensureGameDefaults();
  return db.transaction(async (tx) => {
    const [player] = await tx
      .select()
      .from(gameUsers)
      .where(eq(gameUsers.telegramId, identity.id))
      .for("update")
      .limit(1);
    if (!player) throw new GameServiceError("Игрок не найден", 404);

    const [task] = await tx
      .select()
      .from(gameTasks)
      .where(and(eq(gameTasks.key, taskKey), eq(gameTasks.active, true)))
      .limit(1);
    if (!task) throw new GameServiceError("Задание не найдено", 404);

    const [existingClaim] = await tx
      .select({ id: gameTaskClaims.id })
      .from(gameTaskClaims)
      .where(
        and(
          eq(gameTaskClaims.userId, player.id),
          eq(gameTaskClaims.taskKey, task.key),
        ),
      )
      .limit(1);
    if (existingClaim) {
      throw new GameServiceError("Награда за это задание уже получена", 409);
    }
    if (
      !taskIsComplete(task.type, player.spins, player.lastDailyBonusAt)
    ) {
      throw new GameServiceError("Задание ещё не выполнено", 409);
    }

    const [claim] = await tx
      .insert(gameTaskClaims)
      .values({ userId: player.id, taskKey: task.key, reward: task.reward })
      .onConflictDoNothing({
        target: [gameTaskClaims.userId, gameTaskClaims.taskKey],
      })
      .returning();
    if (!claim) {
      throw new GameServiceError("Награда за это задание уже получена", 409);
    }

    const coins = player.coins + task.reward;
    if (coins > MAX_COINS) {
      throw new GameServiceError("Достигнут максимальный баланс монет", 409);
    }
    const experience = player.experience + 15;
    await tx
      .update(gameUsers)
      .set({ coins, experience, updatedAt: new Date() })
      .where(eq(gameUsers.id, player.id));
    await tx.insert(gameTransactions).values({
      userId: player.id,
      type: "task_reward",
      delta: task.reward,
      reason: `Награда за задание: ${task.title}`,
    });

    return {
      taskKey: task.key,
      coins,
      reward: task.reward,
      experience,
      level: currentLevel(experience),
    };
  });
}

export async function getReferralSummary(identity: VerifiedTelegramUser) {
  const player = await createPlayer(identity);
  const [rewardSetting, referralRows, sumRows] = await Promise.all([
    getSetting("referral_reward"),
    db
      .select({
        telegramId: gameUsers.telegramId,
        firstName: gameUsers.firstName,
        joinedAt: gameReferrals.createdAt,
        reward: gameReferrals.reward,
      })
      .from(gameReferrals)
      .innerJoin(gameUsers, eq(gameReferrals.referredUserId, gameUsers.id))
      .where(eq(gameReferrals.inviterUserId, player.id))
      .orderBy(sql`${gameReferrals.createdAt} desc`)
      .limit(100),
    db
      .select({
        total: sql<number>`coalesce(sum(${gameReferrals.reward}), 0)::integer`,
      })
      .from(gameReferrals)
      .where(eq(gameReferrals.inviterUserId, player.id)),
  ]);

  const referralCount = await db
    .select({ total: count() })
    .from(gameReferrals)
    .where(eq(gameReferrals.inviterUserId, player.id));

  return {
    referralCode: player.referralCode,
    referralLink: getReferralLink(player.referralCode),
    totalReferrals: referralCount[0]?.total ?? 0,
    totalRewarded: sumRows[0]?.total ?? 0,
    rewardPerReferral: rewardSetting,
    referrals: referralRows,
  };
}

export async function listUsersForAdmin(options: {
  query?: string;
  limit: number;
  offset: number;
}) {
  await ensureGameDefaults();
  const search = options.query?.trim();
  const filter = search
    ? or(
        ilike(gameUsers.telegramId, `%${search}%`),
        ilike(gameUsers.firstName, `%${search}%`),
        ilike(gameUsers.username, `%${search}%`),
      )
    : undefined;
  const [userRows, countRows] = await Promise.all([
    db
      .select({
        telegramId: gameUsers.telegramId,
        firstName: gameUsers.firstName,
        lastName: gameUsers.lastName,
        username: gameUsers.username,
        coins: gameUsers.coins,
        spins: gameUsers.spins,
        experience: gameUsers.experience,
        createdAt: gameUsers.createdAt,
        referralCount: count(gameReferrals.id),
      })
      .from(gameUsers)
      .leftJoin(gameReferrals, eq(gameReferrals.inviterUserId, gameUsers.id))
      .where(filter)
      .groupBy(gameUsers.id)
      .orderBy(sql`${gameUsers.createdAt} desc`)
      .limit(options.limit)
      .offset(options.offset),
    db
      .select({ total: count() })
      .from(gameUsers)
      .where(filter),
  ]);

  return {
    users: userRows.map((user) => ({
      ...user,
      createdAt: user.createdAt.toISOString(),
    })),
    total: countRows[0]?.total ?? 0,
    limit: options.limit,
    offset: options.offset,
  };
}

export async function adjustUserCoins(
  actorTelegramId: string,
  targetTelegramId: string,
  delta: number,
  reason: string,
) {
  return db.transaction(async (tx) => {
    const [player] = await tx
      .select()
      .from(gameUsers)
      .where(eq(gameUsers.telegramId, targetTelegramId))
      .for("update")
      .limit(1);
    if (!player) throw new GameServiceError("Пользователь не найден", 404);

    const coins = player.coins + delta;
    if (coins < 0 || coins > MAX_COINS) {
      throw new GameServiceError("Такое изменение недопустимо", 400);
    }

    await tx
      .update(gameUsers)
      .set({ coins, updatedAt: new Date() })
      .where(eq(gameUsers.id, player.id));
    await tx.insert(gameTransactions).values({
      userId: player.id,
      actorTelegramId,
      type: "admin_adjustment",
      delta,
      reason: reason.trim(),
    });

    return { telegramId: targetTelegramId, coins, delta };
  });
}

export async function getAdminRewardConfig() {
  await ensureGameDefaults();
  const [settings, tasks] = await Promise.all([
    db.select().from(gameSettings),
    db.select().from(gameTasks).orderBy(gameTasks.key),
  ]);
  const values = new Map(settings.map((setting) => [setting.key, setting.value]));

  return {
    dailyBonusReward: values.get("daily_bonus_reward") ?? 300,
    referralReward: values.get("referral_reward") ?? 500,
    spinCost: values.get("spin_cost") ?? 100,
    tasks: tasks.map((task) => ({
      key: task.key,
      title: task.title,
      description: task.description,
      reward: task.reward,
      active: task.active,
      type: task.type,
    })),
  };
}

export async function updateAdminRewardSettings(input: {
  dailyBonusReward: number;
  referralReward: number;
  spinCost: number;
}) {
  await ensureGameDefaults();
  const updates = [
    { key: "daily_bonus_reward", value: input.dailyBonusReward },
    { key: "referral_reward", value: input.referralReward },
    { key: "spin_cost", value: input.spinCost },
  ];

  await db.transaction(async (tx) => {
    for (const setting of updates) {
      await tx
        .insert(gameSettings)
        .values(setting)
        .onConflictDoUpdate({
          target: gameSettings.key,
          set: { value: setting.value, updatedAt: new Date() },
        });
    }
  });

  return getAdminRewardConfig();
}

export async function updateAdminTask(
  taskKey: string,
  input: {
    title: string;
    description: string;
    reward: number;
    active: boolean;
  },
) {
  await ensureGameDefaults();
  const [task] = await db
    .update(gameTasks)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(gameTasks.key, taskKey))
    .returning();
  if (!task) throw new GameServiceError("Задание не найдено", 404);
  return {
    key: task.key,
    title: task.title,
    description: task.description,
    reward: task.reward,
    active: task.active,
    type: task.type,
  };
}
