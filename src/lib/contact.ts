import { siteConfig } from "../data/site";
import type { Locale } from "./i18n";

/**
 * Deep link into the intake bot. The start payload tells the bot where the visitor came from
 * (it shows up as "source" on each lead), e.g. site_pt_hero, site_en_ac.
 */
export function telegramUrl(locale: Locale, placement: string): string | null {
  if (!siteConfig.telegramBot) return null;
  const payload = `site_${locale}_${placement}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
  return `https://t.me/${siteConfig.telegramBot}?start=${payload}`;
}

/** wa.me link for WhatsApp Business when enabled in site config */
export function whatsappUrl(): string | null {
  if (!siteConfig.whatsappEnabled) return null;
  return `https://wa.me/${siteConfig.whatsapp}`;
}

/** E.164 with + for tel: and schema.org telephone */
export function whatsappTel(): string {
  return `+${siteConfig.whatsapp}`;
}

/** Human-readable PT mobile for labels and footer */
export function whatsappDisplay(_locale: Locale): string {
  return "+351 931 816 176";
}

export function requestPath(locale: Locale): string {
  return locale === "en" ? "/en/#pedido" : "/#pedido";
}
