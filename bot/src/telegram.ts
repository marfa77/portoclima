/** Minimal Telegram Bot API client — only what the intake bot needs. */

export interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TgPhotoSize {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  file_size?: number;
}

export interface TgMessage {
  message_id: number;
  date: number;
  chat: { id: number; type: string; title?: string };
  from?: TgUser;
  text?: string;
  caption?: string;
  media_group_id?: string;
  photo?: TgPhotoSize[];
  document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
  contact?: { phone_number: string; first_name?: string; user_id?: number };
  location?: { latitude: number; longitude: number };
  voice?: { file_id: string; duration: number };
  video?: { file_id: string };
  video_note?: { file_id: string };
  sticker?: { emoji?: string };
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  edited_message?: TgMessage;
}

export class Telegram {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  async call<T = unknown>(method: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const json = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!json.ok) throw new Error(`Telegram ${method} failed: ${json.description ?? res.status}`);
    return json.result as T;
  }

  sendMessage(chatId: number | string, text: string, extra: Record<string, unknown> = {}) {
    return this.call<TgMessage>("sendMessage", {
      chat_id: chatId,
      text,
      link_preview_options: { is_disabled: true },
      ...extra,
    });
  }

  sendChatAction(chatId: number | string, action = "typing") {
    return this.call("sendChatAction", { chat_id: chatId, action }).catch(() => undefined);
  }

  /** Up to 10 photos per album; the caption goes on the first one. */
  async sendPhotos(chatId: number | string, fileIds: string[], caption?: string, replyTo?: number) {
    for (let i = 0; i < fileIds.length; i += 10) {
      const chunk = fileIds.slice(i, i + 10);
      const reply = replyTo ? { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } } : {};
      if (chunk.length === 1) {
        await this.call("sendPhoto", { chat_id: chatId, photo: chunk[0], caption: i === 0 ? caption : undefined, ...reply });
      } else {
        await this.call("sendMediaGroup", {
          chat_id: chatId,
          media: chunk.map((id, j) => ({ type: "photo", media: id, caption: i === 0 && j === 0 ? caption : undefined })),
          ...reply,
        });
      }
    }
  }

  /** Download a file the user sent (photos are ≤ 1280 px, well under the 20 MB Bot API limit). */
  async downloadFile(fileId: string): Promise<{ bytes: ArrayBuffer; path: string }> {
    const file = await this.call<{ file_path?: string }>("getFile", { file_id: fileId });
    if (!file.file_path) throw new Error("Telegram getFile returned no file_path");
    const res = await fetch(`https://api.telegram.org/file/bot${this.token}/${file.file_path}`);
    if (!res.ok) throw new Error(`Telegram file download failed: ${res.status}`);
    return { bytes: await res.arrayBuffer(), path: file.file_path };
  }
}

export function largestPhoto(sizes: TgPhotoSize[]): TgPhotoSize {
  return sizes.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
}

export function displayName(user?: TgUser): string {
  if (!user) return "";
  return [user.first_name, user.last_name].filter(Boolean).join(" ");
}

export function splitForTelegram(text: string, limit = 4000): string[] {
  if (text.length <= limit) return [text];
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n", limit);
    if (cut < limit / 2) cut = rest.lastIndexOf(" ", limit);
    if (cut < limit / 2) cut = limit;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}
