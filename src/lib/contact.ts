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

export function requestPath(locale: Locale): string {
  return locale === "en" ? "/en/#pedido" : "/#pedido";
}
