import Anthropic, { toFile } from "@anthropic-ai/sdk";
import type { Config } from "./config.ts";
import type { Store } from "./db.ts";
import { runAgent, type Msg, type ToolCall, type ToolOutcome } from "./agent.ts";
import {
  emptyLead,
  normalizePhone,
  storeLead,
  SERVICE_CATEGORIES,
  type Lead,
  type LeadContext,
  type ServiceCategory,
} from "./leads.ts";
import { Telegram, displayName, largestPhoto, splitForTelegram, type TgMessage } from "./telegram.ts";
import { fixedText, LANGUAGE_ASK, languageKeyboard, parseLanguageChoice, type ChosenLanguage } from "./i18n.ts";

/** Wait this long after the last message before answering, so albums and bursts become one turn. */
const DEBOUNCE_MS = 2500;
/** Customer-visible replies. After this the bot stops and hands the chat to the team. */
const MAX_AGENT_TURNS = 8;
/** After this much silence a new message starts a fresh conversation (the old lead stays stored). */
const CONVERSATION_TTL_MS = 14 * 24 * 3600 * 1000;
/** Simple compaction thresholds for the stored history. */
const MAX_HISTORY_MESSAGES = 80;
const MAX_HISTORY_BYTES = 900_000;
/** Uploaded photos expire from the Files API after the conversation can no longer use them. */
const FILE_TTL_SECONDS = 30 * 24 * 3600;

interface Profile {
  userId: number;
  chatId: number;
  username?: string;
  name: string;
  languageCode?: string;
  source: string;
}

interface Conversation {
  startedAt: number;
  lastActivity: number;
  history: Msg[];
  photos: string[];
  /** How many of `photos` were already posted to the team chat */
  photosSentToTeam: number;
  lead: Lead | null;
  /** Set only after the customer picks a language. Empty until then. */
  chosenLanguage: ChosenLanguage | "";
  /** What they sent before picking a language — handed to the agent afterwards. */
  pendingBeforeLanguage: TgMessage[];
  /** How many times the agent has replied in this conversation. */
  agentTurns: number;
  closed: boolean;
  /** A reply keyboard (phone button) is currently shown to the customer */
  keyboardShown: boolean;
}

function freshConversation(): Conversation {
  const now = Date.now();
  return {
    startedAt: now,
    lastActivity: now,
    history: [],
    photos: [],
    photosSentToTeam: 0,
    lead: null,
    chosenLanguage: "",
    pendingBeforeLanguage: [],
    agentTurns: 0,
    closed: false,
    keyboardShown: false,
  };
}

function isLeadDetail(message: TgMessage): boolean {
  if (message.contact || message.photo?.length || message.location) return true;
  if (message.document?.mime_type?.startsWith("image/")) return true;
  return Boolean(normalizePhone(message.text ?? ""));
}

function isBareStart(message: TgMessage): boolean {
  return /^\/(start|new)(?:@\w+)?(?:\s+\S+)?$/.test((message.text ?? "").trim());
}

function lisbonTime(date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Lisbon",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

interface ChatState {
  profile?: Profile;
  conv?: Conversation;
}

/**
 * Serialises work per chat: messages are queued in SQLite, answered after a short pause
 * (albums and bursts become one turn), and never two turns of the same chat at once.
 */
export class ChatManager {
  private tg: Telegram;
  private client: Anthropic;
  private timers = new Map<number, NodeJS.Timeout>();
  private running = new Map<number, Promise<void>>();
  private ctx: LeadContext;
  private config: Config;
  private store: Store;

  constructor(config: Config, store: Store, tg: Telegram, client?: Anthropic) {
    this.config = config;
    this.store = store;
    this.tg = tg;
    this.client =
      client ??
      new Anthropic({
        apiKey: config.anthropicApiKey || undefined,
        baseURL: config.anthropicBaseUrl || undefined,
      });
    this.ctx = { config, store, tg };
  }

  /** Queue a private-chat message. Returns immediately. */
  enqueue(message: TgMessage, updateId: number): void {
    if (!this.store.addPending(updateId, message)) return; // redelivery
    this.schedule(message.chat.id);
  }

  /** After a restart: answer whatever was queued but not yet handled. */
  resumePending(): void {
    for (const chatId of this.store.pendingChatIds()) this.schedule(chatId);
  }

  /** Resolves when every running turn has finished (for graceful shutdown). */
  async drain(): Promise<void> {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    await Promise.allSettled([...this.running.values()]);
  }

  private schedule(chatId: number): void {
    clearTimeout(this.timers.get(chatId));
    this.timers.set(
      chatId,
      setTimeout(() => {
        this.timers.delete(chatId);
        const previous = this.running.get(chatId) ?? Promise.resolve();
        const next = previous.then(() => this.process(chatId));
        this.running.set(chatId, next);
        void next.finally(() => {
          if (this.running.get(chatId) === next) this.running.delete(chatId);
        });
      }, DEBOUNCE_MS),
    );
  }

  private async process(chatId: number): Promise<void> {
    const pending = this.store.takePending(chatId);
    if (!pending.length) return;
    try {
      await this.handleTurn(pending);
    } catch (err) {
      console.error("turn failed", chatId, err);
      const first = pending[0];
      await this.tg.sendMessage(chatId, fixedText("error", first.from?.language_code)).catch(() => undefined);
    }
  }

  private loadState(chatId: number): ChatState {
    return this.store.getChat<ChatState>(chatId) ?? {};
  }

  private saveState(chatId: number, state: ChatState): void {
    this.store.putChat(chatId, state);
  }

  private async handleTurn(messages: TgMessage[]): Promise<void> {
    const first = messages[0];
    const chatId = first.chat.id;
    const from = first.from;

    const state = this.loadState(chatId);
    let profile = state.profile;
    let conv = state.conv ?? freshConversation();
    const save = () => this.saveState(chatId, { profile, conv });

    // Commands: /start [payload] and /new
    let startPayload: string | null = null;
    for (const m of messages) {
      const text = m.text?.trim() ?? "";
      const match = text.match(/^\/(start|new)(?:@\w+)?(?:\s+(\S+))?/);
      if (!match) continue;
      if (match[1] === "new") conv = freshConversation();
      startPayload = match[2] ?? startPayload ?? "";
    }

    if (Date.now() - conv.lastActivity > CONVERSATION_TTL_MS) conv = freshConversation();
    conv.chosenLanguage ??= "";
    conv.pendingBeforeLanguage ??= [];
    conv.agentTurns ??= 0;

    profile = {
      userId: from?.id ?? chatId,
      chatId,
      username: from?.username,
      name: displayName(from),
      languageCode: from?.language_code,
      source: startPayload || profile?.source || "direct",
    };

    if (!conv.chosenLanguage) {
      const choice = messages.map((m) => parseLanguageChoice(m.text)).find((code) => code != null) ?? null;
      const stash = messages.filter((m) => !parseLanguageChoice(m.text) && !isBareStart(m));
      conv.pendingBeforeLanguage.push(...stash);
      if (!choice) {
        await this.tg.sendMessage(chatId, LANGUAGE_ASK, { reply_markup: languageKeyboard() });
        conv.keyboardShown = true;
        conv.lastActivity = Date.now();
        save();
        return;
      }
      conv.chosenLanguage = choice;
      messages = conv.pendingBeforeLanguage;
      conv.pendingBeforeLanguage = [];
      if (!messages.length) {
        messages = [{ ...first, text: "/start" }];
        startPayload = startPayload ?? "";
      }
    }

    const lang = conv.chosenLanguage || profile.languageCode;
    if (conv.closed && !messages.some(isLeadDetail)) {
      await this.replyFixed(chatId, conv, "handoffAgain", lang);
      conv.lastActivity = Date.now();
      save();
      return;
    }
    if (conv.agentTurns >= MAX_AGENT_TURNS) {
      await this.replyFixed(chatId, conv, "handoff", lang);
      conv.closed = true;
      conv.lastActivity = Date.now();
      save();
      return;
    }

    void this.tg.sendChatAction(chatId);

    const updatingClosedRequest = conv.closed;
    if (conv.closed) conv.closed = false;

    const client = this.client;
    const content = await this.buildUserContent(
      client,
      messages,
      conv,
      profile,
      startPayload !== null,
      updatingClosedRequest,
    );

    // Simple compaction: when the history gets big, restart it from a summary of what we know.
    const historyBytes = JSON.stringify(conv.history).length;
    if (conv.history.length > MAX_HISTORY_MESSAGES || historyBytes > MAX_HISTORY_BYTES) {
      const summary = conv.lead
        ? `Saved request so far: ${JSON.stringify({ ...conv.lead, photos: conv.lead.photos.length })}`
        : "No request saved yet.";
      content.unshift({
        type: "text",
        text: `[context] Earlier messages of this conversation were archived. ${summary}`,
      });
      conv.history = [];
    }

    conv.history.push({ role: "user", content });
    conv.lastActivity = Date.now();
    save();

    let showPhoneButton = false;
    const onTool = async (call: ToolCall): Promise<ToolOutcome> => {
      switch (call.name) {
        case "save_lead":
          return this.saveLead(call.input, conv, profile!, save);
        case "show_phone_button":
          showPhoneButton = true;
          return { content: "ok — the button will be attached to your next message" };
        case "close_conversation":
          conv.closed = true;
          if (conv.lead) {
            conv.lead.status = "closed";
            await storeLead(this.ctx, conv.lead, "closed", { notify: false });
          }
          return { content: "ok — conversation closed" };
        default:
          return { content: `Unknown tool ${call.name}`, isError: true };
      }
    };

    conv.agentTurns += 1;
    const result = await runAgent({
      client,
      model: this.config.model,
      history: conv.history,
      onTool,
      allowFallbacks: !this.config.anthropicBaseUrl.includes("openrouter.ai"),
    });

    conv.history.push(...result.appended);
    conv.lastActivity = Date.now();

    const replies = result.replies.length
      ? result.replies
      : [fixedText(result.stopReason === "refusal" ? "refusal" : "error", conv.chosenLanguage || profile.languageCode)];

    for (let i = 0; i < replies.length; i++) {
      const isLast = i === replies.length - 1;
      let markup: Record<string, unknown> | undefined;
      if (isLast && showPhoneButton) {
        markup = {
          keyboard: [[{ text: fixedText("sharePhone", conv.chosenLanguage || profile.languageCode), request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        };
        conv.keyboardShown = true;
      } else if (isLast && conv.keyboardShown) {
        markup = { remove_keyboard: true };
        conv.keyboardShown = false;
      }
      const parts = splitForTelegram(replies[i]);
      for (const [j, part] of parts.entries()) {
        const last = j === parts.length - 1;
        await this.tg.sendMessage(chatId, part, last && markup ? { reply_markup: markup } : {});
      }
    }

    save();
  }

  private async buildUserContent(
    client: Anthropic,
    messages: TgMessage[],
    conv: Conversation,
    profile: Profile,
    isStart: boolean,
    updatingClosedRequest = false,
  ): Promise<Anthropic.Beta.BetaContentBlockParam[]> {
    const teamLanguage = this.config.teamLanguage;
    const contextBits = [
      `time in Lisbon: ${lisbonTime()}`,
      `team language for save_lead descriptions: ${teamLanguage}`,
    ];
    if (conv.history.length === 0) {
      contextBits.push(
        `customer Telegram name: ${profile.name || "unknown"}`,
        profile.username ? `username: @${profile.username}` : "no username",
        `Telegram app language: ${profile.languageCode ?? "unknown"}`,
        `came from: ${profile.source}`,
      );
    }
    if (conv.chosenLanguage) contextBits.push(`chosen language: ${conv.chosenLanguage}`);
    contextBits.push(
      `agent replies so far: ${conv.agentTurns}. At most two short tips in the whole chat, then the team takes over. From reply 5, finish: save what you can and close. Do not open a new topic.`,
    );
    if (updatingClosedRequest) {
      contextBits.push(
        "the intake is already closed. Only save a new phone, photo, place or time. Do not answer questions. Then call close_conversation.",
      );
    }
    if (conv.lead) contextBits.push(`saved request id: ${conv.lead.id}`);

    const blocks: Anthropic.Beta.BetaContentBlockParam[] = [
      { type: "text", text: `[context ${contextBits.join("; ")}]` },
    ];

    for (const m of messages) {
      const text = (m.text ?? "").trim();
      if (/^\/(start|new)\b/.test(text)) {
        blocks.push({
          type: "text",
          text: isStart && conv.history.length === 0
            ? "[the customer opened the bot — greet them briefly and ask how we can help]"
            : "[the customer pressed /start again]",
        });
        continue;
      }

      if (m.photo?.length || (m.document && m.document.mime_type?.startsWith("image/"))) {
        const fileId = m.photo?.length ? largestPhoto(m.photo).file_id : m.document!.file_id;
        conv.photos.push(fileId);
        try {
          const { bytes, path } = await this.tg.downloadFile(fileId);
          const mime = m.document?.mime_type ?? (path.endsWith(".png") ? "image/png" : "image/jpeg");
          if (this.config.anthropicBaseUrl.includes("openrouter.ai")) {
            // OpenRouter does not serve Anthropic Files API image ids.
            blocks.push({
              type: "image",
              source: {
                type: "base64",
                media_type: mime === "image/png" || mime === "image/gif" || mime === "image/webp" ? mime : "image/jpeg",
                data: Buffer.from(new Uint8Array(bytes)).toString("base64"),
              },
            });
          } else {
            const uploaded = await client.files.upload({
              file: await toFile(new Uint8Array(bytes), path.split("/").pop() || "photo.jpg", { type: mime }),
              expires_in_seconds: FILE_TTL_SECONDS,
            });
            // Referenced by file_id so the exact same bytes are replayed on every later request.
            blocks.push({ type: "image", source: { type: "file", file_id: uploaded.id } });
          }
        } catch (err) {
          console.error("photo upload failed", err);
          blocks.push({ type: "text", text: "[the customer sent a photo that could not be opened; it was kept for the team]" });
        }
        if (m.caption) blocks.push({ type: "text", text: m.caption });
        continue;
      }

      if (m.contact) {
        blocks.push({ type: "text", text: `[the customer shared a phone number: ${m.contact.phone_number}]` });
      } else if (m.location) {
        const { latitude, longitude } = m.location;
        blocks.push({
          type: "text",
          text: `[the customer shared a location: ${latitude.toFixed(5)}, ${longitude.toFixed(5)} — https://maps.google.com/?q=${latitude},${longitude}]`,
        });
      } else if (m.voice || m.video_note) {
        blocks.push({
          type: "text",
          text: "[the customer sent a voice/video message; you cannot listen to it — kindly ask them to type the main points]",
        });
      } else if (m.video) {
        blocks.push({ type: "text", text: "[the customer sent a video; you cannot watch it — ask for a photo or a short description instead]" });
      } else if (m.document) {
        blocks.push({ type: "text", text: `[the customer sent a file: ${m.document.file_name ?? "document"}]` });
      } else if (m.sticker) {
        blocks.push({ type: "text", text: `[sticker ${m.sticker.emoji ?? ""}]` });
      } else if (text) {
        blocks.push({ type: "text", text });
      }
    }
    return blocks;
  }

  private async replyFixed(
    chatId: number,
    conv: Conversation,
    key: "handoff" | "handoffAgain",
    lang?: string,
  ): Promise<void> {
    const extra = conv.keyboardShown ? { reply_markup: { remove_keyboard: true } } : {};
    conv.keyboardShown = false;
    await this.tg.sendMessage(chatId, fixedText(key, lang), extra);
  }

  private async saveLead(
    input: Record<string, unknown>,
    conv: Conversation,
    profile: Profile,
    save: () => void,
  ): Promise<ToolOutcome> {
    const str = (k: string) => (typeof input[k] === "string" ? (input[k] as string).trim() : "");

    const description = str("description");
    if (!description && !conv.lead?.description) {
      return { content: "Not saved: the job description is empty. Ask what needs to be done.", isError: true };
    }

    const rawPhone = str("phone");
    const phone = rawPhone ? normalizePhone(rawPhone) : "";
    if (rawPhone && !phone) {
      return {
        content: `Not saved: "${rawPhone}" does not look like a phone number. Ask the customer to check it.`,
        isError: true,
      };
    }

    const category = str("category");
    const urgency = str("urgency");
    const lead =
      conv.lead ??
      emptyLead({
        channel: "telegram",
        source: profile.source,
        telegram: { userId: profile.userId, username: profile.username, chatId: profile.chatId },
      });

    const set = <K extends keyof Lead>(key: K, value: Lead[K]) => {
      if (value) lead[key] = value;
    };
    set("description", description);
    set("location", str("location"));
    set("name", str("customer_name") || (lead.name ? "" : profile.name));
    set("phone", phone);
    set("preferredTime", str("preferred_time"));
    set("language", str("customer_language") || profile.languageCode || "");
    set("teamSummary", str("team_summary"));
    if ((SERVICE_CATEGORIES as readonly string[]).includes(category)) lead.category = category as ServiceCategory;
    if (urgency === "urgent" || urgency === "normal" || urgency === "flexible") lead.urgency = urgency;
    lead.photos = [...conv.photos];

    const event = lead.teamMessageId ? "updated" : "new";
    lead.status = event;
    await storeLead(this.ctx, lead, event);
    conv.lead = lead;

    // Post photos the team has not seen yet, threaded under the lead card.
    if (this.config.teamChatId && conv.photos.length > conv.photosSentToTeam) {
      try {
        await this.tg.sendPhotos(
          this.config.teamChatId,
          conv.photos.slice(conv.photosSentToTeam),
          lead.id,
          lead.teamMessageId,
        );
        conv.photosSentToTeam = conv.photos.length;
      } catch (err) {
        console.error("team photos failed", err);
      }
    }
    save();

    const missing = [!lead.phone && "phone", !lead.location && "location", !lead.name && "name"].filter(Boolean);
    return {
      content: `ok — request ${lead.id} saved${missing.length ? `; still missing: ${missing.join(", ")}` : ""}`,
    };
  }
}
