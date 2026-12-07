import type { Env } from "./env.ts";
import { Telegram } from "./telegram.ts";

export const SERVICE_CATEGORIES = [
  "small_repairs",
  "furniture_assembly",
  "wall_mounting",
  "plumbing",
  "electrical",
  "painting_drywall",
  "rental_turnover",
  "ac_portable",
  "ac_other",
  "other",
] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export type LeadStatus = "new" | "updated" | "closed";

export interface Lead {
  id: string;
  createdAt: string;
  updatedAt: string;
  channel: "telegram" | "website";
  /** Where the customer came from: /start payload, utm_source, page */
  source: string;
  status: LeadStatus;
  name: string;
  phone: string;
  email: string;
  category: ServiceCategory | "";
  description: string;
  location: string;
  preferredTime: string;
  urgency: "urgent" | "normal" | "flexible" | "";
  /** Customer's language (ISO code or name) */
  language: string;
  /** One-line summary for the team, in TEAM_LANGUAGE */
  teamSummary: string;
  telegram?: { userId: number; username?: string; chatId: number };
  /** Telegram file_ids of photos the customer sent */
  photos: string[];
  utm?: Record<string, string>;
  /** message_id of the card in the team chat (for threading updates) */
  teamMessageId?: number;
}

export function newLeadId(now = new Date()): string {
  const d = now.toISOString().slice(2, 10).replace(/-/g, "");
  const rand = crypto.getRandomValues(new Uint8Array(3));
  return `L${d}-${Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function emptyLead(partial: Partial<Lead> & Pick<Lead, "channel" | "source">): Lead {
  const now = new Date().toISOString();
  return {
    id: newLeadId(),
    createdAt: now,
    updatedAt: now,
    status: "new",
    name: "",
    phone: "",
    email: "",
    category: "",
    description: "",
    location: "",
    preferredTime: "",
    urgency: "",
    language: "",
    teamSummary: "",
    photos: [],
    ...partial,
  };
}

/** Accepts Portuguese and international numbers; returns "" when it does not look like a phone. */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[^\d]/g, "");
  if (digits.length < 9 || digits.length > 15) return "";
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.length === 9 && /^[29]/.test(digits)) return `+351${digits}`;
  return `+${digits}`;
}

/** A lead is worth sending to the team once we can call back and know roughly what is needed. */
export function isContactable(lead: Lead): boolean {
  return Boolean((lead.phone || lead.email || lead.telegram?.username) && lead.description);
}

const CATEGORY_LABELS: Record<string, Record<ServiceCategory, string>> = {
  ru: {
    small_repairs: "Мелкий ремонт",
    furniture_assembly: "Сборка мебели",
    wall_mounting: "Навес / крепёж на стену",
    plumbing: "Сантехника",
    electrical: "Электрика",
    painting_drywall: "Покраска / гипсокартон",
    rental_turnover: "Подготовка аренды / AL",
    ac_portable: "Кондиционер (мобильный)",
    ac_other: "Кондиционер (другое)",
    other: "Другое",
  },
  pt: {
    small_repairs: "Pequenas reparações",
    furniture_assembly: "Montagem de móveis",
    wall_mounting: "Fixação na parede",
    plumbing: "Canalização",
    electrical: "Eletricidade",
    painting_drywall: "Pintura / pladur",
    rental_turnover: "Arrendamento / AL",
    ac_portable: "AC móvel",
    ac_other: "AC (outro)",
    other: "Outro",
  },
  en: {
    small_repairs: "Small repairs",
    furniture_assembly: "Furniture assembly",
    wall_mounting: "Wall mounting",
    plumbing: "Plumbing",
    electrical: "Electrical",
    painting_drywall: "Painting / drywall",
    rental_turnover: "Rental turnover",
    ac_portable: "Portable AC",
    ac_other: "AC (other)",
    other: "Other",
  },
};

const CARD_LABELS: Record<string, Record<string, string>> = {
  ru: {
    new: "🆕 Новая заявка",
    updated: "✏️ Заявка обновлена",
    closed: "✅ Диалог закрыт",
    name: "Имя",
    phone: "Телефон",
    email: "Email",
    where: "Где",
    when: "Когда",
    urgency: "Срочность",
    lang: "Язык клиента",
    source: "Источник",
    task: "Задача",
    photos: "Фото",
    write: "Написать в Telegram",
  },
  pt: {
    new: "🆕 Novo pedido",
    updated: "✏️ Pedido atualizado",
    closed: "✅ Conversa fechada",
    name: "Nome",
    phone: "Telefone",
    email: "Email",
    where: "Onde",
    when: "Quando",
    urgency: "Urgência",
    lang: "Idioma",
    source: "Origem",
    task: "Trabalho",
    photos: "Fotos",
    write: "Escrever no Telegram",
  },
  en: {
    new: "🆕 New lead",
    updated: "✏️ Lead updated",
    closed: "✅ Conversation closed",
    name: "Name",
    phone: "Phone",
    email: "Email",
    where: "Where",
    when: "When",
    urgency: "Urgency",
    lang: "Customer language",
    source: "Source",
    task: "Job",
    photos: "Photos",
    write: "Message on Telegram",
  },
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** HTML card for the team chat (parse_mode: HTML). */
export function formatLeadCard(lead: Lead, teamLanguage = "ru", event: LeadStatus = lead.status): string {
  const lang = CARD_LABELS[teamLanguage] ? teamLanguage : "en";
  const L = CARD_LABELS[lang];
  const cat = lead.category ? CATEGORY_LABELS[lang][lead.category] : "";
  const lines = [`<b>${L[event]}</b> · ${esc(lead.id)}${cat ? ` · <b>${esc(cat)}</b>` : ""}`];
  if (lead.teamSummary) lines.push(`<i>${esc(lead.teamSummary)}</i>`);
  lines.push("");
  const row = (label: string, value?: string) => value && lines.push(`<b>${label}:</b> ${esc(value)}`);
  row(L.name, lead.name);
  row(L.phone, lead.phone);
  row(L.email, lead.email);
  if (lead.telegram?.username) lines.push(`<b>Telegram:</b> @${esc(lead.telegram.username)}`);
  row(L.where, lead.location);
  row(L.when, lead.preferredTime);
  row(L.urgency, lead.urgency);
  row(L.lang, lead.language);
  row(L.source, `${lead.channel}${lead.source ? ` / ${lead.source}` : ""}`);
  if (lead.photos.length) row(L.photos, String(lead.photos.length));
  if (lead.description) lines.push("", `<b>${L.task}:</b>`, esc(lead.description));
  if (lead.telegram) {
    lines.push("", `<a href="tg://user?id=${lead.telegram.userId}">${L.write}</a>`);
  }
  // Telegram caps messages at 4096 characters
  const text = lines.join("\n");
  return text.length > 4000 ? `${text.slice(0, 3990)}…` : text;
}

export function leadToCsvRow(lead: Lead): string {
  const cols = [
    lead.id,
    lead.createdAt,
    lead.status,
    lead.channel,
    lead.source,
    lead.category,
    lead.name,
    lead.phone,
    lead.email,
    lead.telegram?.username ?? "",
    lead.location,
    lead.preferredTime,
    lead.urgency,
    lead.language,
    String(lead.photos.length),
    lead.description,
    lead.teamSummary,
  ];
  return cols.map((c) => `"${String(c).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`).join(",");
}

export const CSV_HEADER =
  "id,created_at,status,channel,source,category,name,phone,email,telegram,location,preferred_time,urgency,language,photos,description,team_summary";

/** Persist, notify the team (first card, then updates threaded under it) and fan out to the webhook. */
export async function storeLead(
  env: Env,
  lead: Lead,
  event: LeadStatus,
  opts: { notify?: boolean } = {},
): Promise<Lead> {
  lead.updatedAt = new Date().toISOString();
  const tg = new Telegram(env.TELEGRAM_BOT_TOKEN);

  if (env.TEAM_CHAT_ID && opts.notify !== false) {
    try {
      const card = formatLeadCard(lead, env.TEAM_LANGUAGE ?? "ru", event);
      const reply = lead.teamMessageId
        ? { reply_parameters: { message_id: lead.teamMessageId, allow_sending_without_reply: true } }
        : {};
      const sent = await tg.sendMessage(env.TEAM_CHAT_ID, card, { parse_mode: "HTML", ...reply });
      if (!lead.teamMessageId) lead.teamMessageId = sent.message_id;
    } catch (err) {
      console.error("team notify failed", err);
    }
  }

  await env.LEADS.put(`lead:${lead.createdAt}:${lead.id}`, JSON.stringify(lead), {
    metadata: { status: lead.status, category: lead.category, channel: lead.channel },
  });

  if (env.LEADS_WEBHOOK_URL) {
    try {
      await fetch(env.LEADS_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event, lead }),
      });
    } catch (err) {
      console.error("leads webhook failed", err);
    }
  }
  return lead;
}

export async function listLeads(env: Env, limit = 1000): Promise<Lead[]> {
  const out: Lead[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.LEADS.list({ prefix: "lead:", cursor });
    for (const key of page.keys) {
      const value = await env.LEADS.get<Lead>(key.name, "json");
      if (value) out.push(value);
      if (out.length >= limit) return out;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out.reverse();
}
