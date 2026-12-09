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

test("webhook refuses delivery when the update queue is not configured", async () => {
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

test("queue consumer retries when runtime secrets are missing", async () => {
  let retryOptions = null;
  let acked = false;
  const message = {
    id: "synthetic-message",
    body: { update_id: 456 },
    attempts: 1,
    ack() { acked = true; },
    retry(options) { retryOptions = options; }
  };
  await worker.queue({ messages: [message] }, {}, ctx);
  assert.equal(acked, false);
  assert.deepEqual(retryOptions, { delaySeconds: 5 });
});

import { __test } from "./worker.js";

test("history PDF HTML preserves bilingual text, source fields, and escapes client data", () => {
  const t = {
    histTitle:"История посылок",histClient:"Клиент",histPeriod:"Период",histGenerated:"Сформировано",fio:"Имя",
    histCols:{no:"№",date:"Дата",batch:"Партия",track:"Трек",weight:"Вес, кг",amount:"Сумма, сом",status:"Статус"},
    histTotals:{count:"Посылок за период",weight:"Общий вес, кг",sum:"Сумма за период, сом",left:"Не выдано, сом",debt:"Долг по всем партиям, сом"},
    histWaiting:"ждёт выдачи",histIssued:"выдан",histDebt:"в долг"
  };
  const html=__test.historyHtml("0194",{full_name:"Иван <Тест>"},new Date("2026-12-01T00:00:00Z"),new Date("2026-12-07T17:59:59Z"),[
    {received_at:"2026-12-02T00:00:00Z",batch_name:"Партия 12",tracking_code:"ABC123456",weight_kg:1.25,amount:318.75,issued:false,status:"waiting"}
  ],"ru",t,{weight:1.25,sum:318.75,left:318.75,debt:100});
  assert.match(html,/Иван &lt;Тест&gt;/);
  assert.match(html,/ABC123456/);
  assert.match(html,/Долг по всем партиям/);
  assert.match(html,/ждёт выдачи/);
  assert.doesNotMatch(html,/<Тест>/);
});

test("history PDF renderer requires the browser binding and validates PDF bytes", async () => {
  await assert.rejects(() => __test.renderHistoryPdf({}, "<p>test</p>"), /Browser binding/);
  const blob=await __test.renderHistoryPdf({BROWSER:{quickAction:async (action,args)=>{
    assert.equal(action,"pdf");
    assert.match(args.html,/PDF fixture/);
    return new Response(new Uint8Array([37,80,68,70,45,49]),{status:200});
  }}}, "<p>PDF fixture</p>");
  assert.equal(blob.size,6);
});

test("custom history end date includes the full final second", () => {
  const end=__test.parseHistoryDate("09.12.2026",true);
  assert.equal(new Date(end).toISOString(),"2026-12-09T17:59:59.999Z");
});

test("history period includes milliseconds at the end of the current local day", () => {
  const [,end]=__test.historyPeriod("7d");
  assert.equal(new Date(end).getUTCMilliseconds(),999);
});

test("Kyrgyz PDF labels remain in UTF-8 HTML", () => {
  const t = {
    histTitle:"Посылкалар тарыхы",histClient:"Кардар",histPeriod:"Мезгил",histGenerated:"Түзүлгөн күнү",fio:"Аты",
    histCols:{no:"№",date:"Датасы",batch:"Партия",track:"Трек",weight:"Салмагы, кг",amount:"Суммасы, сом",status:"Абалы"},
    histTotals:{count:"Мезгилдеги посылка",weight:"Жалпы салмак, кг",sum:"Мезгил боюнча сумма, сом",left:"Берилбеген, сом",debt:"Бардык партиялар боюнча карыз, сом"},
    histWaiting:"берүүнү күтүүдө",histIssued:"берилди",histDebt:"карызга"
  };
  const html=__test.historyHtml("0194",{full_name:"Тест кардар"},new Date("2026-12-01T00:00:00Z"),new Date("2026-12-07T17:59:59.999Z"),[
    {received_at:"2026-12-02T00:00:00Z",batch_name:"Партия 12",tracking_code:"KG123456",weight_kg:1,amount:255,issued:true,status:"issued"}
  ],"ky",t,{weight:1,sum:255,left:0,debt:0});
  assert.match(html,/Посылкалар тарыхы/);
  assert.match(html,/Кардар/);
  assert.match(html,/берилди/);
});
