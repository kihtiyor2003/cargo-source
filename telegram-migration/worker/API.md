# Test Worker internal API

Base URL: `https://cargo-telegram-migration-test.kihtiyor2003.workers.dev`.

The isolated Worker is deployed. Its public `/health` endpoint is liveness-only. The webhook and internal routes reject requests until their matching secrets are configured.

These routes are server-to-server only. Every request must include:

```http
X-Cargo-Internal-Secret: <INTERNAL_API_SECRET>
Content-Type: application/json
```

Do not call these routes from a public browser. Do not place the secret in frontend JavaScript.

## Notify a newly arrived batch

`POST /internal/notify-batch`

Request:

```json
{
  "batch_name": "Партия 12"
}
```

The Worker reads unissued parcels for the batch from `bot_parcels`, groups them by client, finds linked Telegram chats, and sends a Russian or Kyrgyz arrival message. It logs sends in `bot_notification_log` and skips a repeated notification when the same batch/client/chat has the same parcel count and amount signature.

## Notify issued parcels

`POST /internal/notify-issued`

Request:

```json
{
  "items": [
    {
      "client_code": "0194",
      "count": 2,
      "amount": 510,
      "debt": 0
    }
  ]
}
```

`client_code` is stored without the visible `7777-` prefix. Each item sends the issued count, amount, and debt amount to all Telegram chats linked to that client.

## Telegram webhook

`POST /webhook` is the Telegram webhook endpoint. It requires the Telegram `X-Telegram-Bot-Api-Secret-Token` header matching the Worker secret `WEBHOOK_SECRET`. It writes the update to the dedicated Cloudflare Queue and returns immediately; the consumer performs database and Telegram operations asynchronously. The queue is configured with five retries and sends exhausted messages to `cargo-telegram-migration-dlq`.

Do not register the test webhook until `TELEGRAM_BOT_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `WEBHOOK_SECRET` are configured.

## Health

`GET /health`

Returns a basic Worker liveness response. It does not prove Supabase or Telegram connectivity.

## Operational notes

- Both internal endpoints require `INTERNAL_API_SECRET` in Cloudflare Worker secrets.
- `/internal/notify-batch` returns `400` when the requested batch has no unissued parcels.
- Telegram blocked/deactivated/not-found errors mark the Telegram account as unavailable.
- The Worker uses separate queues: `cargo-telegram-migration-updates` and `cargo-telegram-migration-dlq`; production queues are not used.
- These endpoints are not connected to the cargo frontend yet. The warehouse backend must call them after a successful batch-arrival or issue operation.
- Never use production bot credentials or production data in the test Worker.


## Client parcel history PDF

The history flow renders an A4 PDF through the Worker's dedicated Cloudflare Browser Run binding (BROWSER). It uses an inline UTF-8 HTML document, so Russian and Kyrgyz labels are rendered by Chromium rather than encoded as a CSV attachment. The PDF includes the client code and name, selected date range, generation date, parcel table, period totals, unissued amount, and debt across all batches. The daily limit remains five successful history requests per chat. The test Worker must retain its BROWSER binding; no separate browser API token is required.
