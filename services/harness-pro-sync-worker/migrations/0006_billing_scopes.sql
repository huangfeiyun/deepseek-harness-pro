-- 细化计费：模型 / 分组级定价规则，以及按范围隔离的额度。
--
-- harness_pro_model_rules 的一行 = 一条定价规则：
--   kind='model' 时 pattern 是精确模型名（逗号/换行分隔可写多个）；
--   kind='group' 时 pattern 支持 * 通配，比如 deepseek-* 或 claude-3-*。
-- 同一模型同时命中时，model 规则优先于 group 规则；同类型里 priority 大的优先。
--
-- harness_pro_credit_scopes 存「限定用途」的额度：
--   scope = 'model:<模型名>' 或 'group:<规则 id>'，空串/无行表示全局额度。
--   harness_pro_credits.balance 仍是总额（含限定额度），
--   可自由支配的余额 = balance - SUM(scope.balance)。

CREATE TABLE IF NOT EXISTS harness_pro_model_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'model',
  pattern TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'inherit',
  per_request REAL NOT NULL DEFAULT 1,
  price_per_k_token REAL NOT NULL DEFAULT 0,
  token_unit INTEGER NOT NULL DEFAULT 1000,
  price_per_minute REAL NOT NULL DEFAULT 0,
  time_unit_sec INTEGER NOT NULL DEFAULT 60,
  priority INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hpmr_kind ON harness_pro_model_rules(kind, enabled, priority);

CREATE TABLE IF NOT EXISTS harness_pro_credit_scopes (
  user_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  balance REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, scope)
);

CREATE INDEX IF NOT EXISTS idx_hpcs_scope ON harness_pro_credit_scopes(scope);
