/**
 * Porto Clima intake bot — long polling, so the VPS needs no domain, HTTPS or open port.
 * Run: node --env-file=.env --experimental-strip-types src/main.ts   (npm start)
 */
import { loadConfig } from "./config.ts";
import { Store } from "./db.ts";
import { ChatManager } from "./session.ts";
import { Telegram, type TgUpdate } from "./telegram.ts";

const config = loadConfig();
const store = new Store(config.dbPath);
const tg = new Telegram(config.telegramToken);
const chats = new ChatManager(config, store, tg);

let stopping = false;
let abort = new AbortController();

async function handleUpdate(update: TgUpdate): Promise<void> {
  const message = update.message;
  if (!message || message.from?.is_bot) return;

  if (message.chat.type !== "private") {
    // Setup helper: send /chatid in the team group to learn its TEAM_CHAT_ID.
    if (/^\/chatid(@\w+)?\b/.test(message.text ?? "")) {
      await tg.sendMessage(message.chat.id, `TEAM_CHAT_ID=${message.chat.id}`);
    }
    return;
  }
  chats.enqueue(message, update.update_id);
}

async function poll(): Promise<void> {
  // Long polling and webhooks are exclusive: make sure no webhook is left over.
  await tg.call("deleteWebhook", { drop_pending_updates: false });
  const me = await tg.call<{ username: string }>("getMe", {});
  console.log(`@${me.username} is running (model ${config.model}, team chat ${config.teamChatId || "not set"})`);
  if (!config.anthropicApiKey) console.warn("ANTHROPIC_API_KEY is not set — replies will fail");

  chats.resumePending();
  let offset = Number(store.getMeta("offset") ?? 0);

  while (!stopping) {
    try {
      const updates = await tg.call<TgUpdate[]>(
        "getUpdates",
        { offset, timeout: 50, allowed_updates: ["message"] },
        abort.signal,
      );
      for (const update of updates) {
        offset = update.update_id + 1;
        try {
          await handleUpdate(update);
        } catch (err) {
          console.error("update failed", update.update_id, err);
        }
      }
      if (updates.length) store.setMeta("offset", String(offset));
    } catch (err) {
      if (stopping) break;
      console.error("polling error", (err as Error).message);
      await new Promise((r) => setTimeout(r, 5000));
      abort = new AbortController();
    }
  }
}

async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log(`${signal}: finishing current replies…`);
  abort.abort();
  await chats.drain();
  store.close();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

poll().catch((err) => {
  console.error("fatal", err);
  process.exit(1);
});
