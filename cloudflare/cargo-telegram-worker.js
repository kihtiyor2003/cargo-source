// Cargo Telegram webhook relay using Cloudflare Queues.
// Bindings:
//   UPDATES -> cargo-telegram-updates
//   GAS_URL -> Apps Script Web App /exec URL (plain text variable)
//   SECRET  -> Apps Script tgSecret (Worker secret)
export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return Response.json({ ok: true, service: "cargo-telegram-queue-relay" });
    }
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
    }
    if (!update || update.update_id === undefined || update.update_id === null) {
      return Response.json({ ok: false, error: "missing_update_id" }, { status: 400 });
    }

    try {
      // Await persistence before acknowledging Telegram. Do not use waitUntil here:
      // a failed Queue write must produce a non-2xx response so Telegram retries.
      await env.UPDATES.send(update, { contentType: "json" });
      return Response.json({ ok: true, queued: true });
    } catch (error) {
      console.error("Queue publish failed", String(error));
      return Response.json({ ok: false, error: "queue_unavailable" }, { status: 503 });
    }
  },

  async queue(batch, env) {
    if (!env.GAS_URL || !env.SECRET) {
      throw new Error("Missing GAS_URL or SECRET Worker binding");
    }

    for (const message of batch.messages) {
      try {
        const target = new URL(env.GAS_URL);
        target.searchParams.set("s", env.SECRET);

        const response = await fetch(target.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(message.body),
          redirect: "follow",
        });
        const body = await response.text();
        if (!response.ok) {
          throw new Error("Apps Script HTTP " + response.status + ": " + body.slice(0, 250));
        }

        let result;
        try {
          result = JSON.parse(body);
        } catch {
          throw new Error("Apps Script returned non-JSON response: " + body.slice(0, 250));
        }
        // Apps Script often returns HTTP 200 even when doPostMain catches an error.
        // Treat {ok:false} as a failed delivery so Queues retries it.
        if (!result || result.ok !== true) {
          throw new Error("Apps Script rejected update: " + body.slice(0, 250));
        }

        message.ack();
      } catch (error) {
        console.error("Telegram update delivery failed", message.id, message.attempts, String(error));
        const delaySeconds = Math.min(300, 15 * Math.pow(2, Math.max(0, message.attempts - 1)));
        message.retry({ delaySeconds });
      }
    }
  },
};
