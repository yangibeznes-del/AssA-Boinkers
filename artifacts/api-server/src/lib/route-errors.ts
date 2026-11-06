import type { Request, Response } from "express";
import { GameServiceError } from "./game-service";

export function sendGameError(
  req: Request,
  res: Response,
  error: unknown,
): void {
  if (error instanceof GameServiceError) {
    res.status(error.status).json({
      error: error.message,
      ...error.extra,
    });
    return;
  }

  req.log.error({ err: error }, "Game API request failed");
  res.status(500).json({ error: "Не удалось выполнить запрос" });
}
