import app from "./app";
import { logger } from "./lib/logger";
import { Telegraf, Markup } from "telegraf";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, () => {
  logger.info({ port }, "Server listening");
});

const token = process.env["TELEGRAM_BOT_TOKEN"];

if (token) {
  const bot = new Telegraf(token);

  bot.start(async (ctx) => {
    await ctx.reply(
      "🎮 AssA Boinkers o‘yiniga xush kelibsiz!",
      Markup.inlineKeyboard([
        Markup.button.webApp(
          "🎮 O‘yinni ochish",
          "https://assa-boinkers-game.onrender.com"
        ),
      ])
    );
  });

  bot.launch().then(() => {
    logger.info("Telegram bot started");
  }).catch((err) => {
    logger.error({ err }, "Telegram bot failed to start");
  });
} else {
  logger.warn("TELEGRAM_BOT_TOKEN is not set");
}
