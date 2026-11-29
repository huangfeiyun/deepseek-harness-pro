-- 每日定时清理（worker 的 Cron Trigger，见 wrangler*.jsonc 的 triggers.crons）
-- 按时间删旧行，这里补上它要用的两个时间索引：
--   harness_pro_probe.ts       原本没有索引，清理全靠全表扫
--   harness_pro_ai_usage.created_at
--    已有 (user_id, created_at)，但「删所有人的旧记录」用不上最左的 user_id
-- harness_pro_usage.created_at 已有 idx_hpu_created，不用重复建。
-- 索引名同样带 hp/harness_pro_ 前缀，避免和共享库里别的项目撞名。

CREATE INDEX IF NOT EXISTS idx_hp_probe_ts ON harness_pro_probe(ts);
CREATE INDEX IF NOT EXISTS idx_hp_ai_usage_time ON harness_pro_ai_usage(created_at);
