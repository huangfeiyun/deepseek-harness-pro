-- 卡密（兑换码）系统。
--
-- 设计要点：
--   * 一张卡密只属于一种「类型」，类型决定兑换后发生什么：
--       credits —— 给账号加 AI 额度（写入 harness_pro_credits.balance）
--       days    —— 给账号加会员时长（写入 harness_pro_membership.until）
--       storage —— 给账号加网络存储容量（写入 harness_pro_storage_quota.quota_bytes）
--   * 卡密本身可能有自己的有效期（expires_at），过期就不能再兑换，与账号会员时长无关。
--   * used_by / used_at 一旦写入就表示已核销，核销是单条 UPDATE ... WHERE used_by IS NULL
--     的原子操作，两个人同时提交同一张卡只有一个人能成功。
--   * disabled 用于后台临时停用一张已发出但还没用的卡（比如发错了、要召回）。
--
-- 表名沿用 harness_pro_ 前缀，因为这个 D1 库和其它项目共用。
-- 全部 IF NOT EXISTS，重复执行是幂等的。

CREATE TABLE IF NOT EXISTS harness_pro_redeem_codes (
  code TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  amount INTEGER NOT NULL,
  batch TEXT,
  note TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  used_by TEXT,
  used_at INTEGER,
  disabled INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_hprc_batch ON harness_pro_redeem_codes(batch);
CREATE INDEX IF NOT EXISTS idx_hprc_used_by ON harness_pro_redeem_codes(used_by);
CREATE INDEX IF NOT EXISTS idx_hprc_created ON harness_pro_redeem_codes(created_at);

-- 会员到期时间。单独一张表而不是给 harness_pro_users 加列，是为了让老库
-- 直接 IF NOT EXISTS 建表就能用，不依赖 ALTER TABLE 的兼容性。
CREATE TABLE IF NOT EXISTS harness_pro_membership (
  user_id TEXT PRIMARY KEY,
  until INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- 核销流水：卡密被谁在什么时候用掉，单独记一份，卡密被删了流水还在。
CREATE TABLE IF NOT EXISTS harness_pro_redeem_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount INTEGER NOT NULL,
  balance_after INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hprl_user ON harness_pro_redeem_log(user_id, created_at);
