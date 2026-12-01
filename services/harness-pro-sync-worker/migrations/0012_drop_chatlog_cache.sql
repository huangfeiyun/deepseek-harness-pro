-- 撤回 0011：聊天记录不在 Cloudflare 里留任何副本。
--
-- 0011 曾把会话正文整份存进 D1 做读取缓存。免费版 D1 总共 500 MB，
-- 一个用户 30 个批次就是十几 MB，几十个用户就会把共享库塞满，
-- 而且这些正文本来就是用户网盘里的数据，没必要在 CF 再存一遍。
--
-- 现在读取完全实时：流式输出 + 有限并发 + 跳过冗余 PROPFIND，
-- 不占任何存储，也不影响正确性。
DROP INDEX IF EXISTS idx_chatlog_user_folder;
DROP TABLE IF EXISTS harness_pro_chatlog;
