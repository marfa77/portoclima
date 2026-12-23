/** Site-wide config — update before launch */
import { serviceArea } from "./service-area";

export const siteConfig = {
  domain: "climaporto.pt",
  brand: "Handy Porto",
  /** Previous name (until Dec 2026), kept for search engines; the domain still carries it */
  formerBrand: "Porto Clima",
  /** Update when business email is live */
  contactEmail: "contacto@climaporto.pt",
  serviceAreaLabelPt: serviceArea.labelPt,
  serviceAreaLabelEn: serviceArea.labelEn,
  waitlistSlots: 20,
  /** Formspree form id — create at https://formspree.io → submissions go to your email */
  formspreeId: "xnjkedeo",
  /** E.164 without + for wa.me — WhatsApp Business, opens WhatsApp app, not Formspree */
  whatsapp: "351931816176",
  /** Set to true when whatsapp is a real E.164 number (not placeholder) */
  whatsappEnabled: true,
  /**
   * Telegram intake bot username (without @) — the main contact channel.
   * Leave empty to hide Telegram buttons (the form keeps working).
   */
  telegramBot: "handyporto_bot",
  /** Plausible — leave empty to disable until domain is live */
  plausibleDomain: "climaporto.pt",
  /** GA4 — optional fallback; leave empty to use Plausible only */
  ga4Id: "",
} as const;
