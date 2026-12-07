/** Settings from the environment (.env, loaded with `node --env-file=.env`). */
export interface Config {
  telegramToken: string;
  anthropicApiKey: string;
  model: string;
  /** Telegram id of the team group that receives lead cards, e.g. -1001234567890 */
  teamChatId: string;
  /** Language of lead cards for the team: ru | pt | en */
  teamLanguage: string;
  /** Optional: POST every lead as JSON here (Google Apps Script, Make, Zapier…) */
  leadsWebhookUrl: string;
  /** SQLite file with conversations and leads */
  dbPath: string;
  /** Empty = official Anthropic API. OpenRouter keys use https://openrouter.ai/api */
  anthropicBaseUrl: string;
}

/** claude-opus-5-5 → anthropic/claude-opus-5.5. Ids that already contain "/" are left as-is. */
export function openRouterModel(model: string): string {
  if (model.includes("/")) return model;
  return `anthropic/${model.replace(/-(\d+)$/, ".$1")}`;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const telegramToken = env.TELEGRAM_BOT_TOKEN ?? "";
  if (!telegramToken) throw new Error("TELEGRAM_BOT_TOKEN is not set (see .env.example)");
  const anthropicApiKey = env.ANTHROPIC_API_KEY ?? "";
  const inferredOpenRouter = anthropicApiKey.startsWith("sk-or-");
  const anthropicBaseUrl = env.ANTHROPIC_BASE_URL || (inferredOpenRouter ? "https://openrouter.ai/api" : "");
  let model = env.MODEL || "claude-opus-5-5";
  if (anthropicBaseUrl.includes("openrouter.ai")) model = openRouterModel(model);
  return {
    telegramToken,
    anthropicApiKey,
    model,
    teamChatId: env.TEAM_CHAT_ID ?? "",
    teamLanguage: env.TEAM_LANGUAGE || "ru",
    leadsWebhookUrl: env.LEADS_WEBHOOK_URL ?? "",
    dbPath: env.DB_PATH || "./data/bot.sqlite",
    anthropicBaseUrl,
  };
}
