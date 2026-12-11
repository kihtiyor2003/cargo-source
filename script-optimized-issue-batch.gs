// Карго: приёмка, выдача, отчёты. Вставь весь файл в Apps Script и запусти setup.
// Каждая партия живёт на своей вкладке «Партия N».
const PREFIX = "7777-";
const SHEET_SET = "Настройки";
const SHEET_PREFIX = "Партия ";   // старые вкладки партий (после слияния скрыты)
const SHEET_ALL = "Посылки";   // единый лист прошлой версии: при первом запуске раскладывается обратно по партиям
const SHEET_IDX = "Невыданные";
const PCOLS = 11; // + J «Оплата», K «Дата оплаты»
const COLS = 9; // A..I: Дата, Партия, Клиент, Трек, Вес, Полка, Цена, Стоимость, Выдан
const DATE_FMT = "dd.MM.yyyy HH:mm";

function onOpen() {
  SpreadsheetApp.getUi().createMenu("Карго")
    .addItem("Отчёты по текущей партии", "reportsCurrent")
    .addItem("Отчёты по другой партии…", "reportsAsk")
    .addItem("Отправить уведомления по партии", "notifyMenu")
    .addItem("Подключить Telegram-бота", "installBot")
    .addItem("Напоминания: отправить сейчас", "remindMenu")
    .addItem("Список для звонков", "callMenu")
    .addSeparator()
    .addItem("Упорядочить партию по кодам…", "sortMenu")
    .addItem("Контакты: добавить коды из посылок", "syncContacts")
    .addItem("Применить минимум по партии…", "applyMinMenu")
    .addItem("Пересобрать «Невыданные»", "rebuildIdxMenu")
    .addItem("Сбросить кэш", "dropCachesMenu")
    .addItem("Кому не доставлено", "undeliveredMenu")
    .addItem("Тест скорости бота…", "loadTestMenu")
    .addItem("Обновить коды в «Чаты»", "syncChatCodes")
    .addItem("Исправить русские буквы в треках", "fixTracksMenu")
    .addItem("Проверить похожие коды (31 и 0031)", "similarCodes")
    .addItem("Разложить «Посылки» по вкладкам партий", "splitMenu")
    .addItem("Скрыть лишние листы", "hideTech")
    .addItem("Показать лист…", "showSheetMenu")
    .addItem("Журнал: перенести старое в архив", "archiveJournalMenu")
    .addItem("Бот: проверить связь", "botInfo")
    .addItem("Бот: вернуть опрос (если webhook не работает)", "botPollMode")
    .addItem("Контакты: очистить имена от цифр", "cleanContactNames")
    .addItem("Должники", "debtMenu")
    .addItem("Касса за сегодня", "cashMenu")
    .addItem("Статистика", "statsMenu")
    .addItem("История за период…", "historyAsk")
    .addItem("Резервная копия сейчас", "backupMenu")
    .addToUi();
}

function tz() { return Session.getScriptTimeZone(); }
const CYR = { "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X", "У": "Y" };
function norm(t) {   // трек: верхний регистр, без пробелов, русские буквы-двойники заменены латинскими
  return String(t || "").toUpperCase().replace(/\s/g, "").replace(/[АВЕКМНОРСТХУ]/g, ch => CYR[ch]);
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fmtDate(x) { return Utilities.formatDate(new Date(x), tz(), DATE_FMT); }
// код клиента как текст: ноль в начале значим (31 и 0031 — разные клиенты)
function clientNum(s) { const p = String(s).split("-"); return p[p.length - 1].replace(/\D/g, ""); }
function cmpKey(a, b) { return (Number(a) - Number(b)) || (a < b ? -1 : a > b ? 1 : 0); }
function calcCost(kg, price) { return Math.round((kg * price + 1e-9) * 100) / 100; }   // минимум на партию клиента: applyMinBatch
function isMin(v) { return Number(v[4]) * Number(v[6]) < Number(v[7]) - 0.004; }

// ---------- Защита: сотрудники, ключи, журнал ----------
let ACTOR = "";

function say(m) { try { SpreadsheetApp.getUi().alert(m); } catch (e) { Logger.log(m); } }

function journalSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Журнал");
  if (!sh) {
    sh = ss.insertSheet("Журнал");
    sh.getRange("A:D").setNumberFormat("@");
    sh.getRange(1, 1, 1, 4).setValues([["Время", "Кто", "Действие", "Детали"]]).setFontWeight("bold");
    sh.setFrozenRows(1); sh.setColumnWidth(1, 130); sh.setColumnWidth(4, 500);
  }
  return sh;
}
function logAct(action, details) {
  try { journalSheet().appendRow([fmtDate(new Date()), ACTOR || "", action, String(details || "").slice(0, 500)]); } catch (e) {}
}
function journalFor(d, res) {
  if (!res || !res.ok) return;
  const a = d.action;
  if (a === "add") logAct("приём", PREFIX + String(d.client || "") + " · " + norm(d.track) + " · " + d.grams + " г · полка " + (d.shelf || ""));
  else if (a === "fix") logAct("исправлен вес", norm(d.track) + " → " + d.grams + " г");
  else if (a === "issue") logAct("выдача", (d.changes || []).map(x => (x.issue ? (x.pay === "debt" ? "выдан в долг " : "выдан ") : "снята выдача ") + norm(x.track)).join(", "));
  else if (a === "pay") logAct("оплата принята", (d.changes || []).map(x => norm(x.track)).join(", "));
  else if (a === "newbatch") logAct("новая партия", String(d.name || ""));
  else if (a === "contacts") logAct("импорт контактов", JSON.stringify(res));
  else if (a === "notify") logAct("уведомления по партии", String(d.batch || ""));
  else if (a === "pdfstep") logAct("PDF клиентам", "партия " + String(d.batch || "") + ": отправлено " + res.sent + ", уже были " + res.skipped + ", без бота " + res.noBot + ", ошибок " + res.errors);
  else if (a === "history") logAct("история за период", String(d.from || "") + " — " + String(d.to || "") + ": " + res.count + " шт.");
}

function ensureStaff(ss) {
  if (ss.getSheetByName("Сотрудники")) return;
  const st = ss.getSheetByName(SHEET_SET);
  const sh = ss.insertSheet("Сотрудники");
  sh.getRange("A:D").setNumberFormat("@");
  sh.getRange(1, 1, 1, 4).setValues([["Имя", "Ключ", "Роль (админ или сотрудник)", "Активен (да или нет)"]]).setFontWeight("bold");
  const old = String(st.getRange("B6").getValue() || "").trim();
  const key = old && old.charAt(0) !== "(" ? old : Utilities.getUuid().replace(/-/g, "").slice(0, 8);
  sh.getRange(2, 1, 1, 4).setValues([["Админ", key, "админ", "да"]]);
  sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 140); sh.setColumnWidth(3, 210); sh.setColumnWidth(4, 160);
  st.getRange("B6").setValue("(ключи теперь на листе «Сотрудники»)");
}

function staffRows(fresh) {   // лист «Сотрудники», кэш 5 минут
  let v = fresh ? null : cget("staff");
  if (!v) {
    const sh = SpreadsheetApp.getActive().getSheetByName("Сотрудники"), n = sh ? sh.getLastRow() : 0;
    v = n >= 2 ? sh.getRange(2, 1, n - 1, 4).getValues() : [];
    cput("staff", v, 300);
  }
  return v;
}

function auth(d) {
  const key = String(d.key || "").trim(), cache = CacheService.getScriptCache(), f0 = Number(cache.get("authfail") || 0);
  if (key) {
    for (const fresh of (f0 < 20 ? [false, true] : [false])) {   // при подборе ключей лист больше не читаем
      for (const r of staffRows(fresh)) {
        if (String(r[1]).trim() === key && String(r[3]).trim().toLowerCase() === "да")
          return { name: String(r[0]).trim() || "Сотрудник", admin: String(r[2]).trim().toLowerCase().indexOf("админ") === 0 };
      }
    }
  }
  cache.put("authfail", String(f0 + 1), 600);   // счётчик неудачных ключей (без пауз)
  return null;
}

// вход клиента: последние 4 цифры телефона из листа «Контакты»
function pinMatches(num, pin) {
  const p = String(pin || "").replace(/\D/g, "");
  const m = contactsMap()[num];
  return p.length === 4 && !!m && m.phones.some(ph => String(ph).replace(/\D/g, "").slice(-4) === p);
}
function pinCheck(num, pin) {
  const cache = CacheService.getScriptCache(), k = "pin" + num, f = Number(cache.get(k) || 0);
  if (f >= 5) return "locked";
  if (pinMatches(num, pin)) return "ok";
  cache.put(k, String(f + 1), 900);   // только счётчик попыток: после 5 неудач блокировка на 15 минут
  return "bad";
}

// личная ссылка клиента: открывает его посылки без ввода кода и цифр телефона
function clientToken(num) {
  const props = PropertiesService.getScriptProperties();
  let sec = props.getProperty("clientSecret");
  if (!sec) { sec = Utilities.getUuid() + Utilities.getUuid(); props.setProperty("clientSecret", sec); }
  const sig = Utilities.computeHmacSha256Signature("client:" + num, sec);
  return sig.map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("").slice(0, 24);
}
function personalLink(page, k) {
  if (!page) return "";
  const num = clientNum(k);
  return page + (page.indexOf("#") < 0 ? "#" : "&") + "c=" + num + "&t=" + clientToken(num);
}

// ---------- Порядок в партии, имена, резервные копии ----------
function sortBatchSheet(batch) {
  const sh = getBatchSheet(batch, false);
  if (!sh) return;
  const n = sh.getLastRow();
  if (n < 3) return;
  const rng = sh.getRange(2, 1, n - 1, COLS), v = rng.getValues();
  v.sort((a, b) => cmpKey(clientNum(a[2]), clientNum(b[2])) || new Date(a[0]) - new Date(b[0]));
  rng.setValues(v);
  idxReindex(batch);
}
function sortMenu() { const b = askBatch("Упорядочить партию"); if (!b) return; sortBatchSheet(b); say("Партия «" + b + "» упорядочена по кодам клиентов."); }

function cleanName(s) {   // из имени убираем код и цифры; остаются только слова
  const t = String(s || "").replace(/[BbВв]?\s*7777\s*-?\s*\d+/g, " ").replace(/[\d+()\-_.]+/g, " ").replace(/\s+/g, " ").trim();
  return (t.match(/[A-Za-zА-Яа-яЁёӨөҮүҢң]/g) || []).length >= 2 ? t : "";
}
function cleanContactNames() {
  const sh = contactsSheet(), n = sh.getLastRow();
  let c = 0;
  if (n >= 2) {
    const rng = sh.getRange(2, 2, n - 1, 1), v = rng.getValues();
    v.forEach(r => { const nm = cleanName(r[0]); if (nm !== String(r[0])) { r[0] = nm; c++; } });
    rng.setValues(v);
  }
  say("Имён очищено от цифр: " + c);
}

function backupNow() {
  const ss = SpreadsheetApp.getActive();
  const it = DriveApp.getFoldersByName("Карго — резервные копии");
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder("Карго — резервные копии");
  DriveApp.getFileById(ss.getId()).makeCopy("Копия " + Utilities.formatDate(new Date(), tz(), "yyyy-MM-dd HH:mm"), folder);
  const files = [], fi = folder.getFiles();
  while (fi.hasNext()) files.push(fi.next());
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated());
  files.slice(30).forEach(f => f.setTrashed(true));   // хранятся последние 30 копий
}
function backupMenu() { backupNow(); say("Копия таблицы сохранена на Google Диске, папка «Карго — резервные копии»."); }
function installBackup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "backupNow").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("backupNow").timeBased().everyDays(1).atHour(3).create();
}

// ---------- Вкладки партий ----------
function initLogSheet(sh) {
  try { sh.getRange("A1:K1").setValues([["Дата", "Партия", "Клиент", "Трек", "Вес, кг", "Полка", "Цена за кг", "Стоимость", "Выдан", "Оплата", "Дата оплаты"]]).setFontWeight("bold"); } catch (e) {}
  [["A", DATE_FMT], ["B", "@"], ["C", "@"], ["D", "@"], ["E", "0.000"], ["F", "@"], ["G", "0.00"], ["H", "0.00"], ["I", DATE_FMT], ["J", "@"], ["K", DATE_FMT]]
    .forEach(p => { try { sh.getRange(p[0] + "2:" + p[0]).setNumberFormat(p[1]); } catch (e) {} });
  try { sh.setFrozenRows(1); } catch (e) {}
  try { sh.setColumnWidth(1, 125); sh.setColumnWidth(3, 90); sh.setColumnWidth(4, 160); sh.setColumnWidth(9, 125); } catch (e) {}
}

function batchSheetName(batch) { return SHEET_PREFIX + String(batch).replace(/[\/\\?*\[\]:]/g, "-").slice(0, 60); }

function rawBatchSheet(batch, create) {
  const ss = SpreadsheetApp.getActive(), nm = batchSheetName(batch);
  let sh = ss.getSheetByName(nm);
  if (!sh && create) { sh = ss.insertSheet(nm); initLogSheet(sh); }
  return sh;
}

function getBatchSheet(batch, create) { ensureSplit(); return rawBatchSheet(batch, create); }

function logSheets() {   // вкладки партий; признак — «Партия» в B1, пустой или испорченный заголовок A1 чинится сам
  ensureSplit();
  return SpreadsheetApp.getActive().getSheets().filter(s => {
    const name = s.getName();
    // Резервные вкладки-копии не являются рабочими партиями и не участвуют в поиске/индексе.
    if (name.indexOf(SHEET_PREFIX) !== 0 || /\\(копия\\)$/i.test(name) || s.getRange("B1").getValue() !== "Партия") return false;
    if (s.getRange("A1").getValue() !== "Дата") { try { s.getRange("A1").setValue("Дата").setFontWeight("bold"); } catch (e) {} }
    return true;
  });
}

function batchList() {   // названия партий, новые первыми
  return SpreadsheetApp.getActive().getSheets().filter(s =>
    s.getName().indexOf(SHEET_PREFIX) === 0 && !/\\(копия\\)$/i.test(s.getName()))
    .map(s => s.getName().slice(SHEET_PREFIX.length)).reverse();
}

function batchRows(batch, w) {   // посылки одной партии (колонки A..w)
  const sh = getBatchSheet(batch, false), n = sh ? sh.getLastRow() : 0;
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, w).getValues().filter(r => String(r[3]).trim());
}

// единый лист «Посылки» (если остался от слияния) -> обратно по вкладкам партий; выполняется один раз
function ensureSplit() {
  const ss = SpreadsheetApp.getActive(), all = ss.getSheetByName(SHEET_ALL);
  if (!all || all.getRange("B1").getValue() !== "Партия") return;
  try { backupNow(); } catch (e) {}
  const n = all.getLastRow(), by = {};
  if (n >= 2) all.getRange(2, 1, n - 1, PCOLS).getValues().forEach(r => {
    if (String(r[3]).trim()) (by[String(r[1])] = by[String(r[1])] || []).push(r);
  });
  Object.keys(by).forEach(b => {
    const sh = rawBatchSheet(b, true), last = sh.getLastRow();
    if (sh.isSheetHidden()) sh.showSheet();
    if (last >= 2) sh.getRange(2, 1, last - 1, PCOLS).clearContent();
    ensureRows(sh, by[b].length + 1);
    sh.getRange(2, 1, by[b].length, PCOLS).setValues(by[b]);
  });
  all.setName("Посылки (архив " + Utilities.formatDate(new Date(), tz(), "dd.MM HH-mm") + ")");
  try { all.hideSheet(); } catch (e) {}
  rebuildIdx();
}

function splitMenu() {
  const a = SpreadsheetApp.getActive().getSheetByName(SHEET_ALL);
  if (!a || a.getRange("B1").getValue() !== "Партия") return say("Единого листа «Посылки» нет.");
  ensureSplit();
  say("Готово: посылки разложены по вкладкам партий.");
}

// ---------- Лист «Невыданные»: быстрый индекс (ждут выдачи, в долг, выданные за последние дни) ----------
const IDX_DAYS = 3;

function ensureRows(sh, n) {   // в листе должно быть минимум n строк (по умолчанию их 1000)
  const mx = sh.getMaxRows();
  if (mx < n) sh.insertRowsAfter(mx, n - mx + 100);
}

function idxSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_IDX);
  if (!sh) {
    sh = ss.insertSheet(SHEET_IDX);
    sh.getRange("A:D").setNumberFormat("@"); sh.getRange("G:G").setNumberFormat(DATE_FMT); sh.getRange("J:J").setNumberFormat(DATE_FMT);
    sh.getRange("A1:J1").setValues([["Клиент", "Трек", "Партия", "Полка", "Вес, кг", "Сумма", "Принято", "Статус", "Строка", "Дата выдачи/оплаты"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
    rebuildIdx(sh);
  }
  return sh;
}

function idxDoneSheet() {   // выданные за последние дни: хранятся отдельно от ждущих выдачи, на случай ошибок
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Выданные недавно");
  if (!sh) {
    sh = ss.insertSheet("Выданные недавно");
    sh.getRange("A:D").setNumberFormat("@"); sh.getRange("G:G").setNumberFormat(DATE_FMT); sh.getRange("J:J").setNumberFormat(DATE_FMT);
    sh.getRange("A1:J1").setValues([["Клиент", "Трек", "Партия", "Полка", "Вес, кг", "Сумма", "Принято", "Статус", "Строка", "Дата выдачи/оплаты"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function idxRec(v, row, b) {   // строка индекса или null, если посылка давно выдана и оплачена
  const tr = String(v[3]).trim();
  if (!tr) return null;
  let st, dt = "";
  if (!v[8]) st = "ждёт";
  else if (String(v[9]) === "долг") { st = "долг"; dt = v[8]; }
  else {
    dt = v[10] ? new Date(v[10]) : new Date(v[8]);
    if (dt < new Date(Date.now() - IDX_DAYS * 86400000)) return null;
    st = String(v[9]) === "оплачено" ? "оплачено" : "выдан";
  }
  return [String(v[2]), tr, b, String(v[5] || ""), Number(v[4]), Number(v[7]), v[0], st, row, dt];
}

function rebuildIdx(sh) {   // полная пересборка по всем вкладкам партий
  sh = sh || idxSheet();
  const rows = [], done = [], errs = [];
  logSheets().forEach(s => {
    const n = s.getLastRow(), b = s.getName().slice(SHEET_PREFIX.length);
    if (n < 2) return;
    try {
      s.getRange(2, 1, n - 1, Math.min(PCOLS, s.getMaxColumns())).getValues().forEach((v, i) => {
        const rec = idxRec(v, i + 2, b);
        if (!rec) return;
        if (rec[7] === "ждёт" || rec[7] === "долг") rows.push(rec); else done.push(rec);
      });
    } catch (e) { errs.push("«" + s.getName() + "»: " + e.message); }
  });
  rebuildIdx.errs = errs;
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, 10).clearContent();
  ensureRows(sh, rows.length + 1);
  if (rows.length) sh.getRange(2, 1, rows.length, 10).setValues(rows);
  const ixd = idxDoneSheet(), ld = ixd.getLastRow();
  if (ld >= 2) ixd.getRange(2, 1, ld - 1, 10).clearContent();
  ensureRows(ixd, done.length + 1);
  if (done.length) ixd.getRange(2, 1, done.length, 10).setValues(done);
  cdel("ix");
  return rows.length;
}
function nightlyIdx() {   // ночью: индекс, журнал в архив, лишние листы скрыть
  rebuildIdx();
  try { archiveJournal(); } catch (e) { logAct("ошибка архива журнала", e.message); }
  try { hideTech(); } catch (e) {}
}
function rebuildIdxMenu() {
  try {
    const n = rebuildIdx(), e = rebuildIdx.errs || [];
    say("Лист «Невыданные» пересобран. Строк: " + n + (e.length ? "\nПропущено из-за ошибок:\n" + e.join("\n") : ""));
  } catch (err) { say("Ошибка пересборки: " + err.message); }
}

function idxFindRow(ix, track, batch) {
  const n = ix.getLastRow();
  if (n < 2) return 0;
  const v = ix.getRange(2, 2, n - 1, 2).getValues(), t = norm(track);
  for (let i = v.length - 1; i >= 0; i--) if (norm(v[i][0]) === t && String(v[i][1]) === String(batch)) return i + 2;
  return 0;
}

function idxSafe(sh, row) {   // сбой индекса не должен ломать приём и выдачу: пишем в журнал, пересборка починит
  try { idxUpsert(sh, row); } catch (e) { logAct("ошибка индекса", sh.getName() + " строка " + row + ": " + e.message); }
  cdel("ix");
}

function idxUpsert(sh, row) {   // после записи в партии: ждёт/долг -> «Невыданные», выдан/оплачен -> «Выданные недавно», старое -> удалить
  const ix = idxSheet(), ixd = idxDoneSheet(), b = sh.getName().slice(SHEET_PREFIX.length);
  const v = sh.getRange(row, 1, 1, PCOLS).getValues()[0], rec = idxRec(v, row, b);
  const atP = idxFindRow(ix, v[3], b), atD = idxFindRow(ixd, v[3], b);
  if (!rec) { if (atP) ix.deleteRow(atP); if (atD) ixd.deleteRow(atD); return; }
  const pending = rec[7] === "ждёт" || rec[7] === "долг";
  const tgt = pending ? ix : ixd, at = pending ? atP : atD, other = pending ? ixd : ix, atO = pending ? atD : atP;
  ensureRows(tgt, at || tgt.getLastRow() + 1);
  tgt.getRange(at || tgt.getLastRow() + 1, 1, 1, 10).setValues([rec]);
  if (atO) other.deleteRow(atO);
}

function idxReindex(batch) {   // после сортировки партии: новые номера строк в обоих листах
  const sh = getBatchSheet(batch, false), n = sh ? sh.getLastRow() : 0;
  if (n < 2) return;
  const rowOf = {};
  sh.getRange(2, 4, n - 1, 1).getValues().forEach((r, i) => { rowOf[norm(r[0])] = i + 2; });
  [idxSheet(), idxDoneSheet()].forEach(ix => {
    const m = ix.getLastRow();
    if (m < 2) return;
    const v = ix.getRange(2, 2, m - 1, 8).getValues();   // B..I
    let changed = false;
    const col = v.map(r => {
      if (String(r[1]) === String(batch)) { const nr = rowOf[norm(r[0])]; if (nr && nr !== r[7]) { changed = true; return [nr]; } }
      return [r[7]];
    });
    if (changed) { ix.getRange(2, 9, m - 1, 1).setValues(col); cdel("ix"); }
  });
}

function readRows(sh, rows, w) {   // rows: отсортированные номера строк -> {номер: значения}
  const out = {};
  let s = 0;
  while (s < rows.length) {
    let e = s;
    while (e + 1 < rows.length && rows[e + 1] - rows[e] <= 3) e++;
    const first = rows[s], v = sh.getRange(first, 1, rows[e] - first + 1, w).getValues();
    for (let j = s; j <= e; j++) out[rows[j]] = v[rows[j] - first];
    s = e + 1;
  }
  return out;
}

function idxAll() {   // «Невыданные» + «Выданные недавно»: строки A..J, кэш 3 минуты
  let a = cget("ix");
  if (!a) {
    a = [];
    [idxSheet(), idxDoneSheet()].forEach(ix => {
      const n = ix.getLastRow();
      if (n >= 2) ix.getRange(2, 1, n - 1, 10).getValues().forEach(r => { if (String(r[1]).trim()) a.push(r); });
    });
    cput("ix", a, 180);
  }
  return a.map(r => { const e = r.slice(); if (e[6]) e[6] = new Date(e[6]); if (e[9]) e[9] = new Date(e[9]); return e; });
}

function idxEntries(num) {   // строки клиента из снимка индекса
  return num ? idxAll().filter(e => clientNum(e[0]) === num) : [];
}

function activeParcels(num) {   // как allParcels, но только по индексу: ждут выдачи, в долг, выданные недавно
  const by = {}, res = [];
  idxEntries(num).forEach(e => { (by[String(e[2])] = by[String(e[2])] || []).push(e); });
  Object.keys(by).forEach(b => {
    const sh = rawBatchSheet(b, false);
    if (!sh) return;
    const last = sh.getLastRow();
    const rows = by[b].map(e => Number(e[8])).filter(r => r >= 2 && r <= last).sort((x, y) => x - y).filter((r, i, a) => i === 0 || r !== a[i - 1]);
    const m = readRows(sh, rows, PCOLS);
    const added = new Set(); // одна посылка = одна запись на партию + трек, даже если индекс продублирован
    by[b].forEach(e => {
      const track = norm(e[1]);
      const key = String(b) + "\\u0000" + track;
      if (!track || added.has(key)) return;
      let row = Number(e[8]), v = m[row];
      if (!v || norm(v[3]) !== track) {   // индекс устарел: ищем по треку
        const f = findRow(sh, track);
        if (!f) return;
        row = f.row; v = f.v;
      }
      added.add(key);
      res.push({ sh: sh.getName(), row: row, v: v });
    });
  });
  res.sort((a, b) => (a.v[8] ? 1 : 0) - (b.v[8] ? 1 : 0) || new Date(a.v[0]) - new Date(b.v[0]));
  return res;
}

function rowsByClient(sh, num) {   // [{row, v}] по коду клиента: сначала читаем только колонку C
  const n = sh.getLastRow(), res = [];
  if (n < 2) return res;
  const cc = sh.getRange(2, 3, n - 1, 1).getValues(), idx = [];
  for (let i = 0; i < cc.length; i++) if (clientNum(cc[i][0]) === num) idx.push(i + 2);
  let s = 0;
  while (s < idx.length) {
    let e = s;
    while (e + 1 < idx.length && idx[e + 1] - idx[e] <= 3) e++;
    const first = idx[s], v = sh.getRange(first, 1, idx[e] - first + 1, PCOLS).getValues();
    for (let j = s; j <= e; j++) res.push({ row: idx[j], v: v[idx[j] - first] });
    s = e + 1;
  }
  return res;
}

function rowsByTrack(sh, t, limit) {   // совпадение по последним символам трека
  const n = sh.getLastRow(), res = [];
  if (n < 2) return res;
  const tc = sh.getRange(2, 4, n - 1, 1).getValues();
  for (let i = 0; i < tc.length && res.length < limit; i++) {
    const x = norm(tc[i][0]);
    if (x && x.slice(-t.length) === t) res.push(sh.getRange(i + 2, 1, 1, PCOLS).getValues()[0]);
  }
  return res;
}

function askBatch(title) {
  const ui = SpreadsheetApp.getUi(), b = cfg().batch;
  const r = ui.prompt(title, "Партия (пусто = текущая «" + b + "»). Есть: " + batchList().slice(0, 10).join(", "), ui.ButtonSet.OK_CANCEL);
  return r.getSelectedButton() === ui.Button.OK ? (r.getResponseText().trim() || b) : null;
}

const SHEETS_KEEP = ["Невыданные", "Напоминания", "Журнал", "Сотрудники", "Контакты", "Настройки", "Позвонить"];

function hideTech() {   // видимыми остаются только рабочие листы, остальные скрыты
  const ss = SpreadsheetApp.getActive(), keep = ss.getSheetByName("Невыданные") || ss.getSheetByName("Настройки");
  if (keep) { try { if (keep.isSheetHidden()) keep.showSheet(); ss.setActiveSheet(keep); } catch (e) {} }
  ss.getSheets().forEach(sh => {
    try {
      if (SHEETS_KEEP.indexOf(sh.getName()) >= 0) { if (sh.isSheetHidden()) sh.showSheet(); }
      else if (!sh.isSheetHidden()) sh.hideSheet();
    } catch (e) {}
  });
}

function showSheetMenu() {   // вернуть скрытый лист (партию, отчёт, историю)
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive(), hid = ss.getSheets().filter(sh => sh.isSheetHidden()).slice(0, 40);
  if (!hid.length) return say("Скрытых листов нет.");
  const r = ui.prompt("Показать лист", "Номер листа:\n" + hid.map((sh, i) => (i + 1) + ". " + sh.getName()).join("\n"), ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const k = parseInt(r.getResponseText(), 10) - 1;  if (!(k >= 0 && k < hid.length)) return say("Нет такого номера.");  hid[k].showSheet(); ss.setActiveSheet(hid[k]);
}

// ---------- Журнал: в листе последние 3 дня, старое переносится в скрытый «Журнал (архив)», ничего не удаляется ----------
function parseStamp(v) {
  const m = String(v).match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]) : null;
}

function archiveJournal() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return 0;
  try {
    const sh = journalSheet(), n = sh.getLastRow();
    if (n < 2) return 0;
    const cut = new Date(Date.now() - 3 * 86400000), v = sh.getRange(2, 1, n - 1, 4).getValues();
    let k = 0;
    while (k < v.length) { const t = parseStamp(v[k][0]); if (t && t >= cut) break; k++; }   // записи идут по времени
    if (!k) return 0;
    const ss = SpreadsheetApp.getActive();
    let ar = ss.getSheetByName("Журнал (архив)");
    if (!ar) {
      ar = ss.insertSheet("Журнал (архив)");
      ar.getRange("A:D").setNumberFormat("@");
      ar.getRange(1, 1, 1, 4).setValues([["Время", "Кто", "Действие", "Детали"]]).setFontWeight("bold");
      ar.setFrozenRows(1); ar.setColumnWidth(1, 130); ar.setColumnWidth(4, 500);
      try { ar.hideSheet(); } catch (e) {}
    }
    const at = ar.getLastRow() + 1;
    ensureRows(ar, at + k);
    ar.getRange(at, 1, k, 4).setValues(v.slice(0, k));
    if (ar.getLastRow() < at + k - 1) return 0;   // не записалось — ничего не удаляем
    sh.deleteRows(2, k);
    return k;
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
function archiveJournalMenu() { say("Перенесено в «Журнал (архив)» записей: " + archiveJournal()); }

function similarCodes() {   // справка: коды с одинаковым числом, но разной записью (31 и 0031)
  const cnt = {}, g = {};
  Object.keys(contactsMap()).forEach(k => { cnt[k] = cnt[k] || 0; });
  allRows().forEach(r => { const k = clientNum(r[2]); if (k) cnt[k] = (cnt[k] || 0) + 1; });
  Object.keys(cnt).forEach(k => { (g[Number(k)] = g[Number(k)] || []).push(k); });
  const lines = Object.keys(g).filter(n => g[n].length > 1).map(n => g[n].map(k => k + " (посылок: " + cnt[k] + ")").join(" / "));
  say(lines.length ? "Похожие коды (разные клиенты):\n" + lines.slice(0, 40).join("\n") : "Похожих кодов нет.");
}

function syncContacts() {   // коды из посылок -> «Контакты»
  const cm = contactsMap(), add = [], seen = {};
  allRows().forEach(r => {
    const k = clientNum(r[2]);
    if (!k || cm[k] || seen[k]) return;
    seen[k] = 1; add.push([String(r[2]).split("-").pop(), "", ""]);
  });
  if (add.length) {
    const cs = contactsSheet(), r0 = cs.getLastRow() + 1;
    cs.getRange(r0, 1, add.length, 3).setNumberFormat("@").setValues(add);
    cdel("cm");
  }
  say("Добавлено кодов в «Контакты»: " + add.length);
}

// ---------- Установка ----------
function setup() {
  const ss = SpreadsheetApp.getActive();
  ensureSettings(ss);
  ensureStaff(ss);
  getBatchSheet(cfg().batch, true);
  idxSheet(); idxDoneSheet();
  installNightly();
  try { ss.getSheetByName(SHEET_SET).getRange("B12").setNumberFormat("@"); } catch (e) {}
  hideTech();
  logSheets().forEach(sh => { try { sh.getRange("J1:K1").setValues([["Оплата", "Дата оплаты"]]).setFontWeight("bold"); sh.getRange("J2:J").setNumberFormat("@"); sh.getRange("K2:K").setNumberFormat(DATE_FMT); } catch (e) {} });
  try { const cs = contactsSheet(); if (String(cs.getRange("D1").getValue()) !== "Цена за кг") cs.getRange("D1").setValue("Цена за кг").setFontWeight("bold"); } catch (e) {}
  try { installBackup(); } catch (e) { Logger.log("Резервные копии не включены: " + e); }
}

function ensureSettings(ss) {
  let st = ss.getSheetByName(SHEET_SET);
  if (!st) st = ss.insertSheet(SHEET_SET);
  const defs = [
    ["Текущая партия", 1, "меняется кнопкой «Новая партия» в приложении"],
    ["Цена за кг, сом", 255, "для новых посылок; в старых строках цена сохранена"],
    ["Пароль для новой партии", "", "пусто = без пароля"],
    ["Минимальная цена посылки, сом", 20, "если вес × цена меньше, берётся это значение"],
    ["Трек для клиентов (полный или 6)", "полный", "«6» = показывать только последние 6 цифр"],
    ["Ключ доступа", "", "вводится в приложении приёмки и выдачи: Настройки"],
    ["Токен Telegram-бота", "", "из @BotFather; никому не показывать"],
    ["Ссылка на страницу клиентов", "https://gorgeous-mochi-9672c3.netlify.app/client.html", "добавляется в уведомления"],
    ["Напоминание через (дней)", 7, "первое после приёма посылки, дальше с таким же интервалом"],
    ["Максимум напоминаний", 3, "после этого клиент попадает в «Список для звонков»"],
    ["Вход клиентов по 4 цифрам телефона (да или нет)", "да", "клиент вводит их один раз, дальше сайт запоминает; «нет» = достаточно кода"],
    ["Следующий код нового клиента", "", "пусто = самый большой код + 1; бот выдаёт коды из 4 цифр с нулями"],
    ["Видеоинструкция (file_id)", "", "заполняется ботом: админ-меню, «Загрузить видео»"],
    ["Адрес склада для клиентов", "广东省佛山市南海区里水镇和顺鹤峰1号仓315库 米B7777-{КОД}\n收货人 米先生\n13250150777", "бот отправляет ровно этот текст, вместо {КОД} подставляется код клиента"],
    ["Адрес ретранслятора вебхука (необязательно)", "", "ссылка Cloudflare Worker: быстрые ответы бота; пусто = вебхук напрямую"]
  ];
  defs.forEach((d, i) => {
    const r = i + 1;
    if (!st.getRange(r, 1).getValue()) st.getRange(r, 1).setValue(d[0]);
    if (st.getRange(r, 2).getValue() === "" && d[1] !== "") st.getRange(r, 2).setValue(d[1]);
    if (!st.getRange(r, 3).getValue()) st.getRange(r, 3).setValue(d[2]);
  });
  st.getRange("B1").setNumberFormat("@");
  st.getRange("B3").setNumberFormat("@");
  st.getRange("B6:B7").setNumberFormat("@");
  if (!st.getRange("B6").getValue()) st.getRange("B6").setValue(Utilities.getUuid().replace(/-/g, "").slice(0, 8));
  st.setColumnWidth(1, 250); st.setColumnWidth(3, 380);
}

// ---------- Кэш и блокировки ----------
// Кэш Google (CacheService) с разбиением на куски: значение не больше ~100 КБ. Записи скрипта сбрасывают нужные ключи,
// ручные правки таблицы подхватываются при следующем прогреве (раз в 5 минут) или через меню «Сбросить кэш».
function cget(key) {
  const cache = CacheService.getScriptCache(), n = Number(cache.get(key + "#n") || 0);
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + "#" + i);
  const got = cache.getAll(keys), parts = [];
  for (let i = 0; i < n; i++) { if (got[keys[i]] == null) return null; parts.push(got[keys[i]]); }
  try { return JSON.parse(parts.join("")); } catch (e) { return null; }
}
function cput(key, obj, ttl) {
  try {
    const cache = CacheService.getScriptCache(), str = JSON.stringify(obj), size = 30000, n = Math.ceil(str.length / size) || 1, kv = {};
    for (let i = 0; i < n; i++) kv[key + "#" + i] = str.substr(i * size, size);
    kv[key + "#n"] = String(n);
    cache.putAll(kv, ttl || 600);
  } catch (e) {}
}
const MEMO = {};   // значения на время одного запуска, чтобы не разбирать кэш по нескольку раз
function cdel(key) {
  delete MEMO[key];
  const cache = CacheService.getScriptCache(), n = Number(cache.get(key + "#n") || 0), ks = [key + "#n"];
  for (let i = 0; i < n; i++) ks.push(key + "#" + i);
  cache.removeAll(ks);
}
const CACHE_KEYS = ["st", "cm", "tg", "staff", "ix"];
function dropCaches() { CACHE_KEYS.forEach(k => cdel(k)); }
function dropCachesMenu() { dropCaches(); say("Кэш сброшен: настройки, контакты, привязки и «Невыданные» прочитаются заново."); }

let LOCK_DEPTH = 0;   // блокировка берётся один раз за запуск
function withLock(fn, wait) {
  if (LOCK_DEPTH > 0) return fn();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(wait || 15000)) throw new Error("Система занята, повторите");
  LOCK_DEPTH = 1;
  try { return fn(); } finally { LOCK_DEPTH = 0; try { lock.releaseLock(); } catch (e) {} }
}

function settingsVals() {   // «Настройки», колонка B1:B20, кэш 5 минут
  if (MEMO.st) return MEMO.st;
  let v = cget("st");
  if (!v) {
    v = SpreadsheetApp.getActive().getSheetByName(SHEET_SET).getRange("B1:B20").getValues().map(r => r[0]);
    cput("st", v, 300);
  }
  MEMO.st = v;
  return v;
}

function cfg() {
  const v = settingsVals();
  return {
    batch: String(v[0]).trim() || "1",
    price: Number(v[1]) || 0,
    pass: String(v[2] || ""),
    min: Number(v[3]) || 0,
    six: String(v[4]).indexOf("6") >= 0,
    key: String(v[5] || ""),
    page: String(v[7] || ""),
    remindDays: Number(v[8]) || 7,
    remindMax: Number(v[9]) || 3,
    pinOn: String(v[10] || "да").trim().toLowerCase() !== "нет"
  };
}

// ---------- API ----------
function doPost(e) {   // замер времени: долгие запросы (больше 5 с) пишутся в журнал
  const t0 = Date.now(), r = doPostMain(e), dt = Date.now() - t0;
  if (dt > 5000) { try { const q = JSON.parse(e.postData.contents); logAct("медленный запрос", (q.action || "бот") + ", " + dt + " мс"); } catch (x) {} }
  return r;
}

function doPostMain(e) {
  if (!e || !e.postData) return out({ ok: false, error: "Запускать нужно из приложения, а не из редактора" });
  try {
    const d = JSON.parse(e.postData.contents);
    // Безопасная проверка доступности: не обрабатывает сообщения и не меняет таблицы.
    if (d.action === "health") {
      const sec = PropertiesService.getScriptProperties().getProperty("tgSecret");
      if (!sec || !e.parameter || e.parameter.s !== sec) return out({ ok: false, error: "auth", route: "gas-health" });
      return out({ ok: true, route: "gas-health", elapsedMs: Date.now() - (Number(d.clientStartedAt) || Date.now()) });
    }
    if (d.update_id !== undefined) return handleWebhook(e, d);   // сообщение от Telegram
    const c = cfg();
    if (d.action === "clienthistory") return out(clientHistory(d, c));   // PDF истории для клиента
    if (d.action === "client") return out(clientView(d, c));           // открыто для клиентов (код + 4 цифры телефона)
    const who = auth(d);
    if (!who) return out({ ok: false, error: "key" });
    ACTOR = who.name;
    if (d.action === "timing") {
      const elapsed = Math.max(0, Math.round(Number(d.elapsedMs) || 0));
      logAct("диагностика клиент", String(d.label || "операция") + " · " + Math.max(0, Number(d.count) || 0) + " посылок · " + elapsed + " мс (браузер → ответ)");
      return out({ ok: true });
    }
    if (["newbatch", "contacts", "notify", "pdfstep", "pdfpreview", "history"].indexOf(d.action) >= 0 && !who.admin)
      return out({ ok: false, error: "Это действие доступно только админу" });
    if (d.action === "state") return out({ ok: true, batch: c.batch, batches: batchList(), price: c.price, min: c.min, name: who.name, admin: who.admin });
    if (d.action === "find") return out(findClient(d));
    if (d.action === "findtrack") return out(trackSearch(d.track));
    if (d.action === "shelf") return out(shelfFor(d));
    if (d.action === "pdfpreview") return out(pdfPreview(d, c));
    if (d.action === "history") { const hr = historyRange(d); journalFor(d, hr); return out(hr); }
    if (d.action === "pdfstep") { const pr = pdfStep(d, c); journalFor(d, pr); return out(pr); }
    // Рассылка вынесена из общей блокировки: Telegram API не должен останавливать приёмку и выдачу.
    if (d.action === "notify") {
      const nr = notifyBatch(String(d.batch || c.batch));
      journalFor(d, nr);
      return out(nr);
    }
    // Короткая общая блокировка только для операций с таблицами.
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return out({ ok: false, error: "Система занята другой операцией. Повторите через несколько секунд." });
    LOCK_DEPTH = 1;
    let res = null;
    try {
      if (d.action === "add") res = addRow(d, c);
      else if (d.action === "fix") res = fixRow(d, c);
      else if (d.action === "newbatch") res = newBatch(d, c);
      else if (d.action === "issue") res = issueRows(d);
      else if (d.action === "pay") res = payRows(d);
      else if (d.action === "contacts") res = importContacts(d);
    } finally { LOCK_DEPTH = 0; try { lock.releaseLock(); } catch (x) {} }
    if (!res) return out({ ok: false, error: "Неизвестное действие" });
    journalFor(d, res);
    if (d.action === "issue" && res.ok) { try { notifyIssued(d); } catch (e) {} }
    return out(res);
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function findRow(sh, track) {
  const n = sh.getLastRow();
  if (n < 2) return null;
  const tc = sh.getRange(2, 4, n - 1, 1).getValues();
  for (let i = tc.length - 1; i >= 0; i--) {
    if (norm(tc[i][0]) === track) return { row: i + 2, v: sh.getRange(i + 2, 1, 1, COLS).getValues()[0] };
  }
  return null;
}

function addRow(d, c) {
  const track = norm(d.track);
  const client = String(d.client || "").replace(/\D/g, "");
  const g = Math.round(Number(d.grams));
  if (!track || !client || !(g > 0)) return { ok: false, error: "Не хватает данных" };
  const sh = getBatchSheet(c.batch, true);
  const f = findRow(sh, track);
  if (f) {
    return { ok: false, error: "dup", info: {
      client: f.v[2], kg: f.v[4], shelf: f.v[5],
      time: Utilities.formatDate(new Date(f.v[0]), tz(), "HH:mm")
    } };
  }
  const kg = g / 1000;
  const cm = contactsMap()[clientNum(client)];
  if (!cm) { const cs = contactsSheet(); cs.getRange(cs.getLastRow() + 1, 1, 1, 3).setNumberFormat("@").setValues([[client, "", ""]]); cdel("cm"); }   // новый код -> в «Контакты»
  const price = cm && cm.price > 0 ? cm.price : c.price;      // индивидуальная цена клиента
  const cost = calcCost(kg, price);
  const r = sh.getLastRow() + 1;
  ensureRows(sh, r);
  sh.getRange(r, 1, 1, 8).setValues([[new Date(), String(c.batch), PREFIX + client, track, kg, String(d.shelf || ""), price, cost]]);
  idxSafe(sh, r);
  return { ok: true, row: r, cost: cost, batch: c.batch };
}

// Минимум на партию клиента: если сумма его посылок меньше c.min, доплата записывается в последнюю невыданную. Один раз на партию.
function minPlan(v, c) {   // v: строки партии (A..K), правит стоимость (колонка H) прямо в массиве; возвращает число изменённых строк
  const min = Number(c.min) || 0, by = {};
  v.forEach((r, i) => { const k = clientNum(r[2]); if (String(r[3]).trim() && k) (by[k] = by[k] || []).push(i); });
  let changed = 0;
  Object.keys(by).forEach(k => {
    let fixed = 0, baseDone = 0, base = 0, last = -1;
    const b = {};
    by[k].forEach(i => {
      const r = v[i], x = calcCost(Number(r[4]), Number(r[6]) || c.price);
      if (r[8]) { fixed += Number(r[7]); baseDone += x; return; }   // выданные не трогаем
      b[i] = x; base += x; last = i;
    });
    if (last < 0) return;
    const rest = Math.max(0, Math.round((Math.max(min, baseDone + base) - fixed) * 100) / 100);
    by[k].forEach(i => {
      if (v[i][8]) return;
      const want = i === last ? Math.max(0, Math.round((rest - (base - b[i])) * 100) / 100) : b[i];
      if (Math.abs(Number(v[i][7]) - want) > 0.004) { v[i][7] = want; changed++; }
    });
  });
  return changed;
}

function applyMinBatch(batch, c) {
  const sh = getBatchSheet(batch, false);
  if (!sh) return { ok: false, error: "Партии «" + batch + "» нет" };
  const n = sh.getLastRow();
  if (n < 2) return { ok: true, changed: 0 };
  const v = sh.getRange(2, 1, n - 1, PCOLS).getValues(), changed = minPlan(v, c);
  if (changed) {
    sh.getRange(2, 8, n - 1, 1).setValues(v.map(r => [r[7]]));
    const ix = idxSheet(), m = ix.getLastRow();   // суммы в «Невыданные»
    if (m >= 2) {
      const cost = {};
      v.forEach(r => { if (String(r[3]).trim()) cost[String(r[3]).toUpperCase()] = Number(r[7]); });
      let ch = false;
      const col = ix.getRange(2, 2, m - 1, 5).getValues().map(r => {   // B..F
        const x = String(r[1]) === String(batch) ? cost[String(r[0]).toUpperCase()] : undefined;
        if (x !== undefined && Math.abs(x - Number(r[4])) > 0.004) { ch = true; return [x]; }
        return [r[4]];
      });
      if (ch) { ix.getRange(2, 6, m - 1, 1).setValues(col); cdel("ix"); }
    }
  }
  return { ok: true, changed: changed };
}

function applyMinMenu() {
  const b = askBatch("Применить минимум по партии");
  if (!b) return;
  const r = applyMinBatch(b, cfg());
  say(r.ok ? "Готово. Изменено посылок: " + r.changed : r.error);
}

function fixRow(d, c) {
  const track = norm(d.track);
  const g = Math.round(Number(d.grams));
  if (!track || !(g > 0)) return { ok: false, error: "Не хватает данных" };
  const sh = getBatchSheet(c.batch, false);
  const f = sh ? findRow(sh, track) : null;
  if (!f) return { ok: false, error: "Такого трека нет в текущей партии" };
  const kg = g / 1000;
  const cost = calcCost(kg, Number(f.v[6]) || c.price);
  sh.getRange(f.row, 5).setValue(kg);
  sh.getRange(f.row, 8).setValue(cost);
  idxSafe(sh, f.row);
  return { ok: true, oldKg: f.v[4], cost: cost };
}

function newBatch(d, c) {
  if (c.pass && String(d.password || "") !== c.pass) return { ok: false, error: "password" };
  const name = String(d.name || "").trim();
  if (!name || name.length > 40) return { ok: false, error: "Название партии: от 1 до 40 символов" };
  if (/[\/\\?*\[\]:]/.test(name)) return { ok: false, error: "В названии нельзя / \\ ? * [ ] :" };
  if (name === c.batch) return { ok: false, error: "Эта партия уже текущая" };
  sortBatchSheet(c.batch);
  applyMinBatch(c.batch, c);
  getBatchSheet(name, true);
  const cell = SpreadsheetApp.getActive().getSheetByName(SHEET_SET).getRange("B1");
  cell.setNumberFormat("@"); cell.setValue(name);
  cdel("st");
  return { ok: true, batch: name, price: c.price, min: c.min };
}

// ---------- Поиск по клиенту во всех партиях ----------
function allParcels(num) {
  const res = [];
  if (!num) return res;
  logSheets().forEach(sh => rowsByClient(sh, num).forEach(x => res.push({ sh: sh.getName(), row: x.row, v: x.v })));
  res.sort((a, b) => (a.v[8] ? 1 : 0) - (b.v[8] ? 1 : 0) || new Date(a.v[0]) - new Date(b.v[0]));  // сначала невыданные
  return res;
}

function findClient(d) {
  const code = String(d.code || "").replace(/\D/g, "");
  if (!code || code.length > 6) return { ok: false, error: "Введи код клиента цифрами" };
  const num = clientNum(code);
  const list = activeParcels(num).slice(0, 300);
  const cm = contactsMap()[num];
  const similar = list.length ? [] : Object.keys(contactsMap()).filter(k => k !== num && Number(k) === Number(num));
  return { ok: true, client: PREFIX + code, name: cm ? cm.name : "", similar: similar, items: list.map(x => ({
    sheet: x.sh, row: x.row, batch: String(x.v[1]), track: String(x.v[3]), kg: Number(x.v[4]), cost: Number(x.v[7]),
    shelf: String(x.v[5] || ""), min: isMin(x.v), issued: x.v[8] ? fmtDate(x.v[8]) : "",
    pay: String(x.v[9] || ""), paid: x.v[10] ? fmtDate(x.v[10]) : ""
  })) };
}

// поиск по треку (целиком или последние 6+ символов), без полок, без ключа
function parcelOrder(a, b) {   // сначала ждущие и в долг, потом выданные недавно; внутри — по дате приёма
  const w = e => (e[7] === "ждёт" || e[7] === "долг") ? 0 : 1;
  return w(a) - w(b) || new Date(a[6]) - new Date(b[6]);
}
function parcelItem(e, c, price) {   // строка индекса -> элемент для страницы клиента
  const t = String(e[1]), kg = Number(e[4]), cost = Number(e[5]);
  return { client: String(e[0]), batch: String(e[2]), track: c.six ? "…" + t.slice(-6) : t, kg: kg, cost: cost,
           min: price > 0 && cost - Math.round(kg * price * 100) / 100 > 0.004, issued: e[7] === "ждёт" ? "" : fmtDate(e[9]) };
}

function trackView(d, c) {
  const t = norm(d.track);
  if (t.length < 6) return { ok: false, error: "Введите минимум 6 последних символов трека" };
  const res = idxAll().filter(e => (e[7] === "ждёт" || e[7] === "долг") && norm(e[1]).slice(-t.length) === t).slice(0, 10);
  if (c.pinOn && !String(d.pin || "").replace(/\D/g, "")) return { ok: false, error: "Введите последние 4 цифры вашего телефона" };
  const own = c.pinOn ? res.filter(e => pinMatches(clientNum(e[0]), d.pin)) : res;
  const cm = contactsMap();
  return { ok: true, items: own.map(e => parcelItem(e, c, (cm[clientNum(e[0])] || {}).price || c.price)) };
}

function clientAuth(d, c, num) {   // null = доступ есть; иначе ответ с ошибкой
  if (!c.pinOn || (d.token && String(d.token) === clientToken(num))) return null;
  if (!String(d.pin || "").replace(/\D/g, "")) return { ok: false, error: "Введите последние 4 цифры вашего телефона" };
  const pc = pinCheck(num, d.pin);
  if (pc === "locked") return { ok: false, error: "Слишком много попыток. Попробуйте через 15 минут." };
  if (pc !== "ok") return { ok: false, error: "Код или последние 4 цифры телефона не совпадают. Если вашего номера нет в списке, обратитесь к администратору." };
  return null;
}

function clientView(d, c) {   // без полок, без ключа; из снимка индекса: ждут выдачи, в долг, выданные за последние дни
  if (d.track) return trackView(d, c);
  const code = String(d.code || "").replace(/\D/g, "");
  if (!code || code.length > 6) return { ok: false, error: "Введи код клиента цифрами" };
  const num = clientNum(code);
  const bad = clientAuth(d, c, num);
  if (bad) return bad;
  const price = (contactsMap()[num] || {}).price || c.price;
  return { ok: true, client: PREFIX + code, token: clientToken(num), items: idxEntries(num).sort(parcelOrder).slice(0, 300).map(e => parcelItem(e, c, price)) };
}

// полка клиента: у последней его невыданной посылки (во всех партиях)
function shelfFor(d) {
  const code = String(d.code || "").replace(/\D/g, "");
  if (!code) return { ok: true, shelf: "", count: 0 };
  const num = clientNum(code);
  let shelf = "", count = 0;
  idxEntries(num).forEach(e => { if (e[7] === "ждёт") { count++; if (String(e[3]).trim()) shelf = String(e[3]).trim(); } });
  const cm = contactsMap()[num];
  return { ok: true, shelf: shelf, count: count, price: cm && cm.price > 0 ? cm.price : 0 };
}

// Пакетная запись снимка индекса: одна очистка и одна запись на лист вместо
// повторного поиска/обновления индекса для каждой посылки.
function writeIssueIndexSnapshot(sh, rows) {
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, 10).clearContent();
  ensureRows(sh, rows.length + 1);
  if (rows.length) sh.getRange(2, 1, rows.length, 10).setValues(rows);
}

function issueRows(d) {
  const diagnosticStartedAt = Date.now();
  const ss = SpreadsheetApp.getActive();
  const ch = d.changes || [];
  if (!Array.isArray(ch)) return { ok: false, error: "Некорректный список посылок" };
  if (!ch.length) return { ok: true, count: 0 };

  // Сначала проверяем все треки одним чтением диапазонов. До завершения
  // проверки таблица не меняется — сохраняется защита от устаревшего списка.
  const bySheet = new Map();
  const seen = new Set();
  const seenTracks = new Set();
  for (const x of ch) {
    const nm = String(x.sheet || "");
    const row = Number(x.row);
    const track = norm(x.track);
    const key = nm + "\u0000" + row;
    const trackKey = nm + "\u0000" + track;
    const sh = nm.indexOf(SHEET_PREFIX) === 0 ? ss.getSheetByName(nm) : null;
    if (!sh || !Number.isInteger(row) || row < 2 || !track || seen.has(key) || seenTracks.has(trackKey))
      return { ok: false, error: "Таблица изменилась, найди клиента заново" };
    seen.add(key);
    seenTracks.add(trackKey);
    if (!bySheet.has(nm)) bySheet.set(nm, { sh: sh, rows: [] });
    bySheet.get(nm).rows.push({ row: row, track: track, change: x });
  }

  const prepared = [];
  for (const group of bySheet.values()) {
    group.rows.sort((a, b) => a.row - b.row);
    const values = readRows(group.sh, group.rows.map(x => x.row), PCOLS);
    for (const item of group.rows) {
      const current = values[item.row];
      if (!current || norm(current[3]) !== item.track)
        return { ok: false, error: "Таблица изменилась, найди клиента заново" };
      const next = current.slice();
      const debt = item.change.issue && item.change.pay === "debt";
      const now = new Date();
      next[8] = item.change.issue ? now : "";
      next[9] = item.change.issue ? (debt ? "долг" : "оплачено") : "";
      next[10] = item.change.issue && !debt ? now : "";
      prepared.push({ sheet: group.sh, sheetName: group.sh.getName(), row: item.row, values: next });
    }
  }

  // Пишем I:K группами смежных строк, а не отдельным запросом на каждую посылку.
  for (const group of bySheet.values()) {
    const items = prepared.filter(x => x.sheet === group.sh).sort((a, b) => a.row - b.row);
    let start = 0;
    while (start < items.length) {
      let end = start;
      while (end + 1 < items.length && items[end + 1].row === items[end].row + 1) end++;
      group.sh.getRange(items[start].row, 9, end - start + 1, 3)
        .setValues(items.slice(start, end + 1).map(x => [x.values[8], x.values[9], x.values[10]]));
      start = end + 1;
    }
  }

  // Обновляем оба индекса в памяти и записываем каждый лист один раз.
  // Ключ составлен из партии и трека, как и в старом idxFindRow().
  try {
    const pendingSheet = idxSheet(), doneSheet = idxDoneSheet();
    const readIndex = sh => {
      const n = sh.getLastRow();
      return n < 2 ? [] : sh.getRange(2, 1, n - 1, 10).getValues()
        .filter(r => String(r[1]).trim());
    };
    let pending = readIndex(pendingSheet), done = readIndex(doneSheet);    const keyOf = r => String(r[2]) + "\u0000" + norm(r[1]);
    const changedKeys = new Set();
    for (const item of prepared) {
      const batch = item.sheetName.slice(SHEET_PREFIX.length);
      const key = batch + "\u0000" + norm(item.values[3]);
      if (changedKeys.has(key)) continue;
      changedKeys.add(key);
      pending = pending.filter(r => keyOf(r) !== key);
      done = done.filter(r => keyOf(r) !== key);
      const rec = idxRec(item.values, item.row, batch);
      if (rec) {
        if (rec[7] === "ждёт" || rec[7] === "долг") pending.push(rec);
        else done.push(rec);
      }
    }
    writeIssueIndexSnapshot(pendingSheet, pending);
    writeIssueIndexSnapshot(doneSheet, done);
    cdel("ix");
  } catch (e) {
    cdel("ix");
    logAct("ошибка пакетного индекса выдачи", String(e && e.message || e));
  }

  const diagnosticAction = ch.some(x => x.issue) ? "выдача" : "снятие выдачи";
  logAct("диагностика", diagnosticAction + " · " + ch.length + " посылок · " + (Date.now() - diagnosticStartedAt) + " мс");
  return { ok: true, count: ch.length };
}

function payRows(d) {   // принять оплату по посылкам, выданным в долг
  const ss = SpreadsheetApp.getActive(), ch = d.changes || [], shs = [];
  for (const x of ch) {
    const nm = String(x.sheet || "");
    const sh = nm.indexOf(SHEET_PREFIX) === 0 ? ss.getSheetByName(nm) : null;
    const row = Number(x.row);
    if (!sh || !(row >= 2) || norm(sh.getRange(row, 4).getValue()) !== norm(x.track))
      return { ok: false, error: "Таблица изменилась, найди клиента заново" };
    shs.push(sh);
  }
  const now = new Date();
  ch.forEach((x, i) => shs[i].getRange(Number(x.row), 10, 1, 2).setValues([["оплачено", now]]));
  ch.forEach((x, i) => idxSafe(shs[i], Number(x.row)));
  return { ok: true, count: ch.length };
}

// ---------- Отчёты ----------
function reportsCurrent() { makeReports(cfg().batch); }

function reportsAsk() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt("Название партии");
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  makeReports(r.getResponseText().trim());
}

function word(n) {
  const m = n % 10, h = n % 100;
  if (h >= 11 && h <= 14) return "посылок";
  if (m === 1) return "посылка";
  if (m >= 2 && m <= 4) return "посылки";
  return "посылок";
}
function fmt(x, k) { return Number(x).toFixed(k).replace(".", ","); }
function pad(k) { return Array(k).fill(""); }
function col(n) { return String.fromCharCode(64 + n); }

function makeReports(batch) {
  const ss = SpreadsheetApp.getActive(), c = cfg();
  const rows = batchRows(batch, COLS);
  if (!rows.length) { SpreadsheetApp.getUi().alert("В партии «" + batch + "» нет посылок"); return; }
  const by = {};
  rows.forEach(r => { (by[r[2]] = by[r[2]] || []).push(r); });
  const clients = Object.keys(by).sort((a, b) => cmpKey(clientNum(a), clientNum(b)));
  const a = buildReport(ss, "Отчёт клиентам", batch, clients, by, false, c);
  const b = buildReport(ss, "Отчёт внутренний", batch, clients, by, true, c);
  const link = id => "https://docs.google.com/spreadsheets/d/" + ss.getId() +
    "/export?format=pdf&portrait=true&fitw=true&gridlines=false&gid=" + id;
  const html = HtmlService.createHtmlOutput(
    '<p>Готово.</p>' +
    '<p><a target="_blank" href="' + link(a.getSheetId()) + '">Скачать PDF для клиентов</a></p>' +    '<p><a target="_blank" href="' + link(b.getSheetId()) + '">Скачать PDF внутренний</a></p>'
  ).setWidth(380).setHeight(170);
  SpreadsheetApp.getUi().showModalDialog(html, "Отчёты по партии " + batch);
}

function buildReport(ss, name, batch, clients, by, internal, c) {
  let sh = ss.getSheetByName(name);
  if (sh) { sh.clear(); sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart(); } else sh = ss.insertSheet(name);
  const W = internal ? 7 : 6;
  const data = [], banners = [], heads = [], totals = [], grids = [], blocks = [];
  let tw = 0, tc = 0, tn = 0;
  data.push(["Партия " + batch + " от " + Utilities.formatDate(new Date(), tz(), "dd.MM.yyyy")].concat(pad(W - 1)));
  data.push(pad(W));
  const cmap = internal ? contactsMap() : {};
  clients.forEach(cl => {
    const start = data.length + 1;
    banners.push(start);
    const ct = cmap[clientNum(cl)];
    data.push(["Клиент " + cl + (ct && ct.name ? " · " + ct.name : "")].concat(pad(W - 1)));
    heads.push(data.length + 1);
    data.push(["№", "Трек-код", "Вес, кг", "Цена за кг, сом", "Стоимость, сом"].concat(internal ? ["Полка"] : []).concat(["Статус"]));
    const gridStart = data.length;
    let w = 0, s = 0, issued = 0, issuedSum = 0;
    by[cl].forEach((r, i) => {
      const t = String(r[3]);
      const shownTrack = (!internal && c.six) ? "…" + t.slice(-6) : t;
      const priceCell = (!internal && isMin(r)) ? "с доплатой до мин." : Number(r[6]);
      const status = r[8] ? "выдан " + Utilities.formatDate(new Date(r[8]), tz(), "dd.MM") : "не выдан";
      const row = [i + 1, shownTrack, Number(r[4]), priceCell, Number(r[7])];
      if (internal) row.push(r[5]);
      row.push(status);
      data.push(row);
      w += Number(r[4]); s += Number(r[7]);
      if (r[8]) { issued++; issuedSum += Number(r[7]); }
    });
    grids.push("A" + (gridStart) + ":" + col(W) + data.length);
    w = Math.round(w * 1000) / 1000; s = Math.round(s * 100) / 100; issuedSum = Math.round(issuedSum * 100) / 100;
    totals.push(data.length + 1);
    data.push(["Итого: " + by[cl].length + " " + word(by[cl].length) + ", вес " + fmt(w, 3) + " кг, сумма " + fmt(s, 2) + " сом"].concat(pad(W - 1)));
    const left = by[cl].length - issued;
    data.push(["Выдано: " + issued + " (" + fmt(issuedSum, 2) + " сом), не выдано: " + left + " (" + fmt(Math.round((s - issuedSum) * 100) / 100, 2) + " сом)"].concat(pad(W - 1)));
    blocks.push("A" + start + ":" + col(W) + data.length);
    data.push(pad(W));
    tw += w; tc += s; tn += by[cl].length;
  });
  if (internal) {
    totals.push(data.length + 1);
    data.push(["ИТОГО по партии: " + clients.length + " клиентов, " + tn + " " + word(tn) +
      ", вес " + fmt(tw, 3) + " кг, сумма " + fmt(tc, 2) + " сом"].concat(pad(W - 1)));
  }
  const N = data.length;
  sh.getRange(1, 1, N, W).setFontFamily("Arial");
  sh.getRange(1, 2, N, 1).setNumberFormat("@");
  sh.getRange(1, 3, N, 1).setNumberFormat("0.000");
  sh.getRange(1, 4, N, 2).setNumberFormat("0.00");
  if (internal) sh.getRange(1, 6, N, 1).setNumberFormat("@");
  sh.getRange(1, 1, N, W).setValues(data);
  sh.getRange("A1").setFontWeight("bold").setFontSize(13);
  const last = col(W);
  sh.getRangeList(banners.map(r => "A" + r + ":" + last + r)).setFontWeight("bold").setBackground("#dbeafe").setFontSize(12);
  sh.getRangeList(heads.map(r => "A" + r + ":" + last + r)).setFontWeight("bold").setBackground("#eeeeee");
  sh.getRangeList(totals.map(r => "A" + r + ":" + last + r)).setFontWeight("bold");
  sh.getRangeList(grids).setBorder(true, true, true, true, true, true, "#999999", SpreadsheetApp.BorderStyle.SOLID);
  sh.getRangeList(blocks).setBorder(true, true, true, true, false, false, "#000000", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  const widths = [40, 175, 80, 110, 110, 110, 110];
  for (let i = 0; i < W; i++) sh.setColumnWidth(i + 1, widths[i]);
  return sh;
}

// ---------- Telegram-бот ----------
function tgToken() { return String(settingsVals()[6] || "").trim(); }

let TG_DRY = false;   // тест скорости: ничего не отправляем в Telegram и не пишем в чаты
function tg(method, payload) {
  if (TG_DRY) return { ok: true, result: {} };
  const t = tgToken();
  if (!t) throw new Error("Вставь токен бота в «Настройки», ячейка B7");
  const r = UrlFetchApp.fetch("https://api.telegram.org/bot" + t + "/" + method,
    { method: "post", payload: payload || {}, muteHttpExceptions: true });
  return JSON.parse(r.getContentText());
}

function tgSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Telegram");
  if (!sh) {
    sh = ss.insertSheet("Telegram");
    sh.getRange("A1:D1").setValues([["Клиент", "chat_id", "Подключён", "Имя"]]).setFontWeight("bold");
    sh.getRange("A2:A").setNumberFormat("@"); sh.getRange("B2:B").setNumberFormat("@");
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}

function tgData() {   // привязки: client -> [chat], chat -> [коды]; недоступные чаты (колонка E) в рассылки не попадают; кэш 10 минут
  if (MEMO.tg) return MEMO.tg;
  let d = cget("tg");
  if (d) return (MEMO.tg = d);
  const sh = tgSheet(), n = sh.getLastRow(), links = {}, byChat = {}, dead = {}, deadLinks = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, 5).getValues().forEach(r => {
    const k = clientNum(r[0]), ch = String(r[1]).trim();
    if (!k || !ch) return;
    (byChat[ch] = byChat[ch] || []).push(String(r[0]).replace(PREFIX, ""));
    if (String(r[4] || "").indexOf("недоступен") === 0) { dead[ch] = 1; (deadLinks[k] = deadLinks[k] || []).push(ch); return; }
    (links[k] = links[k] || []).push(ch);
  });
  d = { links: links, byChat: byChat, dead: dead, deadLinks: deadLinks };
  cput("tg", d, 600);
  MEMO.tg = d;
  return d;
}

function deadReason(desc) {   // причина недоставки или "" (временная ошибка, повторить можно)
  const t = String(desc || "");
  if (/deactivated/i.test(t)) return "аккаунт удалён";
  if (/blocked by the user/i.test(t)) return "бот заблокирован";
  if (/chat not found|user not found|PEER_ID_INVALID|chat_id is empty/i.test(t)) return "чат не найден";
  if (/kicked/i.test(t)) return "бот удалён из чата";
  return "";
}

function markDeadChats(map) {   // map: chat_id -> причина; пустая причина снимает отметку
  const chats = Object.keys(map);
  if (!chats.length) return;
  withLock(() => {
    const sh = tgSheet(), n = sh.getLastRow();
    if (sh.getRange(1, 5).getValue() !== "Статус") sh.getRange(1, 5).setValue("Статус").setFontWeight("bold");
    if (n < 2) return;
    const ids = sh.getRange(2, 2, n - 1, 1).getValues(), col = sh.getRange(2, 5, n - 1, 1).getValues();
    let ch = false;
    ids.forEach((r, i) => {
      const why = map[String(r[0]).trim()];
      if (why === undefined) return;
      col[i][0] = why === "" ? "" : "недоступен: " + why + " (" + fmtDate(new Date()) + ")";
      ch = true;
    });
    if (ch) { sh.getRange(2, 5, n - 1, 1).setNumberFormat("@"); sh.getRange(2, 5, n - 1, 1).setValues(col); cdel("tg"); }
  }, 5000);
}
function tgLinks() { return tgData().links; }   // номер клиента -> список chat_id

function installBot() {
  const ui = SpreadsheetApp.getUi();
  dropCaches();   // токен и настройки читаем заново
  try {
    const me = tg("getMe");
    if (!me.ok) throw new Error(me.description);
    const url = ScriptApp.getService().getUrl();
    if (!url) throw new Error("Сначала разверните скрипт как веб-приложение");
    const props = PropertiesService.getScriptProperties();
    let sec = props.getProperty("tgSecret");
    if (!sec) { sec = Utilities.getUuid().replace(/-/g, ""); props.setProperty("tgSecret", sec); }
    const relay = sv(15);   // ретранслятор (Cloudflare Worker): Telegram не понимает переадресацию Google
    const wh = tg("setWebhook", { url: relay || (url + "?s=" + sec), allowed_updates: JSON.stringify(["message"]) });
    if (!wh.ok) throw new Error(wh.description);
    props.setProperty("bot_mode", "webhook");   // опрос больше не нужен, pollBot сам отключается
    ["pollBot", "remindUnissued", "queueRun"].forEach(f => ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === f).forEach(t => ScriptApp.deleteTrigger(t)));
    ScriptApp.newTrigger("remindUnissued").timeBased().everyDays(1).atHour(10).create();
    ScriptApp.newTrigger("queueRun").timeBased().everyMinutes(1).create();
    installNightly();
    tgSheet(); chatSheet(); queueSheet();
    ui.alert("Бот подключён (webhook): https://t.me/" + me.result.username + "\nОтправь эту ссылку клиентам в группу." +
      (relay ? "\n\nСекрет для ретранслятора (переменная SECRET в Cloudflare): " + sec : ""));
  } catch (e) { ui.alert("Ошибка: " + e.message); }
}

function installNightly() {   // ночная пересборка в часовом поясе таблицы (не днём)
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "nightlyIdx").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("nightlyIdx").timeBased().everyDays(1).atHour(3).inTimezone(tz()).create();
}

function botInfo() {   // состояние webhook и подсказки, что делать
  const r = tg("getWebhookInfo").result || {}, props = PropertiesService.getScriptProperties();
  const mode = props.getProperty("bot_mode") || (r.url ? "webhook" : "poll");
  const host = r.url ? String(r.url).replace(/^https?:\/\//, "").split("/")[0] : "";
  const err = String(r.last_error_message || ""), pending = r.pending_update_count || 0, advice = [];
  if (mode === "webhook" && !r.url) advice.push("Webhook не установлен: нажмите «Подключить Telegram-бота».");
  if (r.url && ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "pollBot")) advice.push("Остался триггер опроса pollBot: «Подключить Telegram-бота» его удалит.");
  if (pending > 20) advice.push("У Telegram копится очередь (" + pending + "): ретранслятор или скрипт не успевают. Проверьте ретранслятор и «медленные запросы» в журнале.");
  if (/302|redirect/i.test(err)) advice.push("Telegram получает переадресацию Google: укажите адрес ретранслятора в «Настройки» (B15) и подключите бота заново.");
  if (/timeout|timed out/i.test(err)) advice.push("Ответ ретранслятора дольше 10 секунд: проверьте Worker и квоты Cloudflare.");
  if (/40[134]|certificate|SSL/i.test(err)) advice.push("Проверьте адрес ретранслятора и сертификат (ошибка 401, 403, 404 или SSL).");
  let slow = 0, fails = 0;
  try {   // за последний час из журнала
    const sh = journalSheet(), n = sh.getLastRow(), from = Math.max(2, n - 499), cut = new Date(Date.now() - 3600000);
    if (n >= 2) sh.getRange(from, 1, n - from + 1, 3).getValues().forEach(x => {
      const t = parseStamp(x[0]);
      if (!t || t < cut) return;
      if (x[2] === "медленный запрос") slow++;
      if (String(x[2]).indexOf("ошибка") === 0) fails++;
    });
  } catch (e) {}
  if (slow > 10) advice.push("За час медленных запросов: " + slow + ". Если растёт, нажмите «Сбросить кэш» и посмотрите, какое действие тормозит.");
  if (fails > 5) advice.push("За час записей об ошибках: " + fails + " (журнал, действия «ошибка…»).");
  if (relayNote(host)) advice.push(relayNote(host));
  say("Режим: " + mode + (host ? " (" + host + ")" : "") + "\nОжидает у Telegram: " + pending +
    (err ? "\nПоследняя ошибка: " + err + (r.last_error_date ? " (" + fmtDate(new Date(r.last_error_date * 1000)) + ")" : "") : "") +
    "\nМедленных запросов за час: " + slow + "\n\n" + (advice.length ? advice.join("\n") : "Замечаний нет."));
}
function relayNote(host) {   // ретранслятор отвечает Telegram сразу, поэтому очередь у Telegram не показывает тормоза скрипта
  return host && !/script\.google\.com/.test(host) ? "Ретранслятор подтверждает Telegram сразу, поэтому «ожидает» почти всегда 0. Тормоза скрипта видны по «медленным запросам» и ошибкам в журнале." : "";
}

function botPollMode() {   // запасной режим: опрос раз в минуту (webhook выключается, лишние триггеры убираются)
  tg("deleteWebhook");
  PropertiesService.getScriptProperties().setProperty("bot_mode", "poll");
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "pollBot").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("pollBot").timeBased().everyMinutes(1).create();
  say("Включён опрос раз в минуту (ответы с задержкой до минуты).");
}

function handleWebhook(e, u) {
  const sec = PropertiesService.getScriptProperties().getProperty("tgSecret");
  if (!sec || !e.parameter || e.parameter.s !== sec) return out({ ok: false });
  const t0 = Date.now();
  processUpdate(u);   // без общей блокировки: разные чаты обрабатываются параллельно
  return out({ ok: true, ms: Date.now() - t0 });
}

function processUpdate(u) {
  if (u.test === true) TG_DRY = true;   // только из «Теста скорости»: без отправки и записи
  const cache = CacheService.getScriptCache(), claim = "u" + u.update_id;
  const first = withLock(() => { if (cache.get(claim)) return false; cache.put(claim, "1", 21600); return true; }, 5000);   // повторная доставка
  if (!first || !u.message) return;
  if (!TG_DRY && tgData().dead[String(u.message.chat.id)]) { const mk = {}; mk[String(u.message.chat.id)] = ""; markDeadChats(mk); }   // клиент снова написал: чат доступен
  const chat = String(u.message.chat.id), key = "rl_" + chat, cnt = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(cnt), 60);
  if (cnt > 6 && !TG_DRY && !supActive(chat)) return;   // не больше 6 ответов в минуту на один чат (кроме диалога с админом)
  const busy = "bz_" + chat;
  for (let i = 0; i < 4 && cache.get(busy); i++) Utilities.sleep(400);   // два сообщения одного чата подряд не обрабатываем одновременно
  cache.put(busy, "1", 30);
  try { handleMsg(u.message); }
  catch (e) {
    // Не подтверждаем webhook как успешный: Cloudflare Queue должен повторить доставку.
    cache.remove(claim);
    try { alertAdmins("Ошибка бота: " + e); } catch (alertError) {}
    throw e;
  }
  finally { cache.remove(busy); }
}

function pollBot() {   // запасной режим (опрос): блокировка только на получение пачки и сдвиг tg_offset
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("bot_mode") === "webhook") {   // webhook включён: опрос не нужен, триггер убираем
    ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "pollBot").forEach(t => ScriptApp.deleteTrigger(t));
    return;
  }
  if (!tgToken()) return;
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "pollBot").slice(1).forEach(t => ScriptApp.deleteTrigger(t));
  let updates = [];
  try {
    withLock(() => {
      const r = tg("getUpdates", { offset: Number(props.getProperty("tg_offset") || 0), timeout: 0, allowed_updates: JSON.stringify(["message"]) });
      if (!r.ok || !r.result.length) return;
      updates = r.result;
      props.setProperty("tg_offset", String(updates[updates.length - 1].update_id + 1));
    }, 3000);
  } catch (e) { return; }
  updates.forEach(u => processUpdate(u));   // обработка вне блокировки
}

function linkClient(sh, code, chat, from) {
  const num = clientNum(code), n = sh.getLastRow();
  const has = n >= 2 && sh.getRange(2, 1, n - 1, 2).getValues().some(r => clientNum(r[0]) === num && String(r[1]) === chat);
  if (!has) withLock(() => { sh.getRange(sh.getLastRow() + 1, 1, 1, 4).setValues([[PREFIX + code, chat, new Date(), (from && (from.first_name || from.username)) || ""]]); cdel("tg"); chatCodesCell(chat); }, 15000);
  return !has;
}

// ---------- Бот: чаты, тексты, меню ----------
function sv(row) { return String(settingsVals()[row - 1] || "").trim(); }

function chatSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Чаты");
  if (!sh) {
    sh = ss.insertSheet("Чаты");
    sh.getRange("A:I").setNumberFormat("@");
    sh.getRange(1, 1, 1, 9).setValues([["chat_id", "Язык", "Шаг", "Данные", "ФИО", "Телефон", "Админ", "Обновлено", "Коды клиента"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}
function getChat(id) {
  id = String(id);
  const hit = cget("ch_" + id);
  if (hit) return hit;
  const sh = chatSheet(), n = sh.getLastRow();
  let c = { row: 0, lang: "", step: "", data: {}, fio: "", phone: "", admin: false };
  if (n >= 2) {
    const ids = sh.getRange(2, 1, n - 1, 1).getValues();   // сначала только колонка chat_id
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) {
      const v = sh.getRange(i + 2, 1, 1, 7).getValues()[0];
      let d = {}; try { d = JSON.parse(v[3] || "{}"); } catch (e) {}
      c = { row: i + 2, lang: v[1] || "", step: v[2] || "", data: d, fio: v[4] || "", phone: v[5] || "", admin: String(v[6]) === "да" };
      break;
    }
  }
  if (c.row) cput("ch_" + id, c, 600);
  return c;
}
function putChat(id, p) {
  if (TG_DRY) return;
  id = String(id);
  const c = getChat(id), o = Object.assign({}, c, p), sh = chatSheet();
  const row = [id, o.lang, o.step, JSON.stringify(o.data || {}), o.fio, o.phone, o.admin ? "да" : "", fmtDate(new Date())];
  let r = c.row;
  if (r && String(sh.getRange(r, 1).getValue()) !== id) { cdel("ch_" + id); r = 0; }   // строка сдвинулась
  if (r) sh.getRange(r, 1, 1, 8).setValues([row]);
  else r = withLock(() => {   // новая строка: без гонки между одновременными сообщениями
    const n = sh.getLastRow();
    let at = 0;
    if (n >= 2) { const ids = sh.getRange(2, 1, n - 1, 1).getValues(); for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) { at = i + 2; break; } }
    if (!at) { at = n + 1; ensureRows(sh, at); }
    sh.getRange(at, 1, 1, 8).setValues([row]);
    return at;
  });
  cput("ch_" + id, { row: r, lang: o.lang, step: o.step, data: o.data || {}, fio: o.fio, phone: o.phone, admin: !!o.admin }, 600);
}

const TX = {
  ru: {
    askPhone: "Нажмите «Поделиться номером» или напишите свой номер телефона.", share: "📱 Поделиться номером",
    askClientCode: "Напишите ваш код клиента (цифры из адреса, например 0194). Если кода ещё нет, нажмите кнопку.", noCode: "У меня нет кода",
    codeNotFound: "Такого кода нет в списке. Проверьте и напишите ещё раз или нажмите «У меня нет кода».",
    askPhoneForCode: "Код найден. Нажмите «Поделиться номером» или напишите свой номер телефона.",
    phoneMismatch: "Этот номер не подходит к коду. Обратитесь к администратору.",
    askCode: "Этот номер есть в списке клиентов. Для подтверждения напишите ваш код клиента.",
    badCode: "Код не подходит. Попробуйте ещё раз или нажмите /start.",
    askFio: "Напишите ваше имя или фамилию.", badFio: "Напишите имя или фамилию буквами (минимум 2 буквы).",
    linked: c => "Подключено: " + c + ". Я напишу, когда приедут ваши посылки.", fioSaved: "Имя сохранено, спасибо!",
    yourCode: c => "Ваш код клиента: " + c + "\nАдрес склада придёт следующим сообщением. Вставляйте его в заказ без изменений.",
    videoCap: "Видеоинструкция: как оформить заказ с адресом склада.", noVideo: "Видеоинструкция пока не загружена.",
    m_my: "📦 Мои посылки", m_addr: "📍 Мой код и адрес", m_video: "🎥 Видеоинструкция", m_lang: "🌐 Язык",
    m_trk: "🔍 Найти по треку", trkAsk: "Отправьте трек-код (минимум 6 последних символов).", trkBad: "Трек-код: только латинские буквы и цифры, минимум 6 символов.",
    m_sup: "🆘 Позвать администратора", supAsk: "Опишите ваш вопрос одним сообщением (можно фото или голосовое).",
    supSent: n => "Обращение №" + n + " передано администратору. Ответ придёт сюда.", supAdded: "Добавлено к обращению. Ожидайте ответа.",
    supBusy: n => "Ваше обращение №" + n + " уже принято, ожидайте.",
    supOn: "Администратор на связи. Пишите сюда. Чтобы закончить, нажмите «Завершить диалог».", supEnd: "⏹ Завершить диалог",
    supClosed: "Диалог завершён. Спасибо!", supNoAnswer: "Администраторы сейчас заняты. Напишите позже или попробуйте ещё раз.",
    m_hist: "📄 История", cancel: "↩️ Отмена", cancelled: "Отменено.",
    h7: "7 дней", hM: "Этот месяц", hPM: "Прошлый месяц", hC: "Свои даты",
    hAsk: "За какой период сформировать историю посылок?", hPickCode: "По какому коду?",
    hFrom: "Введите дату начала: ДД.ММ.ГГГГ (например 01.11.2026)", hTo: "Введите дату окончания: ДД.ММ.ГГГГ",
    hBadDate: "Не понял дату. Напишите в виде ДД.ММ.ГГГГ (конец не раньше начала).",
    hTooLong: "Период не больше 12 месяцев.", hLimit: "Лимит: 5 запросов в сутки. Попробуйте завтра.",
    hNone: "За этот период посылок нет.", hDone: "Готово.", hCap: (a, b) => "История посылок: " + a + " — " + b,
    none: "Невыданных посылок нет.", stopped: "Уведомления отключены. Чтобы включить снова, нажмите /start.",
    notMine: "Такой посылки среди ваших не найдено.", notLinked: "Сначала подключитесь: нажмите /start.",
    issued: (n, s, d) => "Выдано: " + n + " " + word(n) + " на " + fmt(s, 2) + " сом. Спасибо!" + (d > 0 ? "\nВ долг: " + fmt(d, 2) + " сом." : ""),
    help: "Выберите действие в меню, отправьте код клиента цифрами или трек-код посылки.",
    my: "Ваши невыданные посылки:", total: (n, kg, s) => "Итого: " + n + " " + word(n) + ", " + fmt(kg, 3) + " кг, " + fmt(s, 2) + " сом",
    st_out: d => "✅ выдан " + d, st_in: "⏳ ждёт выдачи"
  },
  ky: {
    askPhone: "«Номерди бөлүшүү» баскычын басыңыз же телефон номериңизди жазыңыз.", share: "📱 Номерди бөлүшүү",
    askClientCode: "Клиент кодуңузду жазыңыз (даректеги сандар, мисалы 0194). Коду жок болсо, баскычты басыңыз.", noCode: "Менин кодум жок",
    codeNotFound: "Мындай код тизмеде жок. Текшерип, кайра жазыңыз же «Менин кодум жок» баскычын басыңыз.",
    askPhoneForCode: "Код табылды. «Номерди бөлүшүү» баскычын басыңыз же телефон номериңизди жазыңыз.",
    phoneMismatch: "Бул номер кодго туура келбейт. Администраторго кайрылыңыз.",
    askCode: "Бул номер клиенттер тизмесинде бар. Ырастоо үчүн клиент кодуңузду жазыңыз.",
    badCode: "Код туура эмес. Дагы аракет кылыңыз же /start басыңыз.",
    askFio: "Атыңызды же фамилияңызды жазыңыз.", badFio: "Атыңызды же фамилияңызды тамгалар менен жазыңыз (кеминде 2 тамга).",
    linked: c => "Туташтырылды: " + c + ". Посылкаңыз келгенде жазам.", fioSaved: "Аты-жөнүңүз сакталды, рахмат!",
    yourCode: c => "Сиздин клиент кодуңуз: " + c + "\nСкладдын дареги кийинки билдирүүдө келет. Заказга өзгөртпөй салыңыз.",
    videoCap: "Видео көрсөтмө: складдын дареги менен заказды кантип берүү керек.", noVideo: "Видео көрсөтмө азырынча жок.",
    m_my: "📦 Менин посылкаларым", m_addr: "📍 Менин кодум жана дарегим", m_video: "🎥 Видео көрсөтмө", m_lang: "🌐 Тил",
    m_trk: "🔍 Трек боюнча издөө", trkAsk: "Трек-кодду жөнөтүңүз (акыркы 6 белгиден кем эмес).", trkBad: "Трек-код: латын тамгалары жана сандар гана, кеминде 6 белги.",
    m_sup: "🆘 Администраторду чакыруу", supAsk: "Суроо-жообуңузду бир билдирүү менен жазыңыз (сүрөт же үн жөнөтсөңүз болот).",
    supSent: n => "Кайрылуу №" + n + " администраторго жөнөтүлдү. Жооп ушул жерге келет.", supAdded: "Кайрылууга кошулду. Жоопту күтүңүз.",
    supBusy: n => "Сиздин кайрылууңуз №" + n + " кабыл алынды, күтүңүз.",
    supOn: "Администратор байланышта. Ушул жерге жазыңыз. Бүтүрүү үчүн «Диалогду аягына чыгаруу» баскычын басыңыз.", supEnd: "⏹ Диалогду аягына чыгаруу",
    supClosed: "Диалог аяктады. Рахмат!", supNoAnswer: "Администраторлор азыр бош эмес. Кийинчерээк жазыңыз же кайра аракет кылыңыз.",
    m_hist: "📄 Тарых", cancel: "↩️ Жокко чыгаруу", cancelled: "Жокко чыгарылды.",
    h7: "7 күн", hM: "Бул ай", hPM: "Өткөн ай", hC: "Өз даталарым",
    hAsk: "Кайсы мезгил үчүн посылкалардын тарыхын түзөйүн?", hPickCode: "Кайсы код боюнча?",
    hFrom: "Башталыш датасын жазыңыз: КК.АА.ЖЖЖЖ (мисалы 01.11.2026)", hTo: "Аяктоо датасын жазыңыз: КК.АА.ЖЖЖЖ",
    hBadDate: "Датаны түшүнгөн жокмун. КК.АА.ЖЖЖЖ түрүндө жазыңыз (аягы башталыштан эрте болбосун).",
    hTooLong: "Мезгил 12 айдан ашпасын.", hLimit: "Лимит: суткасына 5 суроо. Эртең аракет кылыңыз.",
    hNone: "Бул мезгилде посылка жок.", hDone: "Даяр.", hCap: (a, b) => "Посылкалар тарыхы: " + a + " — " + b,
    none: "Берилбеген посылкалар жок.", stopped: "Эскертмелер өчүрүлдү. Кайра иштетүү үчүн /start басыңыз.",
    notMine: "Мындай посылка сиздин посылкаларыңыздын арасынан табылган жок.", notLinked: "Адегенде туташыңыз: /start басыңыз.",
    issued: (n, s, d) => "Берилди: " + n + " посылка, " + fmt(s, 2) + " сом. Рахмат!" + (d > 0 ? "\nКарызга: " + fmt(d, 2) + " сом." : ""),
    help: "Менюдан тандаңыз, клиент кодун сан менен же посылканын трек-кодун жөнөтүңүз.",
    my: "Берилбеген посылкаларыңыз:", total: (n, kg, s) => "Жалпы: " + n + " посылка, " + fmt(kg, 3) + " кг, " + fmt(s, 2) + " сом",
    st_out: d => "✅ берилген " + d, st_in: "⏳ берүүнү күтүүдө"
  }
};
const ADM = { news: "📢 Новость", one: "✉️ Клиенту", stats: "📊 Статистика", fio: "🙋 Запросить ФИО", video: "🎥 Загрузить видео", back: "⬅️ Назад", skip: "Пропустить", cancel: "Отмена", all: "Всем подключённым", wait: "Только с невыданными", chat: "💬 Чат с клиентом", list: "💬 Обращения", end: "⏹ Завершить диалог", find: "🔍 Найти посылку" };

function kb(rows, extra) { return Object.assign({ keyboard: rows.map(r => r.map(x => (typeof x === "string" ? { text: x } : x))), resize_keyboard: true }, extra || {}); }
function menuKb(lang, admin) {
  const t = TX[lang || "ru"], rows = [[t.m_my, t.m_trk], [t.m_addr, t.m_hist], [t.m_video, t.m_sup], [t.m_lang]];
  if (admin) rows.push(["⚙️ Админ"]);
  return kb(rows);
}
function adminKb() { return kb([[ADM.news, ADM.one], [ADM.chat, ADM.list], [ADM.find, ADM.stats], [ADM.fio, ADM.video], [ADM.back]]); }
function sendTo(chat, text, markup, extra) {
  return tg("sendMessage", Object.assign({ chat_id: chat, text: text, reply_markup: JSON.stringify(markup || { remove_keyboard: true }) }, extra || {}));
}
function chatCodes(chat) { return (tgData().byChat[String(chat)] || []).slice(); }   // коды клиентов, подключённых к этому чату
function addrText(code) {
  return (sv(14) || "广东省佛山市南海区里水镇和顺鹤峰1号仓315库 米B7777-{КОД}\n收货人 米先生\n13250150777").replace(/\{КОД\}/g, code);
}
function sendCodeAddress(chat, code, lang, admin) {
  sendTo(chat, TX[lang].yourCode(code), menuKb(lang, admin));
  const vid = sv(13);
  if (vid) tg("sendVideo", { chat_id: chat, video: vid, caption: TX[lang].videoCap });
  tg("sendMessage", { chat_id: chat, text: addrText(code) });
}

function validFio(s) { return /^[A-Za-zА-Яа-яЁёӨөҮүҢң][A-Za-zА-Яа-яЁёӨөҮүҢң\s.'’-]+$/.test(s); }   // достаточно имени или фамилии
function setContactName(code, fio) {
  const sh = contactsSheet(), n = sh.getLastRow(), num = clientNum(code);
  if (n < 2) return;
  const v = sh.getRange(2, 1, n - 1, 1).getValues();
  v.forEach((r, i) => { if (clientNum(r[0]) === num) sh.getRange(i + 2, 2).setValue(fio); });
  cdel("cm");
}
function setContactPhone(code, phone) {
  const sh = contactsSheet(), n = sh.getLastRow(), num = clientNum(code);
  if (n < 2) return;
  const v = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < v.length; i++) if (clientNum(v[i][0]) === num) { sh.getRange(i + 2, 3).setNumberFormat("@").setValue(phone); cdel("cm"); return; }}
function notifyAdmins(text) {
  try {
    const sh = chatSheet(), n = sh.getLastRow();
    if (n >= 2) sh.getRange(2, 1, n - 1, 7).getValues().forEach(r => { if (String(r[6]) === "да") tg("sendMessage", { chat_id: String(r[0]), text: text }); });
  } catch (e) {}
}
function nextCode() {
  const used = {};
  Object.keys(contactsMap()).forEach(k => { used[k] = 1; });   // все коды из посылок попадают в «Контакты» при приёме
  let n = parseInt(SpreadsheetApp.getActive().getSheetByName(SHEET_SET).getRange(12, 2).getValue(), 10) || 0;
  if (!(n > 0)) n = Math.max.apply(null, Object.keys(used).map(Number).concat([0])) + 1;
  while (used[n] || used[String(n).padStart(4, "0")]) n++;
  const cell = SpreadsheetApp.getActive().getSheetByName(SHEET_SET).getRange(12, 2);
  cell.setNumberFormat("@"); cell.setValue(String(n + 1).padStart(4, "0"));
  cdel("st");
  return String(n).padStart(4, "0");
}
function registerNew(chat, fio, phone, from, lang) {
  return withLock(() => {   // два новых клиента одновременно не получат один код
    const code = nextCode(), cs = contactsSheet();
    cs.getRange(cs.getLastRow() + 1, 1, 1, 3).setValues([[code, fio, phone]]);
    cdel("cm");
    linkClient(tgSheet(), code, chat, from);
    return code;
  }, 15000);
}
function needFio(chat) {
  const cm = contactsMap();
  return chatCodes(chat).filter(c => !(cm[clientNum(c)] || {}).name);
}

function handleMsg(m) {
  const chat = String(m.chat.id);
  let c = getChat(chat);
  if (TG_DRY && !c.lang) c.lang = "ru";   // тест: язык по умолчанию
  let lang = c.lang || "ru";
  const t = TX[lang], txt = String(m.text || "").trim();
  const send = (text, markup) => sendTo(chat, text, markup || menuKb(lang, c.admin));
  const langKb = kb([["Русский", "Кыргызча"]]);
  const phoneKb = () => kb([[{ text: TX[lang].share, request_contact: true }]]);
  const codeKb = () => kb([[TX[lang].noCode]]);

  if (supRoute(m, c, chat, txt, lang)) return;   // диалог клиента с администратором
  if (c.admin && (c.step.indexOf("a_") === 0 || Object.keys(ADM).some(k => ADM[k] === txt))) return adminStep(m, c, chat, txt);

  if (/^\/admin\b/i.test(txt)) {
    const who = auth({ key: txt.replace(/^\/admin\s*/i, "") });
    if (!who || !who.admin) return send("Нет доступа.");
    putChat(chat, { admin: true, step: "" }); c.admin = true;
    return send("Вы вошли как админ: " + who.name + ". Кнопка «⚙️ Админ» в меню.");
  }
  if (/^\/stop/i.test(txt)) {
    const sh = tgSheet(), n = sh.getLastRow();
    if (n >= 2) { const v = sh.getRange(2, 2, n - 1, 1).getValues(); for (let i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === chat) sh.deleteRow(i + 2); }
    return send(t.stopped, { remove_keyboard: true });
  }
  if (/^\/(lang)/i.test(txt) || txt === TX.ru.m_lang || txt === TX.ky.m_lang) { putChat(chat, { step: "lang" }); return send("Выберите язык / Тилди тандаңыз", langKb); }
  if (/^\/start/i.test(txt)) {
    if (!c.lang) { putChat(chat, { step: "lang" }); return send("Выберите язык / Тилди тандаңыз", langKb); }
    if (chatCodes(chat).length) { putChat(chat, { step: "" }); chatCodesCell(chat); return send(t.linked(chatCodes(chat).join(", ")), menuKb(lang, c.admin)); }
    putChat(chat, { step: "code", data: {} }); return send(t.askClientCode, codeKb());
  }
  if (c.step === "lang") {
    const l = txt === "Кыргызча" ? "ky" : txt === "Русский" ? "ru" : "";
    if (!l) return send("Выберите язык / Тилди тандаңыз", langKb);
    lang = l;
    if (chatCodes(chat).length) { putChat(chat, { lang: l, step: "" }); return send(TX[l].linked(chatCodes(chat).join(", ")), menuKb(l, c.admin)); }
    putChat(chat, { lang: l, step: "code", data: {} });
    return sendTo(chat, TX[l].askClientCode, kb([[TX[l].noCode]]));
  }
  if (!c.lang) { putChat(chat, { step: "lang" }); return send("Выберите язык / Тилди тандаңыз", langKb); }

  if (c.step === "code") {
    if (txt === t.noCode) { putChat(chat, { step: "phone", data: {} }); return send(t.askPhone, phoneKb()); }
    const code = txt.replace(/\s/g, "").replace(/^7777-?/, "");    const cmc = /^\d{1,6}$/.test(code) ? contactsMap()[clientNum(code)] : null;
    if (!cmc) return send(t.codeNotFound, codeKb());
    putChat(chat, { step: "code_phone", data: { code: cmc.code, tries: 0 } });
    return send(t.askPhoneForCode, phoneKb());
  }
  if (c.step === "code_phone") {
    if (!(m.contact || /^[+\d][\d\s()+-]{7,}$/.test(txt))) return send(t.askPhoneForCode, phoneKb());
    if (m.contact && !(m.from && m.contact.user_id === m.from.id)) return send(t.askPhoneForCode, phoneKb());
    const phone = String(m.contact ? m.contact.phone_number : txt).replace(/\D/g, ""), code = c.data.code;
    const cmc = contactsMap()[clientNum(code)] || { phones: [] };
    if (cmc.phones.length && !cmc.phones.some(ph => String(ph).replace(/\D/g, "").slice(-9) === phone.slice(-9))) {
      const tries = (c.data.tries || 0) + 1;
      if (tries >= 3) { putChat(chat, { step: "code", data: {} }); return send(t.phoneMismatch, codeKb()); }
      putChat(chat, { data: Object.assign({}, c.data, { tries: tries }) });
      return send(t.phoneMismatch, phoneKb());
    }
    if (cmc.phones.length) {   // телефон уже известен и совпал
      linkClient(tgSheet(), code, chat, m.from);
      putChat(chat, { phone: phone, step: "", data: {} });
      const miss = needFio(chat);
      if (miss.length) { putChat(chat, { step: "fio_old", data: { codes: miss } }); return send(t.linked(PREFIX + code) + "\n" + t.askFio, { remove_keyboard: true }); }
      return send(t.linked(PREFIX + code), menuKb(lang, c.admin));
    }
    putChat(chat, { step: "code_fio", data: { code: code, phone: phone } });   // первая привязка кода: нужны ФИО
    return send(t.askFio, { remove_keyboard: true });
  }
  if (c.step === "code_fio") {
    const fio = txt.replace(/\s+/g, " ");
    if (!validFio(fio)) return send(t.badFio, { remove_keyboard: true });
    const code = c.data.code, phone = c.data.phone;
    setContactPhone(code, phone); setContactName(code, fio);
    linkClient(tgSheet(), code, chat, m.from);
    putChat(chat, { phone: phone, fio: fio, step: "", data: {} });
    notifyAdmins("Клиент привязал код " + PREFIX + code + ": " + fio + ", +" + phone);
    return send(t.linked(PREFIX + code), menuKb(lang, c.admin));
  }
  if (c.step === "phone" && (m.contact || /^[+\d][\d\s()+-]{7,}$/.test(txt))) {
    const verified = !!(m.contact && m.from && m.contact.user_id === m.from.id);
    if (m.contact && !verified) return send(t.askPhone, phoneKb());
    const phone = String(m.contact ? m.contact.phone_number : txt).replace(/\D/g, "");
    const codes = codesByPhone(phone);
    if (codes.length && !verified) { putChat(chat, { step: "verify", data: { phone: phone, codes: codes, tries: 0 } }); return send(t.askCode, { remove_keyboard: true }); }
    if (codes.length) {
      const sh = tgSheet(); codes.forEach(code => linkClient(sh, code, chat, m.from));
      putChat(chat, { phone: phone, step: "", data: {} });
      const miss = needFio(chat);
      if (miss.length) { putChat(chat, { step: "fio_old", data: { codes: miss } }); return send(t.linked(codes.join(", ")) + "\n" + t.askFio, { remove_keyboard: true }); }
      return send(t.linked(codes.join(", ")));
    }
    putChat(chat, { phone: phone, step: "fio_new", data: { phone: phone } });
    return send(t.askFio, { remove_keyboard: true });
  }
  if (c.step === "verify") {
    const code = txt.replace(/\s/g, "").replace(/^7777-?/, "").replace(/^0+(?=\d)/, "");
    const ok = (c.data.codes || []).some(x => x.replace(/^0+(?=\d)/, "") === code);
    if (ok) {
      const sh = tgSheet(); c.data.codes.forEach(x => linkClient(sh, x, chat, m.from));
      const miss = needFio(chat);
      putChat(chat, { phone: c.data.phone, step: miss.length ? "fio_old" : "", data: miss.length ? { codes: miss } : {} });
      return send(t.linked(c.data.codes.join(", ")) + (miss.length ? "\n" + t.askFio : ""), miss.length ? { remove_keyboard: true } : null);
    }
    const tries = (c.data.tries || 0) + 1;
    if (tries >= 3) { putChat(chat, { step: "phone", data: {} }); return send(t.askPhone, phoneKb()); }
    putChat(chat, { data: Object.assign({}, c.data, { tries: tries }) });
    return send(t.badCode, { remove_keyboard: true });
  }
  if (c.step === "fio_new" || c.step === "fio_old") {
    const fio = txt.replace(/\s+/g, " ");
    if (!validFio(fio)) return send(t.badFio, { remove_keyboard: true });
    if (c.step === "fio_new") {
      const code = registerNew(chat, fio, c.data.phone || c.phone, m.from, lang);
      putChat(chat, { fio: fio, step: "", data: {} });
      return sendCodeAddress(chat, code, lang, c.admin);
    }
    (c.data.codes || []).forEach(code => setContactName(code, fio));
    putChat(chat, { fio: fio, step: "", data: {} });
    return send(t.fioSaved);
  }
  if (/^\/name/i.test(txt)) { putChat(chat, { step: "fio_old", data: { codes: chatCodes(chat) } }); return send(t.askFio, { remove_keyboard: true }); }
  if (c.step === "phone") return send(t.askPhone, phoneKb());

  const mine = chatCodes(chat);
  if (c.step.indexOf("h_") === 0) {   // выбор периода истории
    if (txt.charAt(0) === "/" || [t.m_my, t.m_addr, t.m_video, t.m_lang, t.m_trk, t.m_sup].indexOf(txt) >= 0) { putChat(chat, { step: "", data: {} }); c.step = ""; }
    else return histStep(c, chat, txt, mine, t, lang, send);
  }
  if (c.step === "trk") {   // ждём трек
    putChat(chat, { step: "", data: {} }); c.step = "";
    if (txt === t.cancel) return send(t.cancelled);
    if (txt && txt.charAt(0) !== "/" && [t.m_my, t.m_addr, t.m_hist, t.m_video, t.m_lang, t.m_trk, t.m_sup].indexOf(txt) < 0) return send(trkReply(mine, t, txt));
  }
  if (txt === t.m_trk) {
    if (!mine.length) return send(t.notLinked, { remove_keyboard: true });
    putChat(chat, { step: "trk", data: {} });
    return send(t.trkAsk, kb([[t.cancel]]));
  }
  if (txt === t.m_hist || /^\/history/i.test(txt)) {
    if (!mine.length) return send(t.notLinked, { remove_keyboard: true });
    if (mine.length === 1) { putChat(chat, { step: "h_per", data: { code: mine[0] } }); return send(t.hAsk, kb([[t.h7, t.hM], [t.hPM, t.hC], [t.cancel]])); }
    putChat(chat, { step: "h_code", data: {} });
    return send(t.hPickCode, kb(mine.map(x => [PREFIX + x]).concat([[t.cancel]])));
  }
  if (txt === "⚙️ Админ" && c.admin) return send("Админ-меню", adminKb());
  if (txt === t.m_addr || /^\/address/i.test(txt)) {
    if (!mine.length) return send(t.notLinked, { remove_keyboard: true });
    mine.forEach(code => { tg("sendMessage", { chat_id: chat, text: "Клиент " + PREFIX + code }); tg("sendMessage", { chat_id: chat, text: addrText(code) }); });
    return;
  }
  if (txt === t.m_video) {
    const vid = sv(13);
    return vid ? tg("sendVideo", { chat_id: chat, video: vid, caption: t.videoCap }) : send(t.noVideo);
  }
  if (txt === t.m_my || /^\/my/i.test(txt)) return botMy(chat, mine, t, c, lang);

  if (/^\d{1,6}$/.test(txt.replace(/\s/g, "").replace(/^7777-?/, ""))) {   // код клиента цифрами
    const code = txt.replace(/\s/g, "").replace(/^7777-?/, ""), num = clientNum(code), cmc = contactsMap()[num];
    if (!cmc) return send(t.badCode);
    if (mine.some(x => clientNum(x) === num)) return send("✔ " + t.linked(PREFIX + code));
    putChat(chat, { step: "code_phone", data: { code: cmc.code, tries: 0 } });
    return send(t.askPhoneForCode, phoneKb());
  }
  const tr = norm(txt);
  if (tr.length >= 6 && /^[A-Z0-9]+$/.test(tr)) {   // поиск посылки по треку среди своих
    return send(trkReply(mine, t, tr));
  }
  const miss = mine.length ? needFio(chat) : [];
  if (miss.length && !c.step) { putChat(chat, { step: "fio_old", data: { codes: miss } }); return send(t.askFio, { remove_keyboard: true }); }
  return send(t.help);
}

function botMy(chat, mine, t, c, lang) {   // все коды клиента одним сообщением (при длине больше лимита — несколькими)
  if (!mine.length) return sendTo(chat, t.notLinked, { remove_keyboard: true });
  const page = cfg().page;
  const blocks = mine.map(code => {
    const num = clientNum(code), list = idxEntries(num).filter(e => e[7] === "ждёт");
    let kg = 0, s = 0;
    const lines = list.map(e => { kg += Number(e[4]); s += Number(e[5]); return String(e[1]) + " · " + fmt(e[4], 3) + " кг · " + fmt(e[5], 2) + " сом"; });
    const body = list.length ? t.my + "\n" + lines.slice(0, 25).join("\n") + (lines.length > 25 ? "\n…" : "") + "\n" + t.total(list.length, kg, s) : t.none;
    return "Клиент " + PREFIX + code + "\n" + body + (page ? "\n" + personalLink(page, num) : "");
  });
  const parts = [];
  let cur = "";
  blocks.forEach(b => { if (cur && (cur + "\n\n" + b).length > 3800) { parts.push(cur); cur = b; } else cur = cur ? cur + "\n\n" + b : b; });
  if (cur) parts.push(cur);
  parts.forEach(p => sendTo(chat, p, menuKb(lang, c.admin), { disable_web_page_preview: true }));
}

// ---------- Админка бота, очередь рассылки ----------
function queueSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Очередь");
  if (!sh) {
    sh = ss.insertSheet("Очередь");
    sh.getRange("A:F").setNumberFormat("@");
    sh.getRange(1, 1, 1, 6).setValues([["Задание", "chat_id", "Текст", "Фото", "Статус", "Владелец"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}
function queueAdd(job, owner, items) {
  if (!items.length) return;
  withLock(() => {
    const sh = queueSheet(), row = sh.getLastRow() + 1;
    sh.getRange(row, 1, items.length, 6).setValues(items.map(x => [job, String(x.chat), x.text, x.photo || "", "", String(owner)]));
  });
}
function queueRun() {
  if (new Date().getMinutes() % 5 === 0) { try { warmCaches(); } catch (e) {} }   // прогрев кэша раз в 5 минут

  // Под блокировкой только резервируем строки. Telegram API и паузы выполняются БЕЗ ScriptLock.
  const token = Utilities.getUuid().replace(/-/g, "");
  const lease = "@lease|" + token + "|";
  let reserved = [];
  try {
    reserved = withLock(() => {
      const sh = queueSheet(), n = sh.getLastRow();
      if (n < 2) return [];
      const v = sh.getRange(2, 1, n - 1, 6).getValues();
      const now = Date.now(), picked = [], status = v.map(r => [r[4]]);
      for (let i = 0; i < v.length && picked.length < 200; i++) {
        const st = String(v[i][4] || "");
        const stale = st.indexOf("@lease|") === 0 && now - Number(st.split("|")[2] || 0) > 600000;
        if (!st || stale) {
          status[i][0] = lease + now;
          picked.push({ row: i + 2, values: v[i].slice(), marker: lease + now });
        }
      }
      if (picked.length) sh.getRange(2, 5, status.length, 1).setValues(status);
      return picked;
    }, 3000);
    if (!reserved.length) return;

    const dead = {}, resultByRow = {};
    let stop = false;
    for (let a = 0; a < reserved.length && !stop; a += 25) {
      const part = reserved.slice(a, a + 25);
      const rs = tgFetchAll(part.map(x => queuedReq(x.values)));
      part.forEach((item, k) => {
        const res = rs[k] || { ok: false, error_code: 500, description: "Пустой ответ Telegram" };
        if (res.ok) resultByRow[item.row] = "ок";
        else if (res.error_code === 429 || (res.error_code >= 500 && res.error_code <= 599)) {
          resultByRow[item.row] = ""; // временная ошибка: повторить на следующем запуске
          stop = true;
        } else {
          resultByRow[item.row] = "ошибка: " + (res.description || "");
          const why = deadReason(res.description);
          if (why) dead[String(item.values[1])] = why;
        }
      });
      if (!stop && a + 25 < reserved.length) Utilities.sleep(800); // вне блокировки
    }

    // Снимаем lease и записываем результат только если строка всё ещё принадлежит этому запуску.
    const allRows = withLock(() => {
      const sh = queueSheet(), n = sh.getLastRow();
      if (n < 2) return [];
      const statuses = sh.getRange(2, 5, n - 1, 1).getValues();
      reserved.forEach(item => {
        const idx = item.row - 2;
        if (idx < 0 || idx >= statuses.length || String(statuses[idx][0]) !== item.marker) return;
        statuses[idx][0] = Object.prototype.hasOwnProperty.call(resultByRow, item.row) ? resultByRow[item.row] : "";
      });
      sh.getRange(2, 5, statuses.length, 1).setValues(statuses);

      // Не сдвигаем номера строк, пока другой запуск держит lease.
      const activeLease = statuses.some(r => String(r[0] || "").indexOf("@lease|") === 0);
      if (n > 1000 && !activeLease) {
        const v = sh.getRange(2, 1, n - 1, 6).getValues();
        const keep = v.filter(r => !(r[4] === "ок" && !r[5]));
        sh.getRange(2, 1, v.length, 6).clearContent();
        if (keep.length) sh.getRange(2, 1, keep.length, 6).setValues(keep);
        return keep;
      }
      return sh.getRange(2, 1, n - 1, 6).getValues();
    }, 5000);

    markDeadChats(dead);
    const props = PropertiesService.getScriptProperties(), jobs = {};
    allRows.forEach(r => {
      const o = jobs[r[0]] = jobs[r[0]] || { ok: 0, err: 0, pend: 0, owner: r[5] };
      if (!r[4] || String(r[4]).indexOf("@lease|") === 0) o.pend++;
      else if (r[4] === "ок") o.ok++;
      else o.err++;
    });
    Object.keys(jobs).forEach(j => {
      const o = jobs[j];
      if (o.pend === 0 && o.owner && !props.getProperty("rep_" + j)) {
        props.setProperty("rep_" + j, "1");
        try { tg("sendMessage", { chat_id: o.owner, text: "Рассылка завершена: доставлено " + o.ok + ", ошибок " + o.err }); } catch (e) {}
      }
    });
  } catch (e) {
    // При неожиданной ошибке освобождаем свои lease, чтобы не задерживать повторную отправку на 10 минут.
    try {
      withLock(() => {
        const sh = queueSheet(), n = sh.getLastRow();
        if (n < 2) return;
        const st = sh.getRange(2, 5, n - 1, 1).getValues();
        let changed = false;
        st.forEach(r => { if (String(r[0] || "").indexOf(lease) === 0) { r[0] = ""; changed = true; } });
        if (changed) sh.getRange(2, 5, st.length, 1).setValues(st);
      }, 3000);
    } catch (unlockError) {}
    alertAdmins("Ошибка очереди рассылки: " + e);
  }
}
function tgFetchAll(items) {   // items: [{method, payload}] -> ответы Telegram; запросы идут параллельно
  if (TG_DRY) return items.map(() => ({ ok: true }));
  const tk = tgToken();
  if (!tk) return items.map(() => ({ ok: false, description: "нет токена" }));
  let rs;
  try {
    rs = UrlFetchApp.fetchAll(items.map(x => ({ url: "https://api.telegram.org/bot" + tk + "/" + x.method, method: "post", payload: x.payload || {}, muteHttpExceptions: true })));
  } catch (e) { return items.map(() => ({ ok: false, error_code: 500, description: String(e).slice(0, 100) })); }
  return rs.map(r => {
    try {
      const data = JSON.parse(r.getContentText());
      if (!data.ok && !data.error_code && r.getResponseCode() >= 500) data.error_code = r.getResponseCode();
      return data;
    } catch (e) {
      const code = r.getResponseCode();
      return { ok: false, error_code: code >= 500 ? code : 0, description: "HTTP " + code };
    }
  });
}

function queuedReq(r) {   // строка очереди -> запрос Telegram
  const t = String(r[2]);
  if (t.indexOf("copy:") === 0) { const p = t.split(":"); return { method: "copyMessage", payload: { chat_id: r[1], from_chat_id: p[1], message_id: p[2] } }; }
  return r[3] ? { method: "sendPhoto", payload: { chat_id: r[1], photo: r[3], caption: t } } : { method: "sendMessage", payload: { chat_id: r[1], text: t } };
}function alertAdmins(text) {
  const cache = CacheService.getScriptCache();
  if (cache.get("alert")) return;
  cache.put("alert", "1", 1800);      // не чаще раза в 30 минут
  try {
    const sh = chatSheet(), n = sh.getLastRow();
    if (n < 2) return;
    sh.getRange(2, 1, n - 1, 7).getValues().forEach(r => { if (String(r[6]) === "да") tg("sendMessage", { chat_id: String(r[0]), text: "⚠️ " + String(text).slice(0, 300) }); });
  } catch (e) {}
}

function audience(kind) {   // chat_id -> язык, для рассылки
  const links = tgLinks(), wait = waitMap(), sh = chatSheet(), n = sh.getLastRow(), langs = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, 2).getValues().forEach(r => { langs[String(r[0])] = r[1] || "ru"; });
  const res = {};
  Object.keys(links).forEach(k => {
    if (kind === "wait" && !wait[k]) return;
    links[k].forEach(ch => { res[ch] = langs[ch] || "ru"; });
  });
  return res;
}

function adminStep(m, c, chat, txt) {
  const send = (text, markup) => sendTo(chat, text, markup || adminKb());
  const reset = () => putChat(chat, { step: "", data: {} });
  if (txt === ADM.cancel || txt === ADM.back) { reset(); return sendTo(chat, "Готово.", menuKb(c.lang || "ru", true)); }
  const step = c.step;
  if (txt === ADM.list) {
    const open = supOpen();
    return send(open.length ? "Открытые обращения:\n" + open.map(x => "№" + x.n + " · " + (x.code || "не привязан") + (x.name ? " · " + x.name : "") + " → /take_" + x.n).join("\n") : "Открытых обращений нет.");
  }
  if (txt === ADM.find) { putChat(chat, { step: "a_find", data: {} }); return send("Трек-код (минимум 4 последних символа)?", kb([[ADM.cancel]])); }
  if (step === "a_find") {
    const r = trackSearch(txt);
    if (!r.ok) return send(r.error, kb([[ADM.cancel]]));
    reset();
    return send(r.items.length ? r.items.map(trackLine).join("\n\n") : "Такого трека нет.");
  }
  if (txt === ADM.chat) { putChat(chat, { step: "a_chat_code", data: {} }); return send("Код клиента или телефон?", kb([[ADM.cancel]])); }
  if (step === "a_chat_code") {
    const dg = txt.replace(/\D/g, "");
    if (!dg) return send("Введите код клиента или телефон цифрами.", kb([[ADM.cancel]]));
    const links = tgLinks(), chats = [];
    (dg.length >= 7 ? codesByPhone(dg) : [dg]).forEach(cd => (links[clientNum(cd)] || []).forEach(ch => { if (chats.indexOf(ch) < 0) chats.push(ch); }));
    reset();
    if (!chats.length) return send("У этого клиента нет Telegram.");
    return supStartByAdmin(chat, String((m.from || {}).first_name || "админ"), chats[0]);
  }
  if (step === "a_news_ru") {
    const photo = m.photo ? m.photo[m.photo.length - 1].file_id : "";
    const text = String(m.caption || m.text || "").trim();
    if (!text) return send("Пришлите текст новости на русском (можно с фото).", kb([[ADM.cancel]]));
    putChat(chat, { step: "a_news_ky", data: { ru: text, photo: photo } });
    return send("Теперь текст на кыргызском. Или «Пропустить»: тогда всем уйдёт русский.", kb([[ADM.skip, ADM.cancel]]));
  }
  if (step === "a_news_ky") {
    const d = c.data; if (txt !== ADM.skip) d.ky = txt;
    putChat(chat, { step: "a_news_aud", data: d });
    return send("Кому отправить?", kb([[ADM.all], [ADM.wait], [ADM.cancel]]));
  }
  if (step === "a_news_aud") {
    const kind = txt === ADM.all ? "all" : txt === ADM.wait ? "wait" : "";
    if (!kind) return send("Выберите кнопкой.", kb([[ADM.all], [ADM.wait], [ADM.cancel]]));
    const aud = audience(kind), d = c.data, job = "news" + Date.now();
    const items = Object.keys(aud).map(ch => ({ chat: ch, text: aud[ch] === "ky" && d.ky ? d.ky : d.ru, photo: d.photo }));
    queueAdd(job, chat, items); logAct("новость", items.length + " получателей");
    reset(); queueRun();
    return send("Поставлено в очередь: " + items.length + ". Итог пришлю, когда отправится.");
  }
  if (step === "a_one_code") {
    const dg = txt.replace(/\D/g, "");
    if (!dg) return send("Введите код клиента или телефон цифрами.", kb([[ADM.cancel]]));
    const links = tgLinks(), chats = [];
    (dg.length >= 7 ? codesByPhone(dg) : [dg]).forEach(cd => (links[clientNum(cd)] || []).forEach(ch => { if (chats.indexOf(ch) < 0) chats.push(ch); }));
    if (!chats.length) { reset(); return send("У этого клиента нет Telegram."); }
    putChat(chat, { step: "a_one_text", data: { chats: chats } });
    return send("Отправьте или перешлите сообщение (текст, фото, видео, файл, голосовое). Клиент получит его от бота.", kb([[ADM.cancel]]));
  }
  if (step === "a_one_text") {
    const items = (c.data.chats || []).map(ch => ({ chat: ch, text: "copy:" + chat + ":" + m.message_id }));
    queueAdd("one" + Date.now(), chat, items); logAct("сообщение клиенту", items.length + " чат(ов)"); reset(); queueRun();
    return send("Отправляю.");
  }
  if (step === "a_video") {
    const f = m.video ? m.video.file_id : m.video_note ? m.video_note.file_id : (m.document && /video/.test(m.document.mime_type || "")) ? m.document.file_id : "";
    if (!f) return send("Пришлите видео файлом или как видео.", kb([[ADM.cancel]]));
    SpreadsheetApp.getActive().getSheetByName(SHEET_SET).getRange(13, 2).setValue(f); cdel("st");
    reset(); return send("Видеоинструкция сохранена. Новые клиенты получат её вместе с адресом.");
  }
  if (txt === ADM.news) { putChat(chat, { step: "a_news_ru", data: {} }); return send("Пришлите текст новости на русском (можно с фото).", kb([[ADM.cancel]])); }
  if (txt === ADM.one) { putChat(chat, { step: "a_one_code", data: {} }); return send("Код клиента или телефон?", kb([[ADM.cancel]])); }
  if (txt === ADM.video) { putChat(chat, { step: "a_video", data: {} }); return send("Пришлите видеоинструкцию.", kb([[ADM.cancel]])); }
  if (txt === ADM.stats) return send(botStats());
  if (txt === ADM.fio) return send(askFioAll());
  return send("Выберите действие.");
}

function botStats() {
  const links = tgLinks(), cm = contactsMap(), wait = waitMap();
  const clients = Object.keys(links), chats = {};
  clients.forEach(k => links[k].forEach(ch => { chats[ch] = 1; }));
  const noName = clients.filter(k => !(cm[k] || {}).name).length;
  let wn = 0, ws = 0; Object.keys(wait).forEach(k => { wn += wait[k].n; ws += wait[k].sum; });
  let debt = 0; allRows().forEach(r => { if (String(r[9]) === "долг") debt += Number(r[7]); });
  return "Подключено клиентов: " + clients.length + " (чатов " + Object.keys(chats).length + ")\nБез ФИО: " + noName +
    "\nНе выдано: " + wn + " посылок на " + fmt(ws, 2) + " сом\nДолги: " + fmt(debt, 2) + " сом";
}
function askFioAll() {
  const links = tgLinks(), cm = contactsMap(), todo = {};
  Object.keys(links).forEach(k => { if ((cm[k] || {}).name) return; links[k].forEach(ch => { (todo[ch] = todo[ch] || []).push(String(k)); }); });
  const chats = Object.keys(todo), items = [];
  chats.forEach(ch => {
    const lang = getChat(ch).lang || "ru";
    putChat(ch, { step: "fio_old", data: { codes: todo[ch] } });
    items.push({ chat: ch, text: TX[lang].askFio });
  });
  queueAdd("fio" + Date.now(), "", items); queueRun();
  return chats.length ? "Запрос ФИО отправлен: " + chats.length + " чатов." : "У всех подключённых клиентов ФИО уже есть.";
}

function notifyIssued(d) {   // клиенту: «Выдано, спасибо»
  if (!tgToken()) return;
  const ss = SpreadsheetApp.getActive(), by = {};
  (d.changes || []).forEach(x => {
    if (!x.issue) return;
    const sh = ss.getSheetByName(String(x.sheet));
    if (!sh) return;
    const r = sh.getRange(Number(x.row), 3, 1, 8).getValues()[0];   // C..J
    const k = clientNum(r[0]);
    const o = by[k] = by[k] || { n: 0, sum: 0, debt: 0 };
    o.n++; o.sum += Number(r[5]);
    if (String(r[7]) === "долг") o.debt += Number(r[5]);
  });
  const links = tgLinks(), langs = chatLangs(), items = [];  Object.keys(by).forEach(k => (links[k] || []).forEach(ch => {
    const o = by[k];
    items.push({ chat: ch, text: TX[langs[ch] || "ru"].issued(o.n, Math.round(o.sum * 100) / 100, Math.round(o.debt * 100) / 100) });
  }));
  queueAdd("issued" + Date.now(), "", items);   // уходит по триггеру очереди, сайт не ждёт
}

function notifyMenu() {
  const ui = SpreadsheetApp.getUi(), b = askBatch("Уведомления по партии");
  if (!b) return;
  if (ui.alert("Отправить клиентам уведомления по партии «" + b + "»?", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const r = notifyBatch(b);
  ui.alert(r.ok ? "Отправлено: " + r.sent + "\nУже получали: " + r.skipped + "\nБез бота: " + r.noLinkCount +
    (r.noLink.length ? " (" + r.noLink.join(", ") + ")" : "") + (r.errors ? "\nОшибок: " + r.errors : "") : r.error);
}

function notifyBatch(batch) {
  // UserLock сериализует только рассылки. Общая ScriptLock удерживается
  // лишь во время чтения/записи таблиц, но никогда во время сетевых запросов.
  const notifyLock = LockService.getUserLock();
  if (!notifyLock.tryLock(1000))
    return { ok: false, error: "Рассылка уже выполняется. Дождитесь её завершения." };

  try {
    const prepared = withLock(() => {
      applyMinBatch(batch, cfg());   // клиентам уходит итоговая сумма с минимумом
      const c = cfg();
      const rows = batchRows(batch, COLS).filter(r => !r[8]);
      if (!rows.length) return { error: "В партии «" + batch + "» нет невыданных посылок" };

      const by = {};
      rows.forEach(r => {
        const k = clientNum(r[2]);
        const o = by[k] = by[k] || { code: r[2], n: 0, kg: 0, sum: 0 };
        o.n++; o.kg += Number(r[4]); o.sum += Number(r[7]);
      });

      const links = tgLinks(), langs = chatLangs();
      const ss = SpreadsheetApp.getActive();
      let lg = ss.getSheetByName("Уведомления");
      if (!lg) {
        lg = ss.insertSheet("Уведомления");
        lg.getRange("A1:F1").setValues([["Партия", "Клиент", "chat_id", "Посылок", "Сумма", "Отправлено"]]).setFontWeight("bold");
        try { lg.hideSheet(); } catch (e) {}
      }

      const sent = {}, ln = lg.getLastRow();
      if (ln >= 2) lg.getRange(2, 1, ln - 1, 5).getValues().forEach(r => {
        sent[r[0] + "|" + clientNum(r[1]) + "|" + r[2]] = r[3] + "|" + fmt(r[4], 2);
      });

      let skipped = 0;
      const noLink = [], jobs = [];
      Object.keys(by).forEach(k => {
        const o = by[k], chats = links[k] || [];
        if (!chats.length) { noLink.push(o.code.replace(PREFIX, "")); return; }
        const sig = o.n + "|" + fmt(o.sum, 2);
        chats.forEach(chat => {
          if (sent[batch + "|" + k + "|" + chat] === sig) { skipped++; return; }
          jobs.push({ chat: chat, o: o, text: (NB[langs[chat]] || NB.ru)(batch, o, c.page, k) });
        });
      });
      return { jobs: jobs, noLink: noLink, skipped: skipped };
    }, 20000);

    if (prepared.error) return { ok: false, error: prepared.error };

    // Сетевые запросы и паузы выполняются без ScriptLock.
    let ok = 0, errors = 0;
    const logRows = [], dead = {};
    for (let a = 0; a < prepared.jobs.length; a += 25) {
      const part = prepared.jobs.slice(a, a + 25);
      const rs = tgFetchAll(part.map(j => ({
        method: "sendMessage",
        payload: { chat_id: j.chat, text: j.text }
      })));
      part.forEach((j, i) => {
        if (rs[i] && rs[i].ok) {
          ok++;
          logRows.push([String(batch), j.o.code, String(j.chat), j.o.n, j.o.sum, new Date()]);
        } else {
          errors++;
          const why = deadReason(rs[i] && rs[i].description);
          if (why) dead[String(j.chat)] = why;
        }
      });
      if (a + 25 < prepared.jobs.length) Utilities.sleep(800);
    }

    // Запись результата короткая и снова защищена общей блокировкой.
    if (logRows.length) withLock(() => {
      const ss = SpreadsheetApp.getActive();
      let lg = ss.getSheetByName("Уведомления");
      if (!lg) {
        lg = ss.insertSheet("Уведомления");
        lg.getRange("A1:F1").setValues([["Партия", "Клиент", "chat_id", "Посылок", "Сумма", "Отправлено"]]).setFontWeight("bold");
        try { lg.hideSheet(); } catch (e) {}
      }
      const at = lg.getLastRow() + 1;
      ensureRows(lg, at + logRows.length);
      lg.getRange(at, 1, logRows.length, 6).setValues(logRows);
    }, 15000);

    markDeadChats(dead);
    return {
      ok: true,
      sent: ok,
      skipped: prepared.skipped,
      errors: errors,
      noLinkCount: prepared.noLink.length,
      noLink: prepared.noLink.slice(0, 40)
    };
  } finally {
    try { notifyLock.releaseLock(); } catch (e) {}
  }
}


// ---------- Контакты клиентов ----------
function contactsSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Контакты");
  if (!sh) {
    sh = ss.insertSheet("Контакты");
    sh.getRange("A:C").setNumberFormat("@");
    sh.getRange("A1:D1").setValues([["Код", "Имя", "Телефон", "Цена за кг"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function contactsMap() {   // номер клиента -> {name, phones[], price, code}; кэш 60 секунд, сбрасывается при записи
  if (MEMO.cm) return MEMO.cm;
  let m = cget("cm");
  if (m) return (MEMO.cm = m);  m = {};
  const sh = contactsSheet(), n = sh.getLastRow();
  if (n >= 2) sh.getRange(2, 1, n - 1, 4).getValues().forEach(r => {
    const k = clientNum(r[0]);
    if (!k) return;
    const o = m[k] = m[k] || { name: "", phones: [], price: 0, code: String(r[0]).split("-").pop().trim() };
    if (r[1] && !o.name) o.name = String(r[1]);
    if (r[2] && o.phones.indexOf(String(r[2])) < 0) o.phones.push(String(r[2]));
    const pz = Number(String(r[3] || "").replace(",", "."));
    if (pz > 0 && !o.price) o.price = pz;
  });
  cput("cm", m, 60);
  MEMO.cm = m;
  return m;
}

function codesByPhone(phone) {
  const last = String(phone).replace(/\D/g, "").slice(-9), cm = contactsMap(), res = [];
  if (last.length < 7) return res;
  Object.keys(cm).forEach(k => { if (cm[k].phones.some(p => String(p).slice(-9) === last)) res.push(cm[k].code); });
  return res;
}

function importContacts(d) {
  const sh = contactsSheet(), n = sh.getLastRow();
  const idx = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, 3).getValues().forEach((r, i) => { idx[clientNum(r[0]) + "|" + r[2]] = i + 2; });
  let add = 0, upd = 0;
  const rows = [];
  (d.rows || []).forEach(x => {
    const nm = cleanName(x.name);
    const rawCode = String(x.code || ""), code = (rawCode.indexOf("-") >= 0 ? rawCode.split("-").pop() : rawCode).replace(/\D/g, "");
    if (!code || code.length > 6) return;
    (x.phones || []).forEach(p => {
      const ph = String(p).replace(/\D/g, "");
      if (ph.length < 7) return;
      const k = clientNum(code) + "|" + ph;
      if (idx[k] > 0) {
        if (nm && !String(sh.getRange(idx[k], 2).getValue()).trim()) { sh.getRange(idx[k], 2).setValue(nm); upd++; }
      } else if (!idx[k]) { rows.push([code, nm, ph]); idx[k] = -1; add++; }
    });
  });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
  cdel("cm");
  return { ok: true, added: add, updated: upd };
}

// ---------- Напоминания и список для звонков ----------
function waitMap() {   // невыданные посылки: клиент -> {code, n, kg, sum, oldest}
  const m = {};
  logSheets().forEach(sh => {
    const n = sh.getLastRow();
    if (n < 2) return;
    sh.getRange(2, 1, n - 1, COLS).getValues().forEach(r => {
      if (!String(r[3]).trim() || r[8]) return;
      const k = clientNum(r[2]);
      if (!k) return;
      const d = new Date(r[0]);
      const o = m[k] = m[k] || { code: String(r[2]), n: 0, kg: 0, sum: 0, oldest: d };
      o.n++; o.kg += Number(r[4]); o.sum += Number(r[7]);
      if (d < o.oldest) o.oldest = d;
    });
  });
  return m;
}

function remindSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Напоминания");
  if (!sh) {
    sh = ss.insertSheet("Напоминания");
    sh.getRange("A:A").setNumberFormat("@");
    sh.getRange("A1:C1").setValues([["Клиент", "Отправлено", "Последнее"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function remindState() {
  const sh = remindSheet(), n = sh.getLastRow(), s = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, 3).getValues().forEach((r, i) => {
    s[clientNum(r[0])] = { row: i + 2, cnt: Number(r[1]) || 0, last: r[2] ? new Date(r[2]) : null };
  });
  return s;
}

// запускается раз в день (триггер) и из меню
function remindUnissued() {
  if (!tgToken()) return { sent: 0, errors: 0 };
  const c = cfg(), DAY = 86400000, now = new Date();
  const W = waitMap(), links = tgLinks(), state = remindState(), sh = remindSheet();
  let sent = 0, errors = 0;
  Object.keys(W).forEach(k => {
    const o = W[k], chats = links[k] || [], s = state[k], cnt = s ? s.cnt : 0;
    if (!chats.length || cnt >= c.remindMax) return;
    const ref = cnt === 0 ? o.oldest : (s.last || o.oldest);
    if (now - ref < c.remindDays * DAY) return;
    const days = Math.floor((now - o.oldest) / DAY);
    const text = "Напоминание " + (cnt + 1) + " из " + c.remindMax + ". Клиент " + o.code + ": ваши посылки ждут выдачи: " +
      o.n + " " + word(o.n) + ", вес " + fmt(o.kg, 3) + " кг, к оплате " + fmt(o.sum, 2) + " сом. Самая старая приехала " +
      days + " дн. назад." + (c.page ? "\nСмотреть посылки: " + personalLink(c.page, k) : "");
    let ok = false;
    chats.forEach(chat => {
      let r; try { r = tg("sendMessage", { chat_id: chat, text: text }); } catch (e) { r = { ok: false }; }
      if (r.ok) { ok = true; sent++; } else errors++;
      Utilities.sleep(60);
    });
    if (ok) {
      if (s) sh.getRange(s.row, 2, 1, 2).setValues([[cnt + 1, now]]);
      else sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([[o.code, 1, now]]);
    }
  });
  // клиенты, забравшие всё, начинают цикл заново
  const del = Object.keys(state).filter(k => !W[k]).map(k => state[k].row).sort((a, b) => b - a);
  del.forEach(r => sh.deleteRow(r));
  return { sent: sent, errors: errors };
}

function remindMenu() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert("Отправить напоминания клиентам, у которых посылки ждут выдачи (по настройкам срока)?", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const r = remindUnissued();
  ui.alert("Отправлено напоминаний: " + r.sent + (r.errors ? "\nОшибок: " + r.errors : ""));
}

function callMenu() { const n = callList(); say("Готово: лист «Позвонить», клиентов: " + n); }

// кому надо позвонить или написать вручную: нет Telegram или напоминания исчерпаны
function callList() {
  const ss = SpreadsheetApp.getActive(), c = cfg(), now = new Date();
  const W = waitMap(), TG = tgData(), links = TG.links, cm = contactsMap(), st = remindState();
  const rows = [], urls = [];
  Object.keys(W).forEach(k => {
    const o = W[k], hasTg = (links[k] || []).length > 0, cnt = st[k] ? st[k].cnt : 0;
    const reason = !hasTg ? (TG.deadLinks[k] ? "Telegram недоступен" : "нет Telegram") : (cnt >= c.remindMax ? "напоминания исчерпаны" : "");
    if (!reason) return;
    const ct = cm[k] || { name: "", phones: [] };
    const msg = "Здравствуйте! Ваши посылки (" + o.n + " " + word(o.n) + ", " + fmt(o.sum, 2) + " сом) ждут выдачи. Клиент " + o.code + ".";
    rows.push([o.code, ct.name, ct.phones.join(", "), o.n, Math.round(o.kg * 1000) / 1000, Math.round(o.sum * 100) / 100,
      Math.floor((now - o.oldest) / 86400000), reason]);
    urls.push(ct.phones.length ? "https://wa.me/" + ct.phones[0] + "?text=" + encodeURIComponent(msg) : "");
  });
  const idx = rows.map((r, i) => i).sort((a, b) => rows[b][6] - rows[a][6]);   // дольше всех ждут: сверху
  let sh = ss.getSheetByName("Позвонить");
  if (sh) sh.clear(); else sh = ss.insertSheet("Позвонить");
  sh.getRange("A:C").setNumberFormat("@");
  sh.getRange("A1:I1").setValues([["Клиент", "Имя", "Телефон", "Посылок", "Вес, кг", "Сумма, сом", "Ждёт, дней", "Причина", "WhatsApp"]]).setFontWeight("bold");
  if (rows.length) {
    sh.getRange(2, 1, rows.length, 8).setValues(idx.map(i => rows[i]));
    sh.getRange(2, 9, rows.length, 1).setRichTextValues(idx.map(i => [urls[i]
      ? SpreadsheetApp.newRichTextValue().setText("Написать").setLinkUrl(urls[i]).build()
      : SpreadsheetApp.newRichTextValue().setText("нет номера").build()]));
  }
  sh.setFrozenRows(1);
  return rows.length;
}


// ---------- Долги, касса, статистика ----------
function allRows() {   // все посылки всех партий (колонки A..K)
  const res = [];
  logSheets().forEach(sh => {
    const n = sh.getLastRow();
    if (n < 2) return;
    sh.getRange(2, 1, n - 1, PCOLS).getValues().forEach(r => { if (String(r[3]).trim()) res.push(r); });
  });
  return res;
}
function rnd(x, k) { const p = Math.pow(10, k || 2); return Math.round(x * p) / p; }
function writeSheet(name, rows, textCols) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (sh) sh.clear(); else sh = ss.insertSheet(name);
  const w = Math.max.apply(null, rows.map(r => r.length).concat([1]));
  rows = rows.map(r => r.concat(Array(w - r.length).fill("")));
  if (textCols) sh.getRange(1, 1, rows.length, textCols).setNumberFormat("@");
  sh.getRange(1, 1, rows.length, w).setValues(rows);
  return sh;
}

function debtMenu() {
  const cm = contactsMap(), by = {};
  allRows().forEach(r => {
    if (String(r[9]) !== "долг") return;
    const k = clientNum(r[2]);
    const o = by[k] = by[k] || { code: String(r[2]), n: 0, sum: 0, old: null };
    o.n++; o.sum += Number(r[7]);
    const d = new Date(r[8]);
    if (!o.old || d < o.old) o.old = d;
  });
  const list = Object.keys(by).map(k => by[k]).sort((a, b) => b.sum - a.sum);
  const rows = [["Клиент", "Имя", "Телефон", "Посылок в долг", "Сумма долга, сом", "Самый старый долг"]];
  let total = 0, cnt = 0;
  list.forEach(o => {
    const c = cm[clientNum(o.code)] || {};
    rows.push([o.code, c.name || "", (c.phones || []).join(", "), o.n, rnd(o.sum), o.old ? fmtDate(o.old) : ""]);
    total += o.sum; cnt += o.n;
  });
  rows.push(["ИТОГО", "", "", cnt, rnd(total), ""]);
  const sh = writeSheet("Должники", rows, 3);
  sh.getRange("A1:F1").setFontWeight("bold"); sh.getRange(rows.length, 1, 1, 6).setFontWeight("bold");
  say(list.length ? "Должников: " + list.length + ", общий долг " + fmt(total, 2) + " сом. Лист «Должники» обновлён." : "Долгов нет.");
}

function cashMenu() {
  const day = x => x ? Utilities.formatDate(new Date(x), tz(), "yyyy-MM-dd") : "";
  const today = day(new Date());
  let issued = 0, issuedSum = 0, debtNew = 0, got = 0, repaid = 0;
  allRows().forEach(r => {
    const cost = Number(r[7]), issToday = day(r[8]) === today, paidToday = day(r[10]) === today;
    if (issToday) { issued++; issuedSum += cost; if (String(r[9]) === "долг") debtNew += cost; }
    if (paidToday) { got += cost; if (!issToday) repaid += cost; }
  });
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Касса");
  if (!sh) {
    sh = ss.insertSheet("Касса");
    sh.getRange("A:A").setNumberFormat("@");
    sh.getRange(1, 1, 1, 6).setValues([["Дата", "Выдано, шт", "Выдано, сом", "Получено, сом", "В долг, сом", "Погашено долгов, сом"]]).setFontWeight("bold");
  }
  const row = [today, issued, rnd(issuedSum), rnd(got), rnd(debtNew), rnd(repaid)];
  const n = sh.getLastRow();
  const dates = n >= 2 ? sh.getRange(2, 1, n - 1, 1).getValues().map(r => String(r[0])) : [];
  const at = dates.indexOf(today);
  sh.getRange(at >= 0 ? at + 2 : n + 1, 1, 1, 6).setValues([row]);
  say("Сегодня: выдано " + issued + " шт на " + fmt(issuedSum, 2) + " сом.\nПолучено: " + fmt(got, 2) + " сом.\nВ долг: " + fmt(debtNew, 2) + " сом.\nПогашено долгов: " + fmt(repaid, 2) + " сом.");
}

function statsMenu() {
  const rows = allRows(), cm = contactsMap(), now = new Date();
  const out = [], heads = [];
  const day = x => Utilities.formatDate(new Date(x), tz(), "yyyy-MM-dd");
  const add = (o, r) => { o.n++; o.kg += Number(r[4]); o.s += Number(r[7]); };

  const byDay = {};
  rows.forEach(r => add(byDay[day(r[0])] = byDay[day(r[0])] || { n: 0, kg: 0, s: 0 }, r));
  heads.push(out.length + 1); out.push(["ПО ДНЯМ (последние 30)", "Посылок", "Вес, кг", "Сумма, сом"]);
  Object.keys(byDay).sort().reverse().slice(0, 30).forEach(k => out.push([k, byDay[k].n, rnd(byDay[k].kg, 3), rnd(byDay[k].s)]));
  out.push([]);

  const byB = {}, bOrder = [];
  rows.forEach(r => {
    const b = String(r[1]);
    if (!byB[b]) { byB[b] = { n: 0, kg: 0, s: 0, iss: 0, debt: 0 }; bOrder.push(b); }
    add(byB[b], r);
    if (r[8]) byB[b].iss++;
    if (String(r[9]) === "долг") byB[b].debt += Number(r[7]);
  });
  heads.push(out.length + 1); out.push(["ПО ПАРТИЯМ", "Посылок", "Вес, кг", "Сумма, сом", "Выдано", "Не выдано", "Долг, сом"]);
  bOrder.forEach(b => out.push([b, byB[b].n, rnd(byB[b].kg, 3), rnd(byB[b].s), byB[b].iss, byB[b].n - byB[b].iss, rnd(byB[b].debt)]));
  out.push([]);

  const byC = {};
  rows.forEach(r => { const k = clientNum(r[2]); add(byC[k] = byC[k] || { code: String(r[2]), n: 0, kg: 0, s: 0 }, r); });
  heads.push(out.length + 1); out.push(["ТОП-10 КЛИЕНТОВ ПО СУММЕ", "Имя", "Посылок", "Вес, кг", "Сумма, сом"]);
  Object.keys(byC).map(k => byC[k]).sort((a, b) => b.s - a.s).slice(0, 10)
    .forEach(o => out.push([o.code, (cm[clientNum(o.code)] || {}).name || "", o.n, rnd(o.kg, 3), rnd(o.s)]));
  out.push([]);

  const old = {}, limit = now.getTime() - 30 * 86400000;
  rows.forEach(r => {
    if (r[8] || new Date(r[0]).getTime() > limit) return;
    const k = clientNum(r[2]);
    const o = old[k] = old[k] || { code: String(r[2]), n: 0, kg: 0, s: 0, first: new Date(r[0]) };
    add(o, r);
    if (new Date(r[0]) < o.first) o.first = new Date(r[0]);
  });
  heads.push(out.length + 1); out.push(["НЕ ВЫДАНО БОЛЬШЕ 30 ДНЕЙ", "Имя", "Посылок", "Сумма, сом", "Самая старая"]);
  Object.keys(old).map(k => old[k]).sort((a, b) => a.first - b.first)
    .forEach(o => out.push([o.code, (cm[clientNum(o.code)] || {}).name || "", o.n, rnd(o.s), day(o.first)]));
  if (!Object.keys(old).length) out.push(["нет"]);

  const sh = writeSheet("Статистика", out, 1);
  sh.getRangeList(heads.map(i => "A" + i + ":G" + i)).setFontWeight("bold").setBackground("#eeeeee");
  sh.setColumnWidth(1, 220);
  say("Лист «Статистика» обновлён.");
}

// ---------- PDF клиентам, история за период, тексты на двух языках ----------
const PDF_STEP = 20;   // клиентов за один запрос

function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

function chatLangs() {   // chat_id -> язык (ru или ky)
  const sh = chatSheet(), n = sh.getLastRow(), m = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, 2).getValues().forEach(r => { m[String(r[0])] = r[1] === "ky" ? "ky" : "ru"; });
  return m;
}

const NB = {   // уведомление по партии
  ru: (b, o, page, k) => "Здравствуйте! Партия " + b + ".\nКлиент " + o.code + ": приехало " + o.n + " " + word(o.n) +
    ", вес " + fmt(o.kg, 3) + " кг, к оплате " + fmt(o.sum, 2) + " сом." + (page ? "\nСмотреть посылки: " + personalLink(page, k) : ""),
  ky: (b, o, page, k) => "Саламатсызбы! Партия " + b + ".\nКардар " + o.code + ": " + o.n + " посылка келди" +
    ", салмагы " + fmt(o.kg, 3) + " кг, төлөө керек: " + fmt(o.sum, 2) + " сом." + (page ? "\nПосылкаларды көрүү: " + personalLink(page, k) : "")
};

const PT = {   // тексты PDF
  ru: { title: "Выписка по посылкам", client: "Клиент", fio: "ФИО", batch: "Партия", date: "Дата",
    h: ["№", "Трек", "Вес, кг", "Цена за кг", "Сумма, сом", "Статус"], st: ["ждёт выдачи", "выдан", "в долг"],
    tot: ["Посылок", "Общий вес, кг", "Итого по партии, сом", "Не выдано, сом", "Долг по всем партиям, сом"], cap: b => "Выписка по партии " + b },
  ky: { title: "Посылкалар боюнча маалымат", client: "Кардар", fio: "Аты-жөнү", batch: "Партия", date: "Датасы",
    h: ["№", "Трек", "Салмагы, кг", "1 кг баасы", "Суммасы, сом", "Абалы"], st: ["берүүнү күтүүдө", "берилди", "карызга"],
    tot: ["Посылка", "Жалпы салмак, кг", "Партия боюнча жыйынтык, сом", "Берилбеген, сом", "Бардык партиялар боюнча карыз, сом"], cap: b => b + " партиясы боюнча маалымат" }
};

function pdfData(batch) {
  const list = batchRows(batch, PCOLS);
  if (!list.length) return null;
  const by = {}, debt = {};
  list.forEach(r => {
    const k = clientNum(r[2]);
    if (!String(r[3]).trim() || !k) return;
    (by[k] = by[k] || { code: String(r[2]), rows: [] }).rows.push(r);
  });
  allRows().forEach(r => { if (String(r[9]) === "долг") { const k = clientNum(r[2]); debt[k] = (debt[k] || 0) + Number(r[7]); } });
  return { by: by, debt: debt, six: cfg().six, cm: contactsMap() };
}

function pdfKeys(P, filter) {   // filter: "all" или "debt"
  return Object.keys(P.by).filter(k => filter !== "debt" || (P.debt[k] || 0) > 0).sort(cmpKey);
}

function pdfBlob(P, k, lang, batch) {
  const t = PT[lang] || PT.ru, o = P.by[k], name = (P.cm[k] || {}).name || "";
  let kg = 0, sum = 0, left = 0;
  const body = o.rows.map((r, i) => {
    const issued = !!r[8], tr = String(r[3]);
    kg += Number(r[4]); sum += Number(r[7]); if (!issued) left += Number(r[7]);
    const st = issued ? (String(r[9]) === "долг" ? t.st[2] : t.st[1]) : t.st[0];
    return "<tr><td>" + (i + 1) + "</td><td>" + esc(P.six ? tr.slice(-6) : tr) + "</td><td align=right>" + fmt(r[4], 3) +
      "</td><td align=right>" + fmt(r[6], 2) + "</td><td align=right>" + fmt(r[7], 2) + "</td><td>" + st + "</td></tr>";
  }).join("");
  const line = (a, b, bold) => "<tr><td>" + a + "</td><td align=right>" + (bold ? "<b>" + b + "</b>" : b) + "</td></tr>";
  const html = "<html><body style='font-family:Arial,sans-serif;font-size:11pt'>" +
    "<h2>" + t.title + "</h2>" +
    "<p>" + t.client + ": <b>" + esc(o.code) + "</b>" + (name ? "<br>" + t.fio + ": " + esc(name) : "") +
    "<br>" + t.batch + ": " + esc(batch) + "<br>" + t.date + ": " + Utilities.formatDate(new Date(), tz(), "dd.MM.yyyy") + "</p>" +
    "<table border='1' cellpadding='4' cellspacing='0' width='100%'><tr bgcolor='#eeeeee'>" + t.h.map(x => "<th>" + x + "</th>").join("") + "</tr>" + body + "</table><br>" +
    "<table cellpadding='3' cellspacing='0'>" +
    line(t.tot[0], o.rows.length) + line(t.tot[1], fmt(kg, 3)) + line(t.tot[2], fmt(sum, 2), true) + line(t.tot[3], fmt(left, 2)) +
    ((P.debt[k] || 0) > 0 ? line(t.tot[4], fmt(P.debt[k], 2), true) : "") + "</table></body></html>";
  return Utilities.newBlob(html, "text/html", "x.html").getAs("application/pdf")
    .setName("cargo_" + String(batch).replace(/[^\w-]/g, "") + "_" + o.code + ".pdf");
}

function pdfPreview(d, c) {   // один PDF на сайт, в Telegram не уходит
  const batch = String(d.batch || c.batch), k = clientNum(String(d.code || "")), P = pdfData(batch);
  if (!P) return { ok: false, error: "Партии «" + batch + "» нет" };
  if (!P.by[k]) return { ok: false, error: "У клиента нет посылок в партии «" + batch + "»" };
  const chats = tgLinks()[k] || [], lang = chats.length ? (chatLangs()[chats[0]] || "ru") : "ru";
  const b = pdfBlob(P, k, lang, batch);
  return { ok: true, name: b.getName(), lang: lang, b64: Utilities.base64Encode(b.getBytes()) };
}

function pdfLog() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("PDF");
  if (!sh) {
    sh = ss.insertSheet("PDF");
    sh.getRange("A:D").setNumberFormat("@"); sh.getRange("E:E").setNumberFormat(DATE_FMT);
    sh.getRange("A1:E1").setValues([["Партия", "Клиент", "chat_id", "Статус", "Время"]]).setFontWeight("bold");
    sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}

function pdfStep(d, c) {   // обрабатывает PDF_STEP клиентов начиная с d.from; сайт вызывает по кругу до done
  if (!tgToken()) return { ok: false, error: "Нет токена бота (Настройки, B7)" };
  const cache = CacheService.getScriptCache();
  if (cache.get("pdfbusy")) return { ok: false, error: "Отправка уже идёт, подождите минуту" };
  cache.put("pdfbusy", "1", 300);
  try {
    const batch = String(d.batch || c.batch), P = pdfData(batch);
    if (!P) return { ok: false, error: "Партии «" + batch + "» нет" };
    const keys = pdfKeys(P, d.filter), from = Math.max(0, Number(d.from) || 0), end = Math.min(keys.length, from + PDF_STEP);
    const lg = pdfLog(), done = pdfDone(lg, batch), TD = tgData(), links = TD.links, langs = chatLangs(), logRows = [], dead = {};
    let sent = 0, skipped = 0, errors = 0, noBot = 0;
    for (let i = from; i < end; i++) {
      const k = keys[i], o = P.by[k], chats = links[k] || [];
      if (!chats.length) {
        noBot++;
        const dl = TD.deadLinks[k];
        if (!done.nobot[k]) logRows.push([String(batch), o.code, dl ? String(dl[0]) : "", dl ? "ошибка: Telegram недоступен" : "нет бота", new Date()]);
        continue;
      }
      chats.forEach(chat => {
        if (!d.force && done.ok[k + "|" + chat]) { skipped++; return; }
        const lang = langs[chat] || "ru";
        let st;
        try {
          const r = tg("sendDocument", { chat_id: chat, document: pdfBlob(P, k, lang, batch), caption: (PT[lang] || PT.ru).cap(batch) });
          st = r.ok ? "ок" : "ошибка: " + (r.description || "");
          if (!r.ok) { const why = deadReason(r.description); if (why) dead[String(chat)] = why; }
        } catch (e) { st = "ошибка: " + String(e).slice(0, 100); }
        if (st === "ок") sent++; else errors++;
        logRows.push([String(batch), o.code, String(chat), st, new Date()]);
        Utilities.sleep(60);
      });
    }
    if (logRows.length) lg.getRange(lg.getLastRow() + 1, 1, logRows.length, 5).setValues(logRows);
    markDeadChats(dead);
    return { ok: true, total: keys.length, next: end, done: end >= keys.length, sent: sent, skipped: skipped, errors: errors, noBot: noBot };
  } finally { cache.remove("pdfbusy"); }
}

function pdfDone(lg, batch) {   // что уже отправлено по партии
  const n = lg.getLastRow(), ok = {}, nobot = {};
  if (n >= 2) lg.getRange(2, 1, n - 1, 4).getValues().forEach(r => {
    if (String(r[0]) !== String(batch)) return;
    const k = clientNum(r[1]);
    if (r[3] === "ок") ok[k + "|" + r[2]] = 1; else if (r[3] === "нет бота") nobot[k] = 1;
  });
  return { ok: ok, nobot: nobot };
}

function parseDay(s, end) {
  const t = String(s || "").trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), y, mo, dd;
  if (m) { y = +m[1]; mo = +m[2]; dd = +m[3]; }
  else {
    m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!m) return null;
    dd = +m[1]; mo = +m[2]; y = +m[3];
  }
  return end ? new Date(y, mo - 1, dd, 23, 59, 59) : new Date(y, mo - 1, dd, 0, 0, 0);}

function historyRange(d) {   // посылки, принятые за период (по дате приёма) -> лист «История»
  const a = parseDay(d.from, false), b = parseDay(d.to, true);
  if (!a || !b || a > b) return { ok: false, error: "Укажите период: с даты и по дату" };
  const code = String(d.code || "").replace(/\D/g, ""), num = code ? clientNum(code) : "", cm = contactsMap();
  const list = allRows().filter(r => { const t = new Date(r[0]); return t >= a && t <= b && (!num || clientNum(r[2]) === num); })
    .sort((x, y) => new Date(x[0]) - new Date(y[0]));
  const rows = [["Дата", "Партия", "Клиент", "Имя", "Трек", "Вес, кг", "Стоимость, сом", "Выдан", "Оплата", "Дата оплаты"]];
  let kg = 0, sum = 0, issued = 0, debt = 0;
  list.forEach(r => {
    rows.push([fmtDate(r[0]), String(r[1]), String(r[2]), (cm[clientNum(r[2])] || {}).name || "", String(r[3]), Number(r[4]), Number(r[7]),
      r[8] ? fmtDate(r[8]) : "", String(r[9] || ""), r[10] ? fmtDate(r[10]) : ""]);
    kg += Number(r[4]); sum += Number(r[7]);
    if (r[8]) issued++;
    if (String(r[9]) === "долг") debt += Number(r[7]);
  });
  rows.push(["ИТОГО", "", "", "", list.length + " шт.", rnd(kg, 3), rnd(sum), "выдано " + issued, "долг " + rnd(debt), ""]);
  const sh = writeSheet("История", rows, 5);
  sh.getRange(1, 1, 1, 10).setFontWeight("bold"); sh.getRange(rows.length, 1, 1, 10).setFontWeight("bold"); sh.setFrozenRows(1);
  return { ok: true, count: list.length, kg: rnd(kg, 3), sum: rnd(sum), issued: issued, debt: rnd(debt) };
}

function historyAsk() {
  const ui = SpreadsheetApp.getUi();
  const a = ui.prompt("История: с даты (ГГГГ-ММ-ДД или ДД.ММ.ГГГГ)", ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const b = ui.prompt("По дату (ГГГГ-ММ-ДД или ДД.ММ.ГГГГ)", ui.ButtonSet.OK_CANCEL);
  if (b.getSelectedButton() !== ui.Button.OK) return;
  const r = historyRange({ from: a.getResponseText(), to: b.getResponseText() });
  say(r.ok ? "Лист «История» обновлён. Посылок: " + r.count + ", вес " + fmt(r.kg, 3) + " кг, сумма " + fmt(r.sum, 2) + " сом" : r.error);
}


function fixTracksMenu() {   // в старых записях заменяет русские буквы-двойники в треках на латинские
  let fixed = 0;
  logSheets().forEach(sh => {
    const n = sh.getLastRow();
    if (n < 2) return;
    const rng = sh.getRange(2, 4, n - 1, 1), v = rng.getValues();
    let ch = false;
    v.forEach(r => { const t = String(r[0]); if (t && norm(t) !== t.toUpperCase().replace(/\s/g, "")) { r[0] = norm(t); fixed++; ch = true; } });
    if (ch) rng.setValues(v);
  });
  rebuildIdx();
  say("Исправлено треков: " + fixed);
}


// ---------- История посылок для клиента (бот и страница клиента) ----------
const HT = {
  ru: { title: "История посылок", client: "Клиент", fio: "Имя", period: "Период", date: "Сформировано",
    h: ["№", "Дата", "Партия", "Трек", "Вес, кг", "Сумма, сом", "Статус"], st: ["ждёт выдачи", "выдан", "в долг"],
    tot: ["Посылок за период", "Общий вес, кг", "Сумма за период, сом", "Не выдано, сом", "Долг по всем партиям, сом"] },
  ky: { title: "Посылкалар тарыхы", client: "Кардар", fio: "Аты", period: "Мезгил", date: "Түзүлгөн күнү",
    h: ["№", "Датасы", "Партия", "Трек", "Салмагы, кг", "Суммасы, сом", "Абалы"], st: ["берүүнү күтүүдө", "берилди", "карызга"],
    tot: ["Мезгилдеги посылка", "Жалпы салмак, кг", "Мезгил боюнча сумма, сом", "Берилбеген, сом", "Бардык партиялар боюнча карыз, сом"] }
};

function dmy(x) { return Utilities.formatDate(new Date(x), tz(), "dd.MM.yyyy"); }

function histBlob(num, a, b, lang) {   // PDF по посылкам клиента, принятым в период; null, если их нет
  const t = HT[lang] || HT.ru, all = allParcels(num), six = cfg().six, cm = contactsMap()[num] || {};
  const list = all.filter(x => { const d = new Date(x.v[0]); return d >= a && d <= b; }).sort((x, y) => new Date(x.v[0]) - new Date(y.v[0]));
  if (!list.length) return null;
  let kg = 0, sum = 0, left = 0, debt = 0;
  all.forEach(x => { if (String(x.v[9]) === "долг") debt += Number(x.v[7]); });
  const body = list.map((x, i) => {
    const r = x.v, tr = String(r[3]);
    kg += Number(r[4]); sum += Number(r[7]); if (!r[8]) left += Number(r[7]);
    const st = r[8] ? (String(r[9]) === "долг" ? t.st[2] : t.st[1]) : t.st[0];
    return "<tr><td>" + (i + 1) + "</td><td>" + dmy(r[0]) + "</td><td>" + esc(r[1]) + "</td><td>" + esc(six ? tr.slice(-6) : tr) +
      "</td><td align=right>" + fmt(r[4], 3) + "</td><td align=right>" + fmt(r[7], 2) + "</td><td>" + st + "</td></tr>";
  }).join("");  const line = (x, y, bold) => "<tr><td>" + x + "</td><td align=right>" + (bold ? "<b>" + y + "</b>" : y) + "</td></tr>";
  const html = "<html><body style='font-family:Arial,sans-serif;font-size:10pt'><h2>" + t.title + "</h2>" +
    "<p>" + t.client + ": <b>" + PREFIX + esc(num) + "</b>" + (cm.name ? "<br>" + t.fio + ": " + esc(cm.name) : "") +
    "<br>" + t.period + ": " + dmy(a) + " — " + dmy(b) + "<br>" + t.date + ": " + dmy(new Date()) + "</p>" +
    "<table border='1' cellpadding='4' cellspacing='0' width='100%'><tr bgcolor='#eeeeee'>" + t.h.map(h => "<th>" + h + "</th>").join("") + "</tr>" + body + "</table><br>" +
    "<table cellpadding='3' cellspacing='0'>" + line(t.tot[0], list.length) + line(t.tot[1], fmt(kg, 3)) + line(t.tot[2], fmt(sum, 2), true) +
    line(t.tot[3], fmt(left, 2)) + (debt > 0 ? line(t.tot[4], fmt(debt, 2), true) : "") + "</table></body></html>";
  return Utilities.newBlob(html, "text/html", "x.html").getAs("application/pdf").setName("history_" + PREFIX + num + ".pdf");
}

function histLimit(id, inc) {   // не больше 5 PDF в сутки на клиента/чат; true = можно
  const props = PropertiesService.getScriptProperties(), key = "hl_" + id, today = Utilities.formatDate(new Date(), tz(), "yyyyMMdd");
  const p = String(props.getProperty(key) || "").split(":"), n = p[0] === today ? Number(p[1]) || 0 : 0;
  if (n >= 5) return false;
  if (inc) props.setProperty(key, today + ":" + (n + 1));
  return true;
}

function clientHistory(d, c) {   // страница клиента: тот же доступ, что и к списку посылок
  const code = String(d.code || "").replace(/\D/g, "");
  if (!code || code.length > 6) return { ok: false, error: "Введите код клиента цифрами" };
  const num = clientNum(code), bad = clientAuth(d, c, num);
  if (bad) return bad;
  const a = parseDay(d.from, false), b = parseDay(d.to, true);
  if (!a || !b || a > b) return { ok: false, error: "Укажите период: с даты и по дату" };
  if (b - a > 366 * 86400000) return { ok: false, error: "Период не больше 12 месяцев" };
  if (!histLimit("w" + num, false)) return { ok: false, error: "Лимит: 5 запросов в сутки. Попробуйте завтра." };
  const blob = histBlob(num, a, b, d.lang === "ky" ? "ky" : "ru");
  if (!blob) return { ok: false, error: "За этот период посылок нет" };
  histLimit("w" + num, true);
  return { ok: true, name: blob.getName(), b64: Utilities.base64Encode(blob.getBytes()) };
}

function histPeriod(kind) {   // "7d" | "m" | "pm" -> [с, по]
  const n = new Date(), end = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 23, 59, 59);
  if (kind === "7d") return [new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6), end];
  if (kind === "m") return [new Date(n.getFullYear(), n.getMonth(), 1), end];
  return [new Date(n.getFullYear(), n.getMonth() - 1, 1), new Date(n.getFullYear(), n.getMonth(), 0, 23, 59, 59)];
}

function histRun(chat, code, a, b, lang, t, send) {
  if (b - a > 366 * 86400000) return send(t.hTooLong);
  if (!histLimit("c" + chat, false)) return send(t.hLimit);
  const blob = histBlob(clientNum(code), a, b, lang);
  if (!blob) return send(t.hNone);
  histLimit("c" + chat, true);
  tg("sendDocument", { chat_id: chat, document: blob, caption: t.hCap(dmy(a), dmy(b)) });
  return send(t.hDone);
}

function histStep(c, chat, txt, mine, t, lang, send) {
  const d = c.data || {}, perKb = () => kb([[t.h7, t.hM], [t.hPM, t.hC], [t.cancel]]), cancelKb = () => kb([[t.cancel]]);
  if (txt === t.cancel) { putChat(chat, { step: "", data: {} }); return send(t.cancelled); }
  if (c.step === "h_code") {
    const own = mine.filter(x => clientNum(x) === clientNum(txt.replace(/^7777-?/, "")))[0];
    if (!own) return send(t.hPickCode, kb(mine.map(x => [PREFIX + x]).concat([[t.cancel]])));
    putChat(chat, { step: "h_per", data: { code: own } });
    return send(t.hAsk, perKb());
  }
  if (c.step === "h_per") {
    if (txt === t.hC) { putChat(chat, { step: "h_from", data: d }); return send(t.hFrom, cancelKb()); }
    const kind = txt === t.h7 ? "7d" : txt === t.hM ? "m" : txt === t.hPM ? "pm" : "";
    if (!kind) return send(t.hAsk, perKb());
    const p = histPeriod(kind);
    putChat(chat, { step: "", data: {} });
    return histRun(chat, d.code, p[0], p[1], lang, t, send);
  }
  if (c.step === "h_from") {
    const a = parseDay(txt, false);
    if (!a) return send(t.hBadDate, cancelKb());
    putChat(chat, { step: "h_to", data: { code: d.code, from: a.getTime() } });
    return send(t.hTo, cancelKb());
  }
  const a = new Date(Number(d.from)), b = parseDay(txt, true);   // h_to
  if (!b || b < a) return send(t.hBadDate, cancelKb());
  putChat(chat, { step: "", data: {} });
  return histRun(chat, d.code, a, b, lang, t, send);
}


// ---------- Диалог клиента с администратором ----------
// Активные обращения лежат в свойствах скрипта (быстро), журнал — в скрытом листе «Обращения».
const SUP_STALE_W = 12 * 3600000, SUP_STALE_O = 24 * 3600000;

function supLoad() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("sup") || "{}"); } catch (e) { return {}; } }
function supSave(M) { PropertiesService.getScriptProperties().setProperty("sup", JSON.stringify(M)); }
function supActive(chat) { const M = supLoad(); return Object.keys(M).some(k => M[k].c === chat || M[k].a === chat); }
function supOpen() { const M = supLoad(); return Object.keys(M).map(k => M[k]).filter(x => x.s === "o").sort((a, b) => a.n - b.n); }
function supLangOf(chat) { return getChat(chat).lang === "ky" ? "ky" : "ru"; }

function supSheet() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Обращения");
  if (!sh) {
    sh = ss.insertSheet("Обращения");
    sh.getRange("A1:G1").setValues([["№", "Создано", "Клиент", "Имя", "Админ", "Статус", "Закрыто"]]).setFontWeight("bold");
    sh.getRange("B:B").setNumberFormat(DATE_FMT); sh.getRange("G:G").setNumberFormat(DATE_FMT); sh.getRange("C:C").setNumberFormat("@");
    sh.setFrozenRows(1);
    try { sh.hideSheet(); } catch (e) {}
  }
  return sh;
}
function supLogAdd(n, info, admin, status) {
  const sh = supSheet(), r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, 7).setValues([[n, new Date(), info.code, info.name, admin || "", status, ""]]);
  return r;
}
function supLogSet(r, col, v) { try { supSheet().getRange(r, col).setValue(v); } catch (e) {} }

function supClientInfo(chat) {
  const codes = chatCodes(chat), cm = contactsMap();
  const names = codes.map(cd => (cm[clientNum(cd)] || {}).name).filter(Boolean);
  return { code: codes.map(x => PREFIX + x).join(", "), name: names[0] || "" };
}
function supAdmins() {
  const sh = chatSheet(), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, 7).getValues().filter(r => String(r[6]) === "да").map(r => String(r[0]));
}
function supNext() {
  const props = PropertiesService.getScriptProperties(), n = Number(props.getProperty("sup_n") || 0) + 1;
  props.setProperty("sup_n", String(n));
  return n;
}

function supClose(M, tk, clientKey, reason) {
  delete M[tk.n]; supSave(M);
  supLogSet(tk.r, 6, reason); supLogSet(tk.r, 7, new Date());
  const lc = supLangOf(tk.c);
  sendTo(tk.c, TX[lc][clientKey || "supClosed"], menuKb(lc, !!getChat(tk.c).admin));
  if (tk.a) sendTo(tk.a, "Диалог №" + tk.n + " завершён.", menuKb(supLangOf(tk.a), true));
  logAct("диалог с клиентом", "№" + tk.n + " " + (tk.code || "") + " (" + reason + ")");
}

function supTake(M, n, adminChat, adminName) {
  const mine = Object.keys(M).map(k => M[k]).filter(x => x.a === adminChat && x.s === "w")[0];
  if (mine) return sendTo(adminChat, "Сначала завершите диалог №" + mine.n + " (кнопка «" + ADM.end + "»).", kb([[ADM.end]]));
  const tk = M[n];
  if (!tk) return sendTo(adminChat, "Обращение №" + n + " уже закрыто.", menuKb(supLangOf(adminChat), true));
  if (tk.s !== "o") return sendTo(adminChat, "Обращение №" + n + " уже принял другой администратор.", menuKb(supLangOf(adminChat), true));
  tk.s = "w"; tk.a = adminChat; tk.t = Date.now();
  const ids = tk.m || []; tk.m = [];
  supSave(M);
  supLogSet(tk.r, 5, adminName); supLogSet(tk.r, 6, "в работе");
  sendTo(adminChat, "Вы на связи с клиентом " + (tk.code || "не привязан") + (tk.name ? " · " + tk.name : "") + " (№" + n + "). Пишите ответ: он уйдёт клиенту.", kb([[ADM.end]]));
  ids.forEach(id => tg("copyMessage", { chat_id: adminChat, from_chat_id: tk.c, message_id: id }));
  supAdmins().forEach(a => { if (a !== adminChat) tg("sendMessage", { chat_id: a, text: "Обращение №" + n + " принял " + adminName + "." }); });
  const lc = supLangOf(tk.c);
  return sendTo(tk.c, TX[lc].supOn, kb([[TX[lc].supEnd]]));
}

function supStartByAdmin(adminChat, adminName, clientChat) {   // админ сам подключается к клиенту
  const M = supLoad(), busy = Object.keys(M).map(k => M[k]);
  if (busy.some(x => x.a === adminChat && x.s === "w")) return sendTo(adminChat, "Сначала завершите текущий диалог.", kb([[ADM.end]]));
  const cl = busy.filter(x => x.c === clientChat)[0];
  if (cl && cl.s === "o") return supTake(M, cl.n, adminChat, adminName);
  if (cl) return sendTo(adminChat, "Клиент уже в диалоге с другим администратором.", adminKb());
  const info = supClientInfo(clientChat), n = supNext();
  M[n] = { n: n, c: clientChat, a: adminChat, s: "w", t: Date.now(), m: [], code: info.code, name: info.name, r: supLogAdd(n, info, adminName, "в работе") };
  supSave(M);
  sendTo(adminChat, "Диалог №" + n + " с клиентом " + (info.code || "не привязан") + (info.name ? " · " + info.name : "") + " начат. Пишите: сообщения уйдут клиенту.", kb([[ADM.end]]));
  const lc = supLangOf(clientChat);
  return sendTo(clientChat, TX[lc].supOn, kb([[TX[lc].supEnd]]));
}

function supRoute(m, c, chat, txt, lang) {   // true = сообщение обработано; блокировка только если оно относится к обращениям
  const t = TX[lang], M = supLoad();
  const mine = Object.keys(M).some(k => M[k].c === chat || M[k].a === chat);
  if (!(mine || c.step === "sup_q" || txt === t.m_sup || txt === ADM.end || /^\/(call|take_\d+|end)\b/i.test(txt))) return false;
  return withLock(() => supRouteBody(m, c, chat, txt, lang), 15000);
}

function supSweep(M, now) {   // автозакрытие давних обращений
  now = now || Date.now();
  Object.keys(M).forEach(k => {
    const x = M[k];
    if (x.s === "w" && now - x.t > SUP_STALE_W) supClose(M, x, "supClosed", "авто: нет активности");
    else if (x.s === "o" && now - x.t > SUP_STALE_O) supClose(M, x, "supNoAnswer", "авто: без ответа");
  });
}

function supRouteBody(m, c, chat, txt, lang) {
  const M = supLoad(), now = Date.now(), t = TX[lang];
  supSweep(M, now);
  const cmd = txt.match(/^\/take_(\d+)/i);
  if (cmd && c.admin) { supTake(M, cmd[1], chat, String((m.from || {}).first_name || "админ")); return true; }
  const all = Object.keys(M).map(k => M[k]);
  const asAdmin = c.admin ? all.filter(x => x.a === chat && x.s === "w")[0] : null;
  if (asAdmin) {
    if (txt === ADM.end || /^\/end\b/i.test(txt)) { supClose(M, asAdmin, "supClosed", "закрыто админом"); return true; }
    if (txt.charAt(0) === "/") return false;
    tg("copyMessage", { chat_id: asAdmin.c, from_chat_id: chat, message_id: m.message_id });
    asAdmin.t = now; supSave(M);
    return true;
  }
  const tk = all.filter(x => x.c === chat)[0];
  if (tk && tk.s === "w") {
    if (txt === t.supEnd || /^\/end\b/i.test(txt)) { supClose(M, tk, "supClosed", "закрыто клиентом"); return true; }
    if (txt.charAt(0) === "/") return false;
    tg("copyMessage", { chat_id: tk.a, from_chat_id: chat, message_id: m.message_id });
    tk.t = now; supSave(M);
    return true;
  }
  if (c.step === "sup_q") {
    if (txt === t.cancel) { putChat(chat, { step: "", data: {} }); sendTo(chat, t.cancelled, menuKb(lang, c.admin)); return true; }
    if (txt.charAt(0) === "/") { putChat(chat, { step: "", data: {} }); c.step = ""; return false; }
    const info = supClientInfo(chat), n = supNext(), prev = txt || (m.caption ? String(m.caption) : "[вложение]");
    M[n] = { n: n, c: chat, a: "", s: "o", t: now, m: [m.message_id], code: info.code, name: info.name, r: supLogAdd(n, info, "", "открыто") };
    supSave(M);
    putChat(chat, { step: "", data: {} });
    supAdmins().forEach(a => tg("sendMessage", { chat_id: a, text: "🆘 Обращение №" + n + "\nКлиент: " + (info.code || "не привязан") + (info.name ? " · " + info.name : "") + "\n«" + prev.slice(0, 150) + "»\nПринять: /take_" + n }));
    sendTo(chat, t.supSent(n), menuKb(lang, c.admin));
    return true;
  }
  if (txt === t.m_sup || /^\/call\b/i.test(txt)) {
    if (tk) return sendTo(chat, t.supBusy(tk.n), menuKb(lang, c.admin)), true;
    putChat(chat, { step: "sup_q", data: {} });
    sendTo(chat, t.supAsk, kb([[t.cancel]]));
    return true;
  }
  if (tk && tk.s === "o" && !c.step && txt.charAt(0) !== "/" && [t.m_my, t.m_addr, t.m_hist, t.m_video, t.m_lang, t.m_sup, t.m_trk].indexOf(txt) < 0 && !(c.admin && Object.keys(ADM).some(k => ADM[k] === txt))) {
    if ((tk.m || []).length < 20) { tk.m = (tk.m || []).concat([m.message_id]); supSave(M); }
    sendTo(chat, t.supAdded, menuKb(lang, c.admin));
    return true;
  }
  return false;
}


// ---------- Поиск посылки по треку (бот, админка, сайт) ----------
function trackSearch(q, onlyCodes) {   // только невыданные и в долг (снимок индекса); onlyCodes — коды клиента для бота
  const t = norm(q);
  if (t.length < 4 || !/^[A-Z0-9]+$/.test(t)) return { ok: false, error: "Введите минимум 4 последних символа трека (латинские буквы и цифры)" };
  const cm = contactsMap(), only = onlyCodes ? onlyCodes.map(clientNum) : null, out = [];
  idxAll().forEach(e => {
    if (e[7] !== "ждёт" && e[7] !== "долг") return;
    const x = norm(e[1]);
    if (!x || x.slice(-t.length) !== t || (only && only.indexOf(clientNum(e[0])) < 0)) return;
    out.push({ client: String(e[0]), track: String(e[1]), batch: String(e[2]), shelf: String(e[3]), kg: Number(e[4]), sum: Number(e[5]), status: String(e[7]),
      issued: e[7] === "ждёт" ? "" : e[9], name: (cm[clientNum(e[0])] || {}).name || "" });
  });
  return { ok: true, items: out.slice(0, 10) };
}

function trackLine(x) {   // строка для админа
  return x.track + "\n" + x.client + (x.name ? " · " + x.name : "") + " · партия " + x.batch + (x.shelf ? " · полка " + x.shelf : "") +
    "\n" + fmt(x.kg, 3) + " кг · " + fmt(x.sum, 2) + " сом · " + (x.status === "ждёт" ? "ждёт выдачи" : x.status === "долг" ? "выдан в долг" : "выдан" + (x.issued ? " " + fmtDate(x.issued) : ""));
}

function trkReply(mine, t, txt) {   // ответ клиенту в боте по его кодам
  const r = trackSearch(txt, mine);
  if (!r.ok) return t.trkBad;
  if (!r.items.length) return t.notMine;
  return r.items.slice(0, 5).map(x => x.track + "\n" + fmt(x.kg, 3) + " кг · " + fmt(x.sum, 2) + " сом\n" + (x.issued ? t.st_out(fmtDate(x.issued)) : t.st_in)).join("\n\n");
}


// ---------- «Чаты»: колонка I «Коды клиента» ----------
function chatCodesCell(chat) {   // коды клиента этого чата в «Чаты» (чат уже должен быть в листе)
  const c = getChat(chat);
  if (!c.row) return;
  const sh = chatSheet();
  if (sh.getRange(1, 9).getValue() !== "Коды клиента") sh.getRange(1, 9).setValue("Коды клиента").setFontWeight("bold");
  sh.getRange(c.row, 9).setNumberFormat("@").setValue(chatCodes(chat).map(x => PREFIX + x).join(", "));
}

function syncChatCodes() {   // один раз: коды для всех чатов, строки для подключённых, но ещё не писавших боту
  const sh = chatSheet(), tg = tgSheet(), cm = contactsMap(), codes = {};
  const nt = tg.getLastRow();
  if (nt >= 2) tg.getRange(2, 1, nt - 1, 2).getValues().forEach(r => {
    const ch = String(r[1]).trim();
    if (!ch || !String(r[0]).trim()) return;
    (codes[ch] = codes[ch] || []).push(String(r[0]));
  });
  if (sh.getRange(1, 9).getValue() !== "Коды клиента") sh.getRange(1, 9).setValue("Коды клиента").setFontWeight("bold");
  const n = sh.getLastRow(), have = {};
  const col = [];
  if (n >= 2) sh.getRange(2, 1, n - 1, 1).getValues().forEach((r, i) => {
    const ch = String(r[0]);
    have[ch] = 1;
    col.push([(codes[ch] || []).join(", ")]);
  });
  if (col.length) { sh.getRange(2, 9, col.length, 1).setNumberFormat("@"); sh.getRange(2, 9, col.length, 1).setValues(col); }
  const add = [];
  Object.keys(codes).forEach(ch => {
    if (have[ch]) return;
    const o = cm[clientNum(codes[ch][0])] || {};
    add.push([ch, "", "", "{}", o.name || "", (o.phones || [])[0] || "", "", fmtDate(new Date()), codes[ch].join(", ")]);
  });
  if (add.length) {
    const r = sh.getLastRow() + 1;
    ensureRows(sh, r + add.length);
    sh.getRange(r, 1, add.length, 9).setNumberFormat("@");
    sh.getRange(r, 1, add.length, 9).setValues(add);
  }
  say("«Чаты»: коды обновлены у " + col.length + " чатов, добавлено строк: " + add.length);
}


// ---------- Прогрев кэша (раз в 5 минут из queueRun) ----------
function warmCaches() {
  dropCaches();
  settingsVals(); contactsMap(); tgData(); staffRows(true); idxAll();
  try { withLock(() => supSweep(supLoad()), 3000); } catch (e) {}
}


// ---------- Диагностика доступности GAS и Cloudflare Worker ----------
function loadTestMenu() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt("Диагностика связи", "Количество безопасных проверок для каждого маршрута (10, 30, 100 или 300). Сообщения клиентам не отправляются, таблицы и чаты не изменяются.", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const n = Math.max(1, Math.min(300, parseInt(r.getResponseText(), 10) || 30));
  say(loadTest(n));
}

function healthProbe(url, secret, count, direct, requireJson) {
  const results = [], codes = {}, errors = [];
  let passed = 0;
  const started = Date.now();
  for (let offset = 0; offset < count; offset += 20) {
    const batch = [];
    for (let i = offset; i < Math.min(offset + 20, count); i++) {
      const target = direct ? url + (url.indexOf("?") >= 0 ? "&" : "?") + "s=" + encodeURIComponent(secret) : url;
      batch.push({
        url: target,
        method: "post",
        contentType: "application/json",
        muteHttpExceptions: true,
        followRedirects: true,
        payload: JSON.stringify({ action: "health", clientStartedAt: Date.now() })
      });
    }
    try {
      const responses = UrlFetchApp.fetchAll(batch);
      responses.forEach(res => {
        const code = res.getResponseCode();
        codes[code] = (codes[code] || 0) + 1;
        const body = res.getContentText() || "";
        let data = null;
        try { data = JSON.parse(body); } catch (e) {}
        const httpOk = code >= 200 && code < 300;
        const appOk = !requireJson || (data && data.ok === true);
        if (httpOk && appOk) {
          passed++;
          if (data && data.elapsedMs != null) results.push(Number(data.elapsedMs));
        } else if (errors.length < 3) {
          errors.push("HTTP " + code + ": " + body.replace(/\s+/g, " ").slice(0, 180));
        }
      });
    } catch (e) {
      if (errors.length < 3) errors.push("Ошибка fetchAll: " + String(e).slice(0, 180));
    }
  }
  const sorted = results.slice().sort((a, b) => a - b);
  const percentile = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] : null;
  return {
    sent: count,
    passed: passed,
    failed: count - passed,
    codes: Object.keys(codes).sort().map(k => k + "×" + codes[k]).join(", ") || "нет ответов",
    median: percentile(0.5),
    p95: percentile(0.95),
    wallSeconds: ((Date.now() - started) / 1000).toFixed(1),
    errors: errors
  };
}

function formatHealthResult(name, r) {
  let s = name + ": успешно " + r.passed + "/" + r.sent + ", ошибок " + r.failed +
    "\nHTTP: " + r.codes +
    "\nЗадержка GAS по отметке запроса: " + (r.median == null ? "не передана в ответе маршрута" : Math.round(r.median) + " мс") +
    "; 95%: " + (r.p95 == null ? "нет данных" : Math.round(r.p95) + " мс") +
    "\nОбщее время: " + r.wallSeconds + " с";
  if (r.errors.length) s += "\nПримеры ошибок: " + r.errors.join(" | ");
  return s;
}

function loadTest(n) {
  const gasUrl = ScriptApp.getService().getUrl();
  const sec = PropertiesService.getScriptProperties().getProperty("tgSecret");
  const relay = sv(15);
  if (!gasUrl || !sec) return "Не найдены адрес веб-приложения или секрет. Сначала проверьте развёртывание и подключение бота.";

  // Сначала по одному запросу проверяем, что оба маршрута отвечают. Затем выполняем умеренную параллельную проверку.
  const gas = healthProbe(gasUrl, sec, n, true, true);
  let relayResult = null;
  if (relay) relayResult = healthProbe(relay, sec, n, false, false);

  const report = "БЕЗОПАСНАЯ ДИАГНОСТИКА (не проверка бизнес-логики бота)\n\n" +
    formatHealthResult("Google Apps Script напрямую", gas) +
    (relayResult ? "\n\n" + formatHealthResult("Cloudflare Worker → Google Apps Script", relayResult)
      : "\n\nCloudflare Worker: адрес не указан в Настройки!B15, маршрут не проверялся.") +
    "\n\nВажно: GAS проверяется по защищённому диагностическому ответу. Для Worker учитывается только HTTP 2xx: он может быстро подтвердить запрос, не дожидаясь результата GAS. Поэтому успешный ответ Worker сам по себе не доказывает, что GAS завершил обработку. Проверка не отправляет Telegram-сообщения и не меняет данные.";

  try { logAct("диагностика связи", "GAS " + gas.passed + "/" + gas.sent + "; Worker " + (relayResult ? relayResult.passed + "/" + relayResult.sent : "не настроен")); } catch (e) {}
  return report;
}

// ---------- Кому не доставлено (Telegram недоступен или PDF не ушёл) ----------
function undeliveredMenu() {
  const ss = SpreadsheetApp.getActive(), cm = contactsMap(), rows = [], seen = {};
  const add = (client, why, when) => {
    const k = clientNum(client), key = k + "|" + why;
    if (!k || seen[key]) return;
    seen[key] = 1;
    const o = cm[k] || { name: "", phones: [] };
    rows.push([PREFIX + k, o.name, (o.phones || []).join(", "), why, when]);
  };
  const sh = tgSheet(), n = sh.getLastRow();
  if (n >= 2) sh.getRange(2, 1, n - 1, 5).getValues().forEach(r => {
    const st = String(r[4] || "");
    if (st.indexOf("недоступен") !== 0) return;
    const m = st.match(/^недоступен: (.*?) \((.*)\)$/);
    add(r[0], "Telegram: " + (m ? m[1] : st), m ? m[2] : "");
  });
  const lg = pdfLog(), m = lg.getLastRow(), last = {};
  if (m >= 2) lg.getRange(2, 1, m - 1, 5).getValues().forEach(r => { if (r[3] !== "нет бота") last[r[0] + "|" + r[1] + "|" + r[2]] = r; });   // последняя попытка по каждому чату
  Object.keys(last).forEach(key => {
    const r = last[key];
    if (String(r[3]).indexOf("ошибка") === 0) add(r[1], "PDF партии " + r[0] + ": " + String(r[3]).replace(/^ошибка: /, ""), fmtDate(r[4]));
  });
  rows.sort((a, b) => cmpKey(clientNum(a[0]), clientNum(b[0])));
  const out = writeSheet("Не доставлено", [["Клиент", "Имя", "Телефон", "Причина", "Когда"]].concat(rows), 4);
  out.getRange(1, 1, 1, 5).setFontWeight("bold"); out.setFrozenRows(1);
  try { out.showSheet(); ss.setActiveSheet(out); } catch (e) {}
  say("Лист «Не доставлено» обновлён. Клиентов с проблемой доставки: " + rows.length);
}