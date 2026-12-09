# Telegram bot migration inventory

Source snapshot:
- Repository: `kihtiyor2003/cargo-source`
- Branch: `fix/cargo-issue-batch-20261208`
- File: `script-optimized-issue-batch.gs`
- Source blob: `f13b6280f6add6438200256fd9449e72410deac4`
- Test bot: `@kard_s_bot`

## Safety boundary

This branch is isolated from the working system. Do not change the production bot webhook, production token, Apps Script deployment, production spreadsheet, or existing `young-block-0f89` Worker while building the test version.

The current Cloudflare Worker `young-block-0f89` is a relay to Google Apps Script, not a migrated bot runtime. It currently publishes Telegram updates to `cargo-telegram-updates`; its queue consumer forwards them to `GAS_URL` with `SECRET`. The existing queue and worker must not be repurposed for the test bot.

## Bot behavior found in source

### Telegram transport and update handling
- `tgToken()`, `tg()`: read token from Settings B7 and call Telegram Bot API.
- `installBot()`: sets webhook; uses relay URL from Settings B15 when configured.
- `handleWebhook()`, `processUpdate()`: validate webhook secret, deduplicate update IDs, per-chat rate limit, serialize same-chat processing, clear failed update claim for retry.
- `pollBot()`, `botPollMode()`: polling fallback.
- `sendTo()`, `tgFetchAll()`, `queuedReq()`: message sending and batched queue delivery.
- `deadReason()`, `markDeadChats()`: classify and mark blocked/deleted/unavailable chats.

### Client registration and identity
- `getChat()`, `putChat()`: persist conversation state.
- `linkClient()`, `chatCodes()`, `chatCodesCell()`, `syncChatCodes()`: bind Telegram chats to one or more client codes.
- `registerNew()`, `nextCode()`: create a client code and contact record.
- `validFio()`, `setContactName()`, `setContactPhone()`, `needFio()`: validate and update contact details.
- Registration can use a known client code + phone verification, or register a new client using phone and name.
- Phone contact sharing is checked against Telegram sender identity where Telegram provides `contact.user_id`.

### Client-facing bot
- Language selection: Russian and Kyrgyz (`TX`).
- Client menu: own parcels, track lookup, warehouse address, history, video/instructions, support, language.
- `botMy()`: lists waiting parcels and totals, with optional personal-account link.
- `trkReply()`, `trackSearch()`: parcel tracking lookup restricted to linked client codes.
- `histStep()`, `histRun()`, `histBlob()`: parcel history flow and generated history document.
- `sendCodeAddress()`, `addrText()`: client code, optional video, and configured China warehouse address.
- `/stop`, `/lang`, `/name`, `/history`, `/my`, `/address` and `/admin` command paths are present.

### Admin and support
- `adminStep()`, `audience()`, `botStats()`, `askFioAll()`: admin menu, audience selection, statistics, and name collection.
- `sup*` functions: client-to-admin support dialog, admin assignment/takeover, ticket state, closure, routing, and sweeping.
- Admin broadcast supports text and photo via `queueAdd()` / `queueRun()`.
- Admin parcel search and video/message workflows are implemented in the source.

### Notifications and scheduled jobs
- `notifyIssued()`, `notifyBatch()`: parcel-arrival / batch notifications.
- `remindUnissued()`, `remindState()`, `remindMenu()`: scheduled reminders for unissued parcels.
- `queueRun()`: leased queue processing, batches Telegram API requests, retries 429/5xx, and marks permanently undeliverable chats.
- Current Apps Script install also schedules nightly index maintenance; that maintenance is cargo-system logic and must not be moved into the bot Worker.

## Current storage dependencies

The bot is not self-contained. It reads and writes these Google Sheets / system functions:
- `Настройки`: B7 bot token; B13 video file ID; B14 warehouse address template; B15 relay URL; B1:B20 also supply app settings.
- `Telegram`: client-code-to-chat bindings and unavailable-chat status.
- `Чаты`: language, current dialog step, state JSON, name, phone, admin flag, client codes.
- `Очередь`: broadcast jobs and delivery status.
- `Контакты`: client code, name, phone; shared with cargo registration.
- `Партия N`, `Невыданные`, `Выданные недавно`: parcel state and tracking lookups.
- `Сотрудники`: admin authorization for `/admin`.
- Support state/log sheets are accessed through the `sup*` functions.

Important shared functions include `contactsMap()`, `codesByPhone()`, `idxEntries()`, `cfg()`, `auth()`, `clientHistory()`, `trackSearch()`, `fmtDate()`, `norm()`, `clientNum()`, `withLock()`, and cache helpers. A Worker cannot call these Apps Script functions directly.

## Migration plan

1. Create an isolated test data store and import only a controlled copy of the required client/contact/parcel/admin records. Do not connect the test bot to production sheets.
2. Port the data access layer first: client lookup, phone verification, chat binding, chat state, parcel lookup/history, admin authorization, support tickets, and notification audience.
3. Port the message templates and dialog state machine without changing Russian/Kyrgyz wording or business rules.
4. Add a dedicated Worker and a dedicated test queue (separate from `cargo-telegram-updates` and `cargo-telegram-dlq`).
5. Store the test bot token and webhook verification secret as Cloudflare secrets, never in Git or chat.
6. Set the webhook for `@kard_s_bot` only after the isolated Worker and test data store are ready.
7. Test registration, existing-client linking, multiple client codes per chat, parcel list, track lookup, address/video, history, support, admin access, broadcasts, retries, and blocked-chat handling.
8. Only after acceptance, plan production cutover separately. No production cutover is part of this branch.

## Implemented in the isolated Worker branch

- Added `telegram-migration/worker/worker.js` and a dedicated `wrangler.toml`; these do not reuse root production relay files.
- Added a Supabase-backed store adapter for clients, Telegram accounts/links, chat sessions, parcels, settings, and update deduplication.
- Added webhook secret-header validation, update-ID deduplication, and HTTP 500 retry signaling for failed processing.
- Ported initial Russian/Kyrgyz flows: language choice, /start, existing client-code linking, phone comparison, code verification, new client registration, waiting parcel list, tracking suffix lookup, warehouse address, and video instruction.
- Added `bot_next_client_code()` as SECURITY INVOKER, with EXECUTE granted only to `service_role`; verified the function ACL and empty-database output.

This is not yet a complete bot migration. History generation, support workflow, admin menu/authorization, broadcasts, notifications, reminders, dead-chat handling, and queue leases/retries remain to be ported. The Worker is not deployed and no webhook is configured.

## Blockers before live test

- A separate test data store / copied spreadsheet has not yet been created or identified.
- The test bot token has not been installed as a Cloudflare secret.
- The test Worker and test queue have not been created.
- The source uses Apps Script-specific APIs throughout; a working migration requires a real storage/API port, not a webhook-only relay.

## Explicit non-goals

- Do not change message wording, user-facing flows, parcel rules, admin rights, or reminder conditions.
- Do not move production webhook.
- Do not delete or overwrite the existing relay Worker, queues, spreadsheet, or Apps Script project.
