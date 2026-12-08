-- Test-bot D1 schema.
-- Derived from the uploaded workbook's column headers and existing bot data flows.
-- This is a normalized test schema; no live customer records or secrets belong here.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS clients (
  client_code TEXT PRIMARY KEY,
  full_name TEXT,
  phone TEXT,
  price_per_kg REAL,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS telegram_accounts (
  chat_id TEXT PRIMARY KEY,
  connected INTEGER NOT NULL DEFAULT 1,
  display_name TEXT,
  status TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS client_telegram_links (
  client_code TEXT NOT NULL REFERENCES clients(client_code),
  chat_id TEXT NOT NULL REFERENCES telegram_accounts(chat_id),
  PRIMARY KEY (client_code, chat_id)
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  chat_id TEXT PRIMARY KEY REFERENCES telegram_accounts(chat_id),
  language TEXT,
  step TEXT,
  state_json TEXT,
  full_name TEXT,
  phone TEXT,
  is_admin INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  client_codes_json TEXT
);

CREATE TABLE IF NOT EXISTS staff (
  staff_id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  credential_hash TEXT,
  role TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS parcels (
  parcel_id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_name TEXT NOT NULL,
  received_at TEXT,
  client_code TEXT NOT NULL,
  tracking_code TEXT NOT NULL,
  weight_kg REAL,
  shelf TEXT,
  price_per_kg REAL,
  amount REAL,
  issued INTEGER NOT NULL DEFAULT 0,
  paid REAL,
  payment_date TEXT,
  source_sheet TEXT,
  UNIQUE(batch_name, tracking_code)
);
CREATE INDEX IF NOT EXISTS idx_parcels_client ON parcels(client_code);
CREATE INDEX IF NOT EXISTS idx_parcels_tracking ON parcels(tracking_code);
CREATE INDEX IF NOT EXISTS idx_parcels_batch_issued ON parcels(batch_name, issued);

CREATE TABLE IF NOT EXISTS support_tickets (
  ticket_no TEXT PRIMARY KEY,
  created_at TEXT,
  client_code TEXT,
  client_name_snapshot TEXT,
  assigned_admin TEXT,
  status TEXT,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS broadcast_queue (
  job_id INTEGER PRIMARY KEY AUTOINCREMENT,
  task TEXT,
  chat_id TEXT,
  message_text TEXT,
  photo_ref TEXT,
  status TEXT,
  owner TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_broadcast_status ON broadcast_queue(status, job_id);

CREATE TABLE IF NOT EXISTS reminders (
  client_code TEXT PRIMARY KEY,
  sent_count INTEGER NOT NULL DEFAULT 0,
  last_sent_at TEXT
);

CREATE TABLE IF NOT EXISTS notification_log (
  notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_name TEXT,
  client_code TEXT,
  chat_id TEXT,
  parcel_count INTEGER,
  amount REAL,
  sent_at TEXT,
  status TEXT
);

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT
);

CREATE TABLE IF NOT EXISTS update_deduplication (
  update_id TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limit_state (
  chat_id TEXT PRIMARY KEY,
  last_update_at TEXT,
  in_flight INTEGER NOT NULL DEFAULT 0
);
