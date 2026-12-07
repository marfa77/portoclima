import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyLead, formatLeadCard, leadToCsvRow, normalizePhone, isContactable } from "../src/leads.ts";
import { splitForTelegram } from "../src/telegram.ts";
import { fixedText, parseLanguageChoice } from "../src/i18n.ts";

test("normalizePhone handles PT and international formats", () => {
  assert.equal(normalizePhone("912 345 678"), "+351912345678");
  assert.equal(normalizePhone("+351 912-345-678"), "+351912345678");
  assert.equal(normalizePhone("00351912345678"), "+351912345678");
  assert.equal(normalizePhone("+7 (999) 123-45-67"), "+79991234567");
  assert.equal(normalizePhone("12345"), "");
  assert.equal(normalizePhone("call me"), "");
});

test("lead card escapes HTML and includes key fields", () => {
  const lead = emptyLead({ channel: "telegram", source: "site_pt" });
  Object.assign(lead, {
    name: "Ana <b>",
    phone: "+351912345678",
    category: "plumbing",
    description: "Torneira a pingar & sifão",
    location: "Porto, Bonfim",
    telegram: { userId: 42, username: "ana", chatId: 42 },
    photos: ["a", "b"],
  });
  const card = formatLeadCard(lead, "ru");
  assert.match(card, /Новая заявка/);
  assert.match(card, /Сантехника/);
  assert.match(card, /Ana &lt;b&gt;/);
  assert.match(card, /&amp; sifão/);
  assert.match(card, /tg:\/\/user\?id=42/);
  assert.match(card, /Фото:<\/b> 2/);
  assert.ok(isContactable(lead));
});

test("csv row quotes and flattens newlines", () => {
  const lead = emptyLead({ channel: "telegram", source: "x" });
  lead.description = 'line1\nsaid "hi"';
  const row = leadToCsvRow(lead);
  assert.match(row, /"line1 said ""hi"""/);
  assert.equal(row.split('","').length, 17);
});

test("splitForTelegram keeps chunks under the limit", () => {
  const text = "palavra ".repeat(1500);
  const parts = splitForTelegram(text, 4000);
  assert.ok(parts.length >= 3);
  assert.ok(parts.every((p) => p.length <= 4000));
  assert.equal(parts.join(" ").replace(/\s+/g, " ").trim(), text.trim());
});

test("parseLanguageChoice accepts buttons and aliases only", () => {
  assert.equal(parseLanguageChoice("Português"), "pt");
  assert.equal(parseLanguageChoice("english"), "en");
  assert.equal(parseLanguageChoice("Русский"), "ru");
  assert.equal(parseLanguageChoice("preciso de montar um roupeiro"), null);
});

test("fixedText falls back to English", () => {
  assert.match(fixedText("sharePhone", "pt-BR"), /número/);
  assert.match(fixedText("sharePhone", "ru"), /номер/);
  assert.match(fixedText("sharePhone", "zh"), /phone/);
});
