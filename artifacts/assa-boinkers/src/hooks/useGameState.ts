import { useCallback, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "assa-boinkers-game-v1";
const SPIN_COST = 100;
const XP_PER_LEVEL = 500;

export interface GameData {
  coins: number;
  spins: number;
  xp: number;
  streak: number;
  lastDailyBonus: string | null;
  claimedTasks: string[];
}

export interface GameTask {
  id: string;
  title: string;
  description: string;
  reward: number;
  isComplete: boolean;
  isClaimed: boolean;
}

const defaultGameData: GameData = {
  coins: 2400,
  spins: 0,
  xp: 140,
  streak: 0,
  lastDailyBonus: null,
  claimedTasks: [],
};

function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadGameData(): GameData {
  if (typeof window === "undefined") return defaultGameData;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return defaultGameData;
    const value: unknown = JSON.parse(saved);
    if (!value || typeof value !== "object") return defaultGameData;

    const parsed = value as Partial<GameData>;
    return {
      coins:
        typeof parsed.coins === "number" && parsed.coins >= 0
          ? parsed.coins
          : defaultGameData.coins,
      spins:
        typeof parsed.spins === "number" && parsed.spins >= 0
          ? parsed.spins
          : defaultGameData.spins,
      xp:
        typeof parsed.xp === "number" && parsed.xp >= 0
          ? parsed.xp
          : defaultGameData.xp,
      streak:
        typeof parsed.streak === "number" && parsed.streak >= 0
          ? parsed.streak
          : defaultGameData.streak,
      lastDailyBonus:
        typeof parsed.lastDailyBonus === "string"
          ? parsed.lastDailyBonus
          : null,
      claimedTasks: Array.isArray(parsed.claimedTasks)
        ? parsed.claimedTasks.filter(
            (taskId): taskId is string => typeof taskId === "string",
          )
        : [],
    };
  } catch {
    return defaultGameData;
  }
}

function pickPrize(): number {
  const prizes = [
    { amount: 0, weight: 7 },
    { amount: 50, weight: 18 },
    { amount: 100, weight: 30 },
    { amount: 200, weight: 23 },
    { amount: 500, weight: 16 },
    { amount: 1000, weight: 5 },
    { amount: 5000, weight: 1 },
  ];
  const roll = Math.random() * prizes.reduce((sum, prize) => sum + prize.weight, 0);
  let cursor = 0;

  for (const prize of prizes) {
    cursor += prize.weight;
    if (roll < cursor) return prize.amount;
  }

  return 100;
}

export function useGameState() {
  const [game, setGame] = useState<GameData>(loadGameData);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastPrize, setLastPrize] = useState<number | null>(null);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
  }, [game]);

  const today = getLocalDateKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getLocalDateKey(yesterdayDate);
  const bonusAvailable = game.lastDailyBonus !== today;
  const dailyBonusReward = bonusAvailable
    ? game.lastDailyBonus === yesterday
      ? 300 + Math.min(game.streak, 6) * 100
      : 300
    : 300 + Math.min(Math.max(game.streak - 1, 0), 6) * 100;
  const level = Math.floor(game.xp / XP_PER_LEVEL) + 1;
  const levelProgress = game.xp % XP_PER_LEVEL;

  const tasks = useMemo<GameTask[]>(
    () => [
      {
        id: "first-spin",
        title: "Первое вращение",
        description: "Сделай первое вращение",
        reward: 150,
        isComplete: game.spins >= 1,
        isClaimed: game.claimedTasks.includes("first-spin"),
      },
      {
        id: "three-spins",
        title: "На удачу",
        description: "Сделай три вращения",
        reward: 250,
        isComplete: game.spins >= 3,
        isClaimed: game.claimedTasks.includes("three-spins"),
      },
      {
        id: "daily-bonus",
        title: "Бонус дня",
        description: "Забери ежедневную награду",
        reward: 120,
        isComplete: game.lastDailyBonus === today,
        isClaimed: game.claimedTasks.includes("daily-bonus"),
      },
    ],
    [game.claimedTasks, game.lastDailyBonus, game.spins, today],
  );

  const spin = useCallback(async (): Promise<number | null> => {
    if (isSpinning || game.coins < SPIN_COST) return null;
    setIsSpinning(true);
    setLastPrize(null);
    const prize = pickPrize();

    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1100);
    });

    setGame((previous) => ({
      ...previous,
      coins: Math.max(0, previous.coins - SPIN_COST + prize),
      spins: previous.spins + 1,
      xp: previous.xp + 20,
    }));
    setLastPrize(prize);
    setIsSpinning(false);
    return prize;
  }, [game.coins, isSpinning]);

  const claimDailyBonus = useCallback((): number | null => {
    if (game.lastDailyBonus === today) return null;

    const nextStreak =
      game.lastDailyBonus === yesterday ? game.streak + 1 : 1;
    const reward = 300 + Math.min(nextStreak - 1, 6) * 100;
    setGame((previous) => ({
      ...previous,
      coins: previous.coins + reward,
      xp: previous.xp + 25,
      streak: nextStreak,
      lastDailyBonus: today,
    }));
    return reward;
  }, [game.lastDailyBonus, game.streak, today, yesterday]);

  const claimTask = useCallback(
    (taskId: string): number | null => {
      const task = tasks.find((item) => item.id === taskId);
      if (!task || !task.isComplete || task.isClaimed) return null;

      setGame((previous) => ({
        ...previous,
        coins: previous.coins + task.reward,
        xp: previous.xp + 15,
        claimedTasks: [...previous.claimedTasks, taskId],
      }));
      return task.reward;
    },
    [tasks],
  );

  return {
    coins: game.coins,
    spins: game.spins,
    xp: game.xp,
    level,
    levelProgress,
    xpPerLevel: XP_PER_LEVEL,
    streak: game.streak,
    tasks,
    bonusAvailable,
    dailyBonusReward,
    spinCost: SPIN_COST,
    isSpinning,
    lastPrize,
    spin,
    claimDailyBonus,
    claimTask,
  };
}
