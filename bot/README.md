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

Сервер тот же, что у Emigro: `root@37.27.0.210`, ключ `~/.ssh/id_ed25519_github`. Деплой как в emigro — с ноутбука через rsync скриптом `deploy/deploy.sh`.

Бот живёт отдельно от Emigro: каталог `/opt/portoclima`, своя Node `v22.23.5` в `/opt/portoclima/node` (скрипт ставит её сам), сервис `portoclima-bot` от `www-data`. Системная Node, `/opt/emigro` и ферма Threads не затрагиваются.

1. С ноутбука, из корня репозитория `portoclima`:

   ```bash
   bash bot/deploy/deploy.sh
   ```

   Первый запуск зальёт код, поставит Node и зависимости, установит юнит и предупредит, что нет `.env`.

2. На сервере создай `.env` (токен бота и ключ Anthropic — только здесь, не в git и не в чат):

   ```bash
   ssh -i ~/.ssh/id_ed25519_github root@37.27.0.210
   ```

   ```bash
   cd /opt/portoclima/bot && cp .env.example .env && nano .env && chown www-data: .env && chmod 600 .env
   ```

   Заполни `TELEGRAM_BOT_TOKEN` и `ANTHROPIC_API_KEY`. Ключ может быть официальный Anthropic (`sk-ant-…`) или OpenRouter (`sk-or-…`): ключ OpenRouter сам переключает бота на `https://openrouter.ai/api` и модель `anthropic/claude-opus-5.5`. Остальное можно оставить по умолчанию.

3. Описание и команды бота (PT, EN, RU), один раз:

   ```bash
   cd /opt/portoclima/bot && PATH=/opt/portoclima/node/bin:$PATH npm run setup
   ```

4. Запуск и лог:

   ```bash
   systemctl restart portoclima-bot && journalctl -u portoclima-bot -f
   ```

   В логе появится `@<бот> is running`. Напиши боту — он ответит.

5. Группа команды: создай Telegram-группу, добавь туда бота и отправь в группе `/chatid`. Бот ответит `TEAM_CHAT_ID=-100…`. Впиши это значение в `.env` и перезапусти сервис:

   ```bash
   systemctl restart portoclima-bot
   ```

6. Сайт: в `src/data/site.ts` впиши `telegramBot: "<username без @>"`. После деплоя сайта появятся все кнопки Telegram.

## Заявки

- Каждая новая заявка приходит карточкой в группу команды; фото идут ответом на карточку, уточнения — тоже ответами.
- Выгрузка в CSV (открывается в Excel или Google Sheets):

  ```bash
  cd /opt/portoclima/bot && PATH=/opt/portoclima/node/bin:$PATH npm run --silent leads > ~/leads.csv
  ```

  Для JSON добавь `-- --json`.
- Клики по Telegram-кнопкам сайта считаются в Plausible событием `Telegram Click` (свойство `placement`). Сравнив клики с заявками, получаем конверсию.
- Бэкап: достаточно копировать файл `data/bot.sqlite`.

## Обновление

С ноутбука, тем же скриптом (`.env` и `data/` на сервере не трогаются):

```bash
bash bot/deploy/deploy.sh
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
