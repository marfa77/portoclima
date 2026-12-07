#!/usr/bin/env node
// Registers the Worker as the bot's webhook and sets the bot's commands and descriptions.
// Usage:
//   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... WORKER_URL=https://portoclima-bot.<you>.workers.dev \
//     node scripts/set-webhook.mjs
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, WORKER_URL: workerUrl } = process.env;
if (!token || !secret || !workerUrl) {
  console.error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and WORKER_URL");
  process.exit(1);
}

async function call(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`${method}: ${json.description}`);
  return json.result;
}

const me = await call("getMe", {});
console.log(`Bot: @${me.username}`);

await call("setWebhook", {
  url: new URL("/telegram", workerUrl).href,
  secret_token: secret,
  allowed_updates: ["message"],
  drop_pending_updates: true,
});
console.log("Webhook set →", new URL("/telegram", workerUrl).href);

const texts = {
  default: {
    commands: [
      { command: "start", description: "Start / Começar" },
      { command: "new", description: "New request / Novo pedido" },
    ],
    short: "Porto Clima — handyman & AC in Porto. Describe the job, send a photo, get a quote.",
    long: "Porto Clima: handyman services in Porto and up to 100 km — repairs, furniture assembly, wall mounting, light plumbing and electrical, painting — plus turnkey portable AC. Write in any language: describe the job, send photos, and the team gets back with a quote.",
  },
  pt: {
    commands: [
      { command: "start", description: "Começar" },
      { command: "new", description: "Novo pedido" },
    ],
    short: "Porto Clima — faz-tudo e ar condicionado no Porto. Descreva o trabalho, envie foto, receba orçamento.",
    long: "Porto Clima: faz-tudo no Porto e até 100 km — reparações, montagem de móveis, fixação na parede, canalização e eletricidade ligeiras, pintura — e ar condicionado móvel chave-na-mão. Descreva o trabalho, envie fotos e a equipa responde com orçamento.",
  },
  ru: {
    commands: [
      { command: "start", description: "Начать" },
      { command: "new", description: "Новая заявка" },
    ],
    short: "Porto Clima — мастер на час и кондиционеры в Порту. Опишите задачу, пришлите фото — пришлём цену.",
    long: "Porto Clima: мастер на час в Порту и до 100 км — мелкий ремонт, сборка мебели, навес на стены, сантехника и электрика по мелочи, покраска — и мобильные кондиционеры под ключ. Пишите на любом языке: опишите задачу, пришлите фото, команда ответит с ценой.",
  },
};

for (const [lang, t] of Object.entries(texts)) {
  const language_code = lang === "default" ? undefined : lang;
  await call("setMyCommands", { commands: t.commands, language_code });
  await call("setMyShortDescription", { short_description: t.short, language_code });
  await call("setMyDescription", { description: t.long, language_code });
}
console.log("Commands and descriptions set (default, pt, ru).");
console.log(`Site link: https://t.me/${me.username}?start=site_pt`);
