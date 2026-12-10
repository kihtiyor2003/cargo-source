# Workbook audit — 2026-12-08 export

This audit was produced from the uploaded XLSX workbook. It contains schema and row counts only; no customer names, phone numbers, Telegram IDs, tokens, staff keys, parcel tracking codes, or cell values are reproduced here.

## Workbook structure

35 worksheets were present:

- Operational parcel batches: `Партия 27.11.2026`, `Партия 26.11.2026`, `Партия 23.11.2026`, `Партия 20.11.2026`, `Партия 17.11.2026`, `Партия 15.11.2026`, `Партия 11.11.2026`, `Партия 09112026`, `Партия 07112026`, `Партия 02112026`, `Партия 05112026`, `Партия 04112026`, `Партия 011126`.
- Client and parcel views: `История`, `Отчёт клиентам`, `Отчёт внутренний`, `Посылки (старый журнал)`, `Невыданные`, `Выданные недавно`, `15.11.2026`, `Посылки (архив 22.11 16-58)`, `PDF`, `Позвонить`.
- Bot and account data: `Настройки`, `Telegram`, `Чаты`, `Контакты`, `Сотрудники`, `Обращения`, `Очередь`, `Напоминания`, `Уведомления`.
- Operations and reporting: `Журнал`, `Журнал (архив)`, `Касса`.

## Populated row counts

Counts include the header row and count non-empty rows (not a count of unique business entities):

| Worksheet | Non-empty rows |
|---|---:|
| Контакты | 479 |
| Telegram | 105 |
| Чаты | 90 |
| Очередь | 41 |
| Сотрудники | 5 |
| Обращения | 8 |
| Напоминания | 3 |
| Уведомления | 7 |
| Невыданные | 483 |
| Выданные недавно | 567 |
| Журнал | 292 |
| Касса | 3 |
| История | 2 |

## Relevant schemas

- `Контакты`: Код, Имя, Телефон, Цена за кг.
- `Telegram`: Клиент, chat_id, Подключён, Имя, Статус.
- `Чаты`: chat_id, Язык, Шаг, Данные, ФИО, Телефон, Админ, Обновлено, Коды клиента.
- `Очередь`: Задание, chat_id, Текст, Фото, Статус, Владелец.
- `Сотрудники`: Имя, Ключ, Роль, Активен.
- `Обращения`: №, Создано, Клиент, Имя, Админ, Статус, Закрыто.
- `Настройки` contains operational configuration including bot token, access key, parcel pricing, client web link, reminder settings, video file ID, warehouse address, and optional webhook relay URL. Secret values must never be committed to source control or copied into test fixtures.

## Migration implications

1. The workbook is a usable source for designing the import, but it is a live-data export. It must not be committed to this repository or used as a production-connected test database.
2. Import into a separate test database only after sanitization. Replace customer names/phones, Telegram chat IDs, staff keys, tokens, access keys, tracking codes, and any free-text fields that can contain personal data or secrets.
3. Preserve client-code relationships across `Контакты`, `Telegram`, `Чаты`, and parcel sheets using deterministic synthetic IDs. Keep the relationship shape intact so registration, linked accounts, multiple client codes, tracking, and history can be tested.
4. Treat derived/report sheets (`Невыданные`, `Выданные недавно`, client/internal reports, PDF helper sheets) as views or compatibility inputs until the Apps Script source confirms which are read directly by bot handlers. Do not assume every visible worksheet is authoritative.
5. Preserve Russian/Kyrgyz language state, dialog step/state JSON shape, queue status semantics, support-ticket states, and admin-role semantics. Port the exact existing behavior from Apps Script; do not redesign the bot in this migration.
6. The test bot must have a separate webhook, database, queue, and secrets. Never reuse the existing production relay Worker, production queue, production webhook, or spreadsheet.

## Audit limitations

- XLSX does not contain Apps Script source, installable triggers, or the live webhook configuration. Those are sourced separately from the repository and existing Cloudflare/GAS configuration.
- Row counts are a structural snapshot only. Formula recalculation and Apps Script runtime behavior cannot be inferred from this export alone.
- No bot token or other secret is reproduced in this document.
