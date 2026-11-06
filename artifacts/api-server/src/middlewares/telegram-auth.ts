import { createHmac, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

const MAX_INIT_DATA_AGE_SECONDS = 60 * 60 * 24;
const MAX_FUTURE_SKEW_SECONDS = 60;

export interface VerifiedTelegramUser {
  id: string;
  firstName: string;
  lastName: string | null;
  username: string | null;
  startParam: string | null;
}

interface TelegramUserPayload {
  id: string | number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

declare global {
  namespace Express {
    interface Request {
      telegramUser?: VerifiedTelegramUser;
    }
  }
}

export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifiedTelegramUser | null {
  if (!initData || initData.length > 8192 || !botToken) return null;

  try {
    const params = new URLSearchParams(initData);
    const receivedHash = params.get("hash");
    if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) return null;

    const dataCheckString = [...params.entries()]
      .filter(([key]) => key !== "hash")
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");

    const secretKey = createHmac("sha256", "WebAppData")
      .update(botToken)
      .digest();
    const expectedHash = createHmac("sha256", secretKey)
      .update(dataCheckString)
      .digest();
    const actualHash = Buffer.from(receivedHash, "hex");

    if (
      actualHash.length !== expectedHash.length ||
      !timingSafeEqual(actualHash, expectedHash)
    ) {
      return null;
    }

    const authDate = Number(params.get("auth_date"));
    if (
      !Number.isSafeInteger(authDate) ||
      authDate > nowSeconds + MAX_FUTURE_SKEW_SECONDS ||
      nowSeconds - authDate > MAX_INIT_DATA_AGE_SECONDS
    ) {
      return null;
    }

    const rawUser = params.get("user");
    if (!rawUser) return null;

    const user = JSON.parse(rawUser) as Partial<TelegramUserPayload>;
    if (
      (typeof user.id !== "number" && typeof user.id !== "string") ||
      !/^\d+$/.test(String(user.id)) ||
      (typeof user.id === "number" && !Number.isSafeInteger(user.id))
    ) {
      return null;
    }

    return {
      id: String(user.id),
      firstName:
        typeof user.first_name === "string" && user.first_name.trim()
          ? user.first_name.trim().slice(0, 100)
          : "Игрок",
      lastName:
        typeof user.last_name === "string" && user.last_name.trim()
          ? user.last_name.trim().slice(0, 100)
          : null,
      username:
        typeof user.username === "string" && user.username.trim()
          ? user.username.trim().slice(0, 100)
          : null,
      startParam:
        typeof params.get("start_param") === "string"
          ? params.get("start_param")
          : null,
    };
  } catch {
    return null;
  }
}

export const requireTelegramAuth: RequestHandler = (req, res, next) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    res.status(503).json({ error: "Telegram authentication is not configured" });
    return;
  }

  const initData = req.get("X-Telegram-Init-Data");
  const user = initData ? verifyTelegramInitData(initData, botToken) : null;
  if (!user) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  req.telegramUser = user;
  next();
};

export const requireTelegramAdmin: RequestHandler = (req, res, next) => {
  const adminIds = (process.env.ADMIN_TELEGRAM_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (adminIds.length === 0) {
    res.status(503).json({ error: "Список администраторов не настроен" });
    return;
  }

  if (!req.telegramUser || !adminIds.includes(req.telegramUser.id)) {
    res.status(403).json({ error: "Доступ только для администратора" });
    return;
  }

  next();
};
