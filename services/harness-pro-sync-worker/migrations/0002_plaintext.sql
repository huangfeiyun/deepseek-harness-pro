-- harness-pro-sync v2: plaintext accounts, plaintext configuration snapshots and
-- administrator sessions. Everything is stored as readable text by explicit
-- product decision so the administrator console can inspect and edit it.
--
-- Tables use the harness_pro_ prefix because this D1 database is shared with
-- other projects; nothing else is touched.

CREATE TABLE IF NOT EXISTS harness_pro_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_pro_snapshots (
  user_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_pro_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_pro_admin_sessions (
  token TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS harness_pro_sessions_user ON harness_pro_sessions(user_id);
CREATE INDEX IF NOT EXISTS harness_pro_sessions_expiry ON harness_pro_sessions(expires_at);
CREATE INDEX IF NOT EXISTS harness_pro_snapshots_updated ON harness_pro_snapshots(updated_at);
