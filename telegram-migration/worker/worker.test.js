import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

const ctx = { waitUntil() {} };

test("health endpoint is available without secrets", async () => {
  const res = await worker.fetch(new Request("https://worker.test/health"), {}, ctx);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "cargo-telegram-migration-test");
});

test("unknown paths are rejected", async () => {
  const res = await worker.fetch(new Request("https://worker.test/"), {}, ctx);
  assert.equal(res.status, 404);
});

test("webhook rejects requests without the dedicated secret", async () => {
  const res = await worker.fetch(new Request("https://worker.test/webhook", { method: "POST", body: "{}" }), {}, ctx);
  assert.equal(res.status, 401);
});

test("webhook does not process until runtime secrets exist", async () => {
  const res = await worker.fetch(new Request("https://worker.test/webhook", {
    method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": "test-secret", "content-type": "application/json" }, body: "{}"
  }), { WEBHOOK_SECRET: "test-secret" }, ctx);
  assert.equal(res.status, 503);
});

test("internal notification endpoints reject requests without internal secret", async () => {
  const res = await worker.fetch(new Request("https://worker.test/internal/notify-batch", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ batch_name: "test" })
  }), {}, ctx);
  assert.equal(res.status, 401);
});

test("webhook rejects a mismatched secret before parsing updates", async () => {
  const res = await worker.fetch(new Request("https://worker.test/webhook", {
    method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": "wrong-secret", "content-type": "application/json" }, body: "{"
  }), { WEBHOOK_SECRET: "right-secret" }, ctx);
  assert.equal(res.status, 401);
});

test("internal notification route requires runtime secrets after auth", async () => {
  const res = await worker.fetch(new Request("https://worker.test/internal/notify-batch", {
    method: "POST", headers: { "X-Cargo-Internal-Secret": "right-secret", "content-type": "application/json" }, body: JSON.stringify({ batch_name: "TEST" })
  }), { INTERNAL_API_SECRET: "right-secret" }, ctx);
  assert.equal(res.status, 503);
});

test("webhook enqueues an update and acknowledges Telegram immediately", async () => {
  let sent = null;
  const res = await worker.fetch(new Request("https://worker.test/webhook", {
    method: "POST",
    headers: { "X-Telegram-Bot-Api-Secret-Token": "queue-secret", "content-type": "application/json" },
    body: JSON.stringify({ update_id: 123, message: { chat: { id: 456 }, text: "/start" } })
  }), {
    WEBHOOK_SECRET: "queue-secret",
    UPDATES_QUEUE: { send: async (body, options) => { sent = { body, options }; } }
  }, ctx);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).queued, true);
  assert.equal(sent.body.update_id, 123);
  assert.equal(sent.options.contentType, "json");
});
