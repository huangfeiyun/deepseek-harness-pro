-- 简单滑动窗口限流：一张表，按 key 计数，窗口过期自动重置。
-- key 形如 login:<ip> / reg:<ip> / gist:<ip> / usage:<ip> / redeem:<user>。
CREATE TABLE IF NOT EXISTS harness_pro_throttle (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL DEFAULT 0
);
