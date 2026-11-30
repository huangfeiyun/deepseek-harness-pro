// harness-pro-sync: platform accounts, plaintext configuration sync and an
// administrator console for DeepSeek Harness Pro.
//
// Public wire contract (app/lib/state/sync_api.dart):
//
//   GET    /health
//   POST   /api/v1/auth/register  {email, password}   -> {token, user, expiresAt}
//   POST   /api/v1/auth/login     {email, password}   -> {token, user, expiresAt}
//   GET    /api/v1/me             Bearer              -> {user, snapshot}
//   GET    /api/v1/sync           Bearer              -> {version, snapshot, updatedAt}
//   PUT    /api/v1/sync           Bearer {baseVersion, snapshot}
//                                                     -> {version, updatedAt}
//   DELETE /api/v1/sync           Bearer              -> {ok:true}
//
// Administrator console (cookie set by POST /admin/login):
//
//   GET    /admin
//   POST   /admin/login   {password}
//   POST   /admin/logout
//   GET    /admin/api/users
//   GET    /admin/api/users/:id
//   PUT    /admin/api/users/:id             {email?, password?}
//   PUT    /admin/api/users/:id/snapshot    {snapshot}
//   DELETE /admin/api/users/:id
//
// Data is stored in plaintext by explicit product decision: the administrator
// console can read and edit every stored field.

// 卡密（兑换码）：逻辑全在 ./redeem.ts，那边自包含、不反向依赖本文件。
import {
  adminRedeemDelete,
  adminRedeemExport,
  adminRedeemGenerate,
  adminRedeemList,
  adminRedeemPatch,
  adminRedeemSettings,
  redeemApply,
  redeemInfo,
} from './redeem';

// 公告 / 限时活动 / 中转站落地页 / API 密钥。与 dist/extras.js 是同一份实现。
import {
  activeNotices,
  handleAdmin,
  handlePublic,
  injectAdmin,
  injectLanding,
  relayInfo,
  relayPageHtml,
  userFromApiKey,
} from './extras';

export interface Env {
  DB: D1Database;
  /** Password for the administrator console (wrangler secret put ADMIN_PASSWORD). */
  ADMIN_PASSWORD?: string;
  /** Release APK, stored as chunks and reassembled by GET /download/apk. */
  APK_KV?: KVNamespace;
  TOKEN_TTL_SECONDS?: string;
  MAX_SNAPSHOT_BYTES?: string;
  ALLOWED_ORIGIN?: string;
}

const LANDING_HTML: string = "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0, viewport-fit=cover\">\n<meta name=\"theme-color\" content=\"#0b1220\">\n<meta name=\"description\" content=\"DeepSeek Harness Pro —— 把 DeepSeek Harness 装进口袋。Android 手机版，内置 Linux 与 Node.js 运行环境，支持本机运行、远程连接、插件、桌宠、手机操控。\">\n<title>DeepSeek Harness Pro · 把 DeepSeek Harness 装进口袋</title>\n<link rel=\"icon\" href=\"data:image/webp;base64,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\" type=\"image/webp\">\n<style>\n:root{\n  --bg:#070b16; --bg2:#0b1220; --card:rgba(255,255,255,.045);\n  --card-hi:rgba(255,255,255,.075); --line:rgba(255,255,255,.10);\n  --txt:#e8edf7; --muted:#9aa7c2; --sub:#6f7d99;\n  --brand:#4da3ff; --brand2:#7c6bff; --cyan:#39d6d0; --pink:#ff7ac6;\n  --ok:#37d399; --radius:18px; --max:1140px;\n}\n*{margin:0;padding:0;box-sizing:border-box}\nhtml{scroll-behavior:smooth;-webkit-text-size-adjust:100%}\nbody{\n  font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",\"PingFang SC\",\"Hiragino Sans GB\",\"Microsoft YaHei\",sans-serif;\n  background:var(--bg);color:var(--txt);line-height:1.7;overflow-x:hidden;\n  -webkit-font-smoothing:antialiased;\n}\nbody::before{\n  content:\"\";position:fixed;inset:0;z-index:-2;\n  background:\n    radial-gradient(900px 600px at 12% -5%,rgba(77,163,255,.18),transparent 60%),\n    radial-gradient(760px 560px at 92% 8%,rgba(124,107,255,.16),transparent 60%),\n    radial-gradient(700px 700px at 50% 110%,rgba(57,214,208,.10),transparent 60%),\n    linear-gradient(180deg,#070b16,#0a1120 55%,#070b16);\n}\na{color:inherit;text-decoration:none}\nimg{max-width:100%;display:block}\n.wrap{width:min(100% - 40px,var(--max));margin:0 auto}\n.btn{\n  display:inline-flex;align-items:center;justify-content:center;gap:9px;\n  padding:14px 26px;border-radius:14px;font-weight:700;font-size:15px;\n  border:1px solid transparent;cursor:pointer;transition:.22s ease;white-space:nowrap;\n}\n.btn-primary{\n  background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;\n  box-shadow:0 10px 30px rgba(77,163,255,.32);\n}\n.btn-primary:hover{transform:translateY(-2px);box-shadow:0 16px 38px rgba(77,163,255,.45)}\n.btn-ghost{background:var(--card);border-color:var(--line);color:var(--txt)}\n.btn-ghost:hover{background:var(--card-hi);transform:translateY(-2px)}\n.btn-sm{padding:10px 18px;font-size:14px;border-radius:11px}\n\n/* NAV */\nnav{\n  position:sticky;top:0;z-index:50;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);\n  background:rgba(7,11,22,.72);border-bottom:1px solid var(--line);\n}\n.nav-in{display:flex;align-items:center;justify-content:space-between;height:66px}\n.brand{display:flex;align-items:center;gap:11px;font-weight:800;font-size:17px;letter-spacing:.2px}\n.brand img{width:36px;height:36px;border-radius:10px;box-shadow:0 4px 14px rgba(77,163,255,.35)}\n.brand span b{background:linear-gradient(90deg,var(--brand),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent}\n.nav-links{display:flex;gap:30px;align-items:center}\n.nav-links a{color:var(--muted);font-size:14px;font-weight:600;transition:.2s}\n.nav-links a:hover{color:var(--txt)}\n.nav-cta{display:flex;gap:10px;align-items:center}\n\n/* HERO */\n.hero{padding:70px 0 46px}\n.hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:54px;align-items:center}\n.hero-grid>*{min-width:0}\n.pill{\n  display:inline-flex;align-items:center;gap:8px;padding:7px 15px;border-radius:999px;\n  background:rgba(77,163,255,.10);border:1px solid rgba(77,163,255,.28);\n  color:#a9d4ff;font-size:13px;font-weight:700;margin-bottom:22px;\n}\n.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px rgba(55,211,153,.14)}\nh1{font-size:clamp(34px,5vw,56px);line-height:1.14;font-weight:850;letter-spacing:-1px}\nh1 .g{background:linear-gradient(100deg,var(--brand),var(--cyan) 55%,var(--brand2));-webkit-background-clip:text;background-clip:text;color:transparent}\n.lead{color:var(--muted);font-size:clamp(16px,2vw,19px);margin:22px 0 12px;max-width:560px}\n.lead b{color:var(--txt)}\n.hero-sub{color:var(--sub);font-size:14px;max-width:560px}\n.hero-actions{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}\n.ver-line{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:20px;color:var(--sub);font-size:13px}\n.ver-line code{background:var(--card);border:1px solid var(--line);padding:5px 10px;border-radius:8px;color:#bcd0ef;font-size:12px}\n\n.hero-visual{position:relative;display:flex;justify-content:center;align-items:center;max-width:100%}\n.hero-visual::before{\n  content:\"\";position:absolute;width:360px;height:360px;border-radius:50%;\n  background:radial-gradient(circle,rgba(77,163,255,.28),transparent 68%);filter:blur(10px);\n}\n.icon-big{\n  position:relative;width:min(78vw,340px);height:min(78vw,340px);border-radius:76px;\n  padding:8px;background:linear-gradient(145deg,rgba(255,255,255,.16),rgba(255,255,255,.02));\n  border:1px solid var(--line);box-shadow:0 30px 80px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.2);\n  transform:rotate(-3deg);transition:.4s;\n}\n.icon-big:hover{transform:rotate(0deg) translateY(-6px)}\n.icon-big img{width:100%;height:100%;border-radius:68px;object-fit:cover}\n.float-chip{\n  position:absolute;background:rgba(13,20,36,.9);border:1px solid var(--line);\n  padding:10px 14px;border-radius:13px;font-size:12px;font-weight:700;\n  box-shadow:0 12px 30px rgba(0,0,0,.4);backdrop-filter:blur(10px);\n}\n.float-chip b{color:var(--cyan)}\n.fc1{top:8%;left:-2%}.fc2{bottom:12%;right:-4%}\n\n/* STATS */\n.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:34px 0 10px}\n.stat{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px 18px;text-align:center}\n.stat .n{font-size:24px;font-weight:850;background:linear-gradient(90deg,var(--brand),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent}\n.stat .l{color:var(--muted);font-size:12.5px;margin-top:4px}\n\n/* SECTION */\nsection{padding:64px 0}\n.sec-head{text-align:center;margin-bottom:42px}\n.eyebrow{color:var(--brand);font-size:13px;font-weight:800;letter-spacing:2px;text-transform:uppercase}\n.sec-head h2{font-size:clamp(27px,4vw,40px);font-weight:850;margin:10px 0 12px;letter-spacing:-.5px}\n.sec-head p{color:var(--muted);max-width:640px;margin:0 auto;font-size:15px}\n\n/* FEATURES */\n.feat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}\n.feat{\n  background:var(--card);border:1px solid var(--line);border-radius:var(--radius);\n  padding:26px 24px;transition:.25s;position:relative;overflow:hidden;\n}\n.feat::after{content:\"\";position:absolute;inset:0;background:radial-gradient(400px 200px at 100% 0,rgba(77,163,255,.10),transparent 60%);opacity:0;transition:.25s}\n.feat:hover{transform:translateY(-4px);border-color:rgba(77,163,255,.35);background:var(--card-hi)}\n.feat:hover::after{opacity:1}\n.feat .ic{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;font-size:23px;margin-bottom:16px;\n  background:linear-gradient(145deg,rgba(77,163,255,.20),rgba(124,107,255,.14));border:1px solid rgba(255,255,255,.10)}\n.feat h3{font-size:18px;font-weight:800;margin-bottom:8px;position:relative}\n.feat p{color:var(--muted);font-size:14px;position:relative}\n\n/* GALLERY */\n.gal-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:20px}\n.gal-card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;transition:.25s}\n.gal-card:hover{transform:translateY(-4px);border-color:rgba(77,163,255,.35)}\n.gal-card img{width:100%;background:#0e1626}\n.gal-card .cap{padding:14px 18px;font-size:14px;font-weight:700;color:var(--txt)}\n.gal-card .cap span{color:var(--muted);font-weight:400;font-size:13px;margin-left:8px}\n\n/* DOWNLOAD */\n.dl-card{\n  background:linear-gradient(150deg,rgba(77,163,255,.12),rgba(124,107,255,.08));\n  border:1px solid rgba(77,163,255,.28);border-radius:26px;padding:48px;\n  display:grid;grid-template-columns:1fr auto;gap:40px;align-items:center;\n}\n.dl-card h2{font-size:clamp(26px,4vw,38px);font-weight:850;letter-spacing:-.5px}\n.dl-card p{color:var(--muted);margin-top:10px;font-size:15px}\n.dl-meta{display:flex;gap:22px;flex-wrap:wrap;margin-top:22px}\n.dl-meta div{font-size:13px;color:var(--sub)}\n.dl-meta b{display:block;color:var(--txt);font-size:16px;font-weight:800}\n.sha{color:var(--sub);font-size:11.5px;word-break:break-all;margin-top:20px;max-width:560px}\n.sha code{color:#9fc4ff}\n.dl-side{display:flex;flex-direction:column;gap:12px;align-items:stretch}\n.dl-side .btn{padding:18px 34px;font-size:17px}\n\n/* STEPS */\n.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;counter-reset:s}\n.step{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:26px 24px;position:relative}\n.step::before{\n  counter-increment:s;content:\"0\"counter(s);position:absolute;top:20px;right:22px;\n  font-size:34px;font-weight:850;color:rgba(255,255,255,.06)\n}\n.step .ic{font-size:26px;margin-bottom:12px}\n.step h3{font-size:17px;font-weight:800;margin-bottom:7px}\n.step p{color:var(--muted);font-size:13.5px}\n\n/* FAQ */\n.faq{max-width:820px;margin:0 auto;display:flex;flex-direction:column;gap:12px}\ndetails{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:0 20px}\nsummary{cursor:pointer;padding:18px 0;font-weight:700;font-size:15.5px;list-style:none;display:flex;justify-content:space-between;gap:12px}\nsummary::-webkit-details-marker{display:none}\nsummary::after{content:\"+\";color:var(--brand);font-size:22px;font-weight:400;line-height:1}\ndetails[open] summary::after{content:\"\\2212\"}\ndetails p{color:var(--muted);font-size:14px;padding:0 0 18px}\n\n/* FOOTER */\nfooter{border-top:1px solid var(--line);padding:44px 0 60px;margin-top:40px}\n.foot{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;align-items:flex-start}\n.foot .brand{margin-bottom:12px}\n.foot p,.foot a{color:var(--sub);font-size:13px}\n.foot a:hover{color:var(--brand)}\n.disc{color:var(--sub);font-size:12px;line-height:1.8;max-width:680px;margin-top:22px;border-left:2px solid var(--line);padding-left:16px}\n\n@media(max-width:900px){\n  .hero-grid{grid-template-columns:1fr;gap:36px;text-align:center}\n  .lead,.hero-sub{margin-left:auto;margin-right:auto}\n  .hero-actions,.ver-line{justify-content:center}\n  .hero-visual{order:-1}\n  .feat-grid,.steps{grid-template-columns:repeat(2,1fr)}\n  .dl-card{grid-template-columns:1fr;padding:34px 26px}\n  .dl-side{align-items:center}\n}\n@media(max-width:620px){\n  .wrap{width:min(100% - 28px,var(--max))}\n  .nav-links{display:none}\n  .stats{grid-template-columns:repeat(2,1fr)}\n  .feat-grid,.steps,.gal-grid{grid-template-columns:1fr}\n  .icon-big{border-radius:52px}.icon-big img{border-radius:46px}\n  .float-chip{font-size:10px;padding:7px 9px}\n  .fc1{top:4%;left:0}\n  .fc2{bottom:6%;right:0}\n  h1{font-size:32px;overflow-wrap:break-word;word-break:break-word}\n  section{padding:48px 0}\n  .brand span{font-size:15px}\n}\n</style>\n</head>\n<body>\n\n<nav>\n  <div class=\"wrap nav-in\">\n    <a href=\"#top\" class=\"brand\"><img src=\"data:image/webp;base64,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\" alt=\"logo\"><span>DeepSeek <b>Harness Pro</b></span></a>\n    <div class=\"nav-links\">\n      <a href=\"#features\">功能</a><a href=\"#gallery\">预览</a><a href=\"#download\">下载</a><a href=\"#guide\">教程</a><a href=\"#faq\">常见问题</a>\n    </div>\n    <div class=\"nav-cta\"><a href=\"#download\" class=\"btn btn-primary btn-sm\">下载 APK</a></div>\n  </div>\n</nav>\n\n<header class=\"hero\" id=\"top\">\n  <div class=\"wrap hero-grid\">\n    <div class=\"hero-copy\">\n      <span class=\"pill\"><span class=\"dot\"></span>Android 版已发布 · v1.1.0 新图标修复版</span>\n      <h1>把 DeepSeek Harness<br><span class=\"g\">装进口袋</span></h1>\n      <p class=\"lead\">DeepSeek Harness 的手机应用。<b>内置 Linux 环境与 Node.js 运行时</b>，免 Root、免 Termux，本机就能跑；也能一键切换到电脑继续干活。</p>\n      <p class=\"hero-sub\">聊天、模型、插件、桌宠、手机操控、远程连接——Deepy 和鲸娘陪你一起把活干完。</p>\n      <div class=\"hero-actions\">\n        <a href=\"#download\" class=\"btn btn-primary\">下载 APK <span>↓</span></a>\n        <a href=\"#guide\" class=\"btn btn-ghost\">查看使用教程</a>\n      </div>\n      <div class=\"ver-line\">\n        <span>当前版本 <b id=\"heroVer\" style=\"color:#e8edf7\">1.1.0</b></span>\n        <code>arm64 · Android 8.0+</code>\n        <span>内置 Node <b style=\"color:#e8edf7\">24.22.1</b></span>\n      </div>\n    </div>\n    <div class=\"hero-visual\">\n      <div class=\"icon-big\"><img src=\"data:image/webp;base64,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\" alt=\"DeepSeek Harness Pro 图标\"></div>\n      <div class=\"float-chip fc1\">内置运行环境 <b>Node 24</b></div>\n      <div class=\"float-chip fc2\">桌宠 <b>Deepy & 鲸娘</b></div>\n    </div>\n  </div>\n  <div class=\"wrap\">\n    <div class=\"stats\">\n      <div class=\"stat\"><div class=\"n\">本机运行</div><div class=\"l\">免 Root · 免 Termux</div></div>\n      <div class=\"stat\"><div class=\"n\">远程连接</div><div class=\"l\">SSH / DSH Remote</div></div>\n      <div class=\"stat\"><div class=\"n\">全部服务</div><div class=\"l\">自有域名 · 明文存储</div></div>\n      <div class=\"stat\"><div class=\"n\">30 天</div><div class=\"l\">使用统计留存</div></div>\n    </div>\n  </div>\n</header>\n\n<section id=\"features\">\n  <div class=\"wrap\">\n    <div class=\"sec-head\">\n      <div class=\"eyebrow\">Features</div>\n      <h2>一个 App，装下整套工作流</h2>\n      <p>从本机引擎到远程主机，从对话到自动化，功能随主机和连接方式不同而有所区别。以下为本机引擎完整能力。</p>\n    </div>\n    <div class=\"feat-grid\">\n      <div class=\"feat\"><div class=\"ic\">🖥️</div><h3>本机运行环境</h3><p>在 App 内安装 Ubuntu、Node.js 24.22.1 与 DSH 运行环境，无需 Root，也不必另装 Termux。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🔗</div><h3>远程连接</h3><p>通过 SSH 或 DSHarness Remote 使用电脑、服务器上的 DSH，手机与电脑一键切换接着用。</p></div>\n      <div class=\"feat\"><div class=\"ic\">💬</div><h3>聊天与工具</h3><p>切换模型，发送图片、语音输入，处理工具审批与提问；生成中途还能插话、立即发送排队消息。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🌐</div><h3>原生 + 网页双界面</h3><p>原生界面与官方网页版一键切换，停在同一段对话，下次打开还是你上次用的那个。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🧩</div><h3>插件生态</h3><p>原生工具卡、表单与面板，配套 SDK、教程与示例；可安装、开关、更新与卸载插件。</p></div>\n      <div class=\"feat\"><div class=\"ic\">📱</div><h3>手机操控</h3><p>开启权限后让引擎读取屏幕、点按与输入，三档确认方式随你选，敏感操作默认交还给你，随时可停止。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🐋</div><h3>桌宠陪伴</h3><p>Deepy 与鲸娘敲代码、完成后空翻、等你确认会举手；打开「App 外显示」还会跟你到桌面。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🔀</div><h3>分享与回放</h3><p>回复一键做成分享卡，整段对话生成端到端加密链接，对方在浏览器里即可回放或接着聊。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🤖</div><h3>子代理与智能体团队</h3><p>子代理谱系、团队三栏协作与设置，复杂任务分工处理。</p></div>\n      <div class=\"feat\"><div class=\"ic\">⌨️</div><h3>终端与工作区</h3><p>对话内多页签终端，工作区目录添加、重命名、置顶与分组管理。</p></div>\n      <div class=\"feat\"><div class=\"ic\">⏰</div><h3>自动化任务</h3><p>定时与周期任务，新建编辑、运行历史一应俱全。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🎭</div><h3>DS Bot 与酒馆</h3><p>手机端 DS Bot 工作目录；酒馆支持角色卡导入、书架对话、舞台与群聊、排版与备份。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🎨</div><h3>主题与外观</h3><p>六套主题色，可跟随壁纸或自选颜色；多款桌面图标、三种功能图标风格，明暗随心。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🌍</div><h3>中英双语</h3><p>全部界面支持简体中文与 English，设置里切换，默认跟随系统。</p></div>\n      <div class=\"feat\"><div class=\"ic\">☁️</div><h3>账号与同步</h3><p>可选注册账号，把模型配置与 API 密钥备份到自有服务，刷机换机后恢复；对话内容不上传。</p></div>\n      <div class=\"feat\"><div class=\"ic\">📊</div><h3>使用统计</h3><p>匿名使用统计默认开启、可随时关闭；服务端留存最近 30 天数据，后台可查。</p></div>\n      <div class=\"feat\"><div class=\"ic\">⬆️</div><h3>自动更新</h3><p>内置更新检查，从自有域名拉取更新清单，新版本一键直达下载。</p></div>\n      <div class=\"feat\"><div class=\"ic\">🔐</div><h3>隐私可控</h3><p>明文配置后台可改、地址指向自有域名；数据存储方式透明，隐私设置由你掌握。</p></div>\n    </div>\n  </div>\n</section>\n\n<section id=\"gallery\">\n  <div class=\"wrap\">\n    <div class=\"sec-head\">\n      <div class=\"eyebrow\">Screenshots</div>\n      <h2>界面一览</h2>\n      <p>横屏手机和平板自动重新排版：侧栏常驻、内容居中，弹出键盘也不挤。</p>\n    </div>\n    <div class=\"gal-grid\">\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"主界面\"><div class=\"cap\">主界面 <span>本机对话与远程切换</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"远程连接\"><div class=\"cap\">远程连接 <span>本机与电脑主机</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"手机操控\"><div class=\"cap\">手机操控 <span>看屏幕、帮点按</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"插话与排队\"><div class=\"cap\">插话与排队 <span>过程自动折叠</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"分享与回放\"><div class=\"cap\">分享与回放 <span>一键生成链接</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"主题配色\"><div class=\"cap\">主题配色 <span>六套主题色</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"网页模式\"><div class=\"cap\">网页模式 <span>原生与网页一键切换</span></div></div>\n      <div class=\"gal-card\"><img src=\"data:image/webp;base64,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\" alt=\"横屏与平板\"><div class=\"cap\">横屏与平板 <span>自适应排版</span></div></div>\n    </div>\n  </div>\n</section>\n\n<section id=\"download\">\n  <div class=\"wrap\">\n    <div class=\"dl-card\">\n      <div>\n        <div class=\"eyebrow\">Download</div>\n        <h2>下载 Android 版</h2>\n        <p>适用于常见 64 位 Android 手机的 arm64 安装包，来自 Gitee Release，本站直链加速下载。</p>\n        <div class=\"dl-meta\">\n          <div>版本<b id=\"dlVer\">v1.1.0-fixed-icons</b></div>\n          <div>大小<b id=\"dlSize\">≈ 225 MB</b></div>\n          <div>系统要求<b>Android 8.0+</b></div>\n          <div>架构<b>arm64</b></div>\n        </div>\n        <p class=\"sha\">SHA-256：<code id=\"dlSha\">62c0432e7b65dd21c0d2cbda77b71cba497dfb1ec66547f19d6da04232ef0fb1</code></p>\n      </div>\n      <div class=\"dl-side\">\n        <a href=\"https://deepseek-harness-pro.huangfeiyun.cn/download/apk\" class=\"btn btn-primary\">立即下载 APK ↓</a>\n        <a href=\"https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/tag/v1.1.0-fixed-icons\" target=\"_blank\" rel=\"noopener\" class=\"btn btn-ghost\">Gitee 发布页 ↗</a>\n      </div>\n    </div>\n  </div>\n</section>\n\n<section id=\"guide\">\n  <div class=\"wrap\">\n    <div class=\"sec-head\">\n      <div class=\"eyebrow\">Quick Start</div>\n      <h2>六步开始使用</h2>\n      <p>从安装到跑通第一个任务，跟着做就行。</p>\n    </div>\n    <div class=\"steps\">\n      <div class=\"step\"><div class=\"ic\">📥</div><h3>下载并安装</h3><p>点上方按钮下载 arm64 APK，按系统提示允许「安装未知来源应用」。装过签名不同的旧测试包需先卸载。</p></div>\n      <div class=\"step\"><div class=\"ic\">🚀</div><h3>首次启动</h3><p>选择在本机安装运行环境，或连接远程主机。只连远程的话，不必在本机安装环境。</p></div>\n      <div class=\"step\"><div class=\"ic\">🔑</div><h3>配置模型</h3><p>为所选主机配置模型与所需凭据（DeepSeek 账号 / API Key 或自定义渠道），部分远程渠道需在主机侧配置。</p></div>\n      <div class=\"step\"><div class=\"ic\">💬</div><h3>开始对话</h3><p>发送消息，试试图片与语音输入；生成中可插话或立即发送排队消息，工具审批与提问按需处理。</p></div>\n      <div class=\"step\"><div class=\"ic\">🧩</div><h3>进阶玩法</h3><p>按需安装插件、开启桌宠、切换网页模式、设置手机操控与自动化任务，并挑一套喜欢的主题。</p></div>\n      <div class=\"step\"><div class=\"ic\">☁️</div><h3>账号与更新</h3><p>可选注册账号备份配置（对话不上传），以后在设置里检查更新，保持应用最新。</p></div>\n    </div>\n  </div>\n</section>\n\n<section id=\"faq\">\n  <div class=\"wrap\">\n    <div class=\"sec-head\">\n      <div class=\"eyebrow\">FAQ</div>\n      <h2>常见问题</h2>\n    </div>\n    <div class=\"faq\">\n      <details open><summary>和 DeepSeek 官方是什么关系？</summary><p>DeepSeek Harness Pro 是基于 DeepSeek Harness 的第三方社区项目，与 DeepSeek 无关联，也不代表 DeepSeek。模型请求由你配置的模型提供方处理。</p></details>\n      <details><summary>需要 Root 或 Termux 吗？</summary><p>不需要。本机运行模式在 App 内安装 Ubuntu、Node.js 与 DSH 环境，默认使用 PRoot 兼容启动；仅连接远程主机时更无需本机环境。</p></details>\n      <details><summary>数据存在哪里？会不会上传对话？</summary><p>模型请求发送给你配置的提供方。对话内容不会上传到同步服务；可选的平台账号仅备份模型配置与 API 密钥。服务端按明文保存账号与配置快照，请勿保存不希望运营方看到的内容。</p></details>\n      <details><summary>使用统计可以关闭吗？</summary><p>可以。「发送匿名使用统计」默认开启，在首次引导或「设置 → 隐私与分享」中关闭即可；服务端仅留存最近 30 天数据。</p></details>\n      <details><summary>安装时提示签名冲突 / 无法覆盖？</summary><p>装过签名不同的早期测试包不能直接覆盖安装，需先卸载旧版再安装。注意卸载会清空对话、Linux 环境和设置，请提前备份。</p></details>\n      <details><summary>遇到问题去哪里反馈？</summary><p>可前往 Gitee 仓库的 Issues 或发布页反馈，也可查阅仓库内《使用指南》的各功能章节与常见问题文档。</p></details>\n    </div>\n  </div>\n</section>\n\n<footer>\n  <div class=\"wrap\">\n    <div class=\"foot\">\n      <div>\n        <a href=\"#top\" class=\"brand\"><img src=\"data:image/webp;base64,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\" alt=\"logo\"><span>DeepSeek <b>Harness Pro</b></span></a>\n        <p>把 DeepSeek Harness 装进口袋 · 衍生的社区修改版，按 AGPL-3.0 再发布。</p>\n      </div>\n      <div>\n        <p><a href=\"https://deepseek-harness-pro.huangfeiyun.cn/download/apk\">下载 APK</a> · <a href=\"https://gitee.com/huangfei2865956237/deepseek-harness-pro\" target=\"_blank\" rel=\"noopener\">Gitee 仓库</a> · <a href=\"#guide\">使用教程</a></p>\n        <p style=\"margin-top:8px\">当前版本 <b id=\"footVer\" style=\"color:#9aa7c2\">v1.1.0-fixed-icons</b></p>\n      </div>\n    </div>\n    <p class=\"disc\">风险提示：本软件为社区开发的非官方项目，按「现状」提供。AI 回答、代码与操作可能出错，工具命令、文件修改和手机操控可能产生真实影响。请核验重要结果、保留默认保护、只授予必要权限，并备份重要数据；高风险决策不应仅依赖 AI 输出。使用前请阅读项目许可与免责声明。</p>\n  </div>\n</footer>\n\n<script>\n// 版本信息优先从更新清单动态读取（同源），失败则用页面内的默认值\n(function(){\n  function fmtSize(n){return n? '≈ '+Math.round(n/1024/1024)+' MB' : null;}\n  fetch('/update.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(d){\n    if(!d) return;\n    var assets=d.assets&&d.assets.arm64;\n    if(d.version){document.getElementById('heroVer').textContent=d.version;}\n    if(d.tag){document.getElementById('dlVer').textContent=d.tag;document.getElementById('footVer').textContent=d.tag;}\n    if(assets){\n      if(assets.size){document.getElementById('dlSize').textContent=fmtSize(assets.size);}\n      if(assets.sha256){document.getElementById('dlSha').textContent=assets.sha256;}\n    }\n  }).catch(function(){});\n})();\n</script>\n</body>\n</html>\n";

const SERVICE = 'harness-pro-sync';
const SERVICE_VERSION = '2.0.0';
const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60;
const DEFAULT_MAX_SNAPSHOT_BYTES = 512 * 1024;
const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
const ADMIN_COOKIE = 'hps_admin';
const ADMIN_CRED_KEY = 'admin_credentials';
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

interface UserRow {
  id: string;
  email: string;
  password: string;
  created_at: number;
  updated_at: number;
}

interface SnapshotRow {
  user_id: string;
  version: number;
  data: string;
  updated_at: number;
}

interface UserView {
  id: string;
  email: string;
  createdAt: number;
  updatedAt: number;
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
    },
  });
}

function fail(code: string, message: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: code, message, ...extra }, status);
}

function cors(env: Env): Record<string, string> {
  return {
    'access-control-allow-origin': env.ALLOWED_ORIGIN || '*',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-max-age': '86400',
  };
}

function ttlSeconds(env: Env): number {
  const raw = Number(env.TOKEN_TTL_SECONDS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_SECONDS;
}

function maxSnapshotBytes(env: Env): number {
  const raw = Number(env.MAX_SNAPSHOT_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_SNAPSHOT_BYTES;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Opaque, unguessable identifier (32 random bytes, hex). Not encryption. */
function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function clientIp(request: Request): string {
  return String(
    request.headers.get('cf-connecting-ip') || request.headers.get('x-real-ip') || 'unknown',
  ).slice(0, 64);
}

/** 简单滑动窗口限流（D1 单写者，靠 upsert 计数）。出错放行，不当故障点。 */
async function throttle(env: Env, key: string, limit: number, windowSec: number): Promise<boolean> {
  try {
    const now = nowSeconds();
    const since = now - windowSec;
    await env.DB.prepare(
      `INSERT INTO harness_pro_throttle (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END`,
    )
      .bind(key, now, since, since, now)
      .run();
    const row = await env.DB.prepare('SELECT count FROM harness_pro_throttle WHERE key = ?')
      .bind(key)
      .first<{ count: number }>();
    return (Number(row?.count) || 0) <= limit;
  } catch {
    return true;
  }
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function validPassword(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= MIN_PASSWORD_LENGTH &&
    value.length <= MAX_PASSWORD_LENGTH
  );
}

function toUserView(row: UserRow): UserView {
  return { id: row.id, email: row.email, createdAt: row.created_at, updatedAt: row.updated_at };
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const declared = request.headers.get('content-length');
    if (declared !== null && Number(declared) > 1048576) return null;
    const value = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const value = match?.[1];
  return value ? value.trim() : null;
}

function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                  */
/* -------------------------------------------------------------------------- */

async function issueUserSession(env: Env, userId: string): Promise<{ token: string; expiresAt: number }> {
  const token = newToken();
  const now = nowSeconds();
  const expiresAt = now + ttlSeconds(env);
  await env.DB.prepare(
    'INSERT INTO harness_pro_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  )
    .bind(token, userId, expiresAt, now)
    .run();
  // Opportunistic cleanup keeps the table small without a scheduled job.
  await env.DB.prepare('DELETE FROM harness_pro_sessions WHERE expires_at <= ?').bind(now).run();
  return { token, expiresAt };
}

async function requireUser(env: Env, request: Request): Promise<UserRow | Response> {
  const token = bearerToken(request);
  if (!token) return fail('invalid_token', 'Missing bearer token.', 401);
  // 第三方客户端用的是 sk-hp- 密钥，和登录 token 走同一套用户与额度。
  if (token.startsWith('sk-hp-')) {
    const got = await userFromApiKey(env, token, { fail });
    if (!got || got.error || !got.user) {
      return (got && got.error) || fail('invalid_token', '密钥无效或已被吊销。', 401);
    }
    // 和登录会话一样要拦住被封禁的账号，否则封了号还能用密钥继续调用。
    const flagsRow = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'user_flags'").first<{ value: string }>();
    if (flagsRow && flagsRow.value) {
      try {
        const flags = JSON.parse(flagsRow.value);
        if (Array.isArray(flags.disabled) && flags.disabled.includes(got.user.id)) {
          return fail('account_disabled', '账号已被禁用。', 403);
        }
      } catch { /* 配置坏了就当没有禁用名单 */ }
    }
    return got.user as UserRow;
  }
  const session = await env.DB.prepare(
    'SELECT user_id, expires_at FROM harness_pro_sessions WHERE token = ?',
  )
    .bind(token)
    .first<{ user_id: string; expires_at: number }>();
  if (!session || session.expires_at <= nowSeconds()) {
    return fail('invalid_token', 'Session expired, please sign in again.', 401);
  }
  const user = await env.DB.prepare('SELECT * FROM harness_pro_users WHERE id = ?')
    .bind(session.user_id)
    .first<UserRow>();
  if (!user) return fail('invalid_token', 'Account no longer exists.', 401);
  return user;
}

async function register(env: Env, request: Request): Promise<Response> {
  if (!(await throttle(env, `reg:${clientIp(request)}`, 5, 3600))) {
    return fail('rate_limited', '注册过于频繁，请稍后再试。', 429);
  }
  if (!(await throttle(env, 'g:reg', 60, 60))) {
    return fail('rate_limited', '服务繁忙，请稍后再试。', 429);
  }
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email) return fail('invalid_email', 'Please provide a valid e-mail address.', 422);
  if (!validPassword(password)) {
    return fail(
      'invalid_password',
      `Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
      422,
    );
  }
  const existing = await env.DB.prepare('SELECT id FROM harness_pro_users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) return fail('email_taken', 'That e-mail is already registered.', 409);

  const now = nowSeconds();
  const id = newToken().slice(0, 24);
  await env.DB.prepare(
    'INSERT INTO harness_pro_users (id, email, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(id, email, password, now, now)
    .run();

  const session = await issueUserSession(env, id);
  return json(
    {
      token: session.token,
      expiresAt: session.expiresAt,
      user: { id, email },
    },
    201,
  );
}

async function login(env: Env, request: Request): Promise<Response> {
  if (!(await throttle(env, `login:${clientIp(request)}`, 10, 300))) {
    return fail('rate_limited', '尝试次数过多，请 5 分钟后再试。', 429);
  }
  if (!(await throttle(env, 'g:login', 600, 300))) {
    return fail('rate_limited', '服务繁忙，请稍后再试。', 429);
  }
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email || typeof password !== 'string') {
    return fail('invalid_credentials', 'E-mail or password is incorrect.', 401);
  }
  const user = await env.DB.prepare('SELECT * FROM harness_pro_users WHERE email = ?')
    .bind(email)
    .first<UserRow>();
  if (!user || user.password !== password) {
    return fail('invalid_credentials', 'E-mail or password is incorrect.', 401);
  }
  const session = await issueUserSession(env, user.id);
  return json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: { id: user.id, email: user.email },
  });
}

async function me(env: Env, request: Request): Promise<Response> {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const snapshot = await env.DB.prepare(
    'SELECT version, updated_at FROM harness_pro_snapshots WHERE user_id = ?',
  )
    .bind(user.id)
    .first<{ version: number; updated_at: number }>();
  return json({
    user: { id: user.id, email: user.email },
    snapshot: snapshot ? { version: snapshot.version, updatedAt: snapshot.updated_at } : null,
  });
}

async function pullSnapshot(env: Env, request: Request): Promise<Response> {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const row = await env.DB.prepare('SELECT * FROM harness_pro_snapshots WHERE user_id = ?')
    .bind(user.id)
    .first<SnapshotRow>();
  if (!row) return json({ version: 0, snapshot: null, updatedAt: null });
  let snapshot: unknown = null;
  try {
    snapshot = JSON.parse(row.data);
  } catch {
    snapshot = null;
  }
  return json({ version: row.version, snapshot, updatedAt: row.updated_at });
}

async function pushSnapshot(env: Env, request: Request): Promise<Response> {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const body = await readJson(request);
  const baseVersion = body?.baseVersion;
  const snapshot = body?.snapshot;
  if (typeof baseVersion !== 'number' || !Number.isInteger(baseVersion) || baseVersion < 0) {
    return fail('invalid_request', 'baseVersion must be a non-negative integer.', 422);
  }
  if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return fail('invalid_request', 'snapshot must be a JSON object.', 422);
  }
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > maxSnapshotBytes(env)) {
    return fail('snapshot_too_large', 'The configuration snapshot is too large.', 413);
  }

  const current = await env.DB.prepare('SELECT version FROM harness_pro_snapshots WHERE user_id = ?')
    .bind(user.id)
    .first<{ version: number }>();
  const currentVersion = current?.version ?? 0;
  if (baseVersion !== currentVersion) {
    return fail('conflict', 'The snapshot changed on another device.', 409, {
      version: currentVersion,
    });
  }

  const nextVersion = currentVersion + 1;
  const now = nowSeconds();
  await env.DB.prepare(
    `INSERT INTO harness_pro_snapshots (user_id, version, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at`,
  )
    .bind(user.id, nextVersion, serialized, now)
    .run();
  return json({ version: nextVersion, updatedAt: now });
}

async function deleteSnapshot(env: Env, request: Request): Promise<Response> {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  await env.DB.prepare('DELETE FROM harness_pro_snapshots WHERE user_id = ?').bind(user.id).run();
  return json({ ok: true });
}

/* -------------------------------------------------------------------------- */
/* Administrator console                                                       */
/* -------------------------------------------------------------------------- */

async function requireAdmin(env: Env, request: Request): Promise<boolean> {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (!token) return false;
  const row = await env.DB.prepare('SELECT expires_at FROM harness_pro_admin_sessions WHERE token = ?')
    .bind(token)
    .first<{ expires_at: number }>();
  return !!row && row.expires_at > nowSeconds();
}

function adminCookieHeader(token: string | null, maxAge: number): string {
  const parts = [
    `${ADMIN_COOKIE}=${token == null ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Secure',
    `Max-Age=${maxAge}`,
  ];
  return parts.join('; ');
}

async function readConfigValue(env: Env, key: string, fallback: string | null): Promise<string | null> {
  try {
    const row = await env.DB.prepare('SELECT value FROM harness_pro_config WHERE key = ?').bind(key).first<{ value: string }>();
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}

async function adminLogin(env: Env, request: Request): Promise<Response> {
  const body = await readJson(request);
  const username = body?.username;
  const password = body?.password;
  let expectedUser = 'admin';
  let expectedPass = env.ADMIN_PASSWORD || null;
  const raw = await readConfigValue(env, ADMIN_CRED_KEY, null);
  if (raw) {
    try {
      const c = JSON.parse(raw);
      if (typeof c.username === 'string' && c.username) expectedUser = c.username;
      if (typeof c.password === 'string' && c.password) expectedPass = c.password;
    } catch {}
  }
  if (!expectedPass) {
    return fail('admin_disabled', 'ADMIN_PASSWORD is not configured on the server.', 503);
  }
  if (typeof username !== 'string' || username !== expectedUser ||
      typeof password !== 'string' || password !== expectedPass) {
    return json({ error: 'invalid_credentials', message: '账号或密码错误。' }, 401);
  }
  const token = newToken();
  const now = nowSeconds();
  await env.DB.prepare(
    'INSERT INTO harness_pro_admin_sessions (token, expires_at, created_at) VALUES (?, ?, ?)',
  )
    .bind(token, now + ADMIN_SESSION_TTL_SECONDS, now)
    .run();
  await env.DB.prepare('DELETE FROM harness_pro_admin_sessions WHERE expires_at <= ?').bind(now).run();
  return json(
    { ok: true, expiresAt: now + ADMIN_SESSION_TTL_SECONDS },
    200,
    { 'set-cookie': adminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS) },
  );
}

async function adminLogout(env: Env, request: Request): Promise<Response> {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (token) {
    // Deleting only the cookie would leave a leaked token usable until its
    // 12-hour expiry; drop the row as well.
    try {
      await env.DB.prepare('DELETE FROM harness_pro_admin_sessions WHERE token = ?').bind(token).run();
    } catch {
      // Best effort: the cookie still gets cleared.
    }
  }
  return json({ ok: true }, 200, { 'set-cookie': adminCookieHeader(null, 0) });
}

async function adminUsers(env: Env): Promise<Response> {
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.password, u.created_at, u.updated_at,
            s.version, s.updated_at AS snapshot_updated_at, s.data
       FROM harness_pro_users u
       LEFT JOIN harness_pro_snapshots s ON s.user_id = u.id
      ORDER BY u.created_at DESC`,
  ).all<{
    id: string;
    email: string;
    password: string;
    created_at: number;
    updated_at: number;
    version: number | null;
    snapshot_updated_at: number | null;
    data: string | null;
  }>();
  const users = (rows.results || []).map((row) => ({
    id: row.id,
    email: row.email,
    password: row.password,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version ?? 0,
    snapshotUpdatedAt: row.snapshot_updated_at,
    snapshot: row.data ?? null,
  }));
  return json({ count: users.length, users });
}

async function adminUserDetail(env: Env, id: string): Promise<Response> {
  const user = await env.DB.prepare('SELECT * FROM harness_pro_users WHERE id = ?')
    .bind(id)
    .first<UserRow>();
  if (!user) return fail('not_found', 'User not found.', 404);
  const snapshot = await env.DB.prepare('SELECT * FROM harness_pro_snapshots WHERE user_id = ?')
    .bind(id)
    .first<SnapshotRow>();
  let parsed: unknown = null;
  if (snapshot) {
    try {
      parsed = JSON.parse(snapshot.data);
    } catch {
      parsed = null;
    }
  }
  return json({
    user: { ...toUserView(user), password: user.password },
    snapshot: snapshot
      ? { version: snapshot.version, updatedAt: snapshot.updated_at, data: parsed, raw: snapshot.data }
      : null,
  });
}

async function adminUpdateUser(env: Env, id: string, request: Request): Promise<Response> {
  const body = await readJson(request);
  const user = await env.DB.prepare('SELECT * FROM harness_pro_users WHERE id = ?')
    .bind(id)
    .first<UserRow>();
  if (!user) return fail('not_found', 'User not found.', 404);

  const updates: string[] = [];
  const values: unknown[] = [];
  if (body && 'email' in body) {
    const email = normalizeEmail(body.email);
    if (!email) return fail('invalid_email', 'Invalid e-mail address.', 422);
    const clash = await env.DB.prepare('SELECT id FROM harness_pro_users WHERE email = ? AND id <> ?')
      .bind(email, id)
      .first<{ id: string }>();
    if (clash) return fail('email_taken', 'That e-mail is already registered.', 409);
    updates.push('email = ?');
    values.push(email);
  }
  if (body && 'password' in body) {
    const password = body.password;
    if (!validPassword(password)) {
      return fail(
        'invalid_password',
        `Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
        422,
      );
    }
    updates.push('password = ?');
    values.push(password);
  }
  if (updates.length === 0) return fail('invalid_request', 'Nothing to update.', 422);

  updates.push('updated_at = ?');
  values.push(nowSeconds(), id);
  await env.DB.prepare(`UPDATE harness_pro_users SET ${updates.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();
  return adminUserDetail(env, id);
}

async function adminReplaceSnapshot(env: Env, id: string, request: Request): Promise<Response> {
  const body = await readJson(request);
  if (!body || !('snapshot' in body)) return fail('invalid_request', 'snapshot is required.', 422);
  const snapshot = body.snapshot;
  if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return fail('invalid_request', 'snapshot must be a JSON object.', 422);
  }
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > maxSnapshotBytes(env)) {
    return fail('snapshot_too_large', 'The configuration snapshot is too large.', 413);
  }
  const user = await env.DB.prepare('SELECT id FROM harness_pro_users WHERE id = ?')
    .bind(id)
    .first<{ id: string }>();
  if (!user) return fail('not_found', 'User not found.', 404);

  const current = await env.DB.prepare('SELECT version FROM harness_pro_snapshots WHERE user_id = ?')
    .bind(id)
    .first<{ version: number }>();
  const nextVersion = (current?.version ?? 0) + 1;
  const now = nowSeconds();
  await env.DB.prepare(
    `INSERT INTO harness_pro_snapshots (user_id, version, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at`,
  )
    .bind(id, nextVersion, serialized, now)
    .run();
  return adminUserDetail(env, id);
}

async function adminDeleteUser(env: Env, id: string): Promise<Response> {
  await env.DB.prepare('DELETE FROM harness_pro_snapshots WHERE user_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM harness_pro_sessions WHERE user_id = ?').bind(id).run();
  const result = await env.DB.prepare('DELETE FROM harness_pro_users WHERE id = ?').bind(id).run();
  if (!result.meta || result.meta.changes === 0) return fail('not_found', 'User not found.', 404);
  return json({ ok: true });
}

/* -------------------------------------------------------------------------- */
/* Administrator page                                                          */
/* -------------------------------------------------------------------------- */

const ADMIN_PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DeepSeek Harness Pro · 管理后台</title>
<style>
  :root {
    --bg: #0e1116; --panel: #161b22; --panel-2: #1c232c; --line: #2a3340;
    --text: #e6edf3; --muted: #8b98a5; --accent: #4c8dff; --danger: #f06a6a; --ok: #3fb950;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", sans-serif; background: var(--bg); color: var(--text); }
  header { display: flex; align-items: center; gap: 12px; padding: 14px 20px; border-bottom: 1px solid var(--line); background: var(--panel); position: sticky; top: 0; z-index: 5; }
  header h1 { font-size: 15px; margin: 0; font-weight: 600; letter-spacing: .2px; }
  header .spacer { flex: 1; }
  .badge { font-size: 12px; color: var(--muted); border: 1px solid var(--line); padding: 2px 8px; border-radius: 999px; }
  main { max-width: 1180px; margin: 0 auto; padding: 22px 20px 60px; }
  .card { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 18px; }
  .login { max-width: 380px; margin: 8vh auto; }
  .login h2 { margin: 0 0 4px; font-size: 18px; }
  .login p { margin: 0 0 18px; color: var(--muted); font-size: 13px; }
  input, textarea, button { font: inherit; }
  input, textarea { width: 100%; background: var(--panel-2); border: 1px solid var(--line); color: var(--text); border-radius: 8px; padding: 10px 12px; outline: none; }
  input:focus, textarea:focus { border-color: var(--accent); }
  button { background: var(--accent); color: #fff; border: 0; border-radius: 8px; padding: 9px 16px; cursor: pointer; }
  button.ghost { background: transparent; border: 1px solid var(--line); color: var(--text); }
  button.danger { background: transparent; border: 1px solid #4a2a2a; color: var(--danger); }
  button.small { padding: 5px 10px; font-size: 12px; border-radius: 6px; }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .stat { display: flex; gap: 26px; margin-bottom: 16px; flex-wrap: wrap; }
  .stat div { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 12px 16px; min-width: 140px; }
  .stat b { display: block; font-size: 20px; }
  .stat span { color: var(--muted); font-size: 12px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); font-size: 13px; vertical-align: top; }
  th { color: var(--muted); font-weight: 500; font-size: 12px; }
  tr:hover td { background: #1a2029; }
  code, .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
  .muted { color: var(--muted); }
  .drawer-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: none; }
  .drawer { position: fixed; top: 0; right: 0; height: 100%; width: min(720px, 100%); background: var(--panel); border-left: 1px solid var(--line); padding: 20px; overflow: auto; transform: translateX(100%); transition: transform .18s ease; }
  .drawer.open { transform: none; }
  .drawer h3 { margin: 0 0 14px; font-size: 16px; }
  .field { margin-bottom: 14px; }
  .field label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
  textarea { min-height: 240px; resize: vertical; font-family: ui-monospace, monospace; font-size: 12px; }
  .toast { position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%); background: #222b36; border: 1px solid var(--line); padding: 10px 18px; border-radius: 999px; font-size: 13px; opacity: 0; transition: opacity .2s; pointer-events: none; }
  .toast.show { opacity: 1; }
  .hint { color: var(--muted); font-size: 12px; margin-top: 8px; }
</style>
</head>
<body>
<header>
  <h1>DeepSeek Harness Pro · 管理后台</h1>
  <span class="badge">明文数据</span>
  <div class="spacer"></div>
  <button class="ghost small" id="logout" style="display:none">退出登录</button>
</header>

<main>
  <section class="card login" id="loginView">
    <h2>管理员登录</h2>
    <p>请输入管理账号和密码。会话有效 12 小时。</p>
    <div class="field">
      <label for="adminUsername">账号</label>
      <input id="adminUsername" type="text" autocomplete="username" placeholder="管理账号" value="admin">
    </div>
    <div class="field">
      <label for="adminPassword">密码</label>
      <input id="adminPassword" type="password" autocomplete="current-password" placeholder="管理密码">
    </div>
    <button id="loginBtn" style="width:100%">登录</button>
    <div class="hint" id="loginHint"></div>
  </section>

  <section id="appView" style="display:none">
    <div class="stat">
      <div><b id="statUsers">-</b><span>注册用户</span></div>
      <div><b id="statSnapshots">-</b><span>已保存配置</span></div>
      <div><b id="statUpdated">-</b><span>最近更新</span></div>
    </div>
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <input id="search" placeholder="按邮箱或 ID 搜索" style="flex:1;min-width:220px">
        <button class="ghost small" id="refresh">刷新</button>
      </div>
      <div style="overflow:auto">
        <table>
          <thead>
            <tr><th>邮箱</th><th>密码</th><th>注册时间</th><th>配置版本</th><th>更新时间</th><th></th></tr>
          </thead>
          <tbody id="rows"></tbody>
        </table>
      </div>
      <div class="hint" id="emptyHint" style="display:none">暂无用户。</div>
    </div>
  </section>
</main>

<div class="drawer-backdrop" id="drawerBackdrop"></div>
<aside class="drawer" id="drawer">
  <h3>用户详情</h3>
  <div class="field"><label>用户 ID</label><input id="dId" readonly></div>
  <div class="field"><label>邮箱</label><input id="dEmail"></div>
  <div class="field"><label>密码（明文）</label><input id="dPassword"></div>
  <div class="field">
    <label>配置快照（JSON 明文，可直接编辑）</label>
    <textarea id="dSnapshot" spellcheck="false"></textarea>
    <div class="hint" id="dMeta"></div>
  </div>
  <div class="row">
    <button id="saveUser">保存账号</button>
    <button id="saveSnapshot" class="ghost">保存配置</button>
    <button id="deleteUser" class="danger">删除用户</button>
    <div class="spacer" style="flex:1"></div>
    <button id="closeDrawer" class="ghost">关闭</button>
  </div>
</aside>

<div class="toast" id="toast"></div>

<script>
(function () {
  var currentId = null;

  function $(id) { return document.getElementById(id); }
  function toast(text) {
    var el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function fmt(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function request(path, options) {
    options = options || {};
    options.credentials = 'same-origin';
    options.headers = Object.assign({ 'accept': 'application/json' }, options.headers || {});
    if (options.body && typeof options.body !== 'string') {
      options.headers['content-type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    return fetch(path, options).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.message || ('HTTP ' + res.status));
        return data;
      });
    });
  }

  function showLogin() {
    $('loginView').style.display = 'block';
    $('appView').style.display = 'none';
    $('logout').style.display = 'none';
  }
  function showApp() {
    $('loginView').style.display = 'none';
    $('appView').style.display = 'block';
    $('logout').style.display = 'inline-block';
    load();
  }

  var users = [];
  function load() {
    request('/admin/api/users').then(function (data) {
      users = data.users || [];
      render();
    }).catch(function (error) {
      if (/401|登录|token|session/i.test(error.message)) showLogin();
      else toast(error.message);
    });
  }

  function render() {
    var term = ($('search').value || '').trim().toLowerCase();
    var list = users.filter(function (user) {
      if (!term) return true;
      return (user.email || '').toLowerCase().indexOf(term) >= 0 || (user.id || '').toLowerCase().indexOf(term) >= 0;
    });
    var rows = $('rows');
    rows.innerHTML = '';
    list.forEach(function (user) {
      var tr = document.createElement('tr');
      function cell(text, mono) {
        var td = document.createElement('td');
        if (mono) td.className = 'mono';
        td.textContent = text;
        tr.appendChild(td);
        return td;
      }
      cell(user.email);
      cell(user.password, true);
      cell(fmt(user.createdAt));
      cell(user.version ? String(user.version) : '—');
      cell(fmt(user.snapshotUpdatedAt));
      var actions = document.createElement('td');
      var open = document.createElement('button');
      open.className = 'ghost small';
      open.textContent = '查看 / 编辑';
      open.addEventListener('click', function () { openDrawer(user.id); });
      actions.appendChild(open);
      tr.appendChild(actions);
      rows.appendChild(tr);
    });
    $('emptyHint').style.display = list.length ? 'none' : 'block';
    $('statUsers').textContent = users.length;
    $('statSnapshots').textContent = users.filter(function (u) { return !!u.snapshot; }).length;
    var latest = 0;
    users.forEach(function (u) { if (u.snapshotUpdatedAt && u.snapshotUpdatedAt > latest) latest = u.snapshotUpdatedAt; });
    $('statUpdated').textContent = latest ? fmt(latest) : '—';
  }

  function openDrawer(id) {
    request('/admin/api/users/' + encodeURIComponent(id)).then(function (data) {
      currentId = id;
      $('dId').value = data.user.id;
      $('dEmail').value = data.user.email;
      $('dPassword').value = data.user.password;
      var snap = data.snapshot;
      $('dSnapshot').value = snap ? JSON.stringify(snap.data, null, 2) : '';
      $('dMeta').textContent = snap
        ? '版本 ' + snap.version + ' · 更新于 ' + fmt(snap.updatedAt)
        : '该用户尚未保存配置。填写 JSON 后点“保存配置”即可创建。';
      $('drawerBackdrop').style.display = 'block';
      $('drawer').classList.add('open');
    }).catch(function (error) { toast(error.message); });
  }

  function closeDrawer() {
    $('drawer').classList.remove('open');
    $('drawerBackdrop').style.display = 'none';
    currentId = null;
  }

  $('loginBtn').addEventListener('click', function () {
    var username = $('adminUsername').value;
    var password = $('adminPassword').value;
    if (!username || !password) return;
    request('/admin/login', { method: 'POST', body: { username: username, password: password } }).then(function () {
      $('adminPassword').value = '';
      $('loginHint').textContent = '';
      showApp();
    }).catch(function (error) {
      $('loginHint').textContent = error.message;
    });
  });
  $('adminPassword').addEventListener('keydown', function (event) {
    if (event.key === 'Enter') $('loginBtn').click();
  });
  $('logout').addEventListener('click', function () {
    request('/admin/logout', { method: 'POST', body: {} }).then(showLogin).catch(showLogin);
  });
  $('refresh').addEventListener('click', load);
  $('search').addEventListener('input', render);
  $('closeDrawer').addEventListener('click', closeDrawer);
  $('drawerBackdrop').addEventListener('click', closeDrawer);

  $('saveUser').addEventListener('click', function () {
    if (!currentId) return;
    var body = { email: $('dEmail').value, password: $('dPassword').value };
    request('/admin/api/users/' + encodeURIComponent(currentId), { method: 'PUT', body: body })
      .then(function () { toast('账号已保存'); load(); })
      .catch(function (error) { toast(error.message); });
  });

  $('saveSnapshot').addEventListener('click', function () {
    if (!currentId) return;
    var text = $('dSnapshot').value.trim();
    var parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (error) {
      toast('JSON 格式错误：' + error.message);
      return;
    }
    if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) {
      toast('配置必须是 JSON 对象');
      return;
    }
    request('/admin/api/users/' + encodeURIComponent(currentId) + '/snapshot', {
      method: 'PUT', body: { snapshot: parsed === null ? {} : parsed }
    }).then(function () { toast('配置已保存'); load(); openDrawer(currentId); })
      .catch(function (error) { toast(error.message); });
  });

  $('deleteUser').addEventListener('click', function () {
    if (!currentId) return;
    if (!confirm('确定删除该用户及其配置？此操作不可恢复。')) return;
    request('/admin/api/users/' + encodeURIComponent(currentId), { method: 'DELETE' })
      .then(function () { toast('用户已删除'); closeDrawer(); load(); })
      .catch(function (error) { toast(error.message); });
  });

  request('/admin/api/users').then(showApp).catch(showLogin);
})();
</script>
</body>
</html>`;

function adminPage(): Response {
  return new Response(injectAdmin(ADMIN_PAGE), {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
    },
  });
}

/* -------------------------------------------------------------------------- */
/* APK download                                                                */
/* -------------------------------------------------------------------------- */

const APK_META_KEY = 'apkcurrent-meta';
const APK_CHUNK_SIZE = 24 * 1024 * 1024;

interface ApkMeta {
  size: number;
  sha256: string;
  chunks: number;
  filename: string;
  version: string;
}

/// Returns null when no usable Range header is present, 'invalid' for a
/// malformed/unsatisfiable one, otherwise the inclusive byte span to serve.
function parseByteRange(header: string | null, size: number): { start: number; end: number } | null | 'invalid' {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return 'invalid';
  const startRaw = match[1] ?? '';
  const endRaw = match[2] ?? '';
  if (startRaw === '' && endRaw === '') return 'invalid';
  let start: number;
  let end: number;
  if (startRaw === '') {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startRaw);
    end = endRaw === '' ? size - 1 : Number(endRaw);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return 'invalid';
  if (end >= size) end = size - 1;
  return { start, end };
}

/// Serves the release APK as one continuous file. The binary lives in KV as
/// ~24 MiB chunks (KV caps a value at 25 MiB); they are pulled one at a time so
/// the worker never holds more than a chunk or two in memory. Range requests are
/// supported so a download can resume on a flaky connection.
async function serveApk(env: Env, request: Request): Promise<Response> {
  const kv = env.APK_KV;
  if (!kv) return fail('not_found', 'APK download is not configured.', 404);
  const raw = await kv.get(APK_META_KEY, 'text');
  if (!raw) return fail('not_found', 'APK is not available.', 404);
  const meta = JSON.parse(raw) as ApkMeta;

  const range = parseByteRange(request.headers.get('range'), meta.size);
  if (range === 'invalid') {
    return new Response(null, {
      status: 416,
      headers: { 'content-range': `bytes */${meta.size}`, 'accept-ranges': 'bytes' },
    });
  }

  const start = range ? range.start : 0;
  const end = range ? range.end : meta.size - 1;
  const headers: Record<string, string> = {
    'content-type': 'application/vnd.android.package-archive',
    'content-length': String(end - start + 1),
    'content-disposition': `attachment; filename="${meta.filename}"`,
    'cache-control': 'public, max-age=86400',
    'accept-ranges': 'bytes',
    etag: `"${meta.sha256}"`,
  };
  if (range) headers['content-range'] = `bytes ${start}-${end}/${meta.size}`;
  const status = range ? 206 : 200;
  if (request.method === 'HEAD') return new Response(null, { status, headers });

  let cursor = start;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (cursor > end) {
        controller.close();
        return;
      }
      const index = Math.floor(cursor / APK_CHUNK_SIZE);
      const chunk = await kv.get(`apkcurrent-${index}`, 'arrayBuffer');
      if (!chunk) {
        controller.error(new Error(`APK chunk ${index} is missing`));
        return;
      }
      const bytes = new Uint8Array(chunk);
      const base = index * APK_CHUNK_SIZE;
      const from = cursor - base;
      const to = Math.min(bytes.length, end - base + 1);
      controller.enqueue(bytes.subarray(from, to));
      cursor = base + to;
    },
  });
  return new Response(stream, { status, headers });
}

/* -------------------------------------------------------------------------- */
/* Router                                                                      */
/* -------------------------------------------------------------------------- */

async function routeAdmin(env: Env, request: Request, path: string): Promise<Response> {
  const method = request.method;
  if (path === '/admin' || path === '/admin/') return adminPage();
  if (path === '/admin/login' && method === 'POST') return adminLogin(env, request);
  if (path === '/admin/logout' && method === 'POST') return adminLogout(env, request);
  if (!path.startsWith('/admin/api/')) return fail('not_found', 'Not found.', 404);

  if (!(await requireAdmin(env, request))) return fail('unauthorized', '请先登录管理后台。', 401);

  if (path.startsWith('/admin/api/notices') || path.startsWith('/admin/api/promos')) {
    const extra = await handleAdmin(env, request, path, method, { json, fail, readJson, requireAdmin });
    if (extra) return extra;
  }
  if (path === '/admin/api/users' && method === 'GET') return adminUsers(env);
  // GET 看上次自动清理的结果（cron 没有日志可翻，靠这条确认它真在跑）；
  // POST 立刻再跑一次，不用等到凌晨。
  if (path === '/admin/api/cleanup' && method === 'GET') {
    let last: unknown = null;
    try {
      const row = await env.DB.prepare('SELECT value FROM harness_pro_config WHERE key = ?')
        .bind(CLEANUP_LAST_KEY)
        .first<{ value: string }>();
      last = row?.value ? JSON.parse(row.value) : null;
    } catch {
      last = null;
    }
    return json({ last, config: await cleanupSettings(env) });
  }
  if (path === '/admin/api/cleanup' && method === 'POST') {
    let body: { logDays?: number; aiUsageDays?: number } | null = null;
    try {
      body = (await readJson(request)) as { logDays?: number; aiUsageDays?: number } | null;
    } catch {
      body = null;
    }
    return json(await runCleanup(env, body ?? undefined));
  }

  // 卡密后台。注意必须放在下面那段 users 的 /id 匹配与 404 之前，
  // 否则 /admin/api/redeem 会被当成「用户 id」处理掉。
  if (path === '/admin/api/redeem' && method === 'GET') return adminRedeemList(env, new URL(request.url));
  if (path === '/admin/api/redeem/batch' && method === 'POST') return adminRedeemGenerate(env, request);
  if (path === '/admin/api/redeem/export' && method === 'GET') return adminRedeemExport(env, new URL(request.url));
  if (path === '/admin/api/redeem/settings' && method === 'PUT') return adminRedeemSettings(env, request);
  const redeemMatch = /^\/admin\/api\/redeem\/([^/]+)$/.exec(path);
  if (redeemMatch && method === 'PUT') return adminRedeemPatch(env, decodeURIComponent(redeemMatch[1] ?? ''), request);
  if (redeemMatch && method === 'DELETE') return adminRedeemDelete(env, decodeURIComponent(redeemMatch[1] ?? ''));

  const match = /^\/admin\/api\/users\/([^/]+)(\/snapshot)?$/.exec(path);
  const rawId = match?.[1];
  if (!match || !rawId) return fail('not_found', 'Not found.', 404);
  const id = decodeURIComponent(rawId);
  const isSnapshot = !!match[2];

  if (isSnapshot && method === 'PUT') return adminReplaceSnapshot(env, id, request);
  if (!isSnapshot && method === 'GET') return adminUserDetail(env, id);
  if (!isSnapshot && method === 'PUT') return adminUpdateUser(env, id, request);
  if (!isSnapshot && method === 'DELETE') return adminDeleteUser(env, id);
  return fail('method_not_allowed', 'Method not allowed.', 405);
}


// ==== 社区功能接管层（自有域名，全部本地返回，无第三方） ====
// 未部署的社区功能（market/forum/workshop/share/relay）统一返回友好提示页
// 或合法空数据，替代原来的 404。全部指向本 Worker，不接入任何第三方。
const COMMUNITY_PAGE = (title: string, desc: string): string => `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b1220"><title>${title} · DeepSeek Harness Pro</title>
<style>
:root{color-scheme:light dark;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",system-ui,sans-serif;background:#f4f6fb;color:#1d2430}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:28px 20px}
.card{max-width:520px;width:100%;background:#fff;border-radius:26px;padding:40px 30px;box-shadow:0 12px 48px rgba(16,24,40,.08);text-align:center}
.brand{display:inline-flex;align-items:center;gap:9px;color:#5b6a80;font-size:14px;font-weight:600;text-decoration:none;margin-bottom:26px}
.dot{width:22px;height:22px;border-radius:8px;background:linear-gradient(135deg,#2f7cf6,#5b4bff);display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:13px}
h1{font-size:25px;margin:0 0 14px;line-height:1.35;overflow-wrap:anywhere}
p{font-size:15px;line-height:1.8;color:#5b6a80;margin:0 0 26px}
a.btn{display:block;text-decoration:none;background:#2f6fe8;color:#fff;border-radius:14px;padding:15px;font-weight:600;font-size:15px;margin-top:12px}
a.btn.ghost{background:#eef2f9;color:#2f6fe8}
small{display:block;color:#98a3b3;font-size:12px;line-height:1.7;margin-top:26px}
@media(prefers-color-scheme:dark){:root{background:#0f1319;color:#eef1f5}.card{background:#1a2029;box-shadow:0 12px 48px rgba(0,0,0,.3)}p{color:#aab4c2}a.btn.ghost{background:#26303d;color:#8fb4ff}}
</style></head><body><div class="card">
<a class="brand" href="/"><span class="dot">🐳</span> DeepSeek Harness Pro</a>
<h1>${title}</h1><p>${desc}</p>
<a class="btn" href="/download/apk">下载手机版</a>
<a class="btn ghost" href="/">返回首页</a>
<small>DeepSeek Harness Pro · 荒废云工作室<br>所有服务均运行在本域名，未接入任何第三方。</small>
</div></body></html>`;

function communityPageResponse(title: string, desc: string): Response {
  return new Response(COMMUNITY_PAGE(title, desc), {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600' }
  });
}

function communityEmpty(kind: string): Response {
  const map: Record<string, unknown> = {
    workshopCatalog: { schema: 1, generatedAt: new Date(0).toISOString(), features: { uploads: false, companion: false }, entries: [], withdrawn: [] },
    companionsCatalog: { schema: 1, generatedAt: new Date(0).toISOString(), features: { uploads: false, companion: false }, entries: [], withdrawn: [] },
    pluginIndex: { format: 1, title: 'DeepSeek Harness Pro 插件市场', plugins: [] },
    pluginSidecar: { schema: 1, generatedAt: new Date(0).toISOString(), plugins: {} },
    dshfindIndex: { schema: 1, generatedAt: new Date(0).toISOString(), plugins: [] },
    workshopCapabilities: { schema: 1, kinds: [], licenses: [], limits: { archiveBytes: 20971520, expandedBytes: 134217728 }, maxMocVersion: 99, features: { uploads: false, companion: false }, account: { clientId: null } },
    forumSite: { categories: [], notification_types: {}, can_tag_topics: false },
    forumList: { topic_list: { topics: [], can_create_topic: false, more_topics_url: null }, users: [] },
    forumEmpty: {},
    relayInfo: { ok: true, relay: false, message: 'relay unavailable' }
  };
  return json(map[kind] ?? {}, 200, { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' });
}

async function communityRoute(path: string, method: string): Promise<Response | null> {
  if (path === '/market/submit')
    return communityPageResponse('插件提交暂未开放', '插件市场提交入口当前未开放。请关注后续更新，或前往首页下载最新版客户端。');
  if (path === '/about')
    return communityPageResponse('关于我们', 'DeepSeek Harness Pro 由荒废云工作室维护。所有联网服务均运行在自有域名，明文存储、后台可改、统计保留 30 天。');
  if (path === '/app')
    return communityPageResponse('远程控制台暂未开放', '远程控制台功能当前未开放。手机版内置本机运行环境，可直接在设备上使用完整功能。');
  if (path === '/share' || path === '/share/')
    return communityPageResponse('在线分享暂未开放', '在线分享功能当前未开放。你可以继续使用本地分享码分享配置与会话。');
  if (/^\/c\//.test(path))
    return communityPageResponse('分享链接暂未开放', '该分享链接对应的在线查看功能当前未开放。');

  if (path === '/market/index.json') return communityEmpty('pluginIndex');
  if (path === '/market/dshp.json') return communityEmpty('pluginSidecar');
  if (path === '/market/dsh-index.json') return communityEmpty('dshfindIndex');

  if (path === '/market/workshop.json') return communityEmpty('workshopCatalog');
  if (path === '/market/companions.json') return communityEmpty('companionsCatalog');
  if (path === '/api/workshop/v1/capabilities') return communityEmpty('workshopCapabilities');
  if (path.startsWith('/api/workshop/v1/')) return json({ error: 'unavailable' }, 503);
  if (path.startsWith('/market/workshop/')) {
    if (method === 'GET' || method === 'HEAD')
      return new Response(null, { status: 404, headers: { 'content-type': 'application/octet-stream' } });
    return json({ error: 'unavailable' }, 503);
  }

  if (path === '/forum' || path === '/forum/') return communityPageResponse('论坛暂未开放', '社区论坛当前未开放，敬请期待。');
  if (path.startsWith('/forum/')) {
    const sub = path.slice('/forum/'.length);
    if (sub === 'site.json') return communityEmpty('forumSite');
    if (sub === 'latest.json' || sub === 'top.json' || /^c\//.test(sub)) return communityEmpty('forumList');
    if (/^t\//.test(sub) || sub === 'search.json' || sub === 'notifications.json') return communityEmpty('forumEmpty');
    if (method === 'GET' || method === 'HEAD') return communityEmpty('forumSite');
    return json({ error: 'unavailable' }, 503);
  }

  if (path === '/api/v1/c' && method === 'POST') return json({ error: 'unavailable' }, 503);
  if (/^\/api\/v1\/c\//.test(path)) {
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return json({ error: 'not_found' }, 404);
  }

  if (path === '/ai' || path.startsWith('/relay/')) return communityEmpty('relayInfo');

  if (path === '/download' || path === '/download/') return communityPageResponse('下载手机版', '请下载最新版 DeepSeek Harness Pro 安装包。');
  if (path === '/beta' || path.startsWith('/beta/')) return communityPageResponse('公测说明', '当前为公开版本，请直接下载使用。');

  return null;
}


// ===================== 每日清理（Cron Trigger）=====================
// 只清「只增不改、留着也没人看」的日志/临时数据；账号、快照、卡密、兑换记录、
// gists、存储配额一律不动。保留天数可在 harness_pro_config 的 cleanup 键覆盖：
//   {"logDays": 7, "aiUsageDays": 30}
const CLEANUP_CONFIG_KEY = 'cleanup';
/** 上一次清理的结果，后台 GET /admin/api/cleanup 能翻到（cron 没有日志可查）。 */
const CLEANUP_LAST_KEY = 'cleanup_last';
const CLEANUP_DEFAULTS = { logDays: 7, aiUsageDays: 30 };
const CLEANUP_BATCH = 400;
const CLEANUP_MAX_ROUNDS = 50;

export interface CleanupReport {
  ok: boolean;
  at: string;
  logDays: number;
  aiUsageDays: number;
  deleted: Record<string, number>;
  errors?: string[];
  ms: number;
}

async function cleanupSettings(env: Env): Promise<typeof CLEANUP_DEFAULTS> {
  const cfg = { logDays: CLEANUP_DEFAULTS.logDays, aiUsageDays: CLEANUP_DEFAULTS.aiUsageDays };
  try {
    const raw = await readConfigValue(env, CLEANUP_CONFIG_KEY, null);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    for (const key of Object.keys(cfg) as Array<keyof typeof cfg>) {
      const n = Number(parsed?.[key]);
      if (Number.isFinite(n) && n >= 1 && n <= 365) cfg[key] = Math.floor(n);
    }
  } catch {
    // 配置坏了就用默认值，清理本身不能因此停摆。
  }
  return cfg;
}

/** 按主键分批删，一条 DELETE 命中太多行容易把 D1 拖到超时。 */
async function purgeRows(
  env: Env,
  pk: string,
  table: string,
  where: string,
  binds: unknown[],
): Promise<number> {
  const sql = `DELETE FROM ${table} WHERE ${pk} IN (SELECT ${pk} FROM ${table} WHERE ${where} LIMIT ${CLEANUP_BATCH})`;
  let total = 0;
  for (let round = 0; round < CLEANUP_MAX_ROUNDS; round += 1) {
    const res = await env.DB.prepare(sql).bind(...binds).run();
    const n = Number((res as { meta?: { changes?: number } } | null)?.meta?.changes ?? 0) || 0;
    total += n;
    if (n < CLEANUP_BATCH) break;
  }
  return total;
}

export async function runCleanup(
  env: Env,
  options?: { logDays?: number; aiUsageDays?: number },
): Promise<CleanupReport> {
  const started = Date.now();
  const now = Math.floor(started / 1000);
  const cfg = await cleanupSettings(env);
  const logDays = Math.min(Math.max(Math.floor(Number(options?.logDays) || cfg.logDays), 1), 365);
  const aiUsageDays = Math.min(Math.max(Math.floor(Number(options?.aiUsageDays) || cfg.aiUsageDays), 1), 365);
  const logCutoff = now - logDays * 86400;
  const aiCutoff = now - aiUsageDays * 86400;
  // 免费额度按东八区自然日分桶，比这更早的桶已经没用。
  const dailyCutoff = new Date(started + 8 * 3600 * 1000 - logDays * 86400000).toISOString().slice(0, 10);

  const report: CleanupReport = {
    ok: true,
    at: new Date(started).toISOString(),
    logDays,
    aiUsageDays,
    deleted: {},
    ms: 0,
  };
  const jobs: Array<[string, () => Promise<number>]> = [
    ['probe', () => purgeRows(env, 'id', 'harness_pro_probe', 'ts < ?', [logCutoff])],
    ['usage', () => purgeRows(env, 'id', 'harness_pro_usage', 'created_at < ?', [logCutoff])],
    ['aiUsage', () => purgeRows(env, 'id', 'harness_pro_ai_usage', 'created_at < ?', [aiCutoff])],
    ['dailyFree', () => purgeRows(env, 'rowid', 'harness_pro_daily_free', 'day < ?', [dailyCutoff])],
    ['sessions', () => purgeRows(env, 'token', 'harness_pro_sessions', 'expires_at <= ?', [now])],
    ['adminSessions', () => purgeRows(env, 'token', 'harness_pro_admin_sessions', 'expires_at <= ?', [now])],
  ];
  for (const [name, job] of jobs) {
    // 一张表出错（比如某个环境还没建）不该拖累其他表。
    try {
      report.deleted[name] = await job();
    } catch (err) {
      report.deleted[name] = -1;
      report.ok = false;
      report.errors ??= [];
      report.errors.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  report.ms = Date.now() - started;
  try {
    await env.DB.prepare('INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)')
      .bind(CLEANUP_LAST_KEY, JSON.stringify(report), now)
      .run();
  } catch {
    // 记不上不影响清理本身。
  }
  return report;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method;

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(env) });
    }

    let response: Response;
    const community = await communityRoute(path, method);
    if (community !== null) {
      response = community;
    } else if (path === '/admin' || path.startsWith('/admin/')) {
      response = await routeAdmin(env, request, path);
    } else if (path === '/' && method === 'GET') {
      const origin = new URL(request.url).origin;
      const nlist = await activeNotices(env).catch(() => []);
      let rinfo = { baseUrl: origin + '/v1', anthropicBaseUrl: origin, modelsUrl: origin + '/v1/models', models: [] as string[], promos: [] as unknown[] };
      try { rinfo = await relayInfo(env, origin) as typeof rinfo; } catch {}
      response = new Response(injectLanding(LANDING_HTML, nlist, rinfo), {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=300'
        }
      });
    } else if (path === '/relay' && method === 'GET') {
      const origin = new URL(request.url).origin;
      const info = await relayInfo(env, origin);
      const wantsHtml = String(request.headers.get('accept') || '').includes('text/html');
      if (wantsHtml) {
        const nlist = await activeNotices(env).catch(() => []);
        response = new Response(relayPageHtml(info, nlist), {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache, max-age=0' }
        });
      } else {
        response = json({
          ok: true,
          relay: true,
          baseUrl: info.baseUrl,
          anthropicBaseUrl: info.anthropicBaseUrl,
          modelsUrl: info.modelsUrl,
          protocols: info.protocols,
          models: info.models,
          freeNow: info.freeNow,
          promos: info.promos
        });
      }
    } else if (
      path === '/api/notices' || path === '/api/promo' || path === '/api/relay/info' ||
      path === '/api/keys' || path.startsWith('/api/keys/')
    ) {
      const extra = await handlePublic(env, request, path, method, { json, fail, requireUser, readJson });
      response = extra || fail('not_found', 'Not found.', 404);
    } else if (path === '/api' && method === 'GET') {
      response = json({
        service: SERVICE,
        version: SERVICE_VERSION,
        storage: 'plaintext',
        endpoints: [
          '/health',
          '/api/v1/auth/register',
          '/api/v1/auth/login',
          '/api/v1/me',
          '/api/v1/sync',
          '/admin',
          '/download/apk',
        ],
      });
    } else if (path === '/health' && method === 'GET') {
      response = json({ ok: true, service: SERVICE, version: SERVICE_VERSION, time: Date.now() });
    } else if ((path === '/download/apk' || path === '/apk') && (method === 'GET' || method === 'HEAD')) {
      response = await serveApk(env, request);
    } else if (path === '/api/redeem' && method === 'GET') {
      response = await redeemInfo(env, request);
    } else if (path === '/api/redeem' && method === 'POST') {
      response = await redeemApply(env, request);
    } else if (path === '/api/v1/auth/register' && method === 'POST') {
      response = await register(env, request);
    } else if (path === '/api/v1/auth/login' && method === 'POST') {
      response = await login(env, request);
    } else if (path === '/api/v1/me' && method === 'GET') {
      response = await me(env, request);
    } else if (path === '/api/v1/sync' && method === 'GET') {
      response = await pullSnapshot(env, request);
    } else if (path === '/api/v1/sync' && method === 'PUT') {
      response = await pushSnapshot(env, request);
    } else if (path === '/api/v1/sync' && method === 'DELETE') {
      response = await deleteSnapshot(env, request);
    } else {
      response = fail('not_found', 'Not found.', 404);
    }

    if (!path.startsWith('/admin')) {
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors(env))) headers.set(key, value);
      response = new Response(response.body, { status: response.status, headers });
    }
    return response;
  },

  /** Cron Trigger（wrangler 的 triggers.crons，每天 20:00 UTC / 北京 04:00）。 */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const task = runCleanup(env)
      .then((report) => {
        console.log(`cleanup.done ${JSON.stringify(report)}`);
        return report;
      })
      .catch((err: unknown) => {
        console.error(`cleanup.failed ${err instanceof Error ? err.message : String(err)}`);
      });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(task);
      return;
    }
    await task;
  },
};
