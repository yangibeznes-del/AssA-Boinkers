import { Router, type IRouter } from "express";
import healthRouter from "./health";
import gameRouter from "./game";
import adminRouter from "./admin";
import { requireTelegramAdmin, requireTelegramAuth } from "../middlewares/telegram-auth";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/game", requireTelegramAuth, gameRouter);
router.use(
  "/admin",
  requireTelegramAuth,
  requireTelegramAdmin,
  adminRouter,
);

export default router;
