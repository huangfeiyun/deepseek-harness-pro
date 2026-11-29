-- 每日免费额度：每个用户每天（东八区自然日）一份免费积分，用完才扣余额。
--
-- 为什么单开一张表：如果把免费额度直接加进 harness_pro_credits.balance，
-- 当天没花完的会滚到第二天，用户余额会无限增长，且需要每天定时任务扫全表加钱。
-- 按 (user_id, day) 记「已用多少」，上限由配置的 dailyFree 决定，跨天自然归零。
CREATE TABLE IF NOT EXISTS harness_pro_daily_free (
  user_id    TEXT    NOT NULL,
  day        TEXT    NOT NULL,          -- YYYY-MM-DD，东八区
  used       INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX IF NOT EXISTS idx_daily_free_day ON harness_pro_daily_free(day);
