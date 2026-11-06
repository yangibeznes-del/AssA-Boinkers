import { Router, type IRouter } from "express";
import {
  AdjustAdminUserCoinsBody,
  AdjustAdminUserCoinsParams,
  AdjustAdminUserCoinsResponse,
  GetAdminRewardsResponse,
  ListAdminUsersQueryParams,
  ListAdminUsersResponse,
  UpdateAdminRewardsBody,
  UpdateAdminRewardsResponse,
  UpdateAdminTaskBody,
  UpdateAdminTaskParams,
  UpdateAdminTaskResponse,
} from "@workspace/api-zod";
import {
  adjustUserCoins,
  getAdminRewardConfig,
  listUsersForAdmin,
  updateAdminRewardSettings,
  updateAdminTask,
} from "../lib/game-service";
import { sendGameError } from "../lib/route-errors";

const router: IRouter = Router();

router.get("/users", async (req, res): Promise<void> => {
  const query = ListAdminUsersQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  try {
    const page = await listUsersForAdmin({
      query: query.data.q,
      limit: query.data.limit,
      offset: query.data.offset,
    });
    res.json(ListAdminUsersResponse.parse(page));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.post("/users/:telegramId/coins", async (req, res): Promise<void> => {
  const params = AdjustAdminUserCoinsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = AdjustAdminUserCoinsBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const actorTelegramId = req.telegramUser?.id;
  if (!actorTelegramId) {
    res.status(401).json({ error: "Откройте игру через Telegram" });
    return;
  }

  try {
    const result = await adjustUserCoins(
      actorTelegramId,
      params.data.telegramId,
      body.data.delta,
      body.data.reason,
    );
    res.json(AdjustAdminUserCoinsResponse.parse(result));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.get("/rewards", async (req, res): Promise<void> => {
  try {
    const settings = await getAdminRewardConfig();
    res.json(GetAdminRewardsResponse.parse(settings));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.patch("/rewards", async (req, res): Promise<void> => {
  const body = UpdateAdminRewardsBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  try {
    const settings = await updateAdminRewardSettings(body.data);
    res.json(UpdateAdminRewardsResponse.parse(settings));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

router.patch("/tasks/:taskKey", async (req, res): Promise<void> => {
  const params = UpdateAdminTaskParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = UpdateAdminTaskBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  try {
    const result = await updateAdminTask(params.data.taskKey, body.data);
    res.json(UpdateAdminTaskResponse.parse(result));
  } catch (error) {
    sendGameError(req, res, error);
  }
});

export default router;
