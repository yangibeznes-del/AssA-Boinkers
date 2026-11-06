import { Router, type IRouter } from "express";
import {
  ClaimDailyBonusResponse,
  ClaimGameTaskParams,
  ClaimGameTaskResponse,
  GetGameStateResponse,
  GetReferralSummaryResponse,
  SpinGameResponse,
} from "@workspace/api-zod";
import {
  claimDailyBonus,
  claimTask,
  getGameState,
  getReferralSummary,
  spinGame,
} from "../lib/game-service";
import { sendGameError } from "../lib/route-errors";

const router: IRouter = Router();

router.get("/state", async (req, res): Promise<void> => {
  const identity = req.telegramUser;
  if (!identity) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  try {
    const state = await getGameState(identity);
    res.json(GetGameStateResponse.parse(state));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.post("/spins", async (req, res): Promise<void> => {
  const identity = req.telegramUser;
  if (!identity) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  try {
    const result = await spinGame(identity);
    res.json(SpinGameResponse.parse(result));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.post("/daily-bonus", async (req, res): Promise<void> => {
  const identity = req.telegramUser;
  if (!identity) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  try {
    const result = await claimDailyBonus(identity);
    res.json(ClaimDailyBonusResponse.parse(result));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.post("/tasks/:taskKey/claim", async (req, res): Promise<void> => {
  const identity = req.telegramUser;
  if (!identity) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  const params = ClaimGameTaskParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const result = await claimTask(identity, params.data.taskKey);
    res.json(ClaimGameTaskResponse.parse(result));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.get("/referrals", async (req, res): Promise<void> => {
  const identity = req.telegramUser;
  if (!identity) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  try {
    const summary = await getReferralSummary(identity);
    res.json(GetReferralSummaryResponse.parse(summary));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

export default router;
