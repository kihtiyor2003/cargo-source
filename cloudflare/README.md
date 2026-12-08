# Cargo Telegram Queue Relay

This Worker replaces the old `ctx.waitUntil(forward(...))` relay with durable Cloudflare Queue delivery.

## Required resources

- Producer Queue: `cargo-telegram-updates`
- Dead-letter Queue: `cargo-telegram-dlq`
- Worker: `young-block-0f89` (existing Telegram relay; do not confuse with `prokat-rental`)

Both queues already exist in the Cloudflare account, but were previously unbound and had no consumers.

## Worker bindings

Configure these bindings on `young-block-0f89`:

| Binding | Type | Value |
|---|---|---|
| `UPDATES` | Queue producer | `cargo-telegram-updates` |
| `GAS_URL` | Plain-text variable | Deployed Apps Script Web App URL ending in `/exec` |
| `SECRET` | Secret | Apps Script Script Property `tgSecret` |

Do not put the Apps Script secret in this repository or in a plain-text variable.

## Queue consumer

Attach a Worker consumer to `cargo-telegram-updates`:

- Worker script: `young-block-0f89`
- Batch size: 1–5 (start at 5)
- Maximum retries: 5
- Retry delay: 15 seconds
- Dead-letter queue: `cargo-telegram-dlq`

The Worker applies per-message exponential retry delay (15s, 30s, 60s, 120s, capped at 300s). Cloudflare moves messages to the configured DLQ after the consumer's retry limit is exhausted.

Do not attach a consumer to the DLQ yet. Keep failed updates available for inspection and manual replay.

## Telegram webhook

Keep the existing Apps Script setting `Настройки!B15` pointed at the Worker URL. Run the existing Apps Script menu item **Карго → Подключить Telegram-бота** only after the Worker has the Queue producer binding and the consumer is active.

The Worker persists each Telegram update to the Queue before returning HTTP 200. If queue publishing fails, it returns HTTP 503 so Telegram can retry.

## Delivery semantics

Cloudflare Queues provides at-least-once delivery, not exactly-once delivery. The Apps Script already claims `update_id` values in CacheService and removes the claim when message handling throws. The consumer also checks the Apps Script JSON response: HTTP 200 with `{ "ok": false }` is treated as failure and retried.

Before production cutover, test one real Telegram update, confirm it appears in the GAS-side journal, then verify the Queue backlog returns to zero. Monitor `cargo-telegram-dlq` for exhausted messages.
