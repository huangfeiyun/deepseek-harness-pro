-- 网站公告 / 营销活动 / API 密钥。
--
-- 三块内容共用一个迁移文件，因为它们都是「平台运营」能力，将来一起上线。
-- 全部 IF NOT EXISTS，重复执行幂等；表名继续用 harness_pro_ 前缀，
-- 因为这个 D1 库是多项目共用的，不能动别人的表。

-- ---------------------------------------------------------------- 网站公告
-- 和 App 的「启动公告」不是一回事：那张存在 harness_pro_config 的
-- software.announcement 里，靠 App 启动时拉取弹窗；这张是首页打开就能看到的
-- 站内公告，纯服务端渲染，不依赖 App 版本。
CREATE TABLE IF NOT EXISTS harness_pro_site_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  -- info / ok / warn / danger，决定首页横幅的颜色
  level TEXT NOT NULL DEFAULT 'info',
  -- 1 = 置顶（排在最前）
  pinned INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  -- 生效窗口，NULL 表示不限。用秒级时间戳，和库里其它表保持一致。
  starts_at INTEGER,
  ends_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hpsn_window ON harness_pro_site_notices(enabled, pinned, created_at);

-- ---------------------------------------------------------------- 营销活动
-- kind:
--   free     —— 限时免费：命中窗口内，scope 指定的消费不计费
--   discount —— 限时减免：按 value（1-100，表示打几折）结算，例如 50 = 五折
-- scope:
--   ai     —— 只影响 AI 调用扣费
--   redeem —— 只影响卡密兑换（比如兑换额度翻倍，暂未启用，留位）
--   all    —— 全站
-- 允许多条同时存在，结算时取「最优惠」的一条，避免叠加到亏本。
CREATE TABLE IF NOT EXISTS harness_pro_promos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'ai',
  value INTEGER NOT NULL DEFAULT 0,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  note TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hpp_window ON harness_pro_promos(enabled, starts_at, ends_at);

-- ------------------------------------------------------- AI 中转 API 密钥
-- 用户要在第三方客户端（Cursor / Cherry Studio / SDK）里调中转站，
-- 不能让他们把平台登录 token 贴进去（那是全权限凭证）。这里发独立的 sk- 密钥，
-- 只用于 /v1/* 接口，且能单独吊销。
-- 只存哈希，明文只在生成时返回一次。
CREATE TABLE IF NOT EXISTS harness_pro_api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  -- SHA-256(明文)，不存明文
  key_hash TEXT NOT NULL,
  -- 前 8 位 + 后 4 位，用于列表里辨认是哪一把
  key_prefix TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_hpak_hash ON harness_pro_api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_hpak_user ON harness_pro_api_keys(user_id, created_at);
