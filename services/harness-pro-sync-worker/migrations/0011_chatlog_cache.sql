-- 聊天记录读取缓存。
--
-- 背景：聊天备份存在 123 网盘的 WebDAV 上，单个文件 GET 要 3~7 秒，还经常
-- 先甩一个 403 再成功。用户打开「AI 读取链接」时要串完整个批次的十几个文件，
-- 于是这个页面要等一分钟，而且经常读不全。
--
-- 这些 .txt 一旦由 App 写进网盘就不再变化（文件名带 session id，内容是那次
-- 会话的正文），所以可以按 (user_id, folder, name) 原样存一份到 D1：首次读过
-- 之后，后续打开只查 D1，不再碰网盘。
--
-- src_bytes 记原始文件大小，用来判断网盘上那份有没有被改过；对不上就重新读。
CREATE TABLE IF NOT EXISTS harness_pro_chatlog (
  user_id TEXT NOT NULL,
  folder TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  modified TEXT,
  content TEXT NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, folder, name)
);

-- 按用户+批次取整批，是最主要的访问方式。
CREATE INDEX IF NOT EXISTS idx_chatlog_user_folder
  ON harness_pro_chatlog (user_id, folder);
