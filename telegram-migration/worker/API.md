# Test Worker internal API

Base URL: the deployed `cargo-telegram-migration-test` Worker URL.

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

## Health

`GET /health`

Returns a basic Worker liveness response. It does not prove Supabase or Telegram connectivity.

## Operational notes

- Both internal endpoints require `INTERNAL_API_SECRET` in Cloudflare Worker secrets.
- `/internal/notify-batch` returns `400` when the requested batch has no unissued parcels.
- Telegram blocked/deactivated/not-found errors mark the Telegram account as unavailable.
- These endpoints are not connected to the cargo frontend yet. The warehouse backend must call them after a successful batch-arrival or issue operation.
- Never use production bot credentials or production data in the test Worker.
