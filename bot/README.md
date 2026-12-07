# Porto Clima — Telegram-бот приёма заявок

AI-ассистент в Telegram на Claude: быстро принимает заявку на «мастера на час» или кондиционер, отвечает на языке клиента, уточняет то, что нужно для расчёта, собирает **имя, телефон, описание, район, удобное время и фото**, сохраняет заявку и вежливо закрывает диалог.

Задача сейчас — проверить спрос, поэтому живого оператора в чате нет: команда получает карточку заявки в свою Telegram-группу и дальше общается с клиентом сама.

## Как это устроено

```
Клиент ─► Telegram ─► Cloudflare Worker (/telegram)
                          │
                          ▼
                 Durable Object на каждый чат
                 (история, фото, очередь сообщений)
                          │
              Claude API (claude-opus-5-5, effort low)
              инструменты: save_lead · show_phone_button · close_conversation
                          │
          ┌───────────────┼──────────────────┐
          ▼               ▼                  ▼
  карточка в группе   KV LEADS (все    LEADS_WEBHOOK_URL
  команды + фото      заявки, CSV)     (по желанию: Google Sheets и т.п.)
```

- Сообщения, пришедшие подряд (например, альбом фото), бот склеивает в один ход: ждёт 2,5 с тишины.
- Фото загружаются в Claude Files API, поэтому ассистент их видит и задаёт точные вопросы; в группу команды уходят оригиналы.
- История диалога только дописывается, чтобы работали preserved thinking и кэш промпта. После 14 дней тишины начинается новый диалог; старая заявка остаётся в хранилище.
- Источник клиента берётся из `/start` payload: кнопки сайта шлют `site_pt_hero`, `site_en_form` и т.п. Он попадает в заявку, и по нему видно, какая кнопка приводит людей.
- Тексты ассистента: `src/agent.ts` (промпт и инструменты) и `src/knowledge.md` (база знаний: услуги, зона, цены AC). Если меняется сайт, правим и `knowledge.md`.

## Запуск (один раз, примерно 15 минут)

Нужны: аккаунт Cloudflare (хватит бесплатного плана), ключ Anthropic API, токен бота от @BotFather.

```bash
cd bot
npm install
npx wrangler login
```

1. Хранилище заявок:

   ```bash
   npx wrangler kv namespace create LEADS
   ```

   Вставь полученный `id` в `wrangler.toml` вместо `REPLACE_WITH_KV_NAMESPACE_ID`.

2. Секреты (каждая команда спросит значение):

   ```bash
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   ```

   ```bash
   npx wrangler secret put ANTHROPIC_API_KEY
   ```

   ```bash
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
   ```

   ```bash
   npx wrangler secret put ADMIN_TOKEN
   ```

   Для `TELEGRAM_WEBHOOK_SECRET` и `ADMIN_TOKEN` подойдёт любая длинная случайная строка, например из `openssl rand -hex 32`.
   По желанию: `LEADS_WEBHOOK_URL`, если каждую заявку нужно дублировать JSON-запросом в Google Sheets, Make или Zapier.

3. Деплой:

   ```bash
   npx wrangler deploy
   ```

   Wrangler выдаст адрес вида `https://portoclima-bot.<account>.workers.dev`.

4. Подключить вебхук и описание бота (PT, EN, RU):

   ```bash
   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... WORKER_URL=https://portoclima-bot.<account>.workers.dev npm run set-webhook
   ```

5. Группа команды: создай Telegram-группу, добавь туда бота и отправь в группе `/chatid`. Бот ответит `TEAM_CHAT_ID = -100…`. Впиши это значение в `wrangler.toml` (`TEAM_CHAT_ID`) и повтори `npx wrangler deploy`.

6. Сайт: в `../src/data/site.ts` впиши `telegramBot: "<username бота без @>"`. После деплоя сайта появятся все кнопки Telegram.

## Заявки

- Каждая новая заявка приходит карточкой в группу команды; фото идут ответом на карточку, уточнения — тоже ответами.
- Выгрузка всех заявок в CSV (открывается в Excel или Google Sheets):

  ```bash
  curl -H "Authorization: Bearer $ADMIN_TOKEN" "https://portoclima-bot.<account>.workers.dev/leads?format=csv" -o leads.csv
  ```

- Без `?format=csv` отдаётся JSON.
- Клики по Telegram-кнопкам сайта считаются в Plausible событием `Telegram Click` (свойство `placement`). Сравнив клики с заявками, получаем конверсию для проверки спроса.

## Разработка

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npx wrangler dev
```

Для `wrangler dev` положи секреты в `.dev.vars` (файл в `.gitignore`). Чтобы Telegram достучался до локального воркера, нужен публичный туннель, например `cloudflared tunnel`.

## Стоимость

- Cloudflare: Workers, Durable Objects (SQLite) и KV укладываются в бесплатный план при таких объёмах.
- Claude: модель `claude-opus-5-5` с `effort: low`; system prompt кэшируется. Обычный диалог приёма заявки стоит порядка центов. Модель меняется переменной `MODEL` в `wrangler.toml`.
