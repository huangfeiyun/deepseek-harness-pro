-- Tables the platform added after 0002: credits, the AI gateway's usage log,
-- the key/value config (update manifest, AI routes), device tokens, gist
-- storage, the phone-side audit log and the two storage-quota tables.
--
-- They were created directly on the production database while the features
-- landed, so a fresh deployment was missing them; this file is the record.
-- Everything is IF NOT EXISTS, so applying it to production is a no-op.

CREATE TABLE IF NOT EXISTS harness_pro_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_pro_credits (
  user_id TEXT PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS harness_pro_ai_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  tokens INTEGER DEFAULT 0,
  protocol TEXT,
  model TEXT,
  created_at INTEGER,
  cost INTEGER NOT NULL DEFAULT 0,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL DEFAULT 'per_request'
);
CREATE INDEX IF NOT EXISTS idx_hp_ai_usage_user_time ON harness_pro_ai_usage(user_id, created_at);

CREATE TABLE IF NOT EXISTS harness_pro_devices (
  device_id TEXT PRIMARY KEY,
  user_id TEXT,
  access_token TEXT,
  refresh_token TEXT,
  access_exp INTEGER,
  refresh_exp INTEGER,
  name TEXT,
  platform TEXT,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS harness_pro_gists (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  content TEXT NOT NULL,
  token TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_pro_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event TEXT NOT NULL,
  payload TEXT NOT NULL,
  client_ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hpu_created ON harness_pro_usage(created_at);

-- Only failed account requests land here; the worker prunes entries older
-- than two days on every write.
CREATE TABLE IF NOT EXISTS harness_pro_probe (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER,
  method TEXT,
  path TEXT,
  status INTEGER,
  code TEXT,
  ua TEXT,
  body TEXT
);

CREATE TABLE IF NOT EXISTS harness_pro_storage_quota (
  user_id TEXT PRIMARY KEY,
  quota_bytes INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_pro_storage_usage (
  user_id TEXT PRIMARY KEY,
  used_bytes INTEGER NOT NULL DEFAULT 0,
  file_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
