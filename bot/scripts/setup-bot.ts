/** Sets the bot's commands and descriptions (default, pt, ru). Run once: npm run setup */
import { loadConfig } from "../src/config.ts";
import { Telegram } from "../src/telegram.ts";

const tg = new Telegram(loadConfig().telegramToken);

type Texts = { name: string; commands: { command: string; description: string }[]; short: string; long: string };

const texts: Record<string, Texts> = {
  default: {
    name: "Porto Clima · Handyman & AC",
    commands: [
      { command: "start", description: "Start / Começar" },
      { command: "new", description: "New request / Novo pedido" },
    ],
    short: "Porto Clima — handyman & AC in Porto. Describe the job, send a photo, get a quote.",
    long: "Porto Clima: handyman services in Porto and up to 100 km — repairs, furniture assembly, wall mounting, light plumbing and electrical, painting, furniture transport, small moves and deliveries — plus turnkey portable AC. Write in any language: describe the job, send photos, and the team gets back with a quote.",
  },
  pt: {
    name: "Porto Clima · Faz-tudo e AC",
    commands: [
      { command: "start", description: "Começar" },
      { command: "new", description: "Novo pedido" },
    ],
    short: "Porto Clima — faz-tudo e ar condicionado no Porto. Descreva o trabalho, envie foto, receba orçamento.",
    long: "Porto Clima: faz-tudo no Porto e até 100 km — reparações, montagem de móveis, fixação na parede, canalização e eletricidade ligeiras, pintura, transporte de móveis, pequenas mudanças e entregas — e ar condicionado móvel chave-na-mão. Descreva o trabalho, envie fotos e a equipa responde com orçamento.",
  },
  ru: {
    name: "Porto Clima · Мастер на час",
    commands: [
      { command: "start", description: "Начать" },
      { command: "new", description: "Новая заявка" },
    ],
    short: "Porto Clima — мастер на час и кондиционеры в Порту. Опишите задачу, пришлите фото — пришлём цену.",
    long: "Porto Clima: мастер на час в Порту и до 100 км — мелкий ремонт, сборка мебели, навес на стены, сантехника и электрика по мелочи, покраска, перевозка мебели, небольшие переезды и доставка — и мобильные кондиционеры под ключ. Пишите на любом языке: опишите задачу, пришлите фото, команда ответит с ценой.",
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
