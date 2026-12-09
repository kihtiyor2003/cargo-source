# Telegram bot migration — test environment

## Chosen test architecture

- **Runtime:** isolated Cloudflare Worker for the test bot. It does not reuse the production relay Worker or production queues.
- **Database:** Supabase PostgreSQL project `fbeqxdvttgmrccinpvdp` (region `ap-northeast-1`).
- **Secrets:** Worker secret store only. Required: `TELEGRAM_BOT_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WEBHOOK_SECRET`, `INTERNAL_API_SECRET`. Optional: `CLIENT_LINK_SECRET`. Never commit secrets or put them in ordinary database settings.
- **Production:** Google Apps Script bot, production spreadsheet, production webhook, current relay Worker, and production queues remain unchanged.

## Current status

- Audited the uploaded workbook structure without copying personal data or secrets.
- Created the initial PostgreSQL schema: 14 tables, all RLS-enabled and restricted to server-role access.
- Supabase test data contains synthetic fixtures only: two fake clients, one fake Telegram chat, one test admin hash, and two fake parcels. No real customer or staff data has been imported.
- Added and deployed the isolated Worker at `telegram-migration/worker/worker.js`, with a dedicated Wrangler config, test queues, and Browser Run binding.
- Ported Russian/Kyrgyz language selection, /start, existing-code linking, phone comparison, code verification, new-client registration, waiting-parcel list, tracking suffix lookup, warehouse address, and video.
- Added SECURITY INVOKER RPCs for atomic client-code allocation, indexed phone lookup, support ticket numbering, atomic history limits, and per-chat serialization/rate limiting. RPC execution is restricted to `service_role`.
- History flow supports 7 days / current month / previous month / custom dates, a maximum 12-month period, and five requests per chat per day. It now renders an A4 **PDF**, not CSV. The PDF contains client code/name, period, generation date, seven parcel columns, status labels, period totals, unissued amount, and debt across all batches. Russian and Kyrgyz labels, HTML escaping, date boundaries, and PDF response validation have automated tests.
- Support flow includes ticket creation, admin notification, admin assignment/takeover, message forwarding through Telegram `copyMessage`, closing from either side, stale-ticket auto-close, and action logging.
- Admin flow includes hashed-key login, open-ticket list, parcel search, statistics, direct client messages, FIO requests, video update, and bilingual announcement creation.
- Broadcast queue uses claims, retries, stale-processing recovery, and completion summaries.
- Authenticated internal endpoints are implemented for batch-arrival and issue notifications; see [worker/API.md](worker/API.md). Daily unissued reminders are scheduled for 09:00 Bishkek time. Unavailable Telegram chats are marked when Telegram reports blocked/deactivated/not-found errors.
- Per-chat processing is serialized. Ordinary chats are limited to six updates per minute; active support dialogs bypass that limit.
- Supabase RPC smoke tests passed: synthetic phone lookup, next client code allocation, per-chat lock lifecycle, five-per-day history limit, and support-ticket numbering.
- GitHub Actions syntax and smoke tests passed on the current migration branch. These checks do not replace end-to-end Telegram/Supabase workflow tests.
- The deployed test Worker health endpoint returned HTTP 200. Its dedicated queues are `cargo-telegram-migration-updates` and `cargo-telegram-migration-dlq`; production queues remain untouched.
- Browser Run produced a valid PDF fixture in a direct service smoke test. The deployed Worker has the Browser binding, and unit tests cover the Worker PDF renderer. Actual PDF generation through the deployed Worker and Telegram delivery remain unverified until test-bot secrets are configured.
- The Worker does not yet have its Telegram token, Supabase service-role key, webhook secret, or internal API secret. The test webhook is not registered. No Telegram messages are being processed.

## Schema tables

- `bot_clients`
- `bot_telegram_accounts`
- `bot_client_telegram_links`
- `bot_chat_sessions`
- `bot_staff`
- `bot_parcels`
- `bot_support_tickets`
- `bot_broadcast_queue`
- `bot_reminders`
- `bot_notification_log`
- `bot_settings` (non-secret settings only)
- `bot_update_deduplication`
- `bot_rate_limits`
- `bot_action_log`

The `source_payload` JSONB columns are compatibility fields while exact source mappings are being ported. They do not replace the normalized model. Do not import the real workbook yet.

## Internal notification API

See [worker/API.md](worker/API.md). These endpoints are protected by `INTERNAL_API_SECRET` and are intended for the cargo backend to call after arrival or issue operations. They are not public client endpoints and are not yet connected to the cargo application.

## Outstanding work and test gates

1. Configure the test bot token and required Worker secrets securely in Cloudflare.
2. Run end-to-end tests with `@kard_s_bot`: registration, phone verification, multiple client codes, parcel list/tracking, address/video, Russian/Kyrgyz switching, PDF history delivery, support, admin, broadcasts, reminders, and unavailable chats.
3. Connect the cargo backend to the internal arrival/issue notification endpoints.
4. Review and implement a sanitized workbook-to-Supabase import mapping. Do not import production data until the mapping is reviewed and the test database is confirmed isolated.
5. Only after the test bot passes, discuss production cutover as a separate change requiring explicit approval.

## Test sequence

1. Keep using synthetic rows for clients, Telegram accounts, staff, parcels, settings, and support state.
2. Store staff keys only as `sha256:<lowercase hex SHA-256>` in `bot_staff.credential_hash`; never store plaintext keys.
3. Add required secrets to the isolated Worker using Cloudflare's secret store.
4. Verify health, internal endpoint authentication, Supabase connectivity, and workflows using `@kard_s_bot`.
5. Register the test webhook only when credentials are configured and the user explicitly approves the test.
6. Keep all production resources untouched until explicit production-cutover approval.

## Important implementation notes

- Preserve source Russian/Kyrgyz wording, menu labels, validation, and business rules. Do not redesign the bot during migration.
- The existing bot depends on spreadsheet helpers and computed/index sheets. Port underlying query semantics, not just worksheet names.
- The original history feature sends PDF; the migration Worker now has PDF generation code. End-to-end Telegram delivery is not yet tested.
- Staff key hashes must be imported only after the source key format and admin-role semantics are verified. Never import plaintext keys.
- The production workbook export is sensitive. Use synthetic names, phone numbers, chat IDs, staff credentials, and tracking codes for testing.
- The Supabase project had a pre-existing `public.rls_auto_enable()` SECURITY DEFINER event-trigger helper before this migration. It was not changed; inspect before altering its grants or trigger behavior.
