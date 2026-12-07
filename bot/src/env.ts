import type { ChatSession } from "./session.ts";

export interface Env {
  CHAT: DurableObjectNamespace<ChatSession>;
  LEADS: KVNamespace;

  // secrets (wrangler secret put …)
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  ANTHROPIC_API_KEY: string;
  ADMIN_TOKEN?: string;
  /** Optional: POST every lead as JSON here (Google Apps Script, Make, Zapier…) */
  LEADS_WEBHOOK_URL?: string;

  // vars (wrangler.toml)
  /** Telegram chat id of the team group that receives lead cards, e.g. -1001234567890 */
  TEAM_CHAT_ID?: string;
  /** Language of lead cards for the team: ru | pt | en */
  TEAM_LANGUAGE?: string;
  /** Comma-separated origins allowed to POST /lead from the website */
  ALLOWED_ORIGINS?: string;
  MODEL?: string;
}

export const DEFAULT_MODEL = "claude-opus-5-5";
