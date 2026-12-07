# Porto Clima — Telegram-бот приёма заявок

AI-ассистент в Telegram на Claude. Быстро принимает заявку на «мастера на час» или кондиционер, отвечает на языке клиента и уточняет то, что нужно для расчёта. Собирает **имя, телефон, описание, район, удобное время и фото**, сохраняет заявку и вежливо закрывает диалог.

Живого оператора в чате нет, пока проверяем спрос. Команда получает карточку заявки с фото в свою Telegram-группу и дальше общается с клиентом сама.

## Как устроено

```
Клиент ─► Telegram ◄── long polling ── node src/main.ts  (VPS, systemd)
                                          │
                              очередь на каждый чат + SQLite (data/bot.sqlite)
                                          │
                         Claude API (claude-opus-5-5, effort low)
                 инструменты: save_lead · show_phone_button · close_conversation
                                          │
                     ┌────────────────────┼─────────────────────┐
                     ▼                    ▼                     ▼
           карточка + фото в       таблица leads         LEADS_WEBHOOK_URL
           группу команды          (npm run leads → CSV)  (по желанию)
```

- Long polling: бот сам забирает сообщения у Telegram, поэтому домен, HTTPS и открытые порты не нужны.
- Сообщения, пришедшие подряд (альбом фото, несколько строк), бот ждёт 2,5 с и обрабатывает одним ходом. Два ответа одному чату одновременно не уходят.
- Очередь хранится в SQLite. Сообщения, которые не успели обработаться до перезапуска, бот догоняет после старта.
- Фото загружаются в Claude Files API, поэтому ассистент их видит и задаёт точные вопросы. В группу команды уходят оригиналы.
- История диалога только дописывается, чтобы работали preserved thinking и кэш промпта. После 14 дней тишины начинается новый диалог; старая заявка остаётся в базе.
- Источник клиента берётся из `/start` payload: кнопки сайта шлют `site_pt_hero`, `site_en_form` и т.п. Он попадает в заявку, и по нему видно, какая кнопка приводит людей.
- Тексты ассистента: `src/agent.ts` (промпт и инструменты) и `src/knowledge.md` (база знаний: услуги, зона, цены AC). Если меняется сайт, правим и `knowledge.md`.

## Установка на VPS (один раз)

Нужны Node.js **22.13 или новее** и ключ Anthropic API. Токен бота уже есть.

1. Node.js (если ещё нет или версия старше 22.13):

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt-get install -y nodejs
   ```

2. Код и зависимости:

   ```bash
   sudo git clone https://github.com/marfa77/portoclima.git /opt/portoclima
   ```

   ```bash
   cd /opt/portoclima/bot && sudo npm ci --omit=dev
   ```

3. Пользователь сервиса и настройки:

   ```bash
   sudo useradd --system --home /opt/portoclima portoclima
   ```

   ```bash
   sudo cp .env.example .env && sudo nano .env
   ```

   Заполни `TELEGRAM_BOT_TOKEN` и `ANTHROPIC_API_KEY`, остальное можно оставить по умолчанию.

   ```bash
   sudo mkdir -p data && sudo chown -R portoclima: /opt/portoclima/bot/data /opt/portoclima/bot/.env && sudo chmod 600 .env
   ```

4. Описание и команды бота (PT, EN, RU):

   ```bash
   sudo -u portoclima npm run setup
   ```

5. Запуск как сервис:

   ```bash
   sudo cp deploy/portoclima-bot.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now portoclima-bot
   ```

   ```bash
   sudo journalctl -u portoclima-bot -f
   ```

   В логе появится `@<бот> is running`. Напиши боту — он ответит.

6. Группа команды: создай Telegram-группу, добавь туда бота и отправь в группе `/chatid`. Бот ответит `TEAM_CHAT_ID=-100…`. Впиши это значение в `.env` и перезапусти сервис:

   ```bash
   sudo systemctl restart portoclima-bot
   ```

7. Сайт: в `src/data/site.ts` впиши `telegramBot: "<username без @>"`. После деплоя сайта появятся все кнопки Telegram.

## Заявки

- Каждая новая заявка приходит карточкой в группу команды; фото идут ответом на карточку, уточнения — тоже ответами.
- Выгрузка в CSV (открывается в Excel или Google Sheets):

  ```bash
  cd /opt/portoclima/bot && sudo -u portoclima npm run --silent leads > ~/leads.csv
  ```

  Для JSON добавь `-- --json`.
- Клики по Telegram-кнопкам сайта считаются в Plausible событием `Telegram Click` (свойство `placement`). Сравнив клики с заявками, получаем конверсию.
- Бэкап: достаточно копировать файл `data/bot.sqlite`.

## Обновление

```bash
cd /opt/portoclima && sudo git pull && cd bot && sudo npm ci --omit=dev && sudo systemctl restart portoclima-bot
```

При остановке бот дожидается ответов, которые уже в работе (до 60 с).

## Разработка

```bash
npm install
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm start
```

`npm start` запускает бота локально с `.env` из этой папки. Long polling и вебхук взаимоисключающие, поэтому не запускай бота одновременно на VPS и у себя.

## Стоимость

- VPS — уже есть, бот потребляет десятки мегабайт памяти.
- Claude: модель `claude-opus-5-5` с `effort: low`; system prompt кэшируется. Обычный диалог приёма заявки стоит порядка центов. Модель меняется переменной `MODEL` в `.env`.
