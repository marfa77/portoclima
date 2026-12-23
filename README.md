# Porto Clima — handyman + portable AC (Porto & 100 km)

Main line: handyman services in Porto and the region (home page `/`, `/en/`).
Second line: turnkey portable AC installs (`/ar-condicionado/`, `/en/air-conditioning/`).
Main contact channel: the Telegram intake bot in [`bot/`](bot/README.md) (Node on the VPS + Claude, long polling); the Formspree form stays as a fallback.

Static Astro → GitHub Pages → climaporto.pt.

## Stack

- Astro 7 + Tailwind 4
- i18n: `/` PT · `/en/` EN (`src/i18n/*.json`)
- Model data: `src/data/models.json`
- Telegram intake bot (`bot/`) — set `telegramBot` in `src/data/site.ts` to show the Telegram buttons
- Formspree request form + email CTA (`contacto@climaporto.pt`)
- WhatsApp Business CTA gated behind `whatsappEnabled` in `src/data/site.ts`
- Plausible (config in `src/data/site.ts`)

## Before launch

Edit `src/data/site.ts`:

- `formspreeId` — create form at [formspree.io](https://formspree.io)
- `whatsapp` + `whatsappEnabled: true` — WhatsApp Business (`+351 931 816 176`, https://wa.me/351931816176)
- `plausibleDomain` — or disable
- `domain` / `public/CNAME` — final domain

## Dev

```bash
npm install
npm run dev
```

Or background mode per project docs: `astro dev --background`

## Build

```bash
npm run build
npm run preview
```

## Deploy

GitHub Pages → Settings → Source: **GitHub Actions**  
Workflow: `.github/workflows/deploy.yml`

## UTM

`?utm_source=threads&utm_medium=social` — stored in sessionStorage and sent with the form.

## Analytics

Plausible events: `Request Submit`, `Telegram Click` (prop `placement`: hero, sticky, header, form, footer…)
