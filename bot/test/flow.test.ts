import { test } from "node:test";
import assert from "node:assert/strict";
import type Anthropic from "@anthropic-ai/sdk";
import { Store } from "../src/db.ts";
import { ChatManager } from "../src/session.ts";
import type { Telegram, TgMessage } from "../src/telegram.ts";
import type { Config } from "../src/config.ts";

const config: Config = {
  telegramToken: "x",
  anthropicApiKey: "x",
  model: "claude-opus-5-5",
  teamChatId: "-100777",
  teamLanguage: "ru",
  leadsWebhookUrl: "",
  dbPath: ":memory:",
  anthropicBaseUrl: "",
};

function fakeTelegram() {
  const sent: { chatId: number | string; text: string; extra: Record<string, unknown> }[] = [];
  const photos: { chatId: number | string; ids: string[] }[] = [];
  let nextId = 100;
  const tg = {
    sendMessage: async (chatId: number | string, text: string, extra: Record<string, unknown> = {}) => {
      sent.push({ chatId, text, extra });
      return { message_id: nextId++, date: 0, chat: { id: Number(chatId), type: "private" } };
    },
    sendChatAction: async () => undefined,
    sendPhotos: async (chatId: number | string, ids: string[]) => {
      photos.push({ chatId, ids });
    },
    downloadFile: async () => ({ bytes: new Uint8Array([0xff, 0xd8, 0xff]).buffer, path: "photos/file_1.jpg" }),
    call: async () => ({}),
  };
  return { tg: tg as unknown as Telegram, sent, photos };
}

function fakeClaude(script: Anthropic.Beta.BetaMessage["content"][]) {
  const requests: Record<string, unknown>[] = [];
  let i = 0;
  const client = {
    files: { upload: async () => ({ id: "file_abc" }) },
    beta: {
      messages: {
        create: async (req: Record<string, unknown>) => {
          requests.push(structuredClone(req));
          const content = script[i++] ?? [];
          const stop = content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn";
          return { stop_reason: stop, content };
        },
      },
    },
  };
  return { client: client as unknown as Anthropic, requests };
}

const user = { id: 42, first_name: "Ana", username: "ana_porto", language_code: "pt" };
const msg = (id: number, extra: Partial<TgMessage>): TgMessage => ({
  message_id: id,
  date: 0,
  chat: { id: 42, type: "private" },
  from: user,
  ...extra,
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("intake flow: photo → phone button → contact → lead saved, team notified, chat closed", async () => {
  const store = new Store(":memory:");
  const { tg, sent, photos } = fakeTelegram();
  const { client, requests } = fakeClaude([
    // turn 1
    [
      { type: "text", text: "Ótimo, montamos sim! Como se chama e qual é o seu telefone?", citations: null },
      { type: "tool_use", id: "t1", name: "show_phone_button", input: {}, caller: undefined },
    ] as Anthropic.Beta.BetaMessage["content"],
    [],
    // turn 2
    [
      { type: "text", text: "Obrigado, Ana! Pedido guardado, a equipa envia orçamento em até 1 dia útil.", citations: null },
      {
        type: "tool_use",
        id: "t2",
        name: "save_lead",
        input: {
          category: "furniture_assembly",
          description: "Собрать шкаф IKEA PAX 200 см",
          location: "Porto, Bonfim",
          customer_name: "Ana",
          phone: "912 345 678",
          preferred_time: "sábado de manhã",
          urgency: "normal",
          customer_language: "pt",
          team_summary: "Сборка PAX, Бонфим",
        },
      },
      { type: "tool_use", id: "t3", name: "close_conversation", input: { outcome: "lead_saved" } },
    ] as Anthropic.Beta.BetaMessage["content"],
    [],
  ]);
  const chats = new ChatManager(config, store, tg, client);

  // An album: text + photo arrive together and must become one turn
  chats.enqueue(msg(1, { text: "Olá, preciso de montar um roupeiro IKEA PAX" }), 1001);
  chats.enqueue(msg(2, { photo: [{ file_id: "ph_small", file_unique_id: "a", width: 90, height: 90 }, { file_id: "ph_big", file_unique_id: "b", width: 1280, height: 960 }] }), 1002);
  chats.enqueue(msg(2, { text: "duplicate delivery" }), 1002); // same update_id → ignored
  await wait(2800);
  await chats.drain();

  assert.equal(requests.length, 0, "agent waits until a language is chosen");
  const ask = sent.find((s) => s.chatId === 42)!;
  assert.match(ask.text, /Which language should we use/);
  assert.match(JSON.stringify(ask.extra), /Português/);

  chats.enqueue(msg(4, { text: "Português" }), 1004);
  await wait(2800);
  await chats.drain();

  assert.equal(requests.length, 2, "turn 1: model + tool round");
  const firstUser = (requests[0].messages as Anthropic.Beta.BetaMessageParam[])[0];
  const blocks = firstUser.content as Anthropic.Beta.BetaContentBlockParam[];
  assert.ok(blocks.some((b) => b.type === "image"), "photo passed to the model");
  assert.match(JSON.stringify(blocks), /chosen language: pt/);
  assert.ok(!JSON.stringify(blocks).includes("Português"));
  assert.ok(!JSON.stringify(blocks).includes("duplicate delivery"));
  const reply1 = sent.find((s) => s.chatId === 42 && /telefone/.test(s.text))!;
  assert.match(reply1.text, /telefone/);
  assert.ok(JSON.stringify(reply1.extra).includes("request_contact"), "phone button attached");

  chats.enqueue(msg(3, { contact: { phone_number: "+351912345678", first_name: "Ana" } }), 1003);
  await wait(2800);
  await chats.drain();

  const card = sent.find((s) => s.chatId === "-100777");
  assert.ok(card, "team card sent");
  assert.match(card.text, /Новая заявка/);
  assert.match(card.text, /Сборка мебели/);
  assert.match(card.text, /\+351912345678/);
  assert.deepEqual(photos[0], { chatId: "-100777", ids: ["ph_big"] });

  const [lead] = store.listLeads();
  assert.equal(lead.phone, "+351912345678");
  assert.equal(lead.status, "closed");
  assert.equal(lead.telegram?.username, "ana_porto");

  const last = sent.filter((s) => s.chatId === 42).at(-1)!;
  assert.match(last.text, /Obrigado/);
  assert.ok(JSON.stringify(last.extra).includes("remove_keyboard"), "phone keyboard removed");

  // History is append-only: request 3 starts with exactly what request 2 sent
  const r2 = JSON.stringify(requests[1].messages);
  const r3 = JSON.stringify((requests[2].messages as unknown[]).slice(0, (requests[1].messages as unknown[]).length));
  assert.equal(r3, r2);

  const calls = requests.length;
  chats.enqueue(msg(6, { text: "e que mais posso ver no Porto?" }), 1006);
  await wait(2800);
  await chats.drain();
  assert.equal(requests.length, calls, "a closed chat does not call the model for more questions");
  const again = sent.filter((s) => s.chatId === 42).at(-1)!;
  assert.match(again.text, /não continuo/);

  chats.enqueue(msg(7, { text: "+351911000111" }), 1007);
  await wait(2800);
  await chats.drain();
  assert.equal(requests.length, calls + 1, "a phone after close can still update the request");
  store.close();
});

test("stops answering after a handful of replies, even if the chat was never closed", async () => {
  const store = new Store(":memory:");
  const { tg, sent } = fakeTelegram();
  const reply = [{ type: "text", text: "Diga o que precisa em casa.", citations: null }] as Anthropic.Beta.BetaMessage["content"];
  const { client, requests } = fakeClaude(Array.from({ length: 8 }, () => reply));
  const chats = new ChatManager(config, store, tg, client);

  chats.enqueue(msg(1, { text: "quero um conselho" }), 2001);
  await wait(2800);
  await chats.drain();
  chats.enqueue(msg(2, { text: "English" }), 2002);
  await wait(2800);
  await chats.drain();

  for (let n = 0; n < 7; n++) {
    chats.enqueue(msg(10 + n, { text: `and another question ${n}` }), 2010 + n);
    await wait(2800);
    await chats.drain();
  }
  assert.equal(requests.length, 8);

  chats.enqueue(msg(30, { text: "tell me more about the weather" }), 2030);
  await wait(2800);
  await chats.drain();
  assert.equal(requests.length, 8, "the ninth reply is a fixed handoff, not the model");
  const last = sent.filter((s) => s.chatId === 42).at(-1)!;
  assert.match(last.text, /stop here/);
  store.close();
});
