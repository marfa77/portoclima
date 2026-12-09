/** Sets the bot's commands and descriptions (default, pt, ru). Run once: npm run setup */
import { loadConfig } from "../src/config.ts";
import { Telegram } from "../src/telegram.ts";

const tg = new Telegram(loadConfig().telegramToken);

type Texts = { name: string; commands: { command: string; description: string }[]; short: string; long: string };

const texts: Record<string, Texts> = {
  default: {
    name: "Porto Clima · Handyman, AC, moves",
    commands: [
      { command: "start", description: "Start / Começar" },
      { command: "new", description: "New request / Novo pedido" },
    ],
    short: "Porto Clima — handyman & AC in Porto, moves and deliveries across Portugal. Describe the job, send a photo, get a quote.",
    long: "Porto Clima: handyman in Porto and up to 100 km — repairs, assembly, mounting, light plumbing and electrical, painting — turnkey portable AC — moves and freight anywhere in Portugal — store, OLX/Vinted and door-to-door deliveries. Write in any language: describe what you need, send photos, and the team quotes within one business day.",
  },
  pt: {
    name: "Porto Clima · Faz-tudo, AC, mudanças",
    commands: [
      { command: "start", description: "Começar" },
      { command: "new", description: "Novo pedido" },
    ],
    short: "Porto Clima — faz-tudo e AC no Porto, mudanças e entregas em Portugal. Descreva o trabalho, envie foto, receba orçamento.",
    long: "Porto Clima: faz-tudo no Porto e até 100 km — reparações, montagem, fixação, canalização e eletricidade ligeiras, pintura — AC móvel chave-na-mão — mudanças e cargas em todo o país — entregas de loja, OLX/Vinted e porta a porta. Descreva o que precisa, envie fotos e a equipa responde com orçamento em até 1 dia útil.",
  },
  ru: {
    name: "Porto Clima · Мастер, переезды",
    commands: [
      { command: "start", description: "Начать" },
      { command: "new", description: "Новая заявка" },
    ],
    short: "Porto Clima — мастер и кондиционеры в Порту, переезды и доставки по Португалии. Опишите задачу, пришлите фото — команда ответит.",
    long: "Porto Clima: мастер на час в Порту и до 100 км — ремонт, сборка, навес, сантехника и электрика, покраска — мобильные кондиционеры под ключ — переезды и грузы по всей Португалии — доставка из магазинов, OLX/Vinted и от двери до двери. Пишите на любом языке: опишите задачу, пришлите фото, команда ответит с ценой в течение рабочего дня.",
  },
};

const me = await tg.call<{ username: string }>("getMe", {});
for (const [lang, t] of Object.entries(texts)) {
  const language_code = lang === "default" ? undefined : lang;
  // Display name shows what we do; the brand stays Porto Clima
  await tg.call("setMyName", { name: t.name, language_code });
  await tg.call("setMyCommands", { commands: t.commands, language_code });
  await tg.call("setMyShortDescription", { short_description: t.short, language_code });
  await tg.call("setMyDescription", { description: t.long, language_code });
}
console.log(`@${me.username}: name, commands and descriptions set (default, pt, ru)`);
console.log(`Site link: https://t.me/${me.username}?start=site_pt`);
