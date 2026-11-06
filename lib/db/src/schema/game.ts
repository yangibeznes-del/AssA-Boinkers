import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const gameUsers = pgTable(
  "game_users",
  {
    id: serial("id").primaryKey(),
    telegramId: text("telegram_id").notNull(),
    firstName: text("first_name").notNull().default("Игрок"),
    lastName: text("last_name"),
    username: text("username"),
    coins: integer("coins").notNull().default(2400),
    spins: integer("spins").notNull().default(0),
    experience: integer("experience").notNull().default(140),
    streak: integer("streak").notNull().default(0),
    lastDailyBonusAt: timestamp("last_daily_bonus_at", { withTimezone: true }),
    referralCode: text("referral_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("game_users_telegram_id_uidx").on(table.telegramId),
    uniqueIndex("game_users_referral_code_uidx").on(table.referralCode),
    index("game_users_username_idx").on(table.username),
  ],
);

export const gameTasks = pgTable("game_tasks", {
  key: text("key").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  reward: integer("reward").notNull(),
  active: boolean("active").notNull().default(true),
  type: text("type").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const gameTaskClaims = pgTable(
  "game_task_claims",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => gameUsers.id, { onDelete: "cascade" }),
    taskKey: text("task_key")
      .notNull()
      .references(() => gameTasks.key, { onDelete: "cascade" }),
    reward: integer("reward").notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("game_task_claims_user_task_uidx").on(
      table.userId,
      table.taskKey,
    ),
    index("game_task_claims_user_idx").on(table.userId),
  ],
);

export const gameReferrals = pgTable(
  "game_referrals",
  {
    id: serial("id").primaryKey(),
    inviterUserId: integer("inviter_user_id")
      .notNull()
      .references(() => gameUsers.id, { onDelete: "cascade" }),
    referredUserId: integer("referred_user_id")
      .notNull()
      .references(() => gameUsers.id, { onDelete: "cascade" }),
    reward: integer("reward").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("game_referrals_referred_uidx").on(table.referredUserId),
    index("game_referrals_inviter_idx").on(table.inviterUserId),
  ],
);

export const gameTransactions = pgTable(
  "game_transactions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => gameUsers.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    actorTelegramId: text("actor_telegram_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("game_transactions_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
  ],
);

export const gameSettings = pgTable("game_settings", {
  key: text("key").primaryKey(),
  value: integer("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
