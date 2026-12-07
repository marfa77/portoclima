import type { Env } from "./env.ts";
import { CSV_HEADER, leadToCsvRow, listLeads } from "./leads.ts";
import { Telegram, type TgUpdate } from "./telegram.ts";

export { ChatSession } from "./session.ts";

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") return new Response("ok");

    // Telegram webhook — registered with secret_token, which Telegram echoes in this header.
    if (url.pathname === "/telegram" && request.method === "POST") {
      const secret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
      if (!env.TELEGRAM_WEBHOOK_SECRET || !timingSafeEqual(secret, env.TELEGRAM_WEBHOOK_SECRET)) {
        return new Response("forbidden", { status: 403 });
      }
      const update = (await request.json()) as TgUpdate;
      const message = update.message;

      // Helper for setup: send /chatid in the team group to learn its TEAM_CHAT_ID.
      if (message && message.chat.type !== "private" && /^\/chatid(@\w+)?\b/.test(message.text ?? "")) {
        await new Telegram(env.TELEGRAM_BOT_TOKEN).sendMessage(message.chat.id, `TEAM_CHAT_ID = ${message.chat.id}`);
        return new Response("ok");
      }

      // Only private chats with people; the team group only receives cards.
      if (message && message.chat.type === "private" && !message.from?.is_bot) {
        const stub = env.CHAT.get(env.CHAT.idFromName(String(message.chat.id)));
        await stub.enqueue(message, update.update_id); // just queues; the answer comes from the DO alarm
      }
      return new Response("ok");
    }

    // Lead export for the team: /leads?format=csv with header Authorization: Bearer <ADMIN_TOKEN>
    if (url.pathname === "/leads" && request.method === "GET") {
      const auth = request.headers.get("authorization") ?? "";
      const token = auth.replace(/^Bearer\s+/i, "");
      if (!env.ADMIN_TOKEN || !timingSafeEqual(token, env.ADMIN_TOKEN)) {
        return new Response("unauthorized", { status: 401 });
      }
      const leads = await listLeads(env);
      if (url.searchParams.get("format") === "csv") {
        const body = [CSV_HEADER, ...leads.map(leadToCsvRow)].join("\n");
        return new Response(`﻿${body}`, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="portoclima-leads.csv"',
          },
        });
      }
      return Response.json(leads);
    }

    return new Response("not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
