# Telegram bot migration — test environment

## Chosen test architecture

- **Runtime:** a new, isolated Cloudflare Worker for the test bot. It does not reuse the production relay Worker or production queues.
- **Database:** Supabase PostgreSQL project `fbeqxdvttgmrccinpvdp` (region `ap-northeast-1`).
- **Secrets:** Worker secret store only. Required secrets: `TELEGRAM_BOT_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WEBHOOK_SECRET`, `INTERNAL_API_SECRET`. Optional `CLIENT_LINK_SECRET` enables HMAC personal links. Never commit secrets or put them in ordinary database settings.
- **Production:** Google Apps Script bot, production spreadsheet, production webhook, current relay Worker, and production queues remain unchanged.

## Current status

- Audited the uploaded workbook structure without copying personal data or secrets.
- Created the initial PostgreSQL schema in Supabase; 14 tables exist and are empty.
- Enabled RLS on all 14 tables.
- Revoked table access from `PUBLIC`, `anon`, and `authenticated`; granted server-role access. Anonymous and signed-in client roles cannot SELECT these tables.
- Applied and mirrored all Supabase migrations. Migration filenames match the versions recorded by Supabase.
- No real customer rows, phone numbers, Telegram chat IDs, employee credentials, bot tokens, or production settings have been imported. The Supabase test database now contains only synthetic fixture records for two fake clients, one fake Telegram chat, one test admin hash, and two fake parcels.
- Added and deployed an isolated Worker entrypoint at `telegram-migration/worker/worker.js` with a dedicated Wrangler config. It has only the migration-test queue and the Browser Run binding; no production bindings are used.
- Ported Russian/Kyrgyz language selection, /start, existing-code linking, phone comparison, code verification, new-client registration, waiting-parcel list, tracking suffix lookup, warehouse address, and video instruction.
- Added SECURITY INVOKER RPCs for atomic client-code allocation, indexed phone lookup, support ticket numbering, atomic history limits, and per-chat serialization/rate limiting. Verified all RPCs are executable by `service_role` only; `anon` and `authenticated` cannot execute them.
- History flow supports 7 days / current month / previous month / custom dates, a five-request daily limit per chat, and a bilingual PDF generated through the isolated Cloudflare Browser binding. PDF HTML generation and PDF-byte validation have automated tests; actual Telegram delivery still awaits test-bot credentials. The PDF preserves the source layout fields: client code/name, period, generation date, seven parcel columns, status labels, period totals, unissued amount, and total debt across all batches.
- Support flow includes ticket creation, admin notification, admin assignment/takeover, message forwarding through Telegram `copyMessage`, closing by either side, stale-ticket auto-close, and action logging.
- Admin flow includes hashed-key login, open-ticket list, parcel tracking search, statistics, direct client messages, FIO requests, video update, and bilingual announcement creation.
- Broadcast queue uses row claims, retries, stale-processing recovery, and completion summaries. It runs on a one-minute Cron trigger.
- Batch-arrival and issue notifications have internal authenticated endpoints. Daily reminders for unissued parcels run at 09:00 Bishkek time. Dead Telegram chats are marked unavailable when Telegram returns blocked/deactivated/not-found errors.
- Per-chat processing is serialized; ordinary chats are limited to six updates per minute, while active support dialogs bypass that rate limit.
- GitHub Actions syntax and smoke tests passed on current Worker commit `5b7df8f8c8bdf5087fde88b5d7204fedfa9e385c` (Node syntax check and endpoint smoke tests). These tests do not replace end-to-end Telegram/Supabase workflow tests. These tests do not replace end-to-end Telegram/Supabase workflow tests.
- Supabase RPC smoke tests passed: phone lookup returned one synthetic client; next client code returned `0003`; per-chat lock returned `ok`, then `busy`, then released; history limit allowed five requests and rejected the sixth.
- Deployed the isolated Worker as `cargo-telegram-migration-test` to the Cloudflare account. Its public health URL is `https://cargo-telegram-migration-test.kihtiyor2003.workers.dev/health`; only the health route is usable without secrets.
- Created and attached dedicated queues `cargo-telegram-migration-updates` and `cargo-telegram-migration-dlq`; production queues remain untouched. The Worker acknowledges Telegram webhook updates only after durable enqueue, then processes them in the queue consumer with five retries and DLQ routing.
- Configured Cron triggers for queue/support maintenance every minute and reminders daily at 09:00 Bishkek time.
- The Worker has no Telegram token, Supabase service-role key, webhook secret, or internal API secret configured. The isolated Worker uses a dedicated Cloudflare Browser binding for HTML-to-PDF rendering; it does not require a separate browser API token. The Telegram webhook is not registered. No messages will be processed until required secrets are set.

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

See [worker/API.md](worker/API.md). These endpoints are protected by `INTERNAL_API_SECRET` and are intended for the cargo backend to call after arrival or issue operations. They are not public client endpoints.

## Current port boundaries

The Worker is not yet a production-ready replacement. Outstanding work includes testing PDF rendering with real Russian/Kyrgyz rows in Telegram, testing every business flow against Telegram (requires the test bot token), wiring the cargo application to the internal notification endpoints, and reviewing the import mapping. Personal links are optional and require `CLIENT_LINK_SECRET` plus the source personal-page URL setting.

Do not point the test bot webhook at this Worker until the remaining work is closed and synthetic-data tests pass.

## Test sequence

1. Create sanitized synthetic rows for clients, Telegram accounts, staff, parcels, settings, and support state.
2. Hash staff keys as `sha256:<lowercase hex SHA-256>` into `bot_staff.credential_hash`; never store plaintext keys.
3. Configure Worker secrets using the Cloudflare secret store.
4. The isolated Worker and its separate queues are already deployed. Add the required secrets to that Worker only.
5. Verify `/health`, internal endpoint auth, Supabase connectivity, and all workflows using `@kard_s_bot`.
6. Register the test webhook only after secrets and end-to-end tests are ready.
7. Keep production cutover as a separate change requiring explicit approval.

## Important implementation notes

- Preserve source Russian/Kyrgyz wording, menu labels, validation, and business rules. Do not redesign the bot during migration.
- The existing bot depends on spreadsheet helpers and computed/index sheets. Port underlying query semantics, not just worksheet names.
- The original history feature sends PDF. Current Worker sends CSV plus a bilingual summary; do not describe this as full parity.
- The source stores staff keys in the `Сотрудники` sheet. Migration stores only SHA-256 hashes; importing staff is not done.
- The production workbook export is sensitive. Use synthetic names, phone numbers, chat IDs, staff credentials, and tracking codes for testing.
- The Supabase project had a pre-existing `public.rls_auto_enable()` SECURITY DEFINER event-trigger helper before this migration. It was not changed; inspect before altering its grants or trigger behavior.
