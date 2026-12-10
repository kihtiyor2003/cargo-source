# Telegram bot migration inventory

Source snapshot:
- Repository: `kihtiyor2003/cargo-source`
- Source branch: `fix/cargo-issue-batch-20261208`
- File: `script-optimized-issue-batch.gs`
- Source blob: `f13b6280f6add6438200256fd9449e72410deac4`
- Test bot: `@kard_s_bot`

## Safety boundary

The migration test environment is isolated. Do not change the production bot webhook, production token, Apps Script deployment, production spreadsheet, or existing `young-block-0f89` Worker while building or testing the replacement.

The current Cloudflare Worker `young-block-0f89` is a relay to Google Apps Script, not the migrated bot runtime. The existing Worker and production queues must not be repurposed.

## Source behavior

### Client identity and registration
- Russian and Kyrgyz language selection.
- One Telegram chat can link to multiple client codes.
- Existing client code + phone verification, or phone-based lookup followed by code confirmation.
- Telegram contact ownership is checked through `contact.user_id` when a contact is shared.
- New client registration asks for phone and name, then allocates a unique padded client code.
- `/stop` removes Telegram links; `/lang`, `/name`, `/my`, `/address`, `/history`, and `/admin` are supported.
- Client menu: own parcels, track lookup, warehouse address, history, video/instructions, support, language.

### Parcel and history behavior
- `botMy()`: lists unissued parcels, totals, and optional personal-account link.
- `trackSearch()`: suffix lookup restricted to linked client codes; source includes waiting and debt records.
- `histStep()`, `histRun()`, `histBlob()`: 7 days / this month / previous month / custom dates; maximum 12 months; five documents per chat per day; PDF output with bilingual labels and totals.
- `notifyBatch()`: per-client parcel count, weight, and amount for a batch; avoids duplicate notification with the same count and amount.
- `notifyIssued()`: issued count, amount, and debt amount.
- `remindUnissued()`: daily reminder after configured waiting days, up to configured maximum; reminder cycle resets after client collects all parcels.

### Support
- `sup*` functions: support ticket creation, open-ticket notifications to admins, queue of up to 20 client message IDs, admin assignment, message forwarding, close from either side, and stale auto-close.
- A client has one active support ticket; an admin can handle one active dialog at a time.
- An admin can start a dialog by client code or phone.

### Admin
- `/admin KEY` authenticates against active staff records; admin role is required for the admin menu.
- Menu actions: bilingual news (all clients or clients with unissued parcels), direct client message, chat with client, open support tickets, parcel tracking search, stats, ask clients to provide FIO, and update video.
- Broadcast supports text and optional photo.
- `botStats()` counts linked clients/chats, missing names, unissued parcels/amount, and debt.

### Queue, delivery, and scheduled tasks
- `queueRun()`: leased queue processing, batch Telegram requests, retries 429/5xx, marks permanent delivery failures, and sends owner completion summary.
- `deadReason()`, `markDeadChats()`: classify blocked/deleted/unavailable chats.
- `remindUnissued()`: daily scheduled reminders.
- `notifyIssued()`, `notifyBatch()`: issue and arrival notifications.
- Source install also schedules nightly index maintenance; that is cargo-system logic and must not be moved into the bot Worker.

## Storage dependencies in source

- `Настройки`: B7 bot token; B13 video file ID; B14 warehouse address; B15 relay URL; B9 reminder wait days; B10 reminder max; B8 personal page URL; other cargo settings.
- `Telegram`: client-code-to-chat bindings and unavailable-chat status.
- `Чаты`: language, current dialog step, state JSON, name, phone, admin flag, client codes.
- `Очередь`: broadcast jobs and delivery status.
- `Контакты`: client code, name, phone, per-client price; shared with cargo registration.
- `Партия N`: parcel rows and issue/payment state.
- `Сотрудники`: name, key, role, active flag.
- `Обращения`: support ticket log.
- `Напоминания`: reminder count and last sent date.
- `Уведомления`: batch notification deduplication log.
- `PDF`: history PDF send log.

Important Apps Script helpers include `contactsMap()`, `codesByPhone()`, `idxEntries()`, `cfg()`, `auth()`, `clientHistory()`, `trackSearch()`, `fmtDate()`, `norm()`, `clientNum()`, `withLock()`, and cache helpers. A Worker cannot call these Apps Script functions directly.

## Implemented in the isolated Worker branch

- Separate Worker entrypoint and Wrangler config; root production relay files are not reused.
- Supabase store adapter for clients, Telegram accounts/links, sessions, parcels, staff, settings, tickets, queue, and update deduplication.
- Webhook secret validation; failed update claims are deleted so Telegram retries can be processed.
- Per-chat serialization and source-style limit of six updates per minute, except active support dialogs.
- Russian/Kyrgyz client registration, phone verification, code linking, waiting parcel list, track suffix search, address, and video.
- History period selection, maximum 12 months, atomic five-per-day limit, bilingual A4 PDF rendering, and totals. Automated tests cover HTML escaping, Russian/Kyrgyz labels, date boundaries, and PDF response validation.
- Support ticket lifecycle, admin assignment/takeover, message copy-forwarding, close from either side, stale auto-close, and action logging.
- Hashed staff-key admin login, open-ticket list, parcel search, statistics, direct client messages, FIO requests, video update, and bilingual news creation.
- Scheduled broadcast queue with claims, retries, stale lease recovery, and owner completion summary.
- Dedicated test Worker `cargo-telegram-migration-test`; attached separate `cargo-telegram-migration-updates` and `cargo-telegram-migration-dlq` queues with retry and DLQ routing.
- Cron schedules for queue/support maintenance every minute and reminders daily at 09:00 Bishkek time.
- Authenticated batch-arrival and issue notification endpoints.
- Daily unissued reminders, configured by `remind_days` / `remind_max`.
- Basic blocked/deactivated/not-found chat classification.
- SECURITY INVOKER RPCs for code allocation, phone lookup, ticket numbering, history rate limit, and chat lock/rate limit; execution restricted to `service_role`.
- Synthetic fixtures for two fake clients, one fake chat, one synthetic admin hash, and two fake parcels. No live workbook records imported.

## Remaining work and test gates

- Configure required secrets on the isolated test Worker; do not send secrets through chat or commit them.
- Run end-to-end tests with `@kard_s_bot`, including actual PDF delivery in Russian and Kyrgyz.
- Verify staff hash import and admin permissions against source behavior before importing any staff.
- Connect cargo backend to internal notification endpoints.
- Review workbook-to-Supabase mapping and create a sanitized import process.
- Register the test webhook only after credentials are configured and test readiness is confirmed.
- Production cutover is explicitly out of scope and requires separate explicit approval.

## Security and data handling

- No real customer rows, phone numbers, chat IDs, employee keys, or bot tokens are in this branch.
- Staff key hashes use `sha256:<hex>`; plaintext keys must never be imported.
- Supabase tables are RLS-enabled and server-role-only.
- Supabase service role, Telegram token, webhook secret, internal API secret, and optional client-link HMAC secret belong in Cloudflare Worker secrets only.
