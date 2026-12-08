/**
 * Cargo Telegram relay: fast durable ingress + verified GAS consumer.
 * Queue producer returns HTTP 200 to Telegram only after Queue.send succeeds.
 * Queue consumer acknowledges only after GAS returns JSON { ok: true }.
 */

export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return json({ ok: true, service: "cargo-worker", mode: "queue" }, 200);
    }

    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    if (!env.GAS_URL || !env.SECRET || !env.CARGO_UPDATES) {
      return json({ ok: false, error: "Worker configuration missing" }, 500);
    }

    let raw;
    try {
      raw = await request.text();
    } catch (error) {
      return json({ ok: false, error: "Cannot read request body" }, 400);
    }

    if (!raw || new TextEncoder().encode(raw).byteLength > 120 * 1024) {
      return json({ ok: false, error: "Empty or oversized body" }, 413);
    }

    let update;
    try {
      update = JSON.parse(raw);
    } catch {
      return json({ ok: false, error: "Invalid JSON" }, 400);
    }

    // Diagnostic requests are forwarded synchronously and are NOT placed in the Telegram queue.
    if (update && update.action === "health") {
      return await forwardHealth(env, raw);
    }

    if (!update || !Number.isSafeInteger(update.update_id)) {
      return json({ ok: false, error: "Telegram update_id is missing" }, 400);
    }

    try {
      // Telegram receives success only after durable queue acceptance.
      await env.CARGO_UPDATES.send({ raw, updateId: update.update_id, acceptedAt: Date.now() });
      return json({ ok: true, queued: true, update_id: update.update_id }, 200);
    } catch (error) {
      // Non-2xx makes Telegram retry the webhook instead of losing the update.
      return json({ ok: false, error: "Queue write failed" }, 503);
    }
  },

  async queue(batch, env) {
    for (const message of batch.messages) {
      try {
        const payload = message.body;
        if (!payload || typeof payload.raw !== "string") {
          // Malformed queue item: retry to DLQ rather than silently discarding it.
          message.retry({ delaySeconds: 30 });
          continue;
        }

        const response = await postToGas(env, payload.raw);
        const text = await response.text();
        let result;
        try {
          result = JSON.parse(text);
        } catch {
          throw new Error(`GAS returned non-JSON HTTP ${response.status}: ${text.slice(0, 250)}`);
        }

        if (!response.ok || result.ok !== true) {
          throw new Error(`GAS rejected update ${payload.updateId}; HTTP ${response.status}; ${JSON.stringify(result).slice(0, 350)}`);
        }

        message.ack();
      } catch (error) {
        console.error("Cargo queue delivery failed", String(error));
        message.retry({ delaySeconds: 30 });
      }
    }
  }
};

async function forwardHealth(env, raw) {
  try {
    const response = await postToGas(env, raw);
    const text = await response.text();
    return new Response(text, {
      status: response.status,
      headers: {
        "Content-Type": response.headers.get("Content-Type") || "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    return json({ ok: false, error: "GAS health request failed", details: String(error) }, 502);
  }
}

async function postToGas(env, raw) {
  const target = new URL(env.GAS_URL);
  target.searchParams.set("s", env.SECRET);
  return fetch(target.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw,
    redirect: "follow",
    signal: AbortSignal.timeout(25000)
  });
}

function json(value, status) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
