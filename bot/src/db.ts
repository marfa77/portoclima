import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Lead } from "./leads.ts";
import type { TgMessage } from "./telegram.ts";

/** Small SQLite store: one row per chat (conversation JSON), queued messages, leads. */
export class Store {
  private db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS chats (
        chat_id INTEGER PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pending (
        update_id INTEGER PRIMARY KEY,
        chat_id INTEGER NOT NULL,
        message TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  getChat<T>(chatId: number): T | null {
    const row = this.db.prepare("SELECT data FROM chats WHERE chat_id = ?").get(chatId) as { data: string } | undefined;
    return row ? (JSON.parse(row.data) as T) : null;
  }

  putChat(chatId: number, data: unknown): void {
    this.db
      .prepare(
        "INSERT INTO chats (chat_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
      )
      .run(chatId, JSON.stringify(data), new Date().toISOString());
  }

  /** Returns false when this update was already queued (Telegram redelivery). */
  addPending(updateId: number, message: TgMessage): boolean {
    const res = this.db
      .prepare("INSERT OR IGNORE INTO pending (update_id, chat_id, message) VALUES (?, ?, ?)")
      .run(updateId, message.chat.id, JSON.stringify(message));
    return Number(res.changes) > 0;
  }

  takePending(chatId: number): TgMessage[] {
    const rows = this.db
      .prepare("SELECT update_id, message FROM pending WHERE chat_id = ? ORDER BY update_id")
      .all(chatId) as { update_id: number; message: string }[];
    this.db.prepare("DELETE FROM pending WHERE chat_id = ?").run(chatId);
    return rows.map((r) => JSON.parse(r.message) as TgMessage);
  }

  pendingChatIds(): number[] {
    return (this.db.prepare("SELECT DISTINCT chat_id FROM pending").all() as { chat_id: number }[]).map((r) => r.chat_id);
  }

  putLead(lead: Lead): void {
    this.db
      .prepare("INSERT INTO leads (id, created_at, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data")
      .run(lead.id, lead.createdAt, JSON.stringify(lead));
  }

  listLeads(): Lead[] {
    return (this.db.prepare("SELECT data FROM leads ORDER BY created_at DESC").all() as { data: string }[]).map(
      (r) => JSON.parse(r.data) as Lead,
    );
  }

  getMeta(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setMeta(key: string, value: string): void {
    this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
  }

  close(): void {
    this.db.close();
  }
}
