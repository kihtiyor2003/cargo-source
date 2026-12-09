# Telegram bot migration — test environment

## Chosen test architecture

- **Runtime:** a new, isolated Cloudflare Worker for the test bot. Do not reuse the existing production relay Worker or its queues.
- **Database:** Supabase PostgreSQL project `fbeqxdvttgmrccinpvdp` (region `ap-northeast-1`).
- **Secrets:** Telegram bot token and Supabase server credential belong in the test Worker secret store only. Never commit them to Git or place them in ordinary database settings.
- **Production:** the Google Apps Script bot, production spreadsheet, production webhook, current relay Worker, and production queues remain unchanged.

## Current status

- Audited the uploaded workbook structure without copying personal data or secrets.
- Created the initial PostgreSQL schema in Supabase; 14 tables exist and are empty.
- Enabled RLS on all 14 tables.
- Revoked table access from `PUBLIC`, `anon`, and `authenticated`; granted the server role access. Verification confirmed that anonymous and signed-in client roles cannot SELECT these tables.
- Mirrored the SQL migrations under `telegram-migration/supabase/`.
- No customer rows, phone numbers, Telegram chat IDs, employee credentials, bot tokens, or production settings have been imported.
- Added an isolated Worker entrypoint at `telegram-migration/worker/worker.js` and a separate Wrangler config. It has not been deployed and has no production bindings.
- Ported the first client workflows from the source: language selection, existing-code linking, phone matching, new-client registration, client-code allocation, waiting-parcel list, tracking suffix lookup, warehouse address, and video instruction.
- Added and applied the atomic `bot_next_client_code()` RPC and indexed `bot_find_clients_by_phone()` RPC. Both are SECURITY INVOKER and executable by `service_role` only; verified the ACLs and that the empty database returns `0001` for the next code.
- Client codes in `bot_clients.client_code` are stored as the numeric suffix only (for example `0194`, without `7777-`); leading zeroes remain significant.
- Webhook processing rejects requests without the dedicated secret header, deduplicates Telegram update IDs, removes a failed claim so Telegram retries can be processed, and returns HTTP 500 on processing failures.
- Added history periods (7 days / this month / previous month / custom dates), per-chat daily limit of five, and Russian/Kyrgyz summaries with CSV export. **The source bot produces PDF; PDF parity is not implemented yet.**
- Added support tickets, admin assignment/takeover, message forwarding via Telegram copyMessage, close actions, stale-ticket auto-close, and an action log.
- Added staff-key admin login using SHA-256 hashes in `bot_staff.credential_hash`; staff records and hashes have not been imported.
- Added admin menu workflows for open tickets, parcel tracking search, stats, individual client messages, FIO collection, video update, and bilingual announcements.
- Added a scheduled broadcast queue with per-row claims, retries, and recovery of stale processing rows. Wrangler cron is set to once per minute.
- Verified the four server RPCs are SECURITY INVOKER; only `service_role` can execute them. Anonymous and authenticated roles cannot execute them.
- Remaining port work: arrival/issue notifications, scheduled unissued-parcel reminders, dead-chat classification, personal parcel-page links, exact PDF history, and per-chat update serialization/rate limiting.
- No test Worker deployment, webhook registration, Telegram token, or Supabase service credential has been configured yet.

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

The `source_payload` JSONB columns are temporary compatibility fields for source-sheet records while exact field mappings are being ported. They do not replace the final normalized model.

The SQL files in `telegram-migration/supabase/` use the exact version identifiers recorded by the Supabase project.

## Current port boundaries

The Worker is a broader but still incomplete port. History is currently CSV rather than the source PDF. Arrival/issue notifications, unissued reminders, dead-chat classification, personal links, and per-chat serialization/rate limiting remain. Do not point the test bot webhook at this Worker until those gaps are closed and synthetic-data tests pass.

## Porting order

1. Data-access layer: settings, contacts, Telegram links, chat sessions, staff, parcel indexes.
2. Update ingress: webhook secret validation, update deduplication, per-chat serialization/rate limits.
3. Client registration and linking, including phone ownership verification.
4. Client menu, parcel lookup, waiting-parcel summary, personal links, language selection.
5. History generation and support conversations.
6. Admin authorization, broadcast queue, notification jobs, reminders, dead-chat handling.
7. Functional tests with synthetic records and the test bot.
8. Only after explicit user approval, plan production cutover separately.

## Important implementation notes

- Preserve the current Russian and Kyrgyz text, menu labels, command behavior, validation, and business rules. Do not redesign the bot during migration.
- The existing bot depends on spreadsheet helpers and several computed/index sheets. Port the underlying query semantics, not merely the visible worksheet names.
- Staff keys must be stored as password hashes, not plaintext.
- The production workbook export is sensitive. Import only a sanitized subset with synthetic names, phone numbers, chat IDs, staff credentials, and tracking codes.
- The existing Supabase project has a pre-existing `public.rls_auto_enable()` SECURITY DEFINER event-trigger helper. It was present before this migration and is not part of the bot schema. Supabase's security advisor reports it; inspect before changing its grants or trigger behavior.
