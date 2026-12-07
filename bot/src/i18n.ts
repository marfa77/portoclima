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
type Key = "error" | "refusal" | "sharePhone";

const TEXT: Record<string, Record<Key, string>> = {
  pt: {
    error: "Desculpe, tivemos um problema técnico. Tente de novo dentro de um minuto ou escreva para contacto@climaporto.pt.",
    refusal: "Desculpe, não consigo ajudar com isso aqui. Para pedidos de reparação ou ar condicionado, descreva o trabalho e a equipa responde.",
    sharePhone: "📱 Enviar o meu número",
  },
  en: {
    error: "Sorry, we hit a technical problem. Please try again in a minute or email contacto@climaporto.pt.",
    refusal: "Sorry, I can't help with that here. For repairs or air conditioning, describe the job and the team will get back to you.",
    sharePhone: "📱 Share my phone number",
  },
  ru: {
    error: "Извините, техническая ошибка. Попробуйте ещё раз через минуту или напишите на contacto@climaporto.pt.",
    refusal: "Извините, с этим я здесь помочь не могу. Если нужен ремонт или кондиционер — опишите задачу, и команда ответит.",
    sharePhone: "📱 Отправить мой номер",
  },
  uk: {
    error: "Вибачте, технічна помилка. Спробуйте ще раз за хвилину або напишіть на contacto@climaporto.pt.",
    refusal: "Вибачте, з цим я тут не допоможу. Якщо потрібен ремонт чи кондиціонер — опишіть завдання, і команда відповість.",
    sharePhone: "📱 Надіслати мій номер",
  },
  es: {
    error: "Lo sentimos, hubo un problema técnico. Inténtelo de nuevo en un minuto o escriba a contacto@climaporto.pt.",
    refusal: "Lo siento, no puedo ayudar con eso aquí. Para reparaciones o aire acondicionado, describa el trabajo y el equipo le responderá.",
    sharePhone: "📱 Enviar mi número",
  },
  fr: {
    error: "Désolé, un problème technique est survenu. Réessayez dans une minute ou écrivez à contacto@climaporto.pt.",
    refusal: "Désolé, je ne peux pas aider avec cela ici. Pour des réparations ou la climatisation, décrivez le travail et l'équipe vous répondra.",
    sharePhone: "📱 Envoyer mon numéro",
  },
};

export function fixedText(key: Key, languageCode?: string): string {
  const lang = (languageCode ?? "").slice(0, 2).toLowerCase();
  return (TEXT[lang] ?? TEXT[lang === "br" ? "pt" : "en"])[key];
}
