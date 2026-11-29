-- 卡密范围：all（全站）/ group（分组 id）/ model（模型名）。
-- SQLite 的 ADD COLUMN 不可重复执行，部署脚本会先查 PRAGMA table_info 再决定是否执行。
ALTER TABLE harness_pro_redeem_codes ADD COLUMN scope_type TEXT NOT NULL DEFAULT 'all';
ALTER TABLE harness_pro_redeem_codes ADD COLUMN scope_value TEXT NOT NULL DEFAULT '';
