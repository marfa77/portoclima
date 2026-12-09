/** Shown before the agent speaks. Buttons are the language names themselves. */
export const LANGUAGE_OPTIONS = [
  { code: "pt", label: "Português" },
  { code: "en", label: "English" },
  { code: "ru", label: "Русский" },
  { code: "uk", label: "Українська" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
] as const;

export type ChosenLanguage = (typeof LANGUAGE_OPTIONS)[number]["code"];

const LANGUAGE_ALIASES: Record<string, ChosenLanguage> = {
  pt: "pt",
  português: "pt",
  portuguese: "pt",
  португальский: "pt",
  en: "en",
  english: "en",
  inglês: "en",
  английский: "en",
  ru: "ru",
  русский: "ru",
  russian: "ru",
  uk: "uk",
  українська: "uk",
  украинский: "uk",
  ukrainian: "uk",
  es: "es",
  español: "es",
  spanish: "es",
  испанский: "es",
  fr: "fr",
  français: "fr",
  french: "fr",
  французский: "fr",
};

/** The whole message is a language choice, not a job description. */
export function parseLanguageChoice(text?: string): ChosenLanguage | null {
  const key = (text ?? "").trim().toLowerCase().replace(/[.!?]+$/g, "");
  if (!key) return null;
  if (LANGUAGE_ALIASES[key]) return LANGUAGE_ALIASES[key];
  const button = LANGUAGE_OPTIONS.find((lang) => lang.label.toLowerCase() === key);
  return button?.code ?? null;
}

export function languageKeyboard(): Record<string, unknown> {
  const row = (codes: ChosenLanguage[]) =>
    codes.map((code) => ({ text: LANGUAGE_OPTIONS.find((lang) => lang.code === code)!.label }));
  return {
    keyboard: [row(["pt", "en"]), row(["ru", "uk"]), row(["es", "fr"])],
    resize_keyboard: true,
    one_time_keyboard: true,
  };
}

/** Asked before any intake, so it has to be readable before a language is chosen. */
export const LANGUAGE_ASK =
  "Em que língua quer falar?\nWhich language should we use?\nНа каком языке вам удобно?";

/** The few messages the bot sends without the model (errors, button labels). */
type Key = "error" | "refusal" | "sharePhone" | "handoff" | "handoffAgain";

const TEXT: Record<string, Record<Key, string>> = {
  pt: {
    error: "Desculpe, tivemos um problema técnico. Tente de novo dentro de um minuto ou escreva para contacto@climaporto.pt.",
    refusal: "Desculpe, não consigo ajudar com isso aqui. Para faz-tudo, ar condicionado, mudanças ou entregas, descreva o que precisa e a equipa responde.",
    sharePhone: "📱 Enviar o meu número",
    handoff:
      "Paro por aqui, para não alongar a conversa. A equipa vê o que já enviou e responde com o orçamento. Se ainda não deu o telefone, envie só o número.",
    handoffAgain:
      "A equipa trata disto a partir daqui. Eu não continuo o chat. Se quiser acrescentar uma foto ou o telefone, envie só isso.",
  },
  en: {
    error: "Sorry, we hit a technical problem. Please try again in a minute or email contacto@climaporto.pt.",
    refusal: "Sorry, I can't help with that here. For handyman work, AC, moves or deliveries, describe what you need and the team will get back to you.",
    sharePhone: "📱 Share my phone number",
    handoff:
      "I'll stop here so this doesn't become a long chat. The team will look at what you sent and reply with a quote. If you haven't shared a phone number, send just the number.",
    handoffAgain:
      "The team takes it from here. I won't keep this chat going. If you want to add a photo or a phone number, send only that.",
  },
  ru: {
    error: "Извините, техническая ошибка. Попробуйте ещё раз через минуту или напишите на contacto@climaporto.pt.",
    refusal: "Извините, с этим я здесь помочь не могу. Если нужен мастер, кондиционер, переезд или доставка — опишите задачу, и команда ответит.",
    sharePhone: "📱 Отправить мой номер",
    handoff:
      "На этом остановлюсь, чтобы не затягивать переписку. Мастер посмотрит, что вы уже прислали, и ответит с ценой. Если телефона ещё нет — пришлите только номер.",
    handoffAgain:
      "Дальше поможет мастер, я переписку не продолжаю. Если нужно добавить фото или телефон — пришлите только это.",
  },
  uk: {
    error: "Вибачте, технічна помилка. Спробуйте ще раз за хвилину або напишіть на contacto@climaporto.pt.",
    refusal: "Вибачте, з цим я тут не допоможу. Якщо потрібен майстер, кондиціонер, переїзд чи доставка — опишіть завдання, і команда відповість.",
    sharePhone: "📱 Надіслати мій номер",
    handoff:
      "На цьому зупинюся, щоб не затягувати переписку. Майстер подивиться, що ви вже надіслали, і відповість із ціною. Якщо телефону ще немає — надішліть лише номер.",
    handoffAgain:
      "Далі допоможе майстер, я переписку не продовжую. Якщо треба додати фото чи телефон — надішліть лише це.",
  },
  es: {
    error: "Lo sentimos, hubo un problema técnico. Inténtelo de nuevo en un minuto o escriba a contacto@climaporto.pt.",
    refusal: "Lo siento, no puedo ayudar con eso aquí. Para manitas, aire acondicionado, mudanzas o entregas, describa lo que necesita y el equipo le responderá.",
    sharePhone: "📱 Enviar mi número",
    handoff:
      "Paro aquí para no alargar la conversación. El equipo verá lo que ya envió y responderá con el presupuesto. Si aún no dio el teléfono, envíe solo el número.",
    handoffAgain:
      "El equipo lo sigue desde aquí. Yo no continúo el chat. Si quiere añadir una foto o el teléfono, envíe solo eso.",
  },
  fr: {
    error: "Désolé, un problème technique est survenu. Réessayez dans une minute ou écrivez à contacto@climaporto.pt.",
    refusal: "Désolé, je ne peux pas aider avec cela ici. Pour bricolage, climatisation, déménagements ou livraisons, décrivez ce dont vous avez besoin et l'équipe vous répondra.",
    sharePhone: "📱 Envoyer mon numéro",
    handoff:
      "Je m'arrête ici pour ne pas allonger la conversation. L'équipe regarde ce que vous avez déjà envoyé et répond avec un devis. Si vous n'avez pas donné de téléphone, envoyez seulement le numéro.",
    handoffAgain:
      "L'équipe s'en occupe à partir d'ici. Je ne continue pas le chat. Pour ajouter une photo ou un téléphone, envoyez seulement ça.",
  },
};

export function fixedText(key: Key, languageCode?: string): string {
  const lang = (languageCode ?? "").slice(0, 2).toLowerCase();
  return (TEXT[lang] ?? TEXT[lang === "br" ? "pt" : "en"])[key];
}
