import type { Locale } from "../lib/i18n";

/**
 * Indicative "from" prices (EUR), shown on the home and moves pages, in AI facts and llms.txt.
 * Based on Porto market prices published online, Dec 2026.
 * The first FAQ answer on both pages (src/i18n/*.json) repeats some of these numbers: update it too.
 */
export const startingPrices = [
  { id: "small-job", page: "home", eur: 40, pt: "Pequena reparação ou fixação", en: "Small repair or wall mounting", notePt: "Prateleira, candeeiro, varão, TV", noteEn: "Shelf, light fitting, curtain rail, TV" },
  { id: "assembly", page: "home", eur: 40, pt: "Montagem de um móvel", en: "Assembling one piece of furniture", notePt: "Cómoda, cama, secretária", noteEn: "Chest of drawers, bed, desk" },
  { id: "item-local", page: "both", eur: 40, pt: "Transporte de uma peça no Grande Porto", en: "One item moved within Greater Porto", notePt: "Sofá, roupeiro, compra na IKEA ou no OLX", noteEn: "Sofa, wardrobe, IKEA or OLX purchase" },
  { id: "move-t1", page: "both", eur: 250, pt: "Mudança T0 ou T1 no Grande Porto", en: "Studio or 1-bedroom move within Greater Porto", notePt: "Carregar, transportar e descarregar", noteEn: "Loading, transport and unloading" },
  { id: "move-t2", page: "moves", eur: 350, pt: "Mudança T2 no Grande Porto", en: "2-bedroom move within Greater Porto", notePt: "Carregar, transportar e descarregar", noteEn: "Loading, transport and unloading" },
  { id: "item-lisbon", page: "moves", eur: 150, pt: "Uma peça entre Porto e Lisboa", en: "One item between Porto and Lisbon", notePt: "Em carga partilhada", noteEn: "In a shared load" },
  { id: "move-lisbon", page: "moves", eur: 600, pt: "Mudança pequena entre Porto e Lisboa", en: "Small move between Porto and Lisbon", notePt: "Depende do volume e da data", noteEn: "Depends on volume and date" },
] as const;

export function pricesFor(page: "home" | "moves") {
  return startingPrices.filter((p) => p.page === page || p.page === "both");
}

export function fromLabel(eur: number, locale: Locale): string {
  return locale === "pt" ? `desde ${eur} €` : `from €${eur}`;
}

export function pricesLine(page: "home" | "moves", locale: Locale): string {
  return pricesFor(page).map((p) => `${p[locale]} ${fromLabel(p.eur, locale)}`).join("; ");
}
