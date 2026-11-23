-- harness-pro-sync: platform accounts and one encrypted configuration snapshot
-- per account. Table names are prefixed because this D1 database is shared
-- with other projects.
CREATE TABLE IF NOT EXISTS harness_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  iterations INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS harness_snapshots (
  user_id TEXT PRIMARY KEY REFERENCES harness_users(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS harness_snapshots_updated_at ON harness_snapshots(updated_at);
