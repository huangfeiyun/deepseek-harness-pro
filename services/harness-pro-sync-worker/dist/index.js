import { chargeCredits, refundCredits, resolveModelBilling, handleAdminPricing, addScopedCredits, scopedBalances } from "./pricing.js";
import { activeNotices, activePromos, applyPromo, handleAdmin, handlePublic, injectAdmin, injectLanding, relayInfo, relayPageHtml, userFromApiKey, accountPageHtml } from "./extras.js";
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// index.js
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var LANDING_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#0b1220">
<meta name="description" content="DeepSeek Harness Pro \u2014\u2014 \u628A DeepSeek Harness Pro \u88C5\u8FDB\u53E3\u888B\u3002Android \u624B\u673A\u7248\uFF0C\u5185\u7F6E Linux \u4E0E Node.js \u8FD0\u884C\u73AF\u5883\uFF0C\u652F\u6301\u672C\u673A\u8FD0\u884C\u3001\u8FDC\u7A0B\u8FDE\u63A5\u3001\u63D2\u4EF6\u3001\u684C\u5BA0\u3001\u624B\u673A\u64CD\u63A7\u3002">
<title>DeepSeek Harness Pro \xB7 \u628A DeepSeek Harness Pro \u88C5\u8FDB\u53E3\u888B</title>
<link rel="icon" href="data:image/webp;base64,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" type="image/webp">
<style>
:root{
  --bg:#070b16; --bg2:#0b1220; --card:rgba(255,255,255,.045);
  --card-hi:rgba(255,255,255,.075); --line:rgba(255,255,255,.10);
  --txt:#e8edf7; --muted:#9aa7c2; --sub:#6f7d99;
  --brand:#4da3ff; --brand2:#7c6bff; --cyan:#39d6d0; --pink:#ff7ac6;
  --ok:#37d399; --radius:18px; --max:1140px;
}
*{margin:0;padding:0;box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  background:var(--bg);color:var(--txt);line-height:1.7;overflow-x:hidden;
  -webkit-font-smoothing:antialiased;
}
body::before{
  content:"";position:fixed;inset:0;z-index:-2;
  background:
    radial-gradient(900px 600px at 12% -5%,rgba(77,163,255,.18),transparent 60%),
    radial-gradient(760px 560px at 92% 8%,rgba(124,107,255,.16),transparent 60%),
    radial-gradient(700px 700px at 50% 110%,rgba(57,214,208,.10),transparent 60%),
    linear-gradient(180deg,#070b16,#0a1120 55%,#070b16);
}
a{color:inherit;text-decoration:none}
img{max-width:100%;display:block}
.wrap{width:min(100% - 40px,var(--max));margin:0 auto}
.btn{
  display:inline-flex;align-items:center;justify-content:center;gap:9px;
  padding:14px 26px;border-radius:14px;font-weight:700;font-size:15px;
  border:1px solid transparent;cursor:pointer;transition:.22s ease;white-space:nowrap;
}
.btn-primary{
  background:linear-gradient(135deg,var(--brand),var(--brand2));color:#fff;
  box-shadow:0 10px 30px rgba(77,163,255,.32);
}
.btn-primary:hover{transform:translateY(-2px);box-shadow:0 16px 38px rgba(77,163,255,.45)}
.btn-ghost{background:var(--card);border-color:var(--line);color:var(--txt)}
.btn-ghost:hover{background:var(--card-hi);transform:translateY(-2px)}
.btn-sm{padding:10px 18px;font-size:14px;border-radius:11px}

/* NAV */
nav{
  position:sticky;top:0;z-index:50;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);
  background:rgba(7,11,22,.72);border-bottom:1px solid var(--line);
}
.nav-in{display:flex;align-items:center;justify-content:space-between;height:66px}
.brand{display:flex;align-items:center;gap:11px;font-weight:800;font-size:17px;letter-spacing:.2px}
.brand img{width:36px;height:36px;border-radius:10px;box-shadow:0 4px 14px rgba(77,163,255,.35)}
.brand span b{background:linear-gradient(90deg,var(--brand),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent}
.nav-links{display:flex;gap:30px;align-items:center}
.nav-links a{color:var(--muted);font-size:14px;font-weight:600;transition:.2s}
.nav-links a:hover{color:var(--txt)}
.nav-cta{display:flex;gap:10px;align-items:center}

/* HERO */
.hero{padding:70px 0 46px}
.hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:54px;align-items:center}
.hero-grid>*{min-width:0}
.pill{
  display:inline-flex;align-items:center;gap:8px;padding:7px 15px;border-radius:999px;
  background:rgba(77,163,255,.10);border:1px solid rgba(77,163,255,.28);
  color:#a9d4ff;font-size:13px;font-weight:700;margin-bottom:22px;
}
.pill .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 4px rgba(55,211,153,.14)}
h1{font-size:clamp(34px,5vw,56px);line-height:1.14;font-weight:850;letter-spacing:-1px}
h1 .g{background:linear-gradient(100deg,var(--brand),var(--cyan) 55%,var(--brand2));-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{color:var(--muted);font-size:clamp(16px,2vw,19px);margin:22px 0 12px;max-width:560px}
.lead b{color:var(--txt)}
.hero-sub{color:var(--sub);font-size:14px;max-width:560px}
.hero-actions{display:flex;gap:14px;flex-wrap:wrap;margin-top:30px}
.ver-line{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:20px;color:var(--sub);font-size:13px}
.ver-line code{background:var(--card);border:1px solid var(--line);padding:5px 10px;border-radius:8px;color:#bcd0ef;font-size:12px}

.hero-visual{position:relative;display:flex;justify-content:center;align-items:center;max-width:100%}
.hero-visual::before{
  content:"";position:absolute;width:360px;height:360px;border-radius:50%;
  background:radial-gradient(circle,rgba(77,163,255,.28),transparent 68%);filter:blur(10px);
}
.icon-big{
  position:relative;width:min(78vw,340px);height:min(78vw,340px);border-radius:76px;
  padding:8px;background:linear-gradient(145deg,rgba(255,255,255,.16),rgba(255,255,255,.02));
  border:1px solid var(--line);box-shadow:0 30px 80px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.2);
  transform:rotate(-3deg);transition:.4s;
}
.icon-big:hover{transform:rotate(0deg) translateY(-6px)}
.icon-big img{width:100%;height:100%;border-radius:68px;object-fit:cover}
.float-chip{
  position:absolute;background:rgba(13,20,36,.9);border:1px solid var(--line);
  padding:10px 14px;border-radius:13px;font-size:12px;font-weight:700;
  box-shadow:0 12px 30px rgba(0,0,0,.4);backdrop-filter:blur(10px);
}
.float-chip b{color:var(--cyan)}
.fc1{top:8%;left:-2%}.fc2{bottom:12%;right:-4%}

/* STATS */
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:34px 0 10px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px 18px;text-align:center}
.stat .n{font-size:24px;font-weight:850;background:linear-gradient(90deg,var(--brand),var(--cyan));-webkit-background-clip:text;background-clip:text;color:transparent}
.stat .l{color:var(--muted);font-size:12.5px;margin-top:4px}

/* SECTION */
section{padding:64px 0}
.sec-head{text-align:center;margin-bottom:42px}
.eyebrow{color:var(--brand);font-size:13px;font-weight:800;letter-spacing:2px;text-transform:uppercase}
.sec-head h2{font-size:clamp(27px,4vw,40px);font-weight:850;margin:10px 0 12px;letter-spacing:-.5px}
.sec-head p{color:var(--muted);max-width:640px;margin:0 auto;font-size:15px}

/* FEATURES */
.feat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.feat{
  background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
  padding:26px 24px;transition:.25s;position:relative;overflow:hidden;
}
.feat::after{content:"";position:absolute;inset:0;background:radial-gradient(400px 200px at 100% 0,rgba(77,163,255,.10),transparent 60%);opacity:0;transition:.25s}
.feat:hover{transform:translateY(-4px);border-color:rgba(77,163,255,.35);background:var(--card-hi)}
.feat:hover::after{opacity:1}
.feat .ic{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;font-size:23px;margin-bottom:16px;
  background:linear-gradient(145deg,rgba(77,163,255,.20),rgba(124,107,255,.14));border:1px solid rgba(255,255,255,.10)}
.feat h3{font-size:18px;font-weight:800;margin-bottom:8px;position:relative}
.feat p{color:var(--muted);font-size:14px;position:relative}

/* GALLERY */
.gal-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:20px}
.gal-card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;transition:.25s}
.gal-card:hover{transform:translateY(-4px);border-color:rgba(77,163,255,.35)}
.gal-card img{width:100%;background:#0e1626}
.gal-card .cap{padding:14px 18px;font-size:14px;font-weight:700;color:var(--txt)}
.gal-card .cap span{color:var(--muted);font-weight:400;font-size:13px;margin-left:8px}

/* DOWNLOAD */
.dl-card{
  background:linear-gradient(150deg,rgba(77,163,255,.12),rgba(124,107,255,.08));
  border:1px solid rgba(77,163,255,.28);border-radius:26px;padding:48px;
  display:grid;grid-template-columns:1fr auto;gap:40px;align-items:center;
}
.dl-card h2{font-size:clamp(26px,4vw,38px);font-weight:850;letter-spacing:-.5px}
.dl-card p{color:var(--muted);margin-top:10px;font-size:15px}
.dl-meta{display:flex;gap:22px;flex-wrap:wrap;margin-top:22px}
.dl-meta div{font-size:13px;color:var(--sub)}
.dl-meta b{display:block;color:var(--txt);font-size:16px;font-weight:800}
.sha{color:var(--sub);font-size:11.5px;word-break:break-all;margin-top:20px;max-width:560px}
.sha code{color:#9fc4ff}
.dl-side{display:flex;flex-direction:column;gap:12px;align-items:stretch}
.dl-side .btn{padding:18px 34px;font-size:17px}

/* STEPS */
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;counter-reset:s}
.step{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:26px 24px;position:relative}
.step::before{
  counter-increment:s;content:"0"counter(s);position:absolute;top:20px;right:22px;
  font-size:34px;font-weight:850;color:rgba(255,255,255,.06)
}
.step .ic{font-size:26px;margin-bottom:12px}
.step h3{font-size:17px;font-weight:800;margin-bottom:7px}
.step p{color:var(--muted);font-size:13.5px}

/* FAQ */
.faq{max-width:820px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
details{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:0 20px}
summary{cursor:pointer;padding:18px 0;font-weight:700;font-size:15.5px;list-style:none;display:flex;justify-content:space-between;gap:12px}
summary::-webkit-details-marker{display:none}
summary::after{content:"+";color:var(--brand);font-size:22px;font-weight:400;line-height:1}
details[open] summary::after{content:"\\2212"}
details p{color:var(--muted);font-size:14px;padding:0 0 18px}

/* FOOTER */
footer{border-top:1px solid var(--line);padding:44px 0 60px;margin-top:40px}
.foot{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap;align-items:flex-start}
.foot .brand{margin-bottom:12px}
.foot p,.foot a{color:var(--sub);font-size:13px}
.foot a:hover{color:var(--brand)}
.disc{color:var(--sub);font-size:12px;line-height:1.8;max-width:680px;margin-top:22px;border-left:2px solid var(--line);padding-left:16px}

@media(max-width:900px){
  .hero-grid{grid-template-columns:1fr;gap:36px;text-align:center}
  .lead,.hero-sub{margin-left:auto;margin-right:auto}
  .hero-actions,.ver-line{justify-content:center}
  .hero-visual{order:-1}
  .feat-grid,.steps{grid-template-columns:repeat(2,1fr)}
  .dl-card{grid-template-columns:1fr;padding:34px 26px}
  .dl-side{align-items:center}
}
@media(max-width:620px){
  .wrap{width:min(100% - 28px,var(--max))}
  .nav-links{display:none}
  .stats{grid-template-columns:repeat(2,1fr)}
  .feat-grid,.steps,.gal-grid{grid-template-columns:1fr}
  .icon-big{border-radius:52px}.icon-big img{border-radius:46px}
  .float-chip{font-size:10px;padding:7px 9px}
  .fc1{top:4%;left:0}
  .fc2{bottom:6%;right:0}
  h1{font-size:32px;overflow-wrap:break-word;word-break:break-word}
  section{padding:48px 0}
  .brand span{font-size:15px}
}
</style>
</head>
<body><script>/* 清理第三方注入的悬浮广告层 */(function(){function purge(){if(!document.body)return;var n=document.body.children;for(var i=n.length-1;i>=0;i--){var el=n[i];if(el.id)continue;var t=el.tagName;if(t==="SCRIPT"||t==="LINK"||t==="STYLE"||t==="NOSCRIPT")continue;var cs;try{cs=getComputedStyle(el)}catch(e){continue}if(cs.position==="fixed"&&parseInt(cs.zIndex,10)>=9000)el.remove();}}purge();document.addEventListener("DOMContentLoaded",function(){purge();try{new MutationObserver(purge).observe(document.body,{childList:true})}catch(e){}setInterval(purge,3000)});})();</script>

<nav>
  <div class="wrap nav-in">
    <a href="#top" class="brand"><img src="data:image/webp;base64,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" alt="logo"><span>DeepSeek <b>Harness Pro</b></span></a>
    <div class="nav-links">
      <a href="#features">\u529F\u80FD</a><a href="#gallery">\u9884\u89C8</a><a href="#download">\u4E0B\u8F7D</a><a href="#guide">\u6559\u7A0B</a><a href="#faq">\u5E38\u89C1\u95EE\u9898</a>
    </div>
    <div class="nav-cta"><a href="#download" class="btn btn-primary btn-sm">\u4E0B\u8F7D APK</a></div>
  </div>
</nav>

<header class="hero" id="top">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <span class="pill"><span class="dot"></span>Android \u7248\u5DF2\u53D1\u5E03 \xB7 v1.2.14 \u5E73\u53F0 AI \u771F\u5B9E\u65F6\u53D6\u6A21\u578B\u7248</span>
      <h1>\u628A DeepSeek Harness Pro<br><span class="g">\u88C5\u8FDB\u53E3\u888B</span></h1>
      <p class="lead">DeepSeek Harness Pro \u7684\u624B\u673A\u5E94\u7528\u3002<b>\u5185\u7F6E Linux \u73AF\u5883\u4E0E Node.js \u8FD0\u884C\u65F6</b>\uFF0C\u514D Root\u3001\u514D Termux\uFF0C\u672C\u673A\u5C31\u80FD\u8DD1\uFF1B\u4E5F\u80FD\u4E00\u952E\u5207\u6362\u5230\u7535\u8111\u7EE7\u7EED\u5E72\u6D3B\u3002</p>
      <p class="hero-sub">\u804A\u5929\u3001\u6A21\u578B\u3001\u63D2\u4EF6\u3001\u684C\u5BA0\u3001\u624B\u673A\u64CD\u63A7\u3001\u8FDC\u7A0B\u8FDE\u63A5\u2014\u2014Deepy \u548C\u9CB8\u5A18\u966A\u4F60\u4E00\u8D77\u628A\u6D3B\u5E72\u5B8C\u3002</p>
      <div class="hero-actions">
        <a href="#download" class="btn btn-primary">\u4E0B\u8F7D APK <span>\u2193</span></a>
        <a href="#guide" class="btn btn-ghost">\u67E5\u770B\u4F7F\u7528\u6559\u7A0B</a>
      </div>
      <div class="ver-line">
        <span>\u5F53\u524D\u7248\u672C <b id="heroVer" style="color:#e8edf7">1.1.0</b></span>
        <code>arm64 \xB7 Android 8.0+</code>
        <span>\u5185\u7F6E Node <b style="color:#e8edf7">24.22.1</b></span>
      </div>
    </div>
    <div class="hero-visual">
      <div class="icon-big"><img src="data:image/webp;base64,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" alt="DeepSeek Harness Pro \u56FE\u6807"></div>
      <div class="float-chip fc1">\u5185\u7F6E\u8FD0\u884C\u73AF\u5883 <b>Node 24</b></div>
      <div class="float-chip fc2">\u684C\u5BA0 <b>Deepy & \u9CB8\u5A18</b></div>
    </div>
  </div>
  <div class="wrap">
    <div class="stats">
      <div class="stat"><div class="n">\u672C\u673A\u8FD0\u884C</div><div class="l">\u514D Root \xB7 \u514D Termux</div></div>
      <div class="stat"><div class="n">\u8FDC\u7A0B\u8FDE\u63A5</div><div class="l">SSH / \u8FDC\u7A0B\u7EC8\u7AEF</div></div>
      <div class="stat"><div class="n">\u5168\u90E8\u670D\u52A1</div><div class="l">\u81EA\u6709\u57DF\u540D \xB7 \u660E\u6587\u5B58\u50A8</div></div>
      <div class="stat"><div class="n">30 \u5929</div><div class="l">\u4F7F\u7528\u7EDF\u8BA1\u7559\u5B58</div></div>
    </div>
  </div>
</header>

<section id="features">
  <div class="wrap">
    <div class="sec-head">
      <div class="eyebrow">Features</div>
      <h2>\u4E00\u4E2A App\uFF0C\u88C5\u4E0B\u6574\u5957\u5DE5\u4F5C\u6D41</h2>
      <p>\u4ECE\u672C\u673A\u5F15\u64CE\u5230\u8FDC\u7A0B\u4E3B\u673A\uFF0C\u4ECE\u5BF9\u8BDD\u5230\u81EA\u52A8\u5316\uFF0C\u529F\u80FD\u968F\u4E3B\u673A\u548C\u8FDE\u63A5\u65B9\u5F0F\u4E0D\u540C\u800C\u6709\u6240\u533A\u522B\u3002\u4EE5\u4E0B\u4E3A\u672C\u673A\u5F15\u64CE\u5B8C\u6574\u80FD\u529B\u3002</p>
    </div>
    <div class="feat-grid">
      <div class="feat"><div class="ic">\u{1F5A5}\uFE0F</div><h3>\u672C\u673A\u8FD0\u884C\u73AF\u5883</h3><p>\u5728 App \u5185\u5B89\u88C5 Ubuntu\u3001Node.js 24.22.1 \u4E0E\u8FD0\u884C\u73AF\u5883\uFF0C\u65E0\u9700 Root\uFF0C\u4E5F\u4E0D\u5FC5\u53E6\u88C5 Termux\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F517}</div><h3>\u8FDC\u7A0B\u8FDE\u63A5</h3><p>\u901A\u8FC7 SSH \u6216\u8FDC\u7A0B\u7EC8\u7AEF\u8FDE\u63A5\u7535\u8111\u3001\u670D\u52A1\u5668\uFF0C\u624B\u673A\u4E0E\u7535\u8111\u4E00\u952E\u5207\u6362\u63A5\u7740\u7528\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F4AC}</div><h3>\u804A\u5929\u4E0E\u5DE5\u5177</h3><p>\u5207\u6362\u6A21\u578B\uFF0C\u53D1\u9001\u56FE\u7247\u3001\u8BED\u97F3\u8F93\u5165\uFF0C\u5904\u7406\u5DE5\u5177\u5BA1\u6279\u4E0E\u63D0\u95EE\uFF1B\u751F\u6210\u4E2D\u9014\u8FD8\u80FD\u63D2\u8BDD\u3001\u7ACB\u5373\u53D1\u9001\u6392\u961F\u6D88\u606F\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F310}</div><h3>\u539F\u751F + \u7F51\u9875\u53CC\u754C\u9762</h3><p>\u539F\u751F\u754C\u9762\u4E0E\u7F51\u9875\u7248\u4E00\u952E\u5207\u6362\uFF0C\u505C\u5728\u540C\u4E00\u6BB5\u5BF9\u8BDD\uFF0C\u4E0B\u6B21\u6253\u5F00\u8FD8\u662F\u4F60\u4E0A\u6B21\u7528\u7684\u90A3\u4E2A\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F9E9}</div><h3>\u63D2\u4EF6\u751F\u6001</h3><p>\u539F\u751F\u5DE5\u5177\u5361\u3001\u8868\u5355\u4E0E\u9762\u677F\uFF0C\u914D\u5957 SDK\u3001\u6559\u7A0B\u4E0E\u793A\u4F8B\uFF1B\u53EF\u5B89\u88C5\u3001\u5F00\u5173\u3001\u66F4\u65B0\u4E0E\u5378\u8F7D\u63D2\u4EF6\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F4F1}</div><h3>\u624B\u673A\u64CD\u63A7</h3><p>\u5F00\u542F\u6743\u9650\u540E\u8BA9\u5F15\u64CE\u8BFB\u53D6\u5C4F\u5E55\u3001\u70B9\u6309\u4E0E\u8F93\u5165\uFF0C\u4E09\u6863\u786E\u8BA4\u65B9\u5F0F\u968F\u4F60\u9009\uFF0C\u654F\u611F\u64CD\u4F5C\u9ED8\u8BA4\u4EA4\u8FD8\u7ED9\u4F60\uFF0C\u968F\u65F6\u53EF\u505C\u6B62\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F40B}</div><h3>\u684C\u5BA0\u966A\u4F34</h3><p>Deepy \u4E0E\u9CB8\u5A18\u6572\u4EE3\u7801\u3001\u5B8C\u6210\u540E\u7A7A\u7FFB\u3001\u7B49\u4F60\u786E\u8BA4\u4F1A\u4E3E\u624B\uFF1B\u6253\u5F00\u300CApp \u5916\u663E\u793A\u300D\u8FD8\u4F1A\u8DDF\u4F60\u5230\u684C\u9762\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F500}</div><h3>\u5206\u4EAB\u4E0E\u56DE\u653E</h3><p>\u56DE\u590D\u4E00\u952E\u505A\u6210\u5206\u4EAB\u5361\uFF0C\u6574\u6BB5\u5BF9\u8BDD\u751F\u6210\u7AEF\u5230\u7AEF\u52A0\u5BC6\u94FE\u63A5\uFF0C\u5BF9\u65B9\u5728\u6D4F\u89C8\u5668\u91CC\u5373\u53EF\u56DE\u653E\u6216\u63A5\u7740\u804A\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F916}</div><h3>\u5B50\u4EE3\u7406\u4E0E\u667A\u80FD\u4F53\u56E2\u961F</h3><p>\u5B50\u4EE3\u7406\u8C31\u7CFB\u3001\u56E2\u961F\u4E09\u680F\u534F\u4F5C\u4E0E\u8BBE\u7F6E\uFF0C\u590D\u6742\u4EFB\u52A1\u5206\u5DE5\u5904\u7406\u3002</p></div>
      <div class="feat"><div class="ic">\u2328\uFE0F</div><h3>\u7EC8\u7AEF\u4E0E\u5DE5\u4F5C\u533A</h3><p>\u5BF9\u8BDD\u5185\u591A\u9875\u7B7E\u7EC8\u7AEF\uFF0C\u5DE5\u4F5C\u533A\u76EE\u5F55\u6DFB\u52A0\u3001\u91CD\u547D\u540D\u3001\u7F6E\u9876\u4E0E\u5206\u7EC4\u7BA1\u7406\u3002</p></div>
      <div class="feat"><div class="ic">\u23F0</div><h3>\u81EA\u52A8\u5316\u4EFB\u52A1</h3><p>\u5B9A\u65F6\u4E0E\u5468\u671F\u4EFB\u52A1\uFF0C\u65B0\u5EFA\u7F16\u8F91\u3001\u8FD0\u884C\u5386\u53F2\u4E00\u5E94\u4FF1\u5168\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F3AD}</div><h3>DS Bot \u4E0E\u9152\u9986</h3><p>\u624B\u673A\u7AEF DS Bot \u5DE5\u4F5C\u76EE\u5F55\uFF1B\u9152\u9986\u652F\u6301\u89D2\u8272\u5361\u5BFC\u5165\u3001\u4E66\u67B6\u5BF9\u8BDD\u3001\u821E\u53F0\u4E0E\u7FA4\u804A\u3001\u6392\u7248\u4E0E\u5907\u4EFD\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F3A8}</div><h3>\u4E3B\u9898\u4E0E\u5916\u89C2</h3><p>\u516D\u5957\u4E3B\u9898\u8272\uFF0C\u53EF\u8DDF\u968F\u58C1\u7EB8\u6216\u81EA\u9009\u989C\u8272\uFF1B\u591A\u6B3E\u684C\u9762\u56FE\u6807\u3001\u4E09\u79CD\u529F\u80FD\u56FE\u6807\u98CE\u683C\uFF0C\u660E\u6697\u968F\u5FC3\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F30D}</div><h3>\u4E2D\u82F1\u53CC\u8BED</h3><p>\u5168\u90E8\u754C\u9762\u652F\u6301\u7B80\u4F53\u4E2D\u6587\u4E0E English\uFF0C\u8BBE\u7F6E\u91CC\u5207\u6362\uFF0C\u9ED8\u8BA4\u8DDF\u968F\u7CFB\u7EDF\u3002</p></div>
      <div class="feat"><div class="ic">\u2601\uFE0F</div><h3>\u8D26\u53F7\u4E0E\u540C\u6B65</h3><p>\u53EF\u9009\u6CE8\u518C\u8D26\u53F7\uFF0C\u628A\u6A21\u578B\u914D\u7F6E\u4E0E API \u5BC6\u94A5\u5907\u4EFD\u5230\u81EA\u6709\u670D\u52A1\uFF0C\u5237\u673A\u6362\u673A\u540E\u6062\u590D\uFF1B\u5BF9\u8BDD\u5185\u5BB9\u4E0D\u4E0A\u4F20\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F4CA}</div><h3>\u4F7F\u7528\u7EDF\u8BA1</h3><p>\u533F\u540D\u4F7F\u7528\u7EDF\u8BA1\u9ED8\u8BA4\u5F00\u542F\u3001\u53EF\u968F\u65F6\u5173\u95ED\uFF1B\u670D\u52A1\u7AEF\u7559\u5B58\u6700\u8FD1 30 \u5929\u6570\u636E\uFF0C\u540E\u53F0\u53EF\u67E5\u3002</p></div>
      <div class="feat"><div class="ic">\u2B06\uFE0F</div><h3>\u81EA\u52A8\u66F4\u65B0</h3><p>\u5185\u7F6E\u66F4\u65B0\u68C0\u67E5\uFF0C\u4ECE\u81EA\u6709\u57DF\u540D\u62C9\u53D6\u66F4\u65B0\u6E05\u5355\uFF0C\u65B0\u7248\u672C\u4E00\u952E\u76F4\u8FBE\u4E0B\u8F7D\u3002</p></div>
      <div class="feat"><div class="ic">\u{1F510}</div><h3>\u9690\u79C1\u53EF\u63A7</h3><p>\u660E\u6587\u914D\u7F6E\u540E\u53F0\u53EF\u6539\u3001\u5730\u5740\u6307\u5411\u81EA\u6709\u57DF\u540D\uFF1B\u6570\u636E\u5B58\u50A8\u65B9\u5F0F\u900F\u660E\uFF0C\u9690\u79C1\u8BBE\u7F6E\u7531\u4F60\u638C\u63E1\u3002</p></div>
    </div>
  </div>
</section>

<section id="gallery">
  <div class="wrap">
    <div class="sec-head">
      <div class="eyebrow">Screenshots</div>
      <h2>\u754C\u9762\u4E00\u89C8</h2>
      <p>\u6A2A\u5C4F\u624B\u673A\u548C\u5E73\u677F\u81EA\u52A8\u91CD\u65B0\u6392\u7248\uFF1A\u4FA7\u680F\u5E38\u9A7B\u3001\u5185\u5BB9\u5C45\u4E2D\uFF0C\u5F39\u51FA\u952E\u76D8\u4E5F\u4E0D\u6324\u3002</p>
    </div>
    <div class="gal-grid">
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u4E3B\u754C\u9762"><div class="cap">\u4E3B\u754C\u9762 <span>\u672C\u673A\u5BF9\u8BDD\u4E0E\u8FDC\u7A0B\u5207\u6362</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u8FDC\u7A0B\u8FDE\u63A5"><div class="cap">\u8FDC\u7A0B\u8FDE\u63A5 <span>\u672C\u673A\u4E0E\u7535\u8111\u4E3B\u673A</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u624B\u673A\u64CD\u63A7"><div class="cap">\u624B\u673A\u64CD\u63A7 <span>\u770B\u5C4F\u5E55\u3001\u5E2E\u70B9\u6309</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u63D2\u8BDD\u4E0E\u6392\u961F"><div class="cap">\u63D2\u8BDD\u4E0E\u6392\u961F <span>\u8FC7\u7A0B\u81EA\u52A8\u6298\u53E0</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u5206\u4EAB\u4E0E\u56DE\u653E"><div class="cap">\u5206\u4EAB\u4E0E\u56DE\u653E <span>\u4E00\u952E\u751F\u6210\u94FE\u63A5</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u4E3B\u9898\u914D\u8272"><div class="cap">\u4E3B\u9898\u914D\u8272 <span>\u516D\u5957\u4E3B\u9898\u8272</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,UklGRrQZAABXRUJQVlA4IKgZAABQkACdASoIAkUBPrFUo06nJCspolK6mWAWCWlu7xDNtmNg3dBBnK7Qv8v4k+UT5mog90eHner8ptQj275sz2HlvQF+Xf4Hvr/pH1N+yXQ3/wfA3/Ff672Af6h/gfVh/0/I3qIdJoaf/pQq0+YNuqrjqYbdVXT3wC2mA5yYdB74X87toQf3s1xeIFnO3lGynu+hS7zipRbV4DRM+d+bSEc9Xed/y7zI9L/VQiU5Npodim/wz8O+fIqltZq8jBWTyT1/zr5nHn8Y9eSxIF1A/t4B+7Rsuupc2t77w40V8nZUjKIRGAOYSfGnhVKHyKewTH+CL2wfG7MLCkQ24Nd39oFn4R34NfNfLcQKLCovRYv1EbOceBDo5h6ftrBSm14TFpMragtQM2pE19JWrvceLXg5F8vh+rKZPyeppv/Tj+md2ygD/As+nq/wE73CG7T9R8iFtMvzi9vqHXdu3psOxJBDYHtDP3MKPBk8b30ROgQvbgE85bKzrCKI5etcOvEpz5lPT2Cngs0S3CbpBCiGv1If40yxz1svha+fTiutu9h7UByQecNsBedp8xZ6fLPJXtzu5ogClBX7WYMGH9nUpPQ8aZkDRo2GkE1E+0yPsJcWlCjoR2VzZ9eWFXEETAklTHmWoJF9kswCPLDqacC5C/uHwlsCQ+5A7KLs4FFvcK3TP13GMo89KG22s3w1M5mIOq4OE0QnoZFv+GhAe2yyHIg+wh6Q+R80yXg3E+iI3asXzGqD7n+FNCpFO4GTf7Nh99pEK7Z58Cz6q6IiuY4e68mucj0v/QvjoPUBG5TBEM2Pt9ow2lKEbZpcvafIzGvcXsafxwC4d1fgu3q2U4IM/Bh0rEQyfn9cSp8MPR8mgrNTdHpP1BYM5+8ydT3AI/L7FNTzDh5QKfLO+N4rs8KkYY5CVAJNejfc/CJfVaoghPQbRmTGeWLN3mlLkH/RkQOlQHc74XoaMRiMZ8u50EZMAW08vBsly7RyZ2gEBlPmiB44n6aFLn/BW2F5q6p41hb7iCUyzPsQZkWifBMD7dOHw/MjOGwIX6BlvkY26wmplj/tk8wy0eaJyAfhT4pfQczLH9OR640a44vapaduwEJ42+u3jmzzH34RbTEkJ9X+FaXSSlhGc7FSWIg2ProeKRON3qGDhObpYvRExMCbHcyZ+j1kgi95PtZym7BSjCpeT4e9dyIj0lR5vONcftE/aIRcUHInTHj783oGUlyquF91qfd8weGKEou2REGQG/BNP9//mFjBPfGoCMGQ97GwhuqXIuyT5ZiVLcusBQ96QuLtF45tf2/BN0kbYo6TUqQn4U6LGWDzjqj/zeXFRoo47vuM4cb8wpZYc0vYuhAbxyOPtEfdKlV+yriodYIUuN//o2buk0MNSZpRz6yqo3e219RBwJKcKNCQLLZA+tvjBOvR8jTYdUJ0V3DIb+6wip90B5wPp00RMKNLUaDnMG6U+LPTgGeUcx/b0eAaEqVt1ZBXHqSjboxuhTZ4IxN6BJ7wGiYeBZ1pKyI63tqN/BTyS6/H/ZyuOcDDJP0tPwcZoAD+9v+32i63VKL2mXtXk1lzxydVpTYx4D2OhcycknKUATOTVNXBbLC6zeC0EZ40XJ/VLTCbe6kJzhTbFHmChWf9Y/c8EbkNEgv7pRD1JUZgtjaEtjYj/m0/X84umVOiINozj0QKjIFZ0dgWIrnKDUkCBCrvZ4j+cm29n8bQ3CBLtMUiVFZNJPsiSjw2zJTs4RjMlfGrT/tFRJY8qRA6QVUekG9V4ESCC7guz3RumXwJ2UYYBpRY4cSC9OhWVkyudaQoaDoBM9nBTJ2KWo2ognJMEGHWP9iEZs58Y8riBGVqo2QkGDJgAIntIUYlo9WDbnbzod7P8l36qzidD+IUrZSN4xeHuuaEB0KgtAKyVSrFr0F46pJnqDrWi6/3isL40FbY/X4T423KJ/R5ePf33RL+r+kfU3iOJnI7F8jKZGYzvSLD7VC3KweQ+oaxjw4iOTHrg48nidgWX65Amv6w8/5G1U7DEQ4bhARdl9PMDGKGUe8LHgPZr9LGlKofUDvxSQWQdMK9uEVXWtSIFU8DqDBccJLdFfaa2JYs7cbw7iPzXQhXddlJo3UbDp+zRM+x2VxptJdlnROPVXXWPiS0Y+pspMz82mFLP8yqr8ChoYD64V2ERlHEFAC/S8l3CcL2JSIKjAjr/4W6x9dojYxqWfOLmGIkpSrPQvLq6isUc/9cErg1hjbbeozADhDI9POfLkBK8NFaiNEPTI7Zm7puM+PeB04B/W1KM9FqUrE/3VSRKgqY6ohTdEXPnLaWHrIuXwHpbNuZl7wvfDeVzPaKt2VnBAsgz2EQWSAUTXyVNNurXXlwYXhKIR8K6fip9+c9fEbt9IuUZT9Uev+rqtKmhX8pWTC0F4SXApeZKlxWPpRdQBvX7ECWIIAWHq40nXv1ACG3r5VsrNXg/STNr2UpUa/4J4xOz0+eDrPuPYpd22L5/AFzMgeuCwcV2+kyakJYb727FYSF9gshvyYwCVWH9Hy+MKKSDtOTVAcnbvEx+HXrZ9cpx2Zmk+VtW5siOs8nyl3vOqY/UnDlXZ19Gwz4tIw3Gy/0kRebCKS1jAen0YoCxrSFZz4KS0K0LyJSVqIKxKy8xZYSutsFt+dhMsmCSPU2HhRXohtL7zh7Nv3cMAxqs/NAEUqImQaNiBoN3IkBpJl5gc8P6BrFqg1EPLLZX1ORNAxKC+ZfwkjSWSgcMM48I14VaCXVtSA+tJlEhzRvYzu6wX3BsMD8UlnLy7V4v2HB6KfNwAS8awyxC9CAEC3JBvzfCnDMMM1WrgemUG+X1x2YG3SF3+2Hp10oSuHH+KAO3x/TkLNkf5LSdNU7K/loyZZWmfyNDixB/i1KR8jPcwEvXDk8nPkPTaZxVm+PvU2Ta0qZNMQ+8ck6cXQPLLMU8r2GO7fkoE3kGKB7+2DeWt10z7bR6X2IRiETXfw/323jtMDx4K7fdn2qzinoSpUxbRDXhN8Mn1zQyoo2aN01yTILMi4EB3jw7W9LYgyLnvI9HYXXDeex6D6i1rY2D1GnEuDo8gshn8qqKQI75hcd0zQQGtCSggjCrEFvGUX4KZhD6tP4D/YZ3hk/5ogGGNY3+EY1cmskzC+DteG8K5vc6tQ+fRgSgWo0FJjZz1EWEGwvkS8M+R27RLc7DZxZJ0Rb9fVVgCHoPuxO2HeVnPNsV8XuM5tKGwuUw/ObTH1VipXdR9UKTp8AX1vSpMCApP1G/AfHgswUT5xADLwejp+JvLpskNeX+riT49mg9n8F9HhHoUpEHOek104u4di753gfGuhpZyEUZwGk0XqEwn03aev5jn85GOGpF/imaCHkhbA82Ph10UWx5V+N0UbWBfc2qFy/nGYl6IY4s5xGQ262Jpztn7zwkJstmBNfltIBc1Zz84uJ9pSb+g9h7qKvl1FtR0Biqc8/z7bwy6H3Hs/ybNkP/8URiMdiNtH+g6EjpmRJs00rAl7jOkITf7WToPcYWxyeMzZ9LE/udtjagaKqIzA9NNWFlBCi1GJV4VlAnFlSiKpyYsIrzK3Z/VjRK+56khxBahqtf32/5vDXkyCmpuAPWsMYISE4/+kdoFlBvLMgaxOrYh5PsqnR0yP+ykG6hFXoDVsrUM0qziIGcY+MvSEsw6UhTGSB50tpBFW8k9cJpA2VFVaeJEkI2um8CTMCFSpb0xEpKf4o87VAxbZJBVAv4nwc/qnXYiaJpT5Vy7Yl0MkfagPf+0SdxkOkkRYiQAv0JPNMDCM6Azudz11nxh5fSfKmF0X8S5GSqJyxwtr1ohqsEnj+D9+9uZ/RtCPfhndheSUT70hEdW76hTr6SCI+hvrIhbQKfaeYRkvuNT4DB0KSuQMde0QmTau+sIteUx7SR2b8eKP45Rj3nHcq5R2rWKaxeAgp1O4HznTKd/xwXKS07NcAncRaQrvH/uek9pG6RR6qQqPiePdaiJVCDEijElBkJIvbCgNeTdWhpK80nCDm3ppuGr1GdlUPHNHdowTQA/mIgdCzjpaeLxGWIxRf1PKChzWy/M3JUnHp21ilIIczYPKqZ0x8nDSwP++64hcnxUqj/s+FFatQa/guef57nqz977mKnANEcfo5k8kuHRj97sEMP4gxKNYZsvtqQtpXI9fDvjTTeIwAI6/jkjYse+ful/QGrjRClFEBnSQlE5gJPM/HtL4FLdHby698OhjP1MonGZ67iRUqPdreC3ytczZkyLBgdrArX0jwMzOpdWQGW7io8xEm4x6PDRRh8LjwXgTdhDPCicjc0Ep6JgkBtFQNTb491+ow3D49suMyn5pY5UQBXYtUl0uErPRlk4lGocZcmLXqjIKAAknjrmOwJnM6/QwWclulwxmAt+iB9bFLUAYr75KRgQNTAMMcQThOqLgf6/SpjOjR3hkLhgkHEIeK/E21yx75LaZpxn79VLVI+C/e+dWGMSdRpu51CZjELXZNa/p4ZJdy31p5m5hqPf8O5M9Qu3WgFWqBjkEIviPDEzSLoMNGCIwL5c/90+7r2x618g4FZDY0k43x1ys0S1MMJP62zQQ08ayS55VmuQ00ofPQqcYraHTdySHbgbhrx9GoPyqML4FmUf97H9IxSLZvCcdyLdSWHv9mb/erv4mnWlhu9lWD3LkR8CpfoSStuClfgdmJxmuWj8nNnn3obCQeyhgt10M+uER2sLyrdPxzr7tiKy4PlEUDLWfYqYVBhdtnR5mOY/KnSPcBaPfWR3mKDZ8WmHLzyfMMYmWHneegVpGpl+KWESz2EAbTUhjzJGNfErWbeqqbaYE+d4grvxATvRV0SXleQyMznIl7KY220z1TJGsUWR3M/ff3gjlVG75PRSrIkgAlsaRxEZ/GY2zg3UzNK1HoQj3Gk/5sZGIjRZnH5D8jwJMcOHrX39f41U9bxieVPpxZz6AFgw2k3qBAiBIPLYo8VrgbUqh9VEQk3ZC0veK0YK5Wh/V4b4h6pb274SdCA5Ab6r6xLJsl9RBQoogHZvcJfxWQRh/12TtYIoBkPDBgusEtV5PfdZ6WcrYj+D+nmuyVmwfTXJWva7hyW6n+E/zpBQCtD01q1QAJxNRo1nVQ284xvbfetg97+soQfMRWLPnbQtMW4lCy2r35FJG0y5W7nP+u+HNCZySabhET3iVcybgY1YDmAdA360Bo2jMuwAalXdG4Fu7+soJiDc/KCXOr6T6vgoAVayypZAzlYmHp+2R4TD7z8YvOsA6cDK1vqSJ6RLsuur0GgRZDLnlNYRxFSLD0OsYRST411XEzKKiF78ANsqryAGsva9j3JB7XE+WR+PJUkHb8vazYXLrTTUAj1PH7P8q8/OLGqJHYhZOb+1vkE1id6j7I2APilSDb8tEHmM/DPBrVeaWdLiOMVYM0V8rJMUzMqKksJjKqijAf1/BgqyZaAhRfU77ejv23b73YEouqzPJXt6G2YZ6TR/xfD+iEHyFemV1cDncS2bwbXhUqO9l/rV/HtqaWdL6hR6O/q7B/+APBxkHkteBQaKvSjWCrTlzBye0Q9UXi4OhE7ffP80NV8+wOnt77ctlPOPo0Mt0xQjc5YhO7904tRB8Z6nkpXfVFXsGYB6N/X23PopmfgWN16Lwpm9CYVUM+3DOmwbIPZpx/LfuKIQjteZKfN7ujjbd53fBSkkJIEc0sdHPMb/waDg9PbQzbky/ki3ZesoGwiblmxJG0fvMZ6OwL6EPPn7WRueb78y6nbysqYmhnmPpv8wHGbDatvDcUAT4beLIYHzoAAAHooWVq5U8qisXmUvCluX8EdND5Nc3v+RVjoFMd2emwn8oubjCntcgPtUzSjaB6axqxD4qO3DP/KvRPKJk17oinjaipQzKaIStLYFwKJ9PwDn6UtB0Ryg5QOGCevU5jEfQILQzmMGPRejFLVsY3AxUVvFzYW2c+Q3rSgtpfGdSc8eCORVaQOlzZ6dEJPWQdmN3mwNzDVmUStal4HifAZ+PhFmH9h/Rt+hHv9m4lz84MZ1rWIE+RCFD4tGI4rIpw1mDHFGZF1YBC4zaMtjBVsfvGfJcfFXIIjVr8i7pdc/8lat4N6mhoD72d+rX4MdIx+9Tcj3gEw2durtF6AGnqzzM/fkbhklmeJZkKLe3Ss+/hXhx5jCqtgrzjqd2UScGqKLSW8UePnYcmYTqCIcK4guAOgDUA+0TJHI6PToAEq3QAtOU4kFQAMYTSbG/UOZD61+l4ooQCodMwDTT2WBTBS5ibRegQvEjEzfqO6GxSVfUbTTEAgl8QQ3zEB5Z7Qc9hXaupX4lHmWoy9Kn31enX/wFmv3rRvn0xmHUe9lorDUed0BJuBUmP97poiOnlLWyQJ2cTqwHxeA/Y9c9UFBIvUcoKF/E2819Prv1//qQZ5XuxhhqOmozOvtGBTN1869Nu0DkfsMnACWNrawgv9MeSC5USjfhoy4AYmCfWfZHxVhEFgtyWAjdmORACE8btyT2C6iwY9BQdoldV2yho0dE9HzmbTi7x1WZtc3o3+wl/gXcW2ucC4R9YepcGVxGOFr66zt8TaE4E8xFRh8VPZ83BtWlQhwNKiQYyqpMsS5F/tdQ0zZh4iVquBJAso8WpIEAWYAGrAQhEvZpeuSC++W5WrDeMrg3qOS5gk7GnkLOBXpl6orFgKSWJqG+paMhrKYfZDq8ZVPRWoGs5sJcw0uNchLecLgtYoG+dndZ0awP9zcrh7Zm9VBWV6yITgbNnzILmhzfaMzxi0zxbm7tFweKhaQwiO7O0CQWajxM8sdewaAlEgfyGYk5wOFj2smj4YjXI2puD6Uo0hq01+jQHHxiyRa3rPneQnmN8FE4NG3mOqv5R3QnQpX1BNcGXnCwCVQlka3e/+LskYGYljL+bGj6qCSCNT2JG0e/CPxCJcehwTejG6+yDogz97kE+LsB5OyAzo4Z8oiZkYhKCxkxDXI3s2tmJiuj2MfPlAMWZHwDDyYTMWriLcUuZBfvAfYxlgXHS7xzmdvfnnfqCTs8ZAXJNqUvctOEVkxAfeQUU/9yM3s/32FVl7ZmutHL93gxDI9bJpl+hiNX5oxzWhVFdySnUtXRmm4z/wI1SYurca5Y2z//VI41TQ8o3scpiDYwt2IisMZ9YeoiUoaB84NAzcFNMDnPwWK7+2ASX3ReGxlY5dvjD4tiWFz0Q8sfby5UrOlyvIrhfre1gDgLa+trax1zCbxkyQl9YpNE3XyV0l7X8Kw24SLVZoKrAQ8HkUyW1mRmdkTXj7L/or9asiGX4+HTERp0z6Uu+y9xTiWAeJCtK/G/cHeHs39AliCf0I0dH9EFCPHZomQood5fT8p1JvITs02EpzsVogkNIRJdC6NQtZtlYy7PxNw1bLZqfem3jTn/n/DcqSzhSCbjFn1SHH4Cobmw/qPP+PYlB6xU/kcOo9ubca1MTY7KD1vg9knkrD2UgAK63Ng06x3j3D8bxsV+ZrLL+jyKcIwBJwqoAxwNlbCz+veAVK9lzQsEBQc70+uV6kGTSbFGizwbxkKgyMVbaVHSiZgtMmuyIykS+fc2PoAshB2Omh9KLNFcJpDPcBmTXzcKstr/5J0jFQ50FJm//pdT/CcLJcEWjyH/yam+FgwDDNZVD1cLXcM3uk9P9ZIyjHW3NBRLhHB7vggSNqjb7fjqT8QhgiJP2FHuVp4PaVnygcM90/JGavxfTUfacTWjIy4trPH7/AJb4SW5qKKuwHlSb+81hdeGXiTvOboKxQYHbL371DknPUQvhHz8aOENO5CiDz5WO7hqsaQVDjTRDCdSeUO63ZK896sKBvebFp3TmkGRdld8pLg6Ut3m/Qh5tzYFEtr9JL8MwYbI31HxeiEMP6gkFArQ38OU1X0nLi1FIW1effR3gP8ZBVMJ+a7J0ioBVtT0yMwTEZ6DrYW3lPPPewtOgsPyS9snFPDPpSZQcBHjcIyeL9Rpp0WAKQv1ImMrTBXLan00mukTukb51zGZ9KHOylP2acsiDhC4r44aZ6m9F/M/NRLtYa9kx2wr3VGVEkHrtD9ygMQ6oq8ltxNcrRct7g6R7Wg3SinsQ3s/LgCaLJnQnCTyEVmTsLE+pbbtKTlT5TjiEsNdCeSyqiAlEAz4CunugDxZ770GTWfl0c68z9oTyn69ozsuyMKuvikgx6obbb3Ry7cZB/Fw6TT2t0Nkzgk/9Ee/5BBfAthyq1qYeVOh31wtEK0PDGVvVxUbIg3kgCBHUVHP1wCgJYm6WGQHnaYSBUJYZt8/Xv89QB9QlDtMBpWjoYUGbLSQJapcEg3ExUFaZororUT9k0eg73G5gFH6lUUZwLmw/0BfPRlQR4BiC50lQf0cQWXU5ttrECuO3rr8WYdah1BidyDgcKKuqnBoENsL5XYNPX1o2bzCDSv9ENVZYmBciANEdV72/moKXB0tHX1IDuXqefQS52QBUEYclrIrLU0GMn/p9Go8uohVID3zMQ84f1PG4ZzvS+7GzBthjkNaVvJyEVJJDHUuedFRYF8EahPKXPOiLmar15IEGM3QVjzm7Dmo4IkZ8aPft6QOypmbR7wrYHlvQEpEtInxlcXSmKOr99DJ1bQ5s3LfP+ABV+5kgpw/9W1KSq7veFikOyHu5nD5oLcDQWxw8RxbLx5Jv9J217RuIgywOT95nFWJd1Nx8vSSP/qK/ZOu4I8bS6yzV4Rb/PDNcS4BO2QrH+13PkfIbiWoR4rNgBogrNQe2RgrHHrHCOV6Mor2aYiSm2/zNqRd6w+csTfRo5Pa8AAAA" alt="\u7F51\u9875\u6A21\u5F0F"><div class="cap">\u7F51\u9875\u6A21\u5F0F <span>\u539F\u751F\u4E0E\u7F51\u9875\u4E00\u952E\u5207\u6362</span></div></div>
      <div class="gal-card"><img src="data:image/webp;base64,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" alt="\u6A2A\u5C4F\u4E0E\u5E73\u677F"><div class="cap">\u6A2A\u5C4F\u4E0E\u5E73\u677F <span>\u81EA\u9002\u5E94\u6392\u7248</span></div></div>
    </div>
  </div>
</section>

<section id="download">
  <div class="wrap">
    <div class="dl-card">
      <div>
        <div class="eyebrow">Download</div>
        <h2>\u4E0B\u8F7D Android \u7248</h2>
        <p>\u9002\u7528\u4E8E\u5E38\u89C1 64 \u4F4D Android \u624B\u673A\u7684 arm64 \u5B89\u88C5\u5305\uFF0C\u6765\u81EA Gitee Release\uFF0C\u672C\u7AD9\u76F4\u94FE\u52A0\u901F\u4E0B\u8F7D\u3002</p>
        <div class="dl-meta">
          <div>\u7248\u672C<b id="dlVer">v1.2.14</b></div>
          <div>\u5927\u5C0F<b id="dlSize">\u2248 227 MB</b></div>
          <div>\u7CFB\u7EDF\u8981\u6C42<b>Android 8.0+</b></div>
          <div>\u67B6\u6784<b>arm64</b></div>
        </div>
        <p class="sha">SHA-256\uFF1A<code id="dlSha">2aa21f1b70b73b5fe140339920b5df39ad090da5665d594434fe363bf3d1b2e4</code></p>
      </div>
      <div class="dl-side">
        <a href="/download/apk" class="btn btn-primary" id="dlBtn" onclick="return startDownload(event)">\u7ACB\u5373\u4E0B\u8F7D APK \u2193</a>
        <div class="dl-sources" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
          <a href="/download/gitee-direct" class="btn btn-ghost">Gitee\u4E0B\u8F7D</a>
          <a href="/download/gitee" class="btn btn-ghost">\u670D\u52A1\u5668\u4EE3\u7406Gitee\u4E0B\u8F7D</a>
          <a href="/download/github" class="btn btn-ghost">GitHub\u4E0B\u8F7D</a>
          <a href="/download/github-proxy" class="btn btn-ghost">\u670D\u52A1\u5668\u4EE3\u7406GitHub\u4E0B\u8F7D</a>
          <a href="/download/dav" class="btn btn-ghost">\u7F51\u76D8\u4E0B\u8F7D</a>
        </div>
      </div>
    </div>
  </div>
</section>

<section id="guide">
  <div class="wrap">
    <div class="sec-head">
      <div class="eyebrow">Quick Start</div>
      <h2>\u516D\u6B65\u5F00\u59CB\u4F7F\u7528</h2>
      <p>\u4ECE\u5B89\u88C5\u5230\u8DD1\u901A\u7B2C\u4E00\u4E2A\u4EFB\u52A1\uFF0C\u8DDF\u7740\u505A\u5C31\u884C\u3002</p>
    </div>
    <div class="steps">
      <div class="step"><div class="ic">\u{1F4E5}</div><h3>\u4E0B\u8F7D\u5E76\u5B89\u88C5</h3><p>\u70B9\u4E0A\u65B9\u6309\u94AE\u4E0B\u8F7D arm64 APK\uFF0C\u6309\u7CFB\u7EDF\u63D0\u793A\u5141\u8BB8\u300C\u5B89\u88C5\u672A\u77E5\u6765\u6E90\u5E94\u7528\u300D\u3002\u88C5\u8FC7\u7B7E\u540D\u4E0D\u540C\u7684\u65E7\u6D4B\u8BD5\u5305\u9700\u5148\u5378\u8F7D\u3002</p></div>
      <div class="step"><div class="ic">\u{1F680}</div><h3>\u9996\u6B21\u542F\u52A8</h3><p>\u9009\u62E9\u5728\u672C\u673A\u5B89\u88C5\u8FD0\u884C\u73AF\u5883\uFF0C\u6216\u8FDE\u63A5\u8FDC\u7A0B\u4E3B\u673A\u3002\u53EA\u8FDE\u8FDC\u7A0B\u7684\u8BDD\uFF0C\u4E0D\u5FC5\u5728\u672C\u673A\u5B89\u88C5\u73AF\u5883\u3002</p></div>
      <div class="step"><div class="ic">\u{1F511}</div><h3>\u914D\u7F6E\u6A21\u578B</h3><p>\u4E3A\u6240\u9009\u4E3B\u673A\u914D\u7F6E\u6A21\u578B\u4E0E\u6240\u9700\u51ED\u636E\uFF08DeepSeek \u8D26\u53F7 / API Key \u6216\u81EA\u5B9A\u4E49\u6E20\u9053\uFF09\uFF0C\u90E8\u5206\u8FDC\u7A0B\u6E20\u9053\u9700\u5728\u4E3B\u673A\u4FA7\u914D\u7F6E\u3002</p></div>
      <div class="step"><div class="ic">\u{1F4AC}</div><h3>\u5F00\u59CB\u5BF9\u8BDD</h3><p>\u53D1\u9001\u6D88\u606F\uFF0C\u8BD5\u8BD5\u56FE\u7247\u4E0E\u8BED\u97F3\u8F93\u5165\uFF1B\u751F\u6210\u4E2D\u53EF\u63D2\u8BDD\u6216\u7ACB\u5373\u53D1\u9001\u6392\u961F\u6D88\u606F\uFF0C\u5DE5\u5177\u5BA1\u6279\u4E0E\u63D0\u95EE\u6309\u9700\u5904\u7406\u3002</p></div>
      <div class="step"><div class="ic">\u{1F9E9}</div><h3>\u8FDB\u9636\u73A9\u6CD5</h3><p>\u6309\u9700\u5B89\u88C5\u63D2\u4EF6\u3001\u5F00\u542F\u684C\u5BA0\u3001\u5207\u6362\u7F51\u9875\u6A21\u5F0F\u3001\u8BBE\u7F6E\u624B\u673A\u64CD\u63A7\u4E0E\u81EA\u52A8\u5316\u4EFB\u52A1\uFF0C\u5E76\u6311\u4E00\u5957\u559C\u6B22\u7684\u4E3B\u9898\u3002</p></div>
      <div class="step"><div class="ic">\u2601\uFE0F</div><h3>\u8D26\u53F7\u4E0E\u66F4\u65B0</h3><p>\u53EF\u9009\u6CE8\u518C\u8D26\u53F7\u5907\u4EFD\u914D\u7F6E\uFF08\u5BF9\u8BDD\u4E0D\u4E0A\u4F20\uFF09\uFF0C\u4EE5\u540E\u5728\u8BBE\u7F6E\u91CC\u68C0\u67E5\u66F4\u65B0\uFF0C\u4FDD\u6301\u5E94\u7528\u6700\u65B0\u3002</p></div>
    </div>
  </div>
</section>

<section id="faq">
  <div class="wrap">
    <div class="sec-head">
      <div class="eyebrow">FAQ</div>
      <h2>\u5E38\u89C1\u95EE\u9898</h2>
    </div>
    <div class="faq">
      <details open><summary>\u8FD9\u662F\u4EC0\u4E48\u4EA7\u54C1\uFF1F</summary><p>DeepSeek Harness Pro \u662F\u4E00\u6B3E\u529F\u80FD\u5B8C\u6574\u7684\u5E94\u7528\uFF0C\u72EC\u7ACB\u8FD0\u8425\uFF0C\u4E0E\u4EFB\u4F55\u7B2C\u4E09\u65B9\u5747\u65E0\u5173\u8054\u3002\u6A21\u578B\u8BF7\u6C42\u7531\u4F60\u914D\u7F6E\u7684\u6A21\u578B\u63D0\u4F9B\u65B9\u5904\u7406\u3002</p></details>
      <details><summary>\u9700\u8981 Root \u6216 Termux \u5417\uFF1F</summary><p>\u4E0D\u9700\u8981\u3002\u672C\u673A\u8FD0\u884C\u6A21\u5F0F\u5728 App \u5185\u5B89\u88C5 Ubuntu\u3001Node.js \u4E0E\u8FD0\u884C\u73AF\u5883\uFF0C\u9ED8\u8BA4\u4F7F\u7528 PRoot \u517C\u5BB9\u542F\u52A8\uFF1B\u4EC5\u8FDE\u63A5\u8FDC\u7A0B\u4E3B\u673A\u65F6\u66F4\u65E0\u9700\u672C\u673A\u73AF\u5883\u3002</p></details>
      <details><summary>\u6570\u636E\u5B58\u5728\u54EA\u91CC\uFF1F\u4F1A\u4E0D\u4F1A\u4E0A\u4F20\u5BF9\u8BDD\uFF1F</summary><p>\u6A21\u578B\u8BF7\u6C42\u53D1\u9001\u7ED9\u4F60\u914D\u7F6E\u7684\u63D0\u4F9B\u65B9\u3002\u5BF9\u8BDD\u5185\u5BB9\u4E0D\u4F1A\u4E0A\u4F20\u5230\u540C\u6B65\u670D\u52A1\uFF1B\u53EF\u9009\u7684\u5E73\u53F0\u8D26\u53F7\u4EC5\u5907\u4EFD\u6A21\u578B\u914D\u7F6E\u4E0E API \u5BC6\u94A5\u3002\u670D\u52A1\u7AEF\u6309\u660E\u6587\u4FDD\u5B58\u8D26\u53F7\u4E0E\u914D\u7F6E\u5FEB\u7167\uFF0C\u8BF7\u52FF\u4FDD\u5B58\u4E0D\u5E0C\u671B\u8FD0\u8425\u65B9\u770B\u5230\u7684\u5185\u5BB9\u3002</p></details>
      <details><summary>\u4F7F\u7528\u7EDF\u8BA1\u53EF\u4EE5\u5173\u95ED\u5417\uFF1F</summary><p>\u53EF\u4EE5\u3002\u300C\u53D1\u9001\u533F\u540D\u4F7F\u7528\u7EDF\u8BA1\u300D\u9ED8\u8BA4\u5F00\u542F\uFF0C\u5728\u9996\u6B21\u5F15\u5BFC\u6216\u300C\u8BBE\u7F6E \u2192 \u9690\u79C1\u4E0E\u5206\u4EAB\u300D\u4E2D\u5173\u95ED\u5373\u53EF\uFF1B\u670D\u52A1\u7AEF\u4EC5\u7559\u5B58\u6700\u8FD1 30 \u5929\u6570\u636E\u3002</p></details>
      <details><summary>\u5B89\u88C5\u65F6\u63D0\u793A\u7B7E\u540D\u51B2\u7A81 / \u65E0\u6CD5\u8986\u76D6\uFF1F</summary><p>\u88C5\u8FC7\u7B7E\u540D\u4E0D\u540C\u7684\u65E9\u671F\u6D4B\u8BD5\u5305\u4E0D\u80FD\u76F4\u63A5\u8986\u76D6\u5B89\u88C5\uFF0C\u9700\u5148\u5378\u8F7D\u65E7\u7248\u518D\u5B89\u88C5\u3002\u6CE8\u610F\u5378\u8F7D\u4F1A\u6E05\u7A7A\u5BF9\u8BDD\u3001Linux \u73AF\u5883\u548C\u8BBE\u7F6E\uFF0C\u8BF7\u63D0\u524D\u5907\u4EFD\u3002</p></details>
      <details><summary>\u9047\u5230\u95EE\u9898\u53BB\u54EA\u91CC\u53CD\u9988\uFF1F</summary><p>\u53EF\u524D\u5F80 Gitee \u4ED3\u5E93\u7684 Issues \u6216\u53D1\u5E03\u9875\u53CD\u9988\uFF0C\u4E5F\u53EF\u67E5\u9605\u4ED3\u5E93\u5185\u300A\u4F7F\u7528\u6307\u5357\u300B\u7684\u5404\u529F\u80FD\u7AE0\u8282\u4E0E\u5E38\u89C1\u95EE\u9898\u6587\u6863\u3002</p></details>
    </div>
  </div>
</section>

<footer>
  <div class="wrap">
    <div class="foot">
      <div>
        <a href="#top" class="brand"><img src="data:image/webp;base64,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" alt="logo"><span>DeepSeek <b>Harness Pro</b></span></a>
        <p>\u628A\u5F3A\u5927\u80FD\u529B\u88C5\u8FDB\u53E3\u888B \xB7 \u529F\u80FD\u5B8C\u6574\u7684\u624B\u673A\u7248\uFF0C\u6301\u7EED\u66F4\u65B0\u3002</p>
      </div>
      <div>
        <p><a href="https://deepseek-harness-pro.huangfeiyun.cn/download/apk">\u4E0B\u8F7D APK</a> \xB7 <a href="https://github.com/huangfeiyun/deepseek-harness-pro-releases" target="_blank" rel="noopener">GitHub \u53D1\u5E03\u9875</a> \xB7 <a href="https://gitee.com/huangfei2865956237/deepseek-harness-pro" target="_blank" rel="noopener">\u6E90\u7801</a> \xB7 <a href="#guide">\u4F7F\u7528\u6559\u7A0B</a></p>
        <p style="margin-top:8px">\u5F53\u524D\u7248\u672C <b id="footVer" style="color:#9aa7c2">v1.2.14</b></p>
      </div>
    </div>
    <p class="disc">\u98CE\u9669\u63D0\u793A\uFF1A\u672C\u8F6F\u4EF6\u6309\u300C\u73B0\u72B6\u300D\u63D0\u4F9B\u3002AI \u56DE\u7B54\u3001\u4EE3\u7801\u4E0E\u64CD\u4F5C\u53EF\u80FD\u51FA\u9519\uFF0C\u5DE5\u5177\u547D\u4EE4\u3001\u6587\u4EF6\u4FEE\u6539\u548C\u624B\u673A\u64CD\u63A7\u53EF\u80FD\u4EA7\u751F\u771F\u5B9E\u5F71\u54CD\u3002\u8BF7\u6838\u9A8C\u91CD\u8981\u7ED3\u679C\u3001\u4FDD\u7559\u9ED8\u8BA4\u4FDD\u62A4\u3001\u53EA\u6388\u4E88\u5FC5\u8981\u6743\u9650\uFF0C\u5E76\u5907\u4EFD\u91CD\u8981\u6570\u636E\uFF1B\u9AD8\u98CE\u9669\u51B3\u7B56\u4E0D\u5E94\u4EC5\u4F9D\u8D56 AI \u8F93\u51FA\u3002\u4F7F\u7528\u524D\u8BF7\u9605\u8BFB\u9879\u76EE\u8BB8\u53EF\u4E0E\u514D\u8D23\u58F0\u660E\u3002</p>
  </div>
</footer>

<script>
// \u7248\u672C\u4FE1\u606F\u4F18\u5148\u4ECE\u66F4\u65B0\u6E05\u5355\u52A8\u6001\u8BFB\u53D6\uFF08\u540C\u6E90\uFF09\uFF0C\u5931\u8D25\u5219\u7528\u9875\u9762\u5185\u7684\u9ED8\u8BA4\u503C
(function(){
  function fmtSize(n){return n? '\u2248 '+Math.round(n/1024/1024)+' MB' : null;}
  fetch('/update.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(d){
    if(!d) return;
    var assets=d.assets&&d.assets.arm64;
    if(d.version){document.getElementById('heroVer').textContent=d.version;}
    if(d.tag){document.getElementById('dlVer').textContent=d.tag;document.getElementById('footVer').textContent=d.tag;}
    if(assets){
      if(assets.size){document.getElementById('dlSize').textContent=fmtSize(assets.size);}
      if(assets.sha256){document.getElementById('dlSha').textContent=assets.sha256;}
    }
  }).catch(function(){});
})();
// \u5206\u6BB5\u4E0B\u8F7D\uFF1A\u5E76\u884C\u62C9\u53D6\u591A\u4E2A Range \u6BB5\u5E76\u5728\u6D4F\u89C8\u5668\u5185\u5408\u5E76\uFF0C\u7ED5\u5F00\u5355\u8BF7\u6C42\u5899\u949F\u8D85\u65F6
function startDownload(e){
  e.preventDefault();
  var btn=document.getElementById('dlBtn');
  function busy(t){if(btn){btn.textContent=t;btn.style.pointerEvents='none';}}
  function idle(){if(btn){btn.textContent='\u7ACB\u5373\u4E0B\u8F7D APK \u2193';btn.style.pointerEvents='';}}
  busy('\u6B63\u5728\u83B7\u53D6\u4E0B\u8F7D\u5730\u5740\u2026');
  fetch('/update.json',{cache:'no-store'}).then(function(r){return r.json();}).then(function(d){
    var a=(d.assets&&d.assets.arm64)||{};
    // 始终走本站 /download/apk（服务端免密 302 到网盘签名直链）：
    // manifest 里的 a.url 是 GitHub 直链，国内常连不上，不能用作浏览器下载。
    var url='/download/apk';
    var name=a.name||'DeepSeek-Harness-Pro-1.2.14-arm64.apk';
    idle();
    var link=document.createElement('a');
    link.href=url;link.download=name;
    document.body.appendChild(link);link.click();document.body.removeChild(link);
  }).catch(function(){
    idle();
    window.location.href='/download/apk';
  });
  return false;
}

<\/script>
</body>
</html>
`;
var SERVICE = "harness-pro-sync";
var SERVICE_VERSION = "2.0.0";
var DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60;
var DEFAULT_MAX_SNAPSHOT_BYTES = 512 * 1024;
var ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
var ADMIN_COOKIE = "hps_admin";
var ADMIN_CRED_KEY = "admin_credentials";
var AI_CONFIG_KEY = "ai_config";
// 「1 点折合多少元」：仅用于页面展示（用户中心余额、价目表），不参与扣费。
var POINT_VALUE_KEY = "point_value_cny";
var MIN_PASSWORD_LENGTH = 8;
var MAX_PASSWORD_LENGTH = 128;
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra
    }
  });
}
__name(json, "json");
__name2(json, "json");
function fail(code, message, status = 400, extra = {}) {
  return json({ error: code, message, ...extra }, status);
}
__name(fail, "fail");
__name2(fail, "fail");
function cors(env) {
  return {
    "access-control-allow-origin": env.ALLOWED_ORIGIN || "*",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "authorization,content-type,x-api-key,anthropic-version,anthropic-beta",
    "access-control-max-age": "86400"
  };
}
__name(cors, "cors");
__name2(cors, "cors");
function ttlSeconds(env) {
  const raw = Number(env.TOKEN_TTL_SECONDS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_SECONDS;
}
__name(ttlSeconds, "ttlSeconds");
__name2(ttlSeconds, "ttlSeconds");
function maxSnapshotBytes(env) {
  const raw = Number(env.MAX_SNAPSHOT_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_SNAPSHOT_BYTES;
}
__name(maxSnapshotBytes, "maxSnapshotBytes");
__name2(maxSnapshotBytes, "maxSnapshotBytes");
function nowSeconds() {
  return Math.floor(Date.now() / 1e3);
}
__name(nowSeconds, "nowSeconds");
__name2(nowSeconds, "nowSeconds");
function newToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
__name(newToken, "newToken");
__name2(newToken, "newToken");
function clientIp(request) {
  return String(request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "unknown").slice(0, 64);
}
__name(clientIp, "clientIp");
// 简单滑动窗口限流：D1 单写者，脚本化 upsert 计数，超出 limit 返回 false。
// 出错一律放行（fail open）：限流是防滥用的闸，不能变成可用性故障点。
async function throttle(env, key, limit, windowSec) {
  try {
    const now = nowSeconds();
    const since = now - windowSec;
    await env.DB.prepare(
      `INSERT INTO harness_pro_throttle (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END,
         window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END`
    ).bind(key, now, since, since, now).run();
    const row = await env.DB.prepare("SELECT count FROM harness_pro_throttle WHERE key = ?").bind(key).first();
    return (Number(row?.count) || 0) <= limit;
  } catch {
    return true;
  }
}
__name(throttle, "throttle");
function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
__name(normalizeEmail, "normalizeEmail");
__name2(normalizeEmail, "normalizeEmail");
function validPassword(value) {
  return typeof value === "string" && value.length >= MIN_PASSWORD_LENGTH && value.length <= MAX_PASSWORD_LENGTH;
}
__name(validPassword, "validPassword");
__name2(validPassword, "validPassword");
function toUserView(row) {
  return { id: row.id, email: row.email, createdAt: row.created_at, updatedAt: row.updated_at };
}
__name(toUserView, "toUserView");
__name2(toUserView, "toUserView");
async function readJson(request) {
  try {
    const declared = request.headers.get("content-length");
    if (declared !== null && Number(declared) > 1048576) return null;
    const value = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
__name(readJson, "readJson");
__name2(readJson, "readJson");
function bearerToken(request) {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const value = match?.[1];
  return value ? value.trim() : null;
}
// 中转鉴权：OpenAI 系客户端用 Authorization: Bearer，Anthropic 系客户端用
// x-api-key 传密钥。两条都要认，否则平台 AI 的 anthropic 线路在 App 里
// 一律 401（表现为"平台 AI 用不了"）。
function relayToken(request) {
  const bearer = bearerToken(request);
  if (bearer) return bearer;
  const alt = request.headers.get("x-api-key");
  return alt && alt.trim() ? alt.trim() : null;
}
__name(bearerToken, "bearerToken");
__name2(bearerToken, "bearerToken");
function cookieValue(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}
__name(cookieValue, "cookieValue");
__name2(cookieValue, "cookieValue");
async function issueUserSession(env, userId) {
  const token = newToken();
  const now = nowSeconds();
  const expiresAt = now + ttlSeconds(env);
  await env.DB.prepare(
    "INSERT INTO harness_pro_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
  ).bind(token, userId, expiresAt, now).run();
  await env.DB.prepare("DELETE FROM harness_pro_sessions WHERE expires_at <= ?").bind(now).run();
  return { token, expiresAt };
}
__name(issueUserSession, "issueUserSession");
__name2(issueUserSession, "issueUserSession");
async function requireUser(env, request, tokenOverride) {
  const token = tokenOverride || bearerToken(request);
  if (!token) return fail("invalid_token", "Missing bearer token.", 401);
  // 第三方客户端（Cursor / Cherry Studio / SDK）用的是 sk-hp- 密钥，
  // 不是登录会话 token；这里统一收口，让它们和平台账号共用同一套鉴权与额度。
  if (String(token).startsWith("sk-hp-")) {
    const got = await userFromApiKey(env, token, { fail });
    if (!got || got.error || !got.user) {
      return (got && got.error) || fail("invalid_token", "\u5BC6\u94A5\u65E0\u6548\u6216\u5DF2\u88AB\u540A\u9500\u3002", 401);
    }
    if (isUserDisabled(await readUserFlags(env), got.user.id)) return fail("account_disabled", "\u8D26\u53F7\u5DF2\u88AB\u7981\u7528\u3002", 403);
    return got.user;
  }
  const session = await env.DB.prepare(
    "SELECT user_id, expires_at FROM harness_pro_sessions WHERE token = ?"
  ).bind(token).first();
  if (!session || session.expires_at <= nowSeconds()) {
    return fail("invalid_token", "Session expired, please sign in again.", 401);
  }
  const user = await env.DB.prepare("SELECT * FROM harness_pro_users WHERE id = ?").bind(session.user_id).first();
  if (!user) return fail("invalid_token", "Account no longer exists.", 401);
  if (isUserDisabled(await readUserFlags(env), user.id)) return fail("account_disabled", "账号已被禁用。", 403);
  return user;
}
__name(requireUser, "requireUser");
__name2(requireUser, "requireUser");
async function register(env, request) {
  if (!await throttle(env, "reg:" + clientIp(request), 5, 3600)) {
    return fail("rate_limited", "注册过于频繁，请稍后再试。", 429);
  }
  // 代理池可以让 IP 每次都不同，再加一道全局闸：整站每分钟最多 60 个新账号。
  if (!await throttle(env, "g:reg", 60, 60)) return fail("rate_limited", "服务繁忙，请稍后再试。", 429);
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email) return fail("invalid_email", "Please provide a valid e-mail address.", 422);
  if (!validPassword(password)) {
    return fail(
      "invalid_password",
      `Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
      422
    );
  }
  const existing = await env.DB.prepare("SELECT id FROM harness_pro_users WHERE email = ?").bind(email).first();
  if (existing) return fail("email_taken", "That e-mail is already registered.", 409);
  const now = nowSeconds();
  const id = newToken().slice(0, 24);
  await env.DB.prepare(
    "INSERT INTO harness_pro_users (id, email, password, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(id, email, password, now, now).run();
  // 新账号赠送初始额度：否则 per_token 计费下余额为 0 会被直接拒绝，
  // 导致"平台 AI 一上来就提示额度不足"。
  if (DEFAULT_SIGNUP_CREDITS > 0) {
    await env.DB.prepare(
      "INSERT INTO harness_pro_credits (user_id,balance,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO NOTHING"
    ).bind(id, DEFAULT_SIGNUP_CREDITS, now, now).run();
  }
  const session = await issueUserSession(env, id);
  return json(
    {
      token: session.token,
      account: email,
      expiresAt: session.expiresAt * 1e3,
      user: { id, email }
    },
    201
  );
}
__name(register, "register");
__name2(register, "register");
async function login(env, request) {
  if (!await throttle(env, "login:" + clientIp(request), 10, 300)) {
    return fail("rate_limited", "尝试次数过多，请 5 分钟后再试。", 429);
  }
  if (!await throttle(env, "g:login", 600, 300)) return fail("rate_limited", "服务繁忙，请稍后再试。", 429);
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!email || typeof password !== "string") {
    return fail("invalid_credentials", "E-mail or password is incorrect.", 401);
  }
  const user = await env.DB.prepare("SELECT * FROM harness_pro_users WHERE email = ?").bind(email).first();
  if (!user || user.password !== password) {
    return fail("invalid_credentials", "E-mail or password is incorrect.", 401);
  }
  if (isUserDisabled(await readUserFlags(env), user.id)) {
    return fail("account_disabled", "账号已被禁用。", 403);
  }
  const session = await issueUserSession(env, user.id);
  return json({
    token: session.token,
    account: user.email,
    expiresAt: session.expiresAt * 1e3,
    user: { id: user.id, email: user.email }
  });
}
__name(login, "login");
__name2(login, "login");
async function me(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const snapshot = await env.DB.prepare(
    "SELECT version, updated_at FROM harness_pro_snapshots WHERE user_id = ?"
  ).bind(user.id).first();
  return json({
    account: user.email,
    user: { id: user.id, email: user.email },
    snapshot: snapshot ? { version: snapshot.version, updatedAt: snapshot.updated_at } : null
  });
}
__name(me, "me");
__name2(me, "me");
// —— 平台账号（DSH Remote 账号协议）兼容层 ——
// App 的「登录/注册平台账号」在邮箱登录成功后，还要注册设备并拿一对令牌，
// 否则整条登录链会以「服务器出错」告终。这里补齐最小实现。
async function deviceRegister(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  if (!await throttle(env, "device:" + user.id, 20, 3600)) {
    return fail("rate_limited", "设备注册过于频繁。", 429);
  }
  const body = await readJson(request);
  const dev = body?.device;
  if (!dev || typeof dev !== "object") return fail("invalid_device", "device is required.", 422);
  const deviceId = typeof dev.deviceId === "string" ? dev.deviceId.trim().slice(0, 120) : "";
  if (!deviceId) return fail("invalid_device", "deviceId is required.", 422);
  const now = nowSeconds();
  const accessToken = newToken();
  const refreshToken = newToken();
  const accessExp = now + 7 * 86400;
  const refreshExp = now + 180 * 86400;
  await env.DB.prepare(
    `INSERT INTO harness_pro_devices (device_id,user_id,access_token,refresh_token,access_exp,refresh_exp,name,platform,created_at)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT(device_id) DO UPDATE SET user_id=excluded.user_id, access_token=excluded.access_token,
       refresh_token=excluded.refresh_token, access_exp=excluded.access_exp, refresh_exp=excluded.refresh_exp,
       name=excluded.name, platform=excluded.platform`
  ).bind(
    deviceId, user.id, accessToken, refreshToken, accessExp, refreshExp,
    String(dev.name || "").slice(0, 120), String(dev.platform || "").slice(0, 40), now
  ).run();
  return json({
    accessToken,
    accessTokenExpiresAt: accessExp * 1e3,
    refreshToken,
    refreshTokenExpiresAt: refreshExp * 1e3
  });
}
__name(deviceRegister, "deviceRegister");
__name2(deviceRegister, "deviceRegister");
async function deviceRefresh(env, request) {
  const body = await readJson(request);
  const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";
  const refreshToken = typeof body?.refreshToken === "string" ? body.refreshToken : "";
  if (!deviceId || !refreshToken) {
    return fail("invalid_request", "deviceId and refreshToken are required.", 422);
  }
  const row = await env.DB.prepare("SELECT * FROM harness_pro_devices WHERE device_id = ?").bind(deviceId).first();
  if (!row || row.refresh_token !== refreshToken || row.refresh_exp <= nowSeconds()) {
    return fail("invalid_token", "Refresh token is invalid or expired.", 401);
  }
  const now = nowSeconds();
  const accessToken = newToken();
  const nextRefresh = newToken();
  const accessExp = now + 7 * 86400;
  const refreshExp = now + 180 * 86400;
  await env.DB.prepare(
    "UPDATE harness_pro_devices SET access_token=?, refresh_token=?, access_exp=?, refresh_exp=? WHERE device_id=?"
  ).bind(accessToken, nextRefresh, accessExp, refreshExp, deviceId).run();
  return json({
    accessToken,
    accessTokenExpiresAt: accessExp * 1e3,
    refreshToken: nextRefresh,
    refreshTokenExpiresAt: refreshExp * 1e3
  });
}
__name(deviceRefresh, "deviceRefresh");
__name2(deviceRefresh, "deviceRefresh");
async function pullSnapshot(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const row = await env.DB.prepare("SELECT * FROM harness_pro_snapshots WHERE user_id = ?").bind(user.id).first();
  if (!row) return json({ version: 0, snapshot: null, updatedAt: null });
  let snapshot = null;
  try {
    snapshot = JSON.parse(row.data);
  } catch {
    snapshot = null;
  }
  return json({ version: row.version, snapshot, updatedAt: row.updated_at });
}
__name(pullSnapshot, "pullSnapshot");
__name2(pullSnapshot, "pullSnapshot");
async function pushSnapshot(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const body = await readJson(request);
  const baseVersion = body?.baseVersion;
  const snapshot = body?.snapshot;
  if (typeof baseVersion !== "number" || !Number.isInteger(baseVersion) || baseVersion < 0) {
    return fail("invalid_request", "baseVersion must be a non-negative integer.", 422);
  }
  if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return fail("invalid_request", "snapshot must be a JSON object.", 422);
  }
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > maxSnapshotBytes(env)) {
    return fail("snapshot_too_large", "The configuration snapshot is too large.", 413);
  }
  const current = await env.DB.prepare("SELECT version FROM harness_pro_snapshots WHERE user_id = ?").bind(user.id).first();
  const currentVersion = current?.version ?? 0;
  if (baseVersion !== currentVersion) {
    return fail("conflict", "The snapshot changed on another device.", 409, {
      version: currentVersion
    });
  }
  const nextVersion = currentVersion + 1;
  const now = nowSeconds();
  await env.DB.prepare(
    `INSERT INTO harness_pro_snapshots (user_id, version, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at`
  ).bind(user.id, nextVersion, serialized, now).run();
  return json({ version: nextVersion, updatedAt: now });
}
__name(pushSnapshot, "pushSnapshot");
__name2(pushSnapshot, "pushSnapshot");
async function deleteSnapshot(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  await env.DB.prepare("DELETE FROM harness_pro_snapshots WHERE user_id = ?").bind(user.id).run();
  return json({ ok: true });
}
__name(deleteSnapshot, "deleteSnapshot");
__name2(deleteSnapshot, "deleteSnapshot");
async function requireAdmin(env, request) {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (!token) return false;
  const row = await env.DB.prepare("SELECT expires_at FROM harness_pro_admin_sessions WHERE token = ?").bind(token).first();
  return !!row && row.expires_at > nowSeconds();
}
__name(requireAdmin, "requireAdmin");
__name2(requireAdmin, "requireAdmin");
function adminCookieHeader(token, maxAge) {
  const parts = [
    `${ADMIN_COOKIE}=${token == null ? "" : encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Secure",
    `Max-Age=${maxAge}`
  ];
  return parts.join("; ");
}
__name(adminCookieHeader, "adminCookieHeader");
__name2(adminCookieHeader, "adminCookieHeader");
async function adminLogin(env, request) {
  const body = await readJson(request);
  const username = body?.username;
  const password = body?.password;
  let expectedUser = "admin";
  let expectedPass = env.ADMIN_PASSWORD || null;
  const raw = await readConfigValue(env, ADMIN_CRED_KEY, null);
  if (raw) {
    try {
      const c = JSON.parse(raw);
      if (typeof c.username === "string" && c.username) expectedUser = c.username;
      if (typeof c.password === "string" && c.password) expectedPass = c.password;
    } catch {
    }
  }
  if (!expectedPass) {
    return fail("admin_disabled", "ADMIN_PASSWORD is not configured on the server.", 503);
  }
  if (typeof username !== "string" || username !== expectedUser || typeof password !== "string" || password !== expectedPass) {
    return json({ error: "invalid_credentials", message: "\u8D26\u53F7\u6216\u5BC6\u7801\u9519\u8BEF\u3002" }, 401);
  }
  const token = newToken();
  const now = nowSeconds();
  await env.DB.prepare(
    "INSERT INTO harness_pro_admin_sessions (token, expires_at, created_at) VALUES (?, ?, ?)"
  ).bind(token, now + ADMIN_SESSION_TTL_SECONDS, now).run();
  await env.DB.prepare("DELETE FROM harness_pro_admin_sessions WHERE expires_at <= ?").bind(now).run();
  return json(
    { ok: true, expiresAt: now + ADMIN_SESSION_TTL_SECONDS },
    200,
    { "set-cookie": adminCookieHeader(token, ADMIN_SESSION_TTL_SECONDS) }
  );
}
__name(adminLogin, "adminLogin");
__name2(adminLogin, "adminLogin");
async function adminLogout(env, request) {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (token) {
    // 只清 cookie 不删记录的话，泄露出去的 token 还能一直用到 12 小时过期。
    try {
      await env.DB.prepare("DELETE FROM harness_pro_admin_sessions WHERE token = ?").bind(token).run();
    } catch {
    }
  }
  return json({ ok: true }, 200, { "set-cookie": adminCookieHeader(null, 0) });
}
__name(adminLogout, "adminLogout");
__name2(adminLogout, "adminLogout");
async function adminUsers(env) {
  const flags = await readUserFlags(env);
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.password, u.created_at, u.updated_at,
            s.version, s.updated_at AS snapshot_updated_at, s.data,
            c.balance AS balance
       FROM harness_pro_users u
       LEFT JOIN harness_pro_snapshots s ON s.user_id = u.id
       LEFT JOIN harness_pro_credits c ON c.user_id = u.id
      ORDER BY u.created_at DESC`
  ).all();
  const users = (rows.results || []).map((row) => ({
    id: row.id,
    email: row.email,
    password: row.password,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version ?? 0,
    snapshotUpdatedAt: row.snapshot_updated_at,
    snapshot: row.data ?? null,
    balance: row.balance ?? null,
    disabled: isUserDisabled(flags, row.id)
  }));
  return json({ count: users.length, users });
}
__name(adminUsers, "adminUsers");
__name2(adminUsers, "adminUsers");
async function adminUserDetail(env, id) {
  const user = await env.DB.prepare("SELECT * FROM harness_pro_users WHERE id = ?").bind(id).first();
  if (!user) return fail("not_found", "User not found.", 404);
  const snapshot = await env.DB.prepare("SELECT * FROM harness_pro_snapshots WHERE user_id = ?").bind(id).first();
  let parsed = null;
  if (snapshot) {
    try {
      parsed = JSON.parse(snapshot.data);
    } catch {
      parsed = null;
    }
  }
  return json({
    user: { ...toUserView(user), password: user.password, disabled: isUserDisabled(await readUserFlags(env), user.id) },
    snapshot: snapshot ? { version: snapshot.version, updatedAt: snapshot.updated_at, data: parsed, raw: snapshot.data } : null
  });
}
__name(adminUserDetail, "adminUserDetail");
__name2(adminUserDetail, "adminUserDetail");
async function adminUpdateUser(env, id, request) {
  const body = await readJson(request);
  const user = await env.DB.prepare("SELECT * FROM harness_pro_users WHERE id = ?").bind(id).first();
  if (!user) return fail("not_found", "User not found.", 404);
  const updates = [];
  const values = [];
  if (body && "email" in body) {
    const email = normalizeEmail(body.email);
    if (!email) return fail("invalid_email", "Invalid e-mail address.", 422);
    const clash = await env.DB.prepare("SELECT id FROM harness_pro_users WHERE email = ? AND id <> ?").bind(email, id).first();
    if (clash) return fail("email_taken", "That e-mail is already registered.", 409);
    updates.push("email = ?");
    values.push(email);
  }
  if (body && "password" in body) {
    const password = body.password;
    if (!validPassword(password)) {
      return fail(
        "invalid_password",
        `Password must be ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters.`,
        422
      );
    }
    updates.push("password = ?");
    values.push(password);
  }
  if (updates.length === 0) return fail("invalid_request", "Nothing to update.", 422);
  updates.push("updated_at = ?");
  values.push(nowSeconds(), id);
  await env.DB.prepare(`UPDATE harness_pro_users SET ${updates.join(", ")} WHERE id = ?`).bind(...values).run();
  return adminUserDetail(env, id);
}
__name(adminUpdateUser, "adminUpdateUser");
__name2(adminUpdateUser, "adminUpdateUser");
async function adminReplaceSnapshot(env, id, request) {
  const body = await readJson(request);
  if (!body || !("snapshot" in body)) return fail("invalid_request", "snapshot is required.", 422);
  const snapshot = body.snapshot;
  if (snapshot === null || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return fail("invalid_request", "snapshot must be a JSON object.", 422);
  }
  const serialized = JSON.stringify(snapshot);
  if (serialized.length > maxSnapshotBytes(env)) {
    return fail("snapshot_too_large", "The configuration snapshot is too large.", 413);
  }
  const user = await env.DB.prepare("SELECT id FROM harness_pro_users WHERE id = ?").bind(id).first();
  if (!user) return fail("not_found", "User not found.", 404);
  const current = await env.DB.prepare("SELECT version FROM harness_pro_snapshots WHERE user_id = ?").bind(id).first();
  const nextVersion = (current?.version ?? 0) + 1;
  const now = nowSeconds();
  await env.DB.prepare(
    `INSERT INTO harness_pro_snapshots (user_id, version, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at`
  ).bind(id, nextVersion, serialized, now).run();
  return adminUserDetail(env, id);
}
__name(adminReplaceSnapshot, "adminReplaceSnapshot");
__name2(adminReplaceSnapshot, "adminReplaceSnapshot");
async function adminDeleteUser(env, id) {
  await env.DB.prepare("DELETE FROM harness_pro_snapshots WHERE user_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM harness_pro_sessions WHERE user_id = ?").bind(id).run();
  const result = await env.DB.prepare("DELETE FROM harness_pro_users WHERE id = ?").bind(id).run();
  if (!result.meta || result.meta.changes === 0) return fail("not_found", "User not found.", 404);
  return json({ ok: true });
}
__name(adminDeleteUser, "adminDeleteUser");
__name2(adminDeleteUser, "adminDeleteUser");
var ADMIN_PAGE = `<!doctype html><script>/* 清理第三方注入的悬浮广告层 */(function(){function purge(){if(!document.body)return;var n=document.body.children;for(var i=n.length-1;i>=0;i--){var el=n[i];if(el.id)continue;var t=el.tagName;if(t==="SCRIPT"||t==="LINK"||t==="STYLE"||t==="NOSCRIPT")continue;var cs;try{cs=getComputedStyle(el)}catch(e){continue}if(cs.position==="fixed"&&parseInt(cs.zIndex,10)>=9000)el.remove();}}purge();document.addEventListener("DOMContentLoaded",function(){purge();try{new MutationObserver(purge).observe(document.body,{childList:true})}catch(e){}setInterval(purge,3000)});})();</script>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DeepSeek Harness Pro · 管理后台</title>
<style>
:root{--bg:#f4f5f7;--card:#fff;--line:#e5e7eb;--line2:#eef0f3;--text:#111827;--muted:#6b7280;--faint:#9ca3af;--primary:#2563eb;--primary-d:#1d4ed8;--primary-soft:#eff6ff;--danger:#dc2626;--danger-soft:#fef2f2;--ok:#059669;--soft:#f9fafb}
*{box-sizing:border-box}
body{margin:0;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--text)}
button,input,textarea,select{font:inherit}
a{color:var(--primary)}
.layout{display:flex;min-height:100vh}
/* 侧边栏 */
.side{width:224px;flex:0 0 224px;background:#101827;color:#cbd5e1;display:flex;flex-direction:column;position:sticky;top:0;height:100vh}
.side .brand{padding:22px 20px;border-bottom:1px solid #1f2a3a}
.side .brand b{display:block;color:#fff;font-size:15px;letter-spacing:.3px}
.side .brand span{font-size:11px;color:#64748b}
.nav{padding:12px 10px;flex:1;overflow:auto}
.nav button{display:block;width:100%;text-align:left;background:transparent;border:0;color:#94a3b8;padding:10px 12px;border-radius:8px;cursor:pointer;margin-bottom:2px;font-size:13px}
.nav button:hover{background:#1a2434;color:#e2e8f0}
.nav button.active{background:var(--primary);color:#fff}
.nav button small{display:block;color:inherit;opacity:.6;font-size:11px;font-weight:400;margin-top:1px}
.nav button.active small{opacity:.85}
.side .foot{padding:14px 20px;border-top:1px solid #1f2a3a;font-size:11px;color:#64748b}
.side .foot button{background:transparent;border:1px solid #334155;color:#94a3b8;border-radius:6px;padding:5px 10px;cursor:pointer;font-size:12px;width:100%}
/* 主区 */
.main{flex:1;min-width:0}
.topbar{display:none;align-items:center;gap:10px;padding:12px 16px;background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:4}
.topbar b{font-size:14px}
.topbar .spacer{flex:1}
.wrap{max-width:1040px;margin:0 auto;padding:28px 26px 80px}
.page{display:none}
.page.active{display:block}
.page-head{margin-bottom:18px}
.page-head h2{margin:0;font-size:20px;font-weight:650}
.page-head p{margin:6px 0 0;color:var(--muted);font-size:13px}
/* 卡片 */
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:16px;box-shadow:0 1px 2px rgba(16,24,40,.03)}
.card h3{margin:0 0 4px;font-size:15px;font-weight:600}
.card>.lead{margin:0 0 16px;color:var(--muted);font-size:12px}
.divider{height:1px;background:var(--line2);margin:18px 0}
/* 字段 */
.field{margin-bottom:16px}
.field:last-child{margin-bottom:0}
.field label{display:block;font-size:13px;font-weight:550;margin-bottom:3px}
.field .desc{display:block;color:var(--muted);font-size:12px;line-height:1.55;margin-bottom:7px}
.field input,.field textarea,.field select,.input{width:100%;background:#fff;border:1px solid #d1d5db;border-radius:8px;padding:9px 11px;outline:none;color:var(--text);font-size:13px}
.field input:focus,.field textarea:focus,.field select:focus,.input:focus{border-color:var(--primary);box-shadow:0 0 0 3px rgba(37,99,235,.1)}
.field textarea{min-height:120px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
.field .mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
@media(max-width:760px){.grid2{grid-template-columns:1fr}}
/* 按钮 */
.btn{background:var(--primary);color:#fff;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;font-size:13px;font-weight:550}
.btn:hover{background:var(--primary-d)}
.btn.ghost{background:#fff;border:1px solid #d1d5db;color:var(--text)}
.btn.ghost:hover{background:var(--soft)}
.btn.danger{background:#fff;border:1px solid #fecaca;color:var(--danger)}
.btn.danger:hover{background:var(--danger-soft)}
.btn.sm{padding:5px 10px;font-size:12px;border-radius:6px}
.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px}
/* 提示条 */
.note{background:var(--primary-soft);border:1px solid #dbeafe;color:#1e40af;border-radius:8px;padding:10px 13px;font-size:12px;margin-bottom:16px}
.note.warn{background:#fffbeb;border-color:#fde68a;color:#92400e}
/* 统计 */
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px}
.stat b{display:block;font-size:23px;font-weight:650;line-height:1.2}
.stat span{color:var(--muted);font-size:12px}
/* 表格 */
.tablewrap{overflow:auto;border:1px solid var(--line2);border-radius:10px}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--line2);vertical-align:top}
th{background:var(--soft);color:var(--muted);font-weight:550;font-size:12px;white-space:nowrap}
tr:last-child td{border-bottom:0}
td .mono,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
.empty{text-align:center;color:var(--faint);padding:26px;font-size:13px}
.toolbar{display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap}
.toolbar .input{width:auto;flex:1;min-width:200px}
/* 折叠配置卡 */
.cfg{border:1px solid var(--line);border-radius:10px;margin-bottom:12px;overflow:hidden}
.cfg>.hd{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--soft);cursor:pointer}
.cfg>.hd b{font-size:13px}
.cfg>.hd .tag{font-size:11px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:1px 8px}
.cfg>.hd .spacer{flex:1}
.cfg>.bd{padding:16px 14px;display:none}
.cfg.open>.bd{display:block}
/* 充值/配额行 */
.kvrow{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--line2);flex-wrap:wrap}
.kvrow:last-child{border-bottom:0}
.kvrow .grow{flex:1;min-width:120px}
.badge{font-size:11px;border-radius:999px;padding:1px 8px;background:var(--soft);color:var(--muted);border:1px solid var(--line)}
.badge.on{background:#ecfdf5;color:var(--ok);border-color:#a7f3d0}
.badge.off{background:var(--danger-soft);color:var(--danger);border-color:#fecaca}
.rowacts{white-space:normal}
.rowacts .btn{margin:2px 4px 2px 0}
/* 抽屉 */
.backdrop{position:fixed;inset:0;background:rgba(15,23,42,.45);display:none;z-index:8}
.drawer{position:fixed;top:0;right:0;height:100%;width:min(560px,100%);background:#fff;box-shadow:-8px 0 30px rgba(0,0,0,.12);transform:translateX(100%);transition:transform .2s ease;z-index:9;overflow:auto;padding:22px}
.drawer.open{transform:none}
.drawer h3{margin:0 0 16px;font-size:17px}
/* 登录 */
.loginbox{max-width:380px;margin:9vh auto}
.loginbox .card{padding:28px}
.loginbox h2{margin:0 0 6px;font-size:20px}
.loginbox p{margin:0 0 20px;color:var(--muted);font-size:13px}
.err{color:var(--danger);font-size:12px;min-height:18px;margin-top:10px}
/* toast */
.toast{position:fixed;bottom:26px;left:50%;transform:translateX(-50%) translateY(12px);background:#111827;color:#fff;padding:10px 18px;border-radius:999px;font-size:13px;opacity:0;transition:.2s;pointer-events:none;z-index:20}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.toast.err{background:var(--danger)}
</style>
</head>
<body>
<div class="layout">
  <aside class="side">
    <div class="brand"><b>DeepSeek Harness Pro</b><span>管理后台 · 明文数据</span></div>
    <nav class="nav" id="nav">
      <button data-page="dash" class="active">总览<small>平台运行状态一览</small></button>
      <button data-page="users">用户配置<small>账号、AI额度、用量、存储，全部在这</small></button>
      <button data-page="redeem">卡密<small>生成、导出、停用兑换码</small></button>
      <button data-page="software">软件配置<small>启动公告、平台信息（可视化）</small></button>
      <button data-page="ai">AI 与计费<small>上游线路与扣费规则</small></button>
      <button data-page="storage">网络存储<small>WebDAV 全局配置</small></button>
      <button data-page="app">服务地址<small>下发给 App 的地址</small></button>
      <button data-page="update">更新清单<small>APK 版本与下载地址</small></button>
      <button data-page="usage">使用统计<small>近 30 天匿名记录</small></button>
    </nav>
    <div class="foot"><button id="logout">退出登录</button></div>
  </aside>

  <div class="main">
    <div class="topbar"><b>DeepSeek Harness Pro · 管理后台</b><div class="spacer"></div><button class="btn ghost sm" id="logoutTop">退出</button></div>

    <div id="loginView" class="loginbox">
      <div class="card">
        <h2>管理员登录</h2>
        <p>输入后台账号和密码。登录状态保持 12 小时。</p>
        <div class="field"><label for="lgUser">账号</label><span class="desc">后台管理员账号，可在「服务地址 → 管理员账号」中修改。</span><input id="lgUser" autocomplete="username" value="admin"></div>
        <div class="field"><label for="lgPass">密码</label><span class="desc">后台管理员密码，默认 admin@2026，建议登录后修改。</span><input id="lgPass" type="password" autocomplete="current-password"></div>
        <button class="btn" id="loginBtn" style="width:100%">登录</button>
        <div class="err" id="loginErr"></div>
      </div>
    </div>

    <div id="appView" class="wrap" style="display:none">

      <!-- 总览 -->
      <section class="page active" data-page="dash">
        <div class="page-head"><h2>总览</h2><p>平台关键数据一览。数据为明文存储在 Cloudflare D1，仅保留最近 30 天的统计明细。</p></div>
        <div class="stats">
          <div class="stat"><b id="sUsers">—</b><span>注册用户</span></div>
          <div class="stat"><b id="sSnaps">—</b><span>已保存配置</span></div>
          <div class="stat"><b id="sAiCalls">—</b><span>AI 调用次数</span></div>
          <div class="stat"><b id="sAiCost">—</b><span>累计消耗积分</span></div>
        </div>
        <div class="card">
          <h3>快速开始</h3>
          <p class="lead">按左侧菜单管理平台的各个部分。</p>
          <div class="note">使用顺序：① 在「软件配置」设置启动公告与平台信息 → ② 在「AI 与计费」配置上游线路和计费方式 → ③ 在「用户配置」管理每个用户的 AI 额度、禁用、用量与存储 → ④ 在「服务地址」修改管理员密码 → ⑤ 在「更新清单」确认 APK 下载地址。用户相关操作全部集中在「用户配置」一个页面。</div>
          <div class="note warn">所有账号、密码、配置快照均以明文保存。请勿填入不希望运营方看到的内容。</div>
        </div>
      </section>

      <!-- 用户 -->
      <section class="page" data-page="users">
        <div class="page-head"><h2>用户配置</h2><p>所有与用户相关的操作都在这一个页面：AI 额度、禁用账号、查看/编辑 AI 用量、网络存储容量、账号密码与云端配置。点每行右侧的按钮即可操作。</p></div>
        <div class="card">
          <div class="toolbar">
            <input class="input" id="uSearch" placeholder="按邮箱或 ID 搜索">
            <button class="btn ghost sm" id="uRefresh">刷新</button>
          </div>
          <div class="tablewrap">
            <table><thead><tr><th>邮箱</th><th>状态</th><th>AI 额度</th><th>注册时间</th><th>配置版本</th><th>操作</th></tr></thead>
            <tbody id="uRows"></tbody></table>
          </div>
          <div class="empty" id="uEmpty" style="display:none">暂无用户。用户在 App 内注册后会出现在这里。</div>
        </div>
      </section>


      <!-- 卡密 -->
      <section class="page" data-page="redeem">
        <div class="page-head"><h2>卡密</h2><p>生成、导出、停用兑换码。三种类型：AI 额度、会员天数、网络存储空间。卡密由 App 内「账号与同步 › 卡密兑换」使用。</p></div>
        <div class="stats">
          <div class="stat"><b id="rcTotal">—</b><span>总生成</span></div>
          <div class="stat"><b id="rcUnused">—</b><span>未使用</span></div>
          <div class="stat"><b id="rcUsed">—</b><span>已使用</span></div>
          <div class="stat"><b id="rcDisabled">—</b><span>已停用</span></div>
        </div>

        <div class="card">
          <h3>生成卡密</h3>
          <p class="lead">每张卡密只对应一种类型。生成后会立刻显示可复制的明文，请及时保存——卡密不加密存储，但列表里只展示分组格式。</p>
          <div class="grid2">
            <div class="field"><label>类型</label><span class="desc">决定兑换后给用户加什么。</span>
              <select id="rcKind">
                <option value="credits">AI 额度（点）</option>
                <option value="days">会员天数（天）</option>
                <option value="storage">存储空间（MB）</option>
              </select>
            </div>
            <div class="field"><label>适用范围</label><span class="desc">限定额度只能花在某个分组 / 模型上；会员与存储卡不支持。</span>
              <select id="rcScope">
                <option value="all">全站通用</option>
                <option value="group">指定分组</option>
                <option value="model">指定模型</option>
              </select>
            </div>
            <div class="field" id="rcScopeWrap" style="display:none"><label>范围值</label><span class="desc">分组从「计费规则」里选，模型名可直接填。</span>
              <input id="rcScopeVal" list="rcScopeList" placeholder="分组 id 或模型名">
              <datalist id="rcScopeList"></datalist>
            </div>
            <div class="field"><label>每张数量</label><span class="desc">额度填点数；会员填天数；存储填 MB（1024 = 1GB）。</span><input id="rcAmount" value="100" inputmode="numeric"></div>
            <div class="field"><label>生成张数</label><span class="desc">单次最多 500 张。</span><input id="rcCount" value="10" inputmode="numeric"></div>
            <div class="field"><label>卡密长度</label><span class="desc">8–32 位，默认 12 位，去掉易混的 I/O/0/1。</span><input id="rcLen" value="12" inputmode="numeric"></div>
            <div class="field"><label>前缀（可选）</label><span class="desc">例如 VIP，方便按活动区分。</span><input id="rcPrefix" placeholder="VIP"></div>
            <div class="field"><label>卡密有效期（天）</label><span class="desc">0 表示长期有效。与会员时长无关，只是这张卡本身能不能再兑换。</span><input id="rcExp" value="0" inputmode="numeric"></div>
          </div>
          <div class="field"><label>备注</label><span class="desc">只给后台看，例如「双十一活动」。</span><input id="rcNote" placeholder="双十一活动"></div>
          <div class="actions"><button class="btn" id="rcGen">生成</button><button class="btn ghost" id="rcCopy">复制本次结果</button></div>
          <div class="field" id="rcOutput" style="display:none"><label>生成结果</label><span class="desc">每行一张，可直接复制发给用户。</span><textarea id="rcOutText" spellcheck="false" style="min-height:150px"></textarea></div>
        </div>

        <div class="card">
          <h3>购买链接与兑换开关</h3>
          <p class="lead">App 兑换页里的「购买卡密」按钮会打开这个链接。留空则 App 不显示购买按钮。关闭兑换开关后，用户提交卡密会直接失败，已发出的卡密仍可保留。</p>
          <div class="field"><label>购买链接</label><span class="desc">填完整地址，例如 https://shop.example.com/dshp 。</span><input id="rcShop" placeholder="https://"></div>
          <div class="field"><label>页内说明</label><span class="desc">显示在 App 兑换页购买按钮下面的一行小字。</span><input id="rcShopNote" placeholder="购买后自动发货，卡密可在 1 分钟内使用"></div>
          <div class="field"><label>兑换开关</label><span class="desc">关闭后 App 仍能看到入口，但提交会提示未开放。</span>
            <select id="rcEnabled"><option value="1">开放</option><option value="0">关闭</option></select>
          </div>
          <div class="actions"><button class="btn" id="rcSave">保存设置</button></div>
        </div>

        <div class="card">
          <h3>卡密列表</h3>
          <div class="toolbar">
            <select id="rcStatus"><option value="all">全部</option><option value="unused">未使用</option><option value="used">已使用</option><option value="disabled">已停用</option></select>
            <input class="input" id="rcSearch" placeholder="搜索卡密">
            <button class="btn ghost sm" id="rcReload">刷新</button>
            <button class="btn ghost sm" id="rcExport">导出 CSV</button>
          </div>
          <div class="tablewrap">
            <table><thead><tr><th>卡密</th><th>类型</th><th>数量</th><th>批次</th><th>状态</th><th>使用时间</th><th>操作</th></tr></thead>
            <tbody id="rcRows"></tbody></table>
          </div>
          <div class="empty" id="rcEmpty" style="display:none">还没有卡密。在上面生成一批就会出现在这里。</div>
        </div>
      </section>

      <!-- 软件配置 -->
      <section class="page" data-page="software">
        <div class="page-head"><h2>软件配置</h2><p>可视化配置 App 的启动公告与平台信息，保存后立即下发给 App，无需重新打包。</p></div>
        <div class="card">
          <h3>启动公告</h3>
          <p class="lead">开启后，App 每次启动会按需弹出这条公告。修改「版本号」可让已看过的用户再次看到。</p>
          <div class="grid2">
            <div class="field"><label>启用公告</label><span class="desc">关闭则 App 不弹公告。</span><select id="swEnable"><option value="1">启用</option><option value="0">关闭</option></select></div>
            <div class="field"><label>公告版本</label><span class="desc">改动它可让已看过的用户重新弹出。</span><input id="swVersion" value="1"></div>
            <div class="field"><label>标题</label><span class="desc">弹窗标题。</span><input id="swTitle" placeholder="例如：版本更新说明"></div>
            <div class="field"><label>确认按钮文字</label><span class="desc">留空则使用 App 默认「知道了」。</span><input id="swConfirm" placeholder="知道了"></div>
          </div>
          <div class="field"><label>公告内容</label><span class="desc">支持多行文本，直接展示给用户。</span><textarea id="swBody" spellcheck="false" style="min-height:140px" placeholder="在这里写公告内容…"></textarea></div>
          <div class="field"><label>弹出频率</label><span class="desc">「同一版本仅一次」会记住用户看过的版本；「每次启动」则每次打开都弹。</span><select id="swOnce"><option value="1">同一版本仅一次（推荐）</option><option value="0">每次启动都弹出</option></select></div>
          <div class="actions"><button class="btn" id="swSave">保存公告</button><button class="btn ghost" id="swPreview">预览效果</button></div>
        </div>
        <div class="card">
          <h3>平台信息</h3>
          <p class="lead">展示在 App「关于 / 平台」中，随启动一起下发。</p>
          <div class="grid2">
            <div class="field"><label>平台名称</label><span class="desc">显示在 App 的平台名称。</span><input id="swPlatName" value="DeepSeek Harness Pro"></div>
            <div class="field"><label>客服 / 支持链接</label><span class="desc">用户可在 App 内打开的网址，留空则不显示。</span><input id="swSupport" placeholder="https://..."></div>
          </div>
          <div class="field"><label>平台备注</label><span class="desc">一段简短说明，展示在平台信息里。</span><input id="swPlatNote"></div>
          <div class="actions"><button class="btn" id="swSavePlat">保存平台信息</button></div>
        </div>
      </section>

      <!-- AI -->
      <section class="page" data-page="ai">
        <div class="page-head"><h2>AI 与计费</h2><p>平台 AI 是一个通用中转站：后台只维护上游线路，模型由网关实时汇总，App 与第三方程序都能直接调用。用户额度与充值请到「用户配置」页。</p></div>

        <div class="card">
          <h3>中转站地址</h3>
          <p class="lead">任何支持 OpenAI / OpenAI Responses / Anthropic 协议的程序，把下面的地址填入 Base URL，密钥填「平台账号令牌」，即可直接调用。模型列表由网关在请求时向各线路的上游实时获取，后台不保存、不缓存任何模型。</p>
          <div class="grid2">
            <div class="field"><label>OpenAI / Responses Base URL</label><span class="desc">例如 OpenAI SDK 的 base_url，请求路径为 /v1/chat/completions 与 /v1/responses。</span><input id="gwBase" readonly></div>
            <div class="field"><label>Anthropic Base URL</label><span class="desc">Anthropic SDK 的 base_url，请求路径为 /v1/messages。</span><input id="gwBaseA" readonly></div>
            <div class="field"><label>模型列表</label><span class="desc">GET 该地址返回全部可用模型（OpenAI 格式，也兼容 Anthropic SDK 的 models.list）。</span><input id="gwModels" readonly></div>
            <div class="field"><label>鉴权方式</label><span class="desc">Authorization: Bearer 平台令牌，或 Anthropic 客户端的 x-api-key。</span><input readonly value="Bearer 平台令牌 / x-api-key"></div>
          </div>
        </div>

        <div class="card">
          <h3>运行模式与计费</h3>
          <p class="lead">决定平台 AI 如何选线路、如何扣积分。</p>
          <div class="grid2">
            <div class="field"><label>Auto 自动模式</label><span class="desc">开启后，App 使用 AI 时会依次尝试所有启用的线路，直到某条成功；关闭时由 App 指定某一条线路。</span>
              <select id="aiAuto"><option value="0">关闭 — 使用 App 指定线路</option><option value="1">开启 — 依次尝试全部线路</option></select></div>
            <div class="field"><label>计费方式</label><span class="desc">选择积分如何扣除。修改后对之后的请求生效。</span>
              <select id="aiMode" onchange="toggleBilling()">
                <option value="per_request">按次 — 每次请求固定扣积分</option>
                <option value="per_token">按 Token — 按实际用量扣</option>
                <option value="per_time">按时间 — 按请求时长扣</option>
                <option value="free">免费 — 不扣积分</option>
              </select></div>
          </div>
          <div class="divider"></div>
          <div class="grid2" id="billBox">
            <div class="field" data-bill="per_request"><label>每次请求扣多少积分</label><span class="desc">用户每发起一次 AI 请求就扣除该积分，简单可控，推荐新手使用。</span><input id="aiPerReq" type="number" min="0" value="1"></div>
            <div class="field" data-bill="per_token" style="display:none"><label>每多少 Token 为一个计费单位</label><span class="desc">按上游返回的实际 Token（输入+输出）计费，向上取整。例如填 1000 表示每千 Token 结算一次。</span><input id="aiTokUnit" type="number" min="1" value="1000"></div>
            <div class="field" data-bill="per_token" style="display:none"><label>每个单位扣多少积分</label><span class="desc">每个计费单位扣除的积分，可填小数（如 0.5）。不足一个单位按一个单位算。</span><input id="aiTokPrice" type="number" min="0" step="0.01" value="1"></div>
            <div class="field" data-bill="per_time" style="display:none"><label>每多少秒为一个计费单位</label><span class="desc">按单次请求耗时计费，向上取整。例如填 60 表示每分钟结算一次。</span><input id="aiTimeUnit" type="number" min="1" value="60"></div>
            <div class="field" data-bill="per_time" style="display:none"><label>每个单位扣多少积分</label><span class="desc">每个时间单位扣除的积分，可填小数。</span><input id="aiTimePrice" type="number" min="0" step="0.01" value="1"></div>
          </div>
          <div class="divider"></div>
          <div class="grid2">
            <div class="field"><label>每人每天免费额度</label><span class="desc">按自然日（东八区）计算：先用这份额度抵扣，用满后才扣余额；填 0 关闭。对所有计费方式生效。</span><input id="aiDailyFree" type="number" min="0" value="0"></div>
            <div class="field"><label>1 点折合多少元</label><span class="desc">只影响用户中心和价目表上的「≈¥」显示，不影响真实扣费。留空则按当前计价自动推导（1 点 = 计费单位的市场价，约 ¥10 / 百万 token）。</span><input id="aiPointValue" type="number" min="0" step="0.0001" placeholder="自动"></div>
          </div>
          <div class="divider"></div>
          <div class="field"><label>完全免费的模型</label><span class="desc">一行一个模型名（也可用逗号分隔）。名单内的模型不扣积分、不占上面的每日免费额度，余额为 0 的用户也能调用；其余模型照常计费。留空表示没有免费模型。</span><textarea id="aiFreeModels" rows="3" placeholder="glm-4.7-flash" style="width:100%;box-sizing:border-box;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;resize:vertical"></textarea></div>
          <div class="divider"></div>
          <div class="field">
            <label>模型并发上限</label>
            <span class="desc">按模型限制同时打给上游的请求数：超出的请求在平台内排队等位，排队期间不产生 Token、不扣积分。不在名单里的模型不限制并发。免费池并发很小，配 1~2 最稳。</span>
            <div id="aiConcList" style="margin:10px 0 8px;display:flex;flex-direction:column;gap:6px"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <input id="aiConcModel" placeholder="模型名，如 glm-4.7-flash" style="flex:1;min-width:180px;box-sizing:border-box;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit">
              <input id="aiConcMax" type="number" min="1" max="64" value="1" title="最大并发" style="width:96px;box-sizing:border-box;font-size:13px;padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit">
              <button class="btn ghost" id="aiConcAdd" type="button">添加</button>
            </div>
          </div>
          <div class="field"><label>排队最长等待（秒）</label><span class="desc">超出并发上限的请求最多等这么久（队列长度上限是并发的 3 倍，排满即提示人多）。拿到并发位后，上游 429/5xx 还会在请求内自动重试 20 秒。填 0 表示不排队、直接提示稍后再试。</span><input id="aiFreeQueueSec" type="number" min="0" max="90" value="30"></div>
          <div class="divider"></div>
          <div class="field">
            <label>限时免费模型</label>
            <span class="desc">给暂时免费的模型设定到期时间（按北京时间）。到期后由每天凌晨的清理任务自动移除，无需手动处理；留空到期时间表示长期有效。</span>
            <div id="aiFreeTempList" style="margin:10px 0 8px;display:flex;flex-direction:column;gap:6px"></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <input id="aiFreeTempModel" placeholder="模型名，如 spark-x2.6-4b" style="flex:1;min-width:180px;box-sizing:border-box;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit">
              <input id="aiFreeTempTime" type="datetime-local" style="box-sizing:border-box;font-size:13px;padding:7px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit">
              <button type="button" class="btn ghost" id="aiFreeTempAdd" style="padding:8px 16px">添加</button>
            </div>
          </div>
          <div class="note" id="freeNote" style="display:none">免费模式：所有用户调用平台 AI 均不扣积分，适合推广期。</div>
          <div class="actions"><button class="btn" id="aiSaveMode">保存模式与计费</button></div>
        </div>

        <div class="card">
          <h3>上游线路</h3>
          <p class="lead">每条线路 = 一个上游 AI 接口。可添加多条实现备用 / Auto 切换。点击线路标题展开编辑。</p>
          <div id="aiCfgs"></div>
          <div class="actions"><button class="btn ghost" id="aiAdd">+ 添加线路</button><button class="btn" id="aiSaveCfgs">保存全部线路</button></div>
        </div>

        <div class="card">
          <h3>被自动下架的模型</h3>
          <p class="lead">上游返回 404 的模型会被临时记下来，7 天内不再下发给用户。上游修好后可以在这里提前恢复，不用等过期。</p>
          <div id="aiDeadBox" style="font-size:13px"></div>
          <div class="actions"><button class="btn ghost" id="aiDeadClear">全部恢复</button></div>
        </div>

        <div class="note">用户充值 / 积分额度已统一移到「用户配置」页面，在对应行点「AI 额度」即可操作。</div>
      </section>

      <!-- 存储 -->
      <section class="page" data-page="storage">
        <div class="page-head"><h2>网络存储</h2><p>配置平台网络存储（WebDAV）。用户文件按账号隔离，App 与平台 AI 都可通过 API 操作。</p></div>
        <div class="card">
          <h3>WebDAV 配置</h3>
          <p class="lead">所有信息明文存储。修改后保存即可。</p>
          <div class="grid2">
            <div class="field"><label>WebDAV 地址</label><span class="desc">WebDAV 服务根地址，例如 https://webdav.example.com/webdav</span><input id="stUrl" placeholder="https://..."></div>
            <div class="field"><label>账号</label><span class="desc">WebDAV 登录用户名。</span><input id="stUser"></div>
            <div class="field"><label>密码（明文）</label><span class="desc">WebDAV 登录密码，明文保存。</span><input id="stPass"></div>
            <div class="field"><label>根目录</label><span class="desc">在网盘中存放平台文件的目录名，默认 hpsp-cloud。</span><input id="stRoot" placeholder="hpsp-cloud"></div>
            <div class="field"><label>默认容量（MB）</label><span class="desc">新用户的默认空间大小；0 表示不限制。单个用户可在下方单独设置。</span><input id="stQuota" type="number" min="0" placeholder="100"></div>
            <div class="field"><label>启用</label><span class="desc">关闭后 App 的网络存储功能不可用。</span><select id="stEnabled"><option value="1">启用</option><option value="0">关闭</option></select></div>
          </div>
          <div class="actions"><button class="btn" id="stSave">保存存储配置</button></div>
        </div>
        <div class="card">
          <h3>用户容量与用量</h3>
          <p class="lead">查看每个用户已用空间，设置个人容量（MB，0 = 不限制）。</p>
          <div id="stUsers"></div>
        </div>
      </section>

      <!-- 服务地址 -->
      <section class="page" data-page="app">
        <div class="page-head"><h2>服务地址</h2><p>这里配置的地址会下发给 App，覆盖 App 内置默认值。保存后 App 下次启动生效。</p></div>
        <div class="card">
          <h3>App 服务地址配置</h3>
          <p class="lead">JSON 格式，包含同步服务、AI、存储等服务地址。改完点保存。</p>
          <div class="field"><label>配置（JSON）</label><span class="desc">键名保持原有结构即可，不要删除已有字段。</span><textarea id="cfgApp" spellcheck="false"></textarea></div>
          <div class="actions"><button class="btn" id="cfgAppSave">保存服务地址配置</button></div>
        </div>
        <div class="card">
          <h3>管理员账号与密码</h3>
          <p class="lead">修改后台登录用的账号和密码，保存后需用新凭据重新登录。</p>
          <div class="grid2">
            <div class="field"><label>账号</label><span class="desc">后台登录用户名。</span><input id="cfgUser"></div>
            <div class="field"><label>密码</label><span class="desc">后台登录密码，明文保存，请妥善保管。</span><input id="cfgPass"></div>
          </div>
          <div class="actions"><button class="btn" id="cfgAdminSave">保存管理员账号密码</button></div>
        </div>
      </section>

      <!-- 更新清单 -->
      <section class="page" data-page="update">
        <div class="page-head"><h2>更新清单</h2><p>App 内更新检查读取这份清单，决定最新版本、更新说明和 APK 下载地址。</p></div>
        <div class="note">APK 下载地址指向公开的 GitHub Release 直链。修改版本号 / SHA256 / size 后保存即生效；App 会据此判断是否提示更新。</div>
        <div class="card">
          <h3>更新清单（JSON）</h3>
          <p class="lead">包含 version、notes、assets.arm64.url / size / sha256 等字段。</p>
          <div class="field"><label>清单内容（JSON）</label><span class="desc">务必保证 JSON 合法，保存前可先在JSON校验工具里检查。</span><textarea id="cfgUpdate" spellcheck="false" style="min-height:260px"></textarea></div>
          <div class="actions"><button class="btn" id="cfgUpdateSave">保存更新清单</button></div>
        </div>
      </section>

      <!-- 统计 -->
      <section class="page" data-page="usage">
        <div class="page-head"><h2>使用统计</h2><p>匿名使用记录与 AI 用量。明文存储；请求日志保留 7 天、AI 用量明细保留 30 天，每天 04:00 自动清理过期数据。</p></div>
        <div class="card">
          <div class="toolbar"><b id="usCount" style="font-size:13px">—</b><span class="muted" style="color:var(--muted);font-size:12px">条记录</span><div style="flex:1"></div><button class="btn ghost sm" id="usRefresh">刷新</button><button class="btn danger sm" id="usClean">立即清理</button></div>
          <div id="clLast" style="font-size:12px;color:var(--muted);margin:0 0 10px">上次自动清理：—</div>
          <div class="tablewrap"><table><thead><tr><th>时间</th><th>事件</th><th>IP</th><th>内容（明文）</th></tr></thead><tbody id="usRows"></tbody></table></div>
        </div>
        <div class="card">
          <div class="toolbar"><b style="font-size:13px">AI 用量与积分消耗</b><div style="flex:1"></div><button class="btn ghost sm" id="aiUsageRefresh">刷新</button></div>
          <div class="tablewrap"><table><thead><tr><th>时间</th><th>用户</th><th>模型</th><th>计费方式</th><th>Token</th><th>耗时</th><th>积分</th></tr></thead><tbody id="aiUsageRows"></tbody></table></div>
        </div>
      </section>

    </div>
  </div>
</div>

<div class="backdrop" id="backdrop"></div>
<aside class="drawer" id="drawer">
  <h3>用户详情</h3>
  <div class="field"><label>用户 ID</label><span class="desc">唯一标识，不可修改。</span><input id="dId" readonly></div>
  <div class="field"><label>邮箱</label><span class="desc">用户登录邮箱，可修改。</span><input id="dEmail"></div>
  <div class="field"><label>密码（明文）</label><span class="desc">用户登录密码，明文显示与保存。</span><input id="dPass"></div>
  <div class="field"><label>积分额度（AI 额度）</label><span class="desc">直接覆盖为该数值，设为 0 表示用完。</span><input id="dCredit" type="number" min="0"></div>
  <div class="field"><label>账号状态</label><span class="desc">禁用后该用户无法登录、无法使用平台 AI。</span><select id="dDisabled"><option value="0">正常</option><option value="1">已禁用</option></select></div>
  <div class="divider"></div>
  <div class="field"><label>AI 用量 / 网络存储</label><span class="desc">在用户列表点「用量」「存储」按钮查看；也可点下方刷新。</span><div class="actions" style="margin:0 0 8px"><button class="btn ghost sm" id="dUsageBtn">刷新用量</button><button class="btn ghost sm" id="dStoreBtn">刷新存储</button></div><div id="dUsage"></div></div>
  <div class="divider"></div>
  <div class="field"><label>云端配置</label><span class="desc">同一份数据两种编辑方式：可视化适合改 API Key 与线路，JSON 明文适合整体粘贴。切换标签不会丢改动。</span>
    <div class="actions" style="margin:8px 0 10px"><button class="btn sm" id="snapTabViz" type="button">可视化</button><button class="btn ghost sm" id="snapTabJson" type="button">JSON 明文</button></div>
    <div id="snapViz">
      <div style="font-size:12px;color:var(--muted);margin:2px 0 6px">AI 密钥（keys）</div>
      <div id="snapKeys"></div>
      <div class="actions" style="margin:6px 0 12px"><button class="btn ghost sm" id="snapKeyAdd" type="button">+ 添加密钥</button></div>
      <div class="field"><label>平台 DeepSeek Key</label><span class="desc">快照里的 deepseekApiKey，留空表示不下发。</span><input id="snapDeepseek" type="password" autocomplete="off" spellcheck="false" placeholder="sk-..."></div>
      <div style="font-size:12px;color:var(--muted);margin:10px 0 6px">提供方线路（providers）</div>
      <div id="snapProviders"></div>
      <div class="actions" style="margin:6px 0 12px"><button class="btn ghost sm" id="snapProvAdd" type="button">+ 添加线路</button></div>
      <div class="field"><label>其它字段（只读）</label><span class="desc">schema、savedAt、settings 等原样保留；要改请切到 JSON 明文。</span><pre id="snapRest" style="max-height:120px;overflow:auto;font-size:11px;white-space:pre-wrap;margin:0"></pre></div>
    </div>
    <div id="snapJson" style="display:none"><textarea id="dSnap" spellcheck="false" style="min-height:220px"></textarea></div>
    <span class="desc" id="dMeta"></span>
  </div>
  <div class="actions">
    <button class="btn" id="dSaveUser">保存账号</button>
    <button class="btn ghost" id="dSaveSnap">保存配置</button>
    <button class="btn ghost" id="dSaveCredit">保存积分</button>
    <button class="btn danger" id="dDelete">删除用户</button>
    <div style="flex:1"></div>
    <button class="btn ghost" id="dClose">关闭</button>
  </div>
</aside>

<div class="toast" id="toast"></div>

<script>
(function(){
  var currentId=null, users=[], aiCfgs=[];
  function $(id){return document.getElementById(id)}
  function toast(msg,isErr){var el=$('toast');el.textContent=msg;el.className='toast show'+(isErr?' err':'');setTimeout(function(){el.className='toast'},2400)}
  function fmt(ts){if(!ts)return '—';if(ts>0&&ts<1e12)ts=ts*1000;var d=new Date(ts);if(isNaN(d.getTime()))return '—';var p=function(n){return String(n).padStart(2,'0')};return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}
  function fmtBytes(n){if(n==null)return '—';if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';if(n<1073741824)return (n/1048576).toFixed(1)+' MB';return (n/1073741824).toFixed(2)+' GB'}
  function req(path,opt){opt=opt||{};opt.credentials='same-origin';opt.headers=Object.assign({'accept':'application/json'},opt.headers||{});if(opt.body&&typeof opt.body!=='string'){opt.headers['content-type']='application/json';opt.body=JSON.stringify(opt.body)}return fetch(path,opt).then(function(res){return res.json().catch(function(){return{}}).then(function(data){if(!res.ok)throw new Error(data.message||('HTTP '+res.status));return data})})}

  /* 登录 */
  function showLogin(){$('loginView').style.display='block';$('appView').style.display='none';document.querySelector('.side').style.display='none';document.querySelector('.topbar').style.display='none'}
  function showApp(){$('loginView').style.display='none';$('appView').style.display='block';document.querySelector('.side').style.display='flex';document.querySelector('.topbar').style.display='none';loadAll()}
  $('loginBtn').addEventListener('click',function(){var u=$('lgUser').value,p=$('lgPass').value;if(!u||!p){$('loginErr').textContent='请填写账号和密码';return}req('/admin/login',{method:'POST',body:{username:u,password:p}}).then(function(){$('lgPass').value='';$('loginErr').textContent='';showApp()}).catch(function(e){$('loginErr').textContent=e.message})});
  $('lgPass').addEventListener('keydown',function(e){if(e.key==='Enter')$('loginBtn').click()});
  function logout(){req('/admin/logout',{method:'POST',body:{}}).then(showLogin).catch(showLogin)}
  $('logout').addEventListener('click',logout);$('logoutTop').addEventListener('click',logout);

  /* 导航 */
  document.querySelectorAll('#nav button').forEach(function(b){b.addEventListener('click',function(){var p=b.getAttribute('data-page');document.querySelectorAll('#nav button').forEach(function(x){x.classList.toggle('active',x===b)});document.querySelectorAll('.page').forEach(function(x){x.classList.toggle('active',x.getAttribute('data-page')===p)});if(p==='users')loadUsers();if(p==='software')loadSoftware();if(p==='ai')loadAi();if(p==='storage')loadStorage();if(p==='app')loadConfig();if(p==='update')loadConfig();if(p==='redeem')loadRedeem();if(p==='usage')loadUsage();if(p==='dash')loadDash()})});

  function loadAll(){loadUsers();loadSoftware();loadDash();req('/admin/api/config').then(loadConfigInto).catch(function(){})}

  /* 卡密 */
  var rcCodes = [];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] }) }
  function loadRedeem() {
    var st = $('rcStatus').value, q = $('rcSearch').value;
    req('/admin/api/redeem?status=' + encodeURIComponent(st) + '&q=' + encodeURIComponent(q)).then(function (d) {
      rcCodes = d.codes || [];
      var s = d.stats || {};
      $('rcTotal').textContent = s.total == null ? '—' : s.total;
      $('rcUnused').textContent = s.unused == null ? '—' : s.unused;
      $('rcUsed').textContent = s.used == null ? '—' : s.used;
      $('rcDisabled').textContent = s.disabled == null ? '—' : s.disabled;
      if (d.settings) {
        $('rcShop').value = d.settings.shopUrl || '';
        $('rcEnabled').value = d.settings.enabled ? '1' : '0';
        $('rcShopNote').value = d.settings.note || '';
      }
      renderRedeem();
    }).catch(function (e) { toast(e.message, true) });
  }
  function renderRedeem() {
    var tb = $('rcRows'); tb.innerHTML = '';
    if (!rcCodes.length) { $('rcEmpty').style.display = 'block'; return }
    $('rcEmpty').style.display = 'none';
    rcCodes.forEach(function (c) {
      var state = c.usedBy ? '已使用' : (c.disabled ? '已停用' : '未使用');
      var tr = document.createElement('tr');
      tr.innerHTML = '<td><code>' + esc(c.pretty) + '</code></td>'
        + '<td>' + esc(c.label) + (c.scopeType && c.scopeType !== 'all' ? '<div style="font-size:11px;color:#ffc454">' + esc(c.scopeType === 'group' ? '限定分组 ' + c.scopeValue : '限定模型 ' + c.scopeValue) + '</div>' : '') + '</td>'
        + '<td>' + esc(c.amount) + ' ' + esc(c.unit) + '</td>'
        + '<td>' + esc(c.batch || '—') + '</td>'
        + '<td>' + state + '</td>'
        + '<td>' + fmt(c.usedAt) + '</td>'
        + '<td><button class="btn ghost sm" data-rc-toggle="' + esc(c.code) + '">' + (c.disabled ? '启用' : '停用') + '</button> '
        + '<button class="btn ghost sm" data-rc-del="' + esc(c.code) + '">删除</button></td>';
      tb.appendChild(tr);
    });
    tb.querySelectorAll('[data-rc-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var code = b.getAttribute('data-rc-toggle');
        var cur = rcCodes.filter(function (x) { return x.code === code })[0];
        req('/admin/api/redeem/' + encodeURIComponent(code), { method: 'PUT', body: { disabled: !cur.disabled } })
          .then(function () { toast('已更新'); loadRedeem() }).catch(function (e) { toast(e.message, true) });
      });
    });
    tb.querySelectorAll('[data-rc-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        var code = b.getAttribute('data-rc-del');
        if (!confirm('删除后无法恢复，确定删掉这张卡？')) return;
        req('/admin/api/redeem/' + encodeURIComponent(code), { method: 'DELETE' })
          .then(function () { toast('已删除'); loadRedeem() }).catch(function (e) { toast(e.message, true) });
      });
    });
  }
  function syncScopeUi() {
    var credits = $('rcKind').value === 'credits';
    if (!credits) $('rcScope').value = 'all';
    $('rcScope').disabled = !credits;
    $('rcScopeWrap').style.display = (!credits || $('rcScope').value === 'all') ? 'none' : '';
  }
  if ($('rcKind')) $('rcKind').addEventListener('change', syncScopeUi);
  if ($('rcScope')) $('rcScope').addEventListener('change', syncScopeUi);
  function loadScopeOptions() {
    req('/admin/api/pricing').then(function (d) {
      var dl = $('rcScopeList'); if (!dl) return;
      dl.innerHTML = '';
      (d.rules || []).forEach(function (r) {
        if (r.kind === 'group') {
          var o = document.createElement('option');
          o.value = r.id; o.label = '分组：' + r.name;
          dl.appendChild(o);
        }
      });
      (d.rules || []).forEach(function (r) {
        if (r.kind === 'model') {
          String(r.pattern || '').split(/[\\n,]/).forEach(function (m) {
            m = m.trim(); if (!m || m.indexOf('*') >= 0) return;
            var o = document.createElement('option'); o.value = m; o.label = '模型：' + m;
            dl.appendChild(o);
          });
        }
      });
    }).catch(function () {});
  }
  syncScopeUi(); loadScopeOptions();
  $('rcGen').addEventListener('click', function () {
    var body = {
      kind: $('rcKind').value,
      amount: Number($('rcAmount').value),
      count: Number($('rcCount').value),
      length: Number($('rcLen').value),
      prefix: $('rcPrefix').value,
      expiresInDays: Number($('rcExp').value),
      note: $('rcNote').value,
      scopeType: $('rcScope').value,
      scopeValue: $('rcScopeVal').value
    };
    if (!(body.amount > 0)) { toast('每张数量要大于 0', true); return }
    $('rcGen').disabled = true;
    req('/admin/api/redeem/batch', { method: 'POST', body: body }).then(function (d) {
      $('rcGen').disabled = false;
      $('rcOutput').style.display = '';
      $('rcOutText').value = d.text || '';
      toast('已生成 ' + (d.codes || []).length + ' 张');
      loadRedeem();
    }).catch(function (e) { $('rcGen').disabled = false; toast(e.message, true) });
  });
  $('rcCopy').addEventListener('click', function () {
    var v = $('rcOutText').value;
    if (!v) { toast('还没有生成结果', true); return }
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { toast('已复制') }).catch(function () { toast('复制失败，请手动选中', true) });
    else { $('rcOutText').select(); document.execCommand('copy'); toast('已复制') }
  });
  $('rcSave').addEventListener('click', function () {
    req('/admin/api/redeem/settings', { method: 'PUT', body: { shopUrl: $('rcShop').value, note: $('rcShopNote').value, enabled: $('rcEnabled').value === '1' } })
      .then(function (d) { toast('已保存，App 下次打开即生效'); if (d.settings) $('rcShopNote').value = d.settings.note || '' })
      .catch(function (e) { toast(e.message, true) });
  });
  $('rcReload').addEventListener('click', loadRedeem);
  $('rcStatus').addEventListener('change', loadRedeem);
  $('rcSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') loadRedeem() });
  $('rcExport').addEventListener('click', function () {
    var st = $('rcStatus').value;
    window.location.href = '/admin/api/redeem/export?status=' + encodeURIComponent(st);
  });

  /* 总览 */
  function loadDash(){req('/admin/api/users').then(function(d){users=d.users||[];$('sUsers').textContent=users.length;$('sSnaps').textContent=users.filter(function(u){return!!u.snapshot}).length}).catch(function(){});req('/admin/api/ai-usage').then(function(d){var rows=d.usage||[];$('sAiCalls').textContent=rows.length;var cost=0;rows.forEach(function(r){cost+=Number(r.cost||0)});$('sAiCost').textContent=cost}).catch(function(){})}

  /* 用户 */
  function loadUsers(){req('/admin/api/users').then(function(d){users=d.users||[];renderUsers()}).catch(function(e){toast(e.message,true)})}
  function renderUsers(){var term=($('uSearch').value||'').trim().toLowerCase();var list=users.filter(function(u){return !term||(u.email||'').toLowerCase().indexOf(term)>=0||(u.id||'').toLowerCase().indexOf(term)>=0});var body=$('uRows');body.innerHTML='';list.forEach(function(u){var tr=document.createElement('tr');function c(t,m){var td=document.createElement('td');if(m)td.className='mono';td.textContent=t==null?'—':t;tr.appendChild(td)}c(u.email||'—',true);
    var tdS=document.createElement('td');var sb=document.createElement('span');sb.className='badge '+(u.disabled?'off':'on');sb.textContent=u.disabled?'已禁用':'正常';tdS.appendChild(sb);tr.appendChild(tdS);
    c(u.balance!=null?u.balance:0);c(fmt(u.createdAt));c(u.version?String(u.version):'—');
    var td=document.createElement('td');td.className='rowacts';
    function btn(label,fn,cls){var b=document.createElement('button');b.className='btn '+(cls||'ghost')+' sm';b.textContent=label;b.onclick=fn;td.appendChild(b);return b}
    btn('AI额度',function(){openUser(u.id,true)});
    btn('用量',function(){openUser(u.id);setTimeout(function(){loadUserAiUsage(u.id)},60)});
    btn('存储',function(){openUser(u.id);setTimeout(function(){loadUserStorage(u.id)},60)});
    btn(u.disabled?'启用':'禁用',function(){if(!confirm('确定'+(u.disabled?'启用':'禁用')+'该用户？'))return;req('/admin/api/users/'+encodeURIComponent(u.id)+'/disable',{method:'PUT',body:{disabled:!u.disabled}}).then(function(){toast('已'+(u.disabled?'启用':'禁用'));loadUsers()}).catch(function(e){toast(e.message,true)})},u.disabled?'':'danger');
    btn('编辑',function(){openUser(u.id)});
    tr.appendChild(td);body.appendChild(tr)});$('uEmpty').style.display=list.length?'none':'block'}
  $('uSearch').addEventListener('input',renderUsers);$('uRefresh').addEventListener('click',loadUsers);
  /* 云端配置：可视化 / JSON 双视图 */
  var snapObj=null, snapTab='viz';
  function snapNormalize(o){
    if(!o||typeof o!=='object'||Array.isArray(o))o={};
    if(!o.keys||typeof o.keys!=='object'||Array.isArray(o.keys))o.keys={};
    if(!Array.isArray(o.providers))o.providers=[];
    return o;
  }
  function snapModelId(m){return typeof m==='string'?m:((m&&typeof m==='object'&&m.id)||'')}
  function snapShowTab(name){
    snaptab_apply(name);
  }
  function snaptab_apply(name){
    snapTab=name;
    var viz=name==='viz';
    $('snapViz').style.display=viz?'':'none';
    $('snapJson').style.display=viz?'none':'';
    $('snapTabViz').className='btn sm'+(viz?'':' ghost');
    $('snapTabJson').className='btn sm'+(viz?' ghost':'');
    if(viz)snapRender();
  }
  function snapRender(){
    if(!snapObj)snapObj=snapNormalize(null);
    var keys=Object.keys(snapObj.keys||{});
    var box=$('snapKeys');
    box.innerHTML='';
    if(!keys.length){
      var empty=document.createElement('div');
      empty.className='desc';
      empty.style.padding='4px 0';
      empty.textContent='还没有保存任何密钥。';
      box.appendChild(empty);
    }
    keys.forEach(function(id){
      var row=document.createElement('div');
      row.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0;flex-wrap:wrap';
      var name=document.createElement('input');
      name.value=id;
      name.placeholder='线路 id';
      name.style.width='152px';
      name.style.fontSize='12px';
      name.title='对应 providers 里的 route，也是密钥库的 id';
      name.spellcheck=false;
      name.onchange=function(){
        var nv=name.value.trim();
        if(!nv||nv===id){name.value=id;return}
        if(Object.prototype.hasOwnProperty.call(snapObj.keys,nv)){toast('该 id 已存在',true);name.value=id;return}
        var v=snapObj.keys[id];
        delete snapObj.keys[id];
        snapObj.keys[nv]=v;
        snapRender();
      };
      var val=document.createElement('input');
      val.type='password';
      val.value=snapObj.keys[id]||'';
      val.placeholder='API Key';
      val.autocomplete='off';
      val.spellcheck=false;
      val.style.flex='1';
      val.style.minWidth='120px';
      val.oninput=function(){snapObj.keys[id]=val.value};
      var eye=document.createElement('button');
      eye.type='button';
      eye.className='btn ghost sm';
      eye.textContent='显示';
      eye.onclick=function(){
        if(val.type==='password'){val.type='text';eye.textContent='隐藏'}
        else{val.type='password';eye.textContent='显示'}
      };
      var del=document.createElement('button');
      del.type='button';
      del.className='btn danger sm';
      del.textContent='删除';
      del.onclick=function(){delete snapObj.keys[id];snapRender()};
      row.appendChild(name);row.appendChild(val);row.appendChild(eye);row.appendChild(del);
      box.appendChild(row);
    });
    $('snapDeepseek').value=snapObj.deepseekApiKey||'';
    var pbox=$('snapProviders');
    pbox.innerHTML='';
    if(!snapObj.providers.length){
      var pe=document.createElement('div');
      pe.className='desc';pe.style.padding='4px 0';
      pe.textContent='还没有同步过线路。';
      pbox.appendChild(pe);
    }
    snapObj.providers.forEach(function(p,idx){
      var card=document.createElement('div');
      card.style.cssText='border:1px solid var(--line);border-radius:8px;padding:8px;margin:6px 0';
      var head=document.createElement('div');
      head.style.cssText='display:flex;align-items:center;gap:6px;margin-bottom:6px';
      var tagEl=document.createElement('b');
      tagEl.className='mono';
      tagEl.style.fontSize='12px';
      tagEl.textContent=p.route||('线路 '+(idx+1));
      var sp=document.createElement('div');
      sp.style.flex='1';
      var delP=document.createElement('button');
      delP.type='button';delP.className='btn danger sm';delP.textContent='删除';
      delP.onclick=function(){snapObj.providers.splice(idx,1);snapRender()};
      head.appendChild(tagEl);head.appendChild(sp);head.appendChild(delP);
      card.appendChild(head);
      var mkField=function(label,value,onInput,placeholder){
        var f=document.createElement('div');
        f.className='field';
        var l=document.createElement('label');
        l.textContent=label;
        var inp=document.createElement('input');
        inp.value=value||'';
        inp.spellcheck=false;
        if(placeholder)inp.placeholder=placeholder;
        inp.oninput=function(){onInput(inp.value)};
        f.appendChild(l);f.appendChild(inp);
        card.appendChild(f);
      };
      mkField('显示名',p.displayName,function(v){if(v)p.displayName=v;else delete p.displayName});
      mkField('协议 api',p.api,function(v){if(v)p.api=v;else delete p.api},'openai-completions');
      mkField('Base URL',p.baseURL,function(v){if(v)p.baseURL=v;else delete p.baseURL},'https://api.example.com/v1');
      var mf=document.createElement('div');
      mf.className='field';
      var ml=document.createElement('label');
      ml.textContent='模型（每行一个）';
      var ta=document.createElement('textarea');
      ta.style.minHeight='64px';
      ta.spellcheck=false;
      ta.value=(p.models||[]).map(snapModelId).filter(Boolean).join(String.fromCharCode(10));
      ta.oninput=function(){
        var prev={};
        (p.models||[]).forEach(function(m){prev[snapModelId(m)]=m});
        var out=[];
        ta.value.split(String.fromCharCode(10)).forEach(function(line){
          var id=line.trim().replace(/,$/,'');
          if(!id)return;
          out.push(prev[id]||{id:id});
        });
        p.models=out;
      };
      mf.appendChild(ml);mf.appendChild(ta);
      card.appendChild(mf);
      pbox.appendChild(card);
    });
    var rest={};
    Object.keys(snapObj).forEach(function(k){
      if(k!=='keys'&&k!=='providers'&&k!=='deepseekApiKey')rest[k]=snapObj[k];
    });
    $('snapRest').textContent=JSON.stringify(rest,null,2);
  }
  $('snapKeyAdd').addEventListener('click',function(){
    if(!snapObj)snapObj=snapNormalize(null);
    var n=1,id='provider';
    while(Object.prototype.hasOwnProperty.call(snapObj.keys,id)){n++;id='provider'+n}
    snapObj.keys[id]='';
    snapRender();
  });
  $('snapProvAdd').addEventListener('click',function(){
    if(!snapObj)snapObj=snapNormalize(null);
    snapObj.providers.push({route:'custom-'+Date.now().toString(36),api:'openai-completions',baseURL:'',models:[]});
    snapRender();
  });
  $('snapDeepseek').addEventListener('input',function(){
    if(!snapObj)snapObj=snapNormalize(null);
    if(this.value)snapObj.deepseekApiKey=this.value;else delete snapObj.deepseekApiKey;
  });
  $('snapTabJson').addEventListener('click',function(){
    if(snapTab==='viz')$('dSnap').value=JSON.stringify(snapObj||{},null,2);
    snapShowTab('json');
  });
  $('snapTabViz').addEventListener('click',function(){
    if(snapTab==='json'){
      var t=$('dSnap').value.trim();
      if(t){
        try{snapObj=snapNormalize(JSON.parse(t))}
        catch(e){toast('JSON 格式错误：'+e.message,true);return}
      }
    }
    snapShowTab('viz');
  });
  function openUser(id,focusCredit,keepTab){req('/admin/api/users/'+encodeURIComponent(id)).then(function(d){currentId=id;$('dId').value=d.user.id||'';$('dEmail').value=d.user.email||'';$('dPass').value=d.user.password||'';$('dCredit').value=(d.user.balance!=null?d.user.balance:0);$('dDisabled').value=d.user.disabled?'1':'0';var snap=d.snapshot;snapObj=snapNormalize(snap?snap.data:null);$('dSnap').value=JSON.stringify(snapObj,null,2);$('dMeta').textContent=snap?('版本 '+snap.version+' · 更新于 '+fmt(snap.updatedAt)):'该用户尚未保存配置，在下面加好密钥后点「保存配置」即可创建。';snapShowTab(keepTab?snapTab:'viz');$('dUsage').innerHTML='<span class="desc">点上方「AI额度」后可用量/存储按钮查看，或到用户列表点「用量」「存储」。</span>';$('backdrop').style.display='block';$('drawer').classList.add('open');if(focusCredit)setTimeout(function(){$('dCredit').focus();$('dCredit').select()},80)}).catch(function(e){toast(e.message,true)})}
  function loadUserAiUsage(id){req('/admin/api/users/'+encodeURIComponent(id)+'/ai-usage').then(function(d){var rows=d.usage||[];$('dUsage').innerHTML=rows.length?('<table style="width:100%;font-size:12px"><thead><tr><th>时间</th><th>模型</th><th>Token</th><th>积分</th></tr></thead><tbody>'+rows.slice(0,50).map(function(r){return '<tr><td>'+fmt(r.created_at?r.created_at*1000:0)+'</td><td class="mono">'+esc(r.model||'—')+'</td><td>'+(r.tokens||0)+'</td><td>'+(r.cost||0)+'</td></tr>'}).join('')+'</tbody></table>'):'<span class="desc">该用户近 30 天暂无 AI 用量。</span>'}).catch(function(e){toast(e.message,true)})}
  function loadUserStorage(id){req('/admin/api/storage/users').then(function(d){var u=(d.users||[]).filter(function(x){return x.id===id})[0];if(!u){$('dUsage').innerHTML='<span class="desc">该用户暂无存储记录。</span>';return}var q=u.quota_bytes||d.defaultQuota||0;$('dUsage').innerHTML='<div class="kvrow"><span class="grow">已用 '+fmtBytes(u.used_bytes)+' / '+(q?fmtBytes(q):'不限')+'（'+(u.file_count||0)+' 个文件）</span></div><div class="field" style="margin-top:8px"><label>容量（MB，0=不限）</label><input id="dQuota" type="number" min="0" value="'+Math.round(q/1048576)+'"></div><div class="actions" style="margin-top:8px"><button class="btn ghost sm" id="dQuotaSave">保存容量</button></div>';$('dQuotaSave').onclick=function(){req('/admin/api/storage/quota/'+encodeURIComponent(id),{method:'PUT',body:{quotaBytes:Math.max(0,Number($('dQuota').value)||0)*1048576}}).then(function(){toast('容量已保存')}).catch(function(e){toast(e.message,true)})}}).catch(function(e){toast(e.message,true)})}
  function closeUser(){$('drawer').classList.remove('open');$('backdrop').style.display='none';currentId=null}
  $('dClose').addEventListener('click',closeUser);$('backdrop').addEventListener('click',closeUser);
  $('dUsageBtn').addEventListener('click',function(){if(currentId)loadUserAiUsage(currentId)});
  $('dStoreBtn').addEventListener('click',function(){if(currentId)loadUserStorage(currentId)});
  $('dSaveUser').addEventListener('click',function(){if(!currentId)return;var uid=currentId;req('/admin/api/users/'+encodeURIComponent(uid),{method:'PUT',body:{email:$('dEmail').value,password:$('dPass').value}}).then(function(){return req('/admin/api/users/'+encodeURIComponent(uid)+'/disable',{method:'PUT',body:{disabled:$('dDisabled').value==='1'}})}).then(function(){toast('账号已保存');loadUsers()}).catch(function(e){toast(e.message,true)})});
  $('dSaveSnap').addEventListener('click',function(){if(!currentId)return;var parsed;if(snapTab==='json'){var text=$('dSnap').value.trim();try{parsed=text?JSON.parse(text):null}catch(e){toast('JSON 格式错误：'+e.message,true);return}if(parsed!==null&&(typeof parsed!=='object'||Array.isArray(parsed))){toast('配置必须是 JSON 对象',true);return}}else{parsed=snapObj}var sent=snapNormalize(parsed);var uid=currentId;req('/admin/api/users/'+encodeURIComponent(uid)+'/snapshot',{method:'PUT',body:{snapshot:sent}}).then(function(){toast('配置已保存');snapObj=sent;$('dSnap').value=JSON.stringify(sent,null,2);loadUsers();openUser(uid,false,true)}).catch(function(e){toast(e.message,true)})});
  $('dSaveCredit').addEventListener('click',function(){if(!currentId)return;var uid=currentId;req('/admin/api/credits/'+encodeURIComponent(uid),{method:'PUT',body:{balance:Number($('dCredit').value)||0}}).then(function(){toast('积分已保存');loadUsers()}).catch(function(e){toast(e.message,true)})});
  $('dDelete').addEventListener('click',function(){if(!currentId)return;if(!confirm('确定删除该用户及其配置？此操作不可恢复。'))return;req('/admin/api/users/'+encodeURIComponent(currentId),{method:'DELETE'}).then(function(){toast('用户已删除');closeUser();loadUsers()}).catch(function(e){toast(e.message,true)})});

  /* AI 模式与计费 */
  function toggleBilling(){var mode=$('aiMode').value;document.querySelectorAll('#billBox [data-bill]').forEach(function(el){el.style.display=el.getAttribute('data-bill')===mode?'':'none'});$('freeNote').style.display=mode==='free'?'':'none'}
  window.toggleBilling=toggleBilling;
  var aiFreeTemp=[];
  function fmtTempTime(ms){if(!ms)return '长期有效';var d=new Date(Number(ms));if(isNaN(d.getTime()))return '长期有效';function p(n){return n<10?'0'+n:''+n}return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());}
  function renderFreeTemp(){
    var box=$('aiFreeTempList');if(!box)return;box.textContent='';
    if(!aiFreeTemp.length){var empty=document.createElement('div');empty.style.cssText='font-size:12px;color:#98a3b3';empty.textContent='暂无限时免费模型';box.appendChild(empty);return;}
    aiFreeTemp.forEach(function(item,idx){
      var row=document.createElement('div');
      row.style.cssText='display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid rgba(127,127,127,.25);border-radius:8px;font-size:13px';
      var name=document.createElement('span');
      name.style.cssText='flex:1;font-family:ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere';
      name.textContent=item.model;
      var exp=document.createElement('span');
      exp.style.cssText='color:#8a94a6;font-size:12px;white-space:nowrap';
      exp.textContent=fmtTempTime(item.expireAt);
      var del=document.createElement('button');
      del.type='button';del.className='btn ghost';
      del.style.cssText='padding:3px 10px;font-size:12px';
      del.textContent='删除';
      del.addEventListener('click',function(){aiFreeTemp.splice(idx,1);renderFreeTemp();});
      row.appendChild(name);row.appendChild(exp);row.appendChild(del);
      box.appendChild(row);
    });
  }
  var aiConc=[];
  function renderConc(){
    var box=$('aiConcList');if(!box)return;box.textContent='';
    if(!aiConc.length){var empty=document.createElement('div');empty.style.cssText='font-size:12px;color:#98a3b3';empty.textContent='未设置并发上限，所有模型不限并发';box.appendChild(empty);return;}
    aiConc.forEach(function(item,idx){
      var row=document.createElement('div');
      row.style.cssText='display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid rgba(127,127,127,.25);border-radius:8px;font-size:13px';
      var name=document.createElement('span');
      name.style.cssText='flex:1;font-family:ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere';
      name.textContent=item.model;
      var mx=document.createElement('span');
      mx.style.cssText='color:#8a94a6;font-size:12px;white-space:nowrap';
      mx.textContent='最大并发 '+item.max;
      var del=document.createElement('button');
      del.type='button';del.className='btn ghost';
      del.style.cssText='padding:3px 10px;font-size:12px';
      del.textContent='删除';
      del.addEventListener('click',function(){aiConc.splice(idx,1);renderConc();});
      row.appendChild(name);row.appendChild(mx);row.appendChild(del);
      box.appendChild(row);
    });
  }
  function loadAi(){loadDead();try{$('gwBase').value=location.origin+'/v1';$('gwBaseA').value=location.origin;$('gwModels').value=location.origin+'/v1/models'}catch(e){}req('/admin/api/ai-config').then(function(d){$('aiAuto').value=d.autoMode?'1':'0';var cr=d.credits||{};$('aiMode').value=cr.mode||'per_request';$('aiPerReq').value=cr.perRequest||1;$('aiTokUnit').value=cr.tokenUnit||1000;$('aiTokPrice').value=cr.pricePerKToken||1;$('aiTimeUnit').value=cr.timeUnitSec||60;$('aiTimePrice').value=cr.pricePerMinute||1;$('aiDailyFree').value=cr.dailyFree||0;$('aiPointValue').value=d.pointValue||'';$('aiFreeModels').value=(cr.freeModels||[]).join('\\n');$('aiFreeQueueSec').value=Math.round((cr.freeQueueMs==null?30000:cr.freeQueueMs)/1000);aiConc=(cr.modelConcurrency||[]).map(function(x){return {model:String(x.model||''),max:Math.max(1,Number(x.max)||1)}});renderConc();aiFreeTemp=(cr.freeTemp||[]).map(function(x){return {model:x.model,expireAt:Number(x.expireAt)||0}});renderFreeTemp();toggleBilling();aiCfgs=(d.configs||[]).map(function(c){return Object.assign({id:c.id||('cfg'+Math.random().toString(36).slice(2,8))},c)});if(!aiCfgs.length)aiCfgs.push({id:'cfg1',name:'主线路',enabled:false,protocol:'openai-completions',baseUrl:'',apiKey:'',models:[],modelMode:'auto',modelsPath:'',defaultModel:'',params:{},headers:''});renderCfgs()}).catch(function(e){toast(e.message,true)});}
  (function(){var add=$('aiFreeTempAdd');if(!add)return;add.addEventListener('click',function(){
    var m=($('aiFreeTempModel').value||'').trim();
    if(!m){toast('请填写模型名',true);return;}
    var tv=$('aiFreeTempTime').value;
    var exp=tv?new Date(tv).getTime():0;
    if(exp&&isNaN(exp)){toast('到期时间格式不对',true);return;}
    if(exp&&exp<=Date.now()){toast('到期时间必须晚于现在',true);return;}
    var dup=false;for(var i=0;i<aiFreeTemp.length;i++){if(String(aiFreeTemp[i].model).toLowerCase()===m.toLowerCase()){dup=true;break;}}
    if(dup){toast('该模型已在限时免费列表中',true);return;}
    aiFreeTemp.push({model:m,expireAt:exp||0});
    $('aiFreeTempModel').value='';$('aiFreeTempTime').value='';
    renderFreeTemp();
  });})();
  (function(){var add=$('aiConcAdd');if(!add)return;add.addEventListener('click',function(){
    var m=($('aiConcModel').value||'').trim();
    var mx=Math.max(1,Math.min(64,Math.round(Number($('aiConcMax').value)||1)));
    if(!m){toast('请填写模型名',true);return;}
    var hit=-1;
    for(var i=0;i<aiConc.length;i++){if(String(aiConc[i].model).toLowerCase()===m.toLowerCase()){hit=i;break;}}
    if(hit>=0){aiConc[hit].max=mx;toast('已更新并发上限');}
    else{aiConc.push({model:m,max:mx});}
    $('aiConcModel').value='';
    renderConc();
  });})();
  $('aiSaveMode').addEventListener('click',function(){var credits={mode:$('aiMode').value,perRequest:Math.max(0,Number($('aiPerReq').value)||0),tokenUnit:Math.max(1,Number($('aiTokUnit').value)||1000),pricePerKToken:Math.max(0,Number($('aiTokPrice').value)||0),timeUnitSec:Math.max(1,Number($('aiTimeUnit').value)||60),pricePerMinute:Math.max(0,Number($('aiTimePrice').value)||0),dailyFree:Math.max(0,Number($('aiDailyFree').value)||0),freeModels:$('aiFreeModels').value.split(/[\\n,]+/).map(function(s){return s.trim()}).filter(Boolean),freeTemp:aiFreeTemp,modelConcurrency:aiConc,freeQueueMs:Math.max(0,Number($('aiFreeQueueSec').value)||0)*1000};req('/admin/api/ai-config',{method:'PUT',body:{autoMode:$('aiAuto').value==='1',credits:credits,configs:aiCfgs,pointValue:$('aiPointValue').value}}).then(function(){toast('模式与计费已保存')}).catch(function(e){toast(e.message,true)})});
  function renderCfgs(){var host=$('aiCfgs');host.innerHTML=aiCfgs.map(function(c,idx){var prot=['openai-completions','openai-responses','anthropic-messages','cloudflare-ai'];return '<div class="cfg" data-cfg="'+idx+'">'+
    '<div class="hd"><b>'+esc(c.name||('线路 '+(idx+1)))+'</b><span class="tag">'+esc(c.protocol||'openai-completions')+'</span><span class="badge '+(c.enabled?'on':'off')+'">'+(c.enabled?'启用':'停用')+'</span><div class="spacer"></div><span style="font-size:12px;color:var(--muted)">点击展开</span></div>'+
    '<div class="bd">'+
      '<div class="grid2">'+
      '<div class="field"><label>名称</label><span class="desc">给线路起个名字，方便辨认，例如「主线路」「备用」。Auto 模式下会按此顺序尝试。</span><input data-f="name" data-i="'+idx+'" value="'+esc(c.name||'')+'"></div>'+
      '<div class="field"><label>启用</label><span class="desc">停用的线路不会被 Auto 尝试，也不会下发给 App。</span><select data-f="enabled" data-i="'+idx+'"><option value="1"'+(c.enabled?' selected':'')+'>启用</option><option value="0"'+(!c.enabled?' selected':'')+'>停用</option></select></div>'+
      '<div class="field"><label>协议</label><span class="desc">上游兼容的接口格式。选错会导致请求失败。不确定时先试 openai-completions。</span><select data-f="protocol" data-i="'+idx+'">'+prot.map(function(p){return '<option value="'+p+'"'+(c.protocol===p?' selected':'')+'>'+p+'</option>'}).join('')+'</select></div>'+
      '<div class="field"><label>Base URL</label><span class="desc">上游接口根地址，例如 https://api.example.com/v1。留空则按协议推断。</span><input data-f="baseUrl" data-i="'+idx+'" value="'+esc(c.baseUrl||'')+'"></div>'+
      '<div class="field"><label>API Key</label><span class="desc">上游密钥，只保存在服务器，不会下发给任何客户端。</span><input data-f="apiKey" data-i="'+idx+'" value="'+esc(c.apiKey||'')+'"></div>'+
      '<div class="field"><label>参数（JSON）</label><span class="desc">附加到请求 body 的额外参数，一般留空即可，须为合法 JSON 对象。</span><textarea data-f="params" data-i="'+idx+'" style="min-height:80px">'+esc(JSON.stringify(c.params||{}))+'</textarea></div>'+
      '</div>'+
      '<div class="field"><label>模型来源</label><span class="desc">自动：每次向本线路上游实时拉 /models；手动：只用下面的清单（上游没有模型接口、或拉取总失败时选它）。</span><select data-f="modelMode" data-i="'+idx+'"><option value="auto"'+(c.modelMode!=='manual'?' selected':'')+'>自动拉取</option><option value="manual"'+(c.modelMode==='manual'?' selected':'')+'>手动清单</option></select></div>'+
      '<div class="field"><label>模型清单地址（可选）</label><span class="desc">留空按协议自动推断；Cloudflare Workers AI 会自动改用 /ai/models/search。</span><input data-f="modelsPath" data-i="'+idx+'" value="'+esc(c.modelsPath||'')+'" placeholder="留空按协议推断"></div>'+
      '<div class="field"><label>模型清单</label><span class="desc">每行一个模型 id，可写「id|显示名」。填了就按它下发；点「拉取模型」会用上游结果覆盖这份清单。</span><textarea data-f="modelList" data-i="'+idx+'" style="min-height:110px" placeholder="@cf/meta/llama-3.1-8b-instruct">'+esc(modelLines(c))+'</textarea></div>'+
      '<div class="grid2">'+
        '<div class="field"><label>默认模型（可选）</label><span class="desc">请求里没带 model 时用这个，「测试线路」也默认用它。留空则取模型清单第一个。</span><input data-f="defaultModel" data-i="'+idx+'" value="'+esc(c.defaultModel||'')+'" placeholder="例如 claude-opus-5"></div>'+
        '<div class="field"><label>System 前缀（可选）</label><span class="desc">客户端 system 里没有「Claude Code」标识时，先拼上这段再发给上游；已经带了就不重复。只对 anthropic 协议的线路生效。</span><textarea data-f="sysPrefix" data-i="'+idx+'" style="min-height:64px" placeholder="留空表示不加。例：You are Claude Code, Anthropic&#39;s official CLI for Claude.">'+esc(c.sysPrefix||'')+'</textarea></div>'+
      '</div>'+
      '<div class="field"><label>请求头（JSON，可选）</label><span class="desc">额外加进上游请求的 header，用来过只认特定客户端的网关，例如 {"User-Agent":"claude-cli/2.0.31 (external, cli)"}。留空表示不加。</span><textarea data-f="headers" data-i="'+idx+'" style="min-height:64px" placeholder="留空表示不加">'+esc(c.headers||'')+'</textarea></div>'+
      '<div class="actions"><button class="btn ghost sm" data-act="discover" data-i="'+idx+'">拉取模型</button><button class="btn ghost sm" data-act="test" data-i="'+idx+'">测试线路</button><button class="btn ghost sm" data-act="up" data-i="'+idx+'"'+(idx===0?' disabled style="opacity:.4"':'')+'>↑ 上移</button><button class="btn ghost sm" data-act="down" data-i="'+idx+'"'+(idx===aiCfgs.length-1?' disabled style="opacity:.4"':'')+'>↓ 下移</button><span data-disc="'+idx+'" style="margin-left:10px;font-size:12px;color:var(--muted)">'+(c.modelMode==='manual'?'手动清单模式':'')+'</span></div>'+
      '<div data-testout="'+idx+'" style="font-size:12px;line-height:1.7;color:var(--muted);word-break:break-all"></div>'+
      '<div data-mods="'+idx+'" style="margin-top:8px">'+renderModels(c,idx)+'</div>'+
      '<div class="actions"><button class="btn danger sm" data-act="del" data-i="'+idx+'">删除线路</button></div>'+
    '</div></div>'}).join('');
    host.querySelectorAll('.cfg>.hd').forEach(function(hd){hd.addEventListener('click',function(){hd.parentNode.classList.toggle('open')})});
    host.querySelectorAll('[data-f]').forEach(function(el){el.addEventListener('change',function(){var i=Number(el.getAttribute('data-i')),f=el.getAttribute('data-f'),v=el.value;if(f==='enabled')v=v==='1';if(f==='params'){try{v=JSON.parse(v||'{}')}catch(e){toast('参数 JSON 错误',true);return}}if(f==='headers'){var _t=String(v||'').trim();if(_t){try{var _h=JSON.parse(_t);if(!_h||typeof _h!=='object'||Array.isArray(_h))throw new Error('必须是对象')}catch(e){toast('请求头必须是 JSON 对象：'+e.message,true);return}}}if(f==='modelList'){aiCfgs[i].models=parseModelLines(v,aiCfgs[i].models);host.querySelector('[data-mods="'+i+'"]').innerHTML=renderModels(aiCfgs[i],i);bindModels(i);return}aiCfgs[i][f]=v})});
    host.querySelectorAll('[data-act="del"]').forEach(function(b){b.addEventListener('click',function(){aiCfgs.splice(Number(b.getAttribute('data-i')),1);renderCfgs()})});
    host.querySelectorAll('[data-act="discover"]').forEach(function(b){b.addEventListener('click',function(){var i=Number(b.getAttribute('data-i')),box=host.querySelector('[data-disc="'+i+'"]');box.textContent='拉取中…';req('/admin/api/ai-discover',{method:'POST',body:{configId:aiCfgs[i].id}}).then(function(d){if(d.error||!d.models||!d.models.length){box.textContent=d.error||'未拉到模型，请检查线路配置';return}aiCfgs[i].models=d.models.map(function(m){return typeof m==='string'?{id:m}:m});box.innerHTML='<span class="badge on">拉到 '+d.models.length+' 个模型（已全选）</span>';host.querySelector('[data-mods="'+i+'"]').innerHTML=renderModels(aiCfgs[i],i);bindModels(i);var ta=host.querySelector('textarea[data-f="modelList"][data-i="'+i+'"]');if(ta)ta.value=modelLines(aiCfgs[i])}).catch(function(e){box.textContent=e.message})})});
     host.querySelectorAll('[data-act="test"]').forEach(function(b){b.addEventListener('click',function(){var i=Number(b.getAttribute('data-i')),out=host.querySelector('[data-testout="'+i+'"]'),c=aiCfgs[i];var first=(c.models||[])[0];var mid=(c.defaultModel||'').trim()||(first?(typeof first==='string'?first:(first.id||'')):'');out.textContent='测试中…（最长 60 秒）';req('/admin/api/ai-test',{method:'POST',body:{configId:c.id,model:mid}}).then(function(d){if(d.error){out.innerHTML='<span style="color:#d03050">✗ '+esc(d.error)+'</span>';return}var head=d.ok?'<span style="color:#18a058">✓ '+esc(d.status)+'</span>':'<span style="color:#d03050">✗ '+esc(d.status)+'</span>';out.innerHTML=head+' · '+esc(d.model||'')+' · '+(d.ms||0)+' ms<br>'+esc(String(d.sample||'').slice(0,300))}).catch(function(e){out.innerHTML='<span style="color:#d03050">✗ '+esc(e.message)+'</span>'})})});
     host.querySelectorAll('[data-act="up"],[data-act="down"]').forEach(function(b){b.addEventListener('click',function(){var i=Number(b.getAttribute('data-i')),j=i+(b.getAttribute('data-act')==='up'?-1:1);if(j<0||j>=aiCfgs.length)return;var t=aiCfgs[i];aiCfgs[i]=aiCfgs[j];aiCfgs[j]=t;renderCfgs()})});
     bindModels(null);
  }
  function modelLines(c){return (c.models||[]).map(function(m){var id=typeof m==='string'?m:(m&&m.id)||'';var nm=(m&&typeof m==='object'&&m.name)||'';return id?(nm?id+'|'+nm:id):''}).filter(Boolean).join('\\n')}
  function parseModelLines(text,prev){var out=[];String(text||'').split(/[\\n,;]+/).forEach(function(line){line=line.trim();if(!line)return;var p=line.split('|');var id=(p[0]||'').trim();if(!id)return;var a=out.filter(function(x){return x.id===id});if(a.length)return;var o={id:id};var nm=(p[1]||'').trim();if(nm)o.name=nm;var old0=(prev||[]).filter(function(m){return (typeof m==='string'?m:(m&&m.id))===id})[0];if(old0&&typeof old0==='object'&&old0._off)o._off=true;out.push(o)});return out}
  function renderModels(c,idx){var list=(c.models||[]).map(function(m){return typeof m==='string'?{id:m}:m});if(!list.length)return '<span class="desc">暂无模型，点「拉取模型」或填写默认模型。</span>';return list.map(function(m,mi){return '<span style="display:inline-block;margin:3px 14px 3px 0;font-size:12px;white-space:nowrap"><label><input type="checkbox" data-mcfg="'+idx+'" data-midx="'+mi+'"'+(m._off?'':' checked')+'> '+esc(m.id||m)+'</label><input data-mname="'+idx+'" data-midx="'+mi+'" value="'+esc(m.name||'')+'" placeholder="显示名" style="width:118px;margin-left:4px;font-size:12px;padding:2px 4px"></span>'}).join('')}
  function bindModels(i){var host=$('aiCfgs');host.querySelectorAll('[data-mcfg]').forEach(function(cb){if(i!=null&&Number(cb.getAttribute('data-mcfg'))!==i)return;cb.onchange=function(){var ci=Number(cb.getAttribute('data-mcfg')),mi=Number(cb.getAttribute('data-midx')),m=aiCfgs[ci].models[mi];if(typeof m==='string'){m={id:m};aiCfgs[ci].models[mi]=m}if(!m)return;if(cb.checked)delete m._off;else m._off=true}});host.querySelectorAll('[data-mname]').forEach(function(inp){if(i!=null&&Number(inp.getAttribute('data-mname'))!==i)return;inp.onchange=function(){var ci=Number(inp.getAttribute('data-mname')),mi=Number(inp.getAttribute('data-midx')),m=aiCfgs[ci].models[mi];if(typeof m==='string'){m={id:m};aiCfgs[ci].models[mi]=m}if(!m)return;var v=inp.value.trim();if(v&&v!==(m.id||''))m.name=v;else delete m.name}})}
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  $('aiAdd').addEventListener('click',function(){aiCfgs.push({id:'cfg'+Math.random().toString(36).slice(2,8),name:'',enabled:true,protocol:'openai-completions',baseUrl:'',apiKey:'',models:[],defaultModel:'',params:{},headers:''});renderCfgs()});
  $('aiSaveCfgs').addEventListener('click',function(){var configs=aiCfgs.map(function(c){var out=Object.assign({},c);if(Array.isArray(out.models))out.models=out.models.filter(function(m){return !m._off});return out});req('/admin/api/ai-config',{method:'PUT',body:{autoMode:$('aiAuto').value==='1',credits:{mode:$('aiMode').value,perRequest:Math.max(0,Number($('aiPerReq').value)||0),tokenUnit:Math.max(1,Number($('aiTokUnit').value)||1000),pricePerKToken:Math.max(0,Number($('aiTokPrice').value)||0),timeUnitSec:Math.max(1,Number($('aiTimeUnit').value)||60),pricePerMinute:Math.max(0,Number($('aiTimePrice').value)||0),dailyFree:Math.max(0,Number($('aiDailyFree').value)||0),freeModels:$('aiFreeModels').value.split(/[\\n,]+/).map(function(s){return s.trim()}).filter(Boolean),freeTemp:aiFreeTemp,modelConcurrency:aiConc,freeQueueMs:Math.max(0,Number($('aiFreeQueueSec').value)||0)*1000},configs:configs,pointValue:$('aiPointValue').value}}).then(function(){toast('线路已保存');loadAi()}).catch(function(e){toast(e.message,true)})});
  function loadDead(){req('/admin/api/ai-model-dead').then(function(d){var box=$('aiDeadBox');if(!box)return;var rows=d.rows||[];if(!rows.length){box.innerHTML='<span class="desc">暂无。上游正常返回时这里是空的。</span>';return}var now=Date.now();box.innerHTML=rows.map(function(r){var days=Math.max(0,Math.ceil((r.expireAt*1000-now)/86400000));return '<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(127,127,127,.12)"><span class="mono" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:12px">'+esc(r.route)+' | '+esc(r.model)+'</span><span class="desc" style="flex:none">'+days+' 天后自动重试</span><button class="btn ghost sm" data-dead-route="'+esc(r.route)+'" data-dead-model="'+esc(r.model)+'">恢复</button></div>'}).join('');box.querySelectorAll('[data-dead-model]').forEach(function(b){b.onclick=function(){req('/admin/api/ai-model-dead',{method:'DELETE',body:{route:b.getAttribute('data-dead-route'),model:b.getAttribute('data-dead-model')}}).then(function(){toast('已恢复');loadDead()}).catch(function(e){toast(e.message,true)})}})})}
  $('aiDeadClear').addEventListener('click',function(){if(!confirm('确定恢复全部被标记的模型？'))return;req('/admin/api/ai-model-dead',{method:'DELETE',body:{}}).then(function(d){toast('已恢复 '+(d.removed||0)+' 个模型');loadDead()}).catch(function(e){toast(e.message,true)})});

  /* 软件配置 */
  function loadSoftware(){req('/admin/api/software').then(function(d){var c=d.software||{};var a=c.announcement||{},p=c.platform||{};$('swEnable').value=a.enabled?'1':'0';$('swVersion').value=a.version||'1';$('swTitle').value=a.title||'';$('swBody').value=a.body||'';$('swConfirm').value=a.confirmText||'';$('swOnce').value=a.oncePerVersion===false?'0':'1';$('swPlatName').value=p.name||'DeepSeek Harness Pro';$('swSupport').value=p.supportUrl||'';$('swPlatNote').value=p.note||''}).catch(function(e){toast(e.message,true)})}
  function collectAnnouncement(){return {enabled:$('swEnable').value==='1',version:$('swVersion').value.trim()||'1',title:$('swTitle').value,body:$('swBody').value,confirmText:$('swConfirm').value,oncePerVersion:$('swOnce').value==='1'}}
  function collectPlatform(){return {name:$('swPlatName').value,supportUrl:$('swSupport').value,note:$('swPlatNote').value}}
  $('swSave').addEventListener('click',function(){req('/admin/api/software',{method:'PUT',body:{announcement:collectAnnouncement()}}).then(function(){toast('公告已保存，App 下次启动即可收到')}).catch(function(e){toast(e.message,true)})});
  $('swSavePlat').addEventListener('click',function(){req('/admin/api/software',{method:'PUT',body:{platform:collectPlatform()}}).then(function(){toast('平台信息已保存')}).catch(function(e){toast(e.message,true)})});
  $('swPreview').addEventListener('click',function(){var a=collectAnnouncement();alert((a.title||'公告')+'\\n\\n'+(a.body||'（空）'))});

  /* 存储 */
  function loadStorage(){req('/admin/api/storage').then(function(d){var c=d.storage||{};$('stUrl').value=c.baseUrl||'';$('stUser').value=c.username||'';$('stPass').value=c.password||'';$('stRoot').value=c.root||'';$('stQuota').value=Math.round((c.defaultQuota||0)/1048576);$('stEnabled').value=c.enabled===false?'0':'1'}).catch(function(e){toast(e.message,true)});req('/admin/api/storage/users').then(function(d){var box=$('stUsers');box.innerHTML='';var def=d.defaultQuota||0;(d.users||[]).forEach(function(u){var q=u.quota_bytes||def;var row=document.createElement('div');row.className='kvrow';var name=document.createElement('span');name.className='grow';name.textContent=(u.email||u.id)+'  ·  '+fmtBytes(u.used_bytes)+' / '+fmtBytes(q)+'（'+(u.file_count||0)+' 个文件）';var inp=document.createElement('input');inp.type='number';inp.min='0';inp.value=Math.round(q/1048576);inp.style.width='92px';inp.title='容量 MB（0=不限制）';var btn=document.createElement('button');btn.className='btn ghost sm';btn.textContent='设置';btn.onclick=function(){req('/admin/api/storage/quota/'+encodeURIComponent(u.id),{method:'PUT',body:{quotaBytes:Math.max(0,Number(inp.value)||0)*1048576}}).then(function(){toast('已保存');loadStorage()}).catch(function(e){toast(e.message,true)})};row.appendChild(name);row.appendChild(inp);row.appendChild(btn);box.appendChild(row)});if(!(d.users||[]).length)box.innerHTML='<div class="empty" style="padding:12px">暂无用户存储记录</div>'}).catch(function(e){toast(e.message,true)})}
  $('stSave').addEventListener('click',function(){var payload={enabled:$('stEnabled').value==='1',baseUrl:$('stUrl').value.trim(),username:$('stUser').value.trim(),password:$('stPass').value,root:$('stRoot').value.trim()||'hpsp-cloud',defaultQuota:Math.max(0,Number($('stQuota').value)||0)*1048576};req('/admin/api/storage',{method:'PUT',body:payload}).then(function(){toast('存储配置已保存')}).catch(function(e){toast(e.message,true)})});

  /* 服务地址 / 更新 */
  function loadConfigInto(data){$('cfgApp').value=JSON.stringify(data.appConfig||{},null,2);$('cfgUpdate').value=JSON.stringify(data.updateManifest||{},null,2);var ac=data.adminCredentials||{};$('cfgUser').value=ac.username||'admin';$('cfgPass').value=ac.password||''}
  function loadConfig(){req('/admin/api/config').then(loadConfigInto).catch(function(e){toast(e.message,true)})}
  $('cfgAppSave').addEventListener('click',function(){var p;try{p=JSON.parse($('cfgApp').value)}catch(e){toast('JSON 错误：'+e.message,true);return}req('/admin/api/config/app',{method:'PUT',body:p}).then(function(){toast('服务地址配置已保存');loadConfig()}).catch(function(e){toast(e.message,true)})});
  $('cfgAdminSave').addEventListener('click',function(){var u=$('cfgUser').value.trim(),p=$('cfgPass').value;if(!u||!p){toast('账号和密码不能为空',true);return}req('/admin/api/config/admin',{method:'PUT',body:{username:u,password:p}}).then(function(){toast('管理员账号密码已保存，请重新登录');loadConfig()}).catch(function(e){toast(e.message,true)})});
  $('cfgUpdateSave').addEventListener('click',function(){var p;try{p=JSON.parse($('cfgUpdate').value)}catch(e){toast('JSON 错误：'+e.message,true);return}req('/admin/api/config/update',{method:'PUT',body:p}).then(function(){toast('更新清单已保存');loadConfig()}).catch(function(e){toast(e.message,true)})});

  /* 统计 */
  function loadUsage(){req('/admin/api/cleanup').then(function(d){var el=$('clLast');if(!el)return;var l=d.last;if(!l){el.textContent='上次自动清理：还没跑过（每天 04:00 自动执行一次）';return}var t=new Date(new Date(l.at).getTime()+28800000).toISOString().replace('T',' ').slice(0,16);var del=l.deleted||{};var n=0;Object.keys(del).forEach(function(k){if(k!=='freeExpired'&&del[k]>0)n+=del[k]});var fr=del.freeExpired>0?('，下架到期免费模型 '+del.freeExpired+' 个'):'';el.textContent='上次自动清理 '+t+'（北京时间），共删除 '+n+' 条'+fr;}).catch(function(){});req('/admin/api/usage?limit=500').then(function(d){$('usCount').textContent=d.count||0;var rows=$('usRows');rows.innerHTML='';(d.events||[]).forEach(function(ev){var tr=document.createElement('tr');function c(t,m){var td=document.createElement('td');if(m)td.className='mono';td.textContent=t==null?'—':t;tr.appendChild(td)}c(fmt(ev.created_at*1000));c(ev.event,true);c(ev.client_ip||'—',true);var detail=ev.payload||'';try{detail=JSON.stringify(JSON.parse(detail))}catch(e){}c(detail.slice(0,400),true);rows.appendChild(tr)});if(!(d.events||[]).length)rows.innerHTML='<tr><td colspan="4" class="empty">暂无记录</td></tr>'}).catch(function(e){toast(e.message,true)});req('/admin/api/ai-usage').then(function(d){var rows=$('aiUsageRows');rows.innerHTML='';(d.usage||[]).forEach(function(r){var tr=document.createElement('tr');function c(t,m){var td=document.createElement('td');if(m)td.className='mono';td.textContent=t==null?'—':t;tr.appendChild(td)}c(fmt(r.created_at?r.created_at*1000:0));c(r.email||r.user_id||'—',true);c(r.model||'—',true);c(r.mode||'—',true);c((r.tokens||0).toLocaleString(),true);c(((r.duration_ms||0)/1000).toFixed(1)+'s',true);c(r.cost||0,true);rows.appendChild(tr)});if(!(d.usage||[]).length)rows.innerHTML='<tr><td colspan="7" class="empty">暂无 AI 用量</td></tr>'}).catch(function(){})}
  $('usRefresh').addEventListener('click',loadUsage);$('aiUsageRefresh').addEventListener('click',loadUsage);
  $('usClean').addEventListener('click',function(){if(!confirm('清理过期数据？请求探针/审计日志/免费额度计数留 7 天，AI 用量明细留 30 天，过期会话立即清。账号、配置快照、卡密、兑换记录不受影响。'))return;req('/admin/api/cleanup',{method:'POST'}).then(function(d){var n=0;var del=d.deleted||{};Object.keys(del).forEach(function(k){if(del[k]>0)n+=del[k]});toast('已清理 '+n+' 条过期数据');loadUsage()}).catch(function(e){toast(e.message,true)})});

  /* 启动：已登录则进入 */
  req('/admin/api/users').then(showApp).catch(showLogin);
})();
</script>
</body>
</html>
`;
async function readAiConfig(env) {
  const raw = await readConfigValue(env, AI_CONFIG_KEY, null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return normalizeAiConfig(parsed);
  } catch {
    return null;
  }
}
__name(readAiConfig, "readAiConfig");
function normalizeAiConfig(cfg) {
  if (!cfg || typeof cfg !== "object") return null;
  let configs = Array.isArray(cfg.configs) ? cfg.configs : null;
  if (!configs) {
    configs = [{
      id: "default",
      name: "\u9ED8\u8BA4\u914D\u7F6E",
      enabled: cfg.enabled === true,
      protocol: cfg.protocol || "openai-completions",
      baseUrl: cfg.baseUrl || "",
      apiKey: cfg.apiKey || "",
      models: cfg.models || [],
      defaultModel: cfg.defaultModel || "",
      params: cfg.params || {},
      headers: cfg.headers || ""
    }];
  }
  configs = configs.map((c, i) => ({
    id: c.id || "cfg" + (i + 1),
    name: c.name || "\u914D\u7F6E " + (i + 1),
    enabled: c.enabled === true,
    protocol: c.protocol || "openai-completions",
    baseUrl: c.baseUrl || "",
    apiKey: c.apiKey || "",
    models: Array.isArray(c.models) ? c.models : [],
    // 模型来源：auto = 每次向上游要（默认）；manual = 只用下面这份清单。
    // 上游没有 /models 接口（比如 Cloudflare Workers AI）或拉取失败时，
    // 只要清单非空也会自动回退到清单，不会出现「一个模型都没有」。
    modelMode: c.modelMode === "manual" ? "manual" : "auto",
    modelsPath: typeof c.modelsPath === "string" ? c.modelsPath : "",
    defaultModel: c.defaultModel || "",
    params: c.params && typeof c.params === "object" ? c.params : {},
    headers: c.headers || "",
    // 线路级 system 前缀：有些上游（星驰 Claude 分组）要求 system 里带客户端标识，
    // 缺了直接 403。这里必须放行，否则 normalize 会把它丢掉（见 gwApplySysPrefix）。
    sysPrefix: typeof c.sysPrefix === "string" ? c.sysPrefix : ""
  }));
  return {
    autoMode: cfg.autoMode === true,
    credits: {
      mode: ["per_request", "per_token", "per_time", "free"].includes(cfg?.credits?.mode) ? cfg.credits.mode : "per_request",
      perRequest: Number(cfg?.credits?.perRequest ?? 1) || 1,
      pricePerKToken: Number(cfg?.credits?.pricePerKToken ?? 1) || 0,
      pricePerMinute: Number(cfg?.credits?.pricePerMinute ?? 1) || 0,
      tokenUnit: Math.max(1, Number(cfg?.credits?.tokenUnit ?? 1000) || 1000),
      timeUnitSec: Math.max(1, Number(cfg?.credits?.timeUnitSec ?? 60) || 60),
      dailyFree: Number(cfg?.credits?.dailyFree ?? 0) || 0,
      // 完全免费的模型白名单：不扣积分、不占每日免费额度、零余额也能调。
      // 存在配置里而不是写死代码，换型号时后台改一下即可，不用重新部署。
      freeModels: freeModelList(cfg?.credits?.freeModels),
      // 限时免费：带到期时间，过期由清理任务自动摘除。
      freeTemp: freeTempList(cfg?.credits?.freeTemp),
      // 按模型设并发上限：不在名单里的模型不限并发（0 = 不限）。
      // 上游只给很小并发的模型（如免费池）配个上限，超出的排队，比大面积 429 体验好。
      modelConcurrency: modelConcurrencyList(cfg?.credits?.modelConcurrency),
      // 排队最长等待（毫秒），对所有配了并发上限的模型生效。
      freeQueueMs: Math.min(90000, Math.max(0, Math.round(Number(cfg?.credits?.freeQueueMs ?? 30000))))
    },
    configs
  };
}
__name(normalizeAiConfig, "normalizeAiConfig");
function publicConfig(c, relayBase) {
  // 只保留服务中转：上游密钥永远不出服务器。
  // relayEnabled 字段仍然返回 true，仅用于兼容旧版 App 的判断分支。
  return {
    id: c.id,
    name: c.name,
    enabled: !!c.enabled,
    relayEnabled: true,
    protocol: c.protocol,
    // 路径式带上线路 id：引擎拼 /chat/completions 时不会丢 query，
    // 客户端直接使用该地址即可正确路由到指定线路。
    baseUrl: relayBase + "/api/ai/relay/" + encodeURIComponent(c.id),
    apiKey: "",
    models: c.models,
    defaultModel: c.defaultModel,
    params: c.params
  };
}
__name(publicConfig, "publicConfig");
async function getCredits(env, userId) {
  const row = await env.DB.prepare("SELECT balance FROM harness_pro_credits WHERE user_id = ?").bind(userId).first();
  return row?.balance ?? 0;
}
__name(getCredits, "getCredits");
async function addCredits(env, userId, delta) {
  const now = nowSeconds();
  await env.DB.prepare(
    "INSERT INTO harness_pro_credits (user_id,balance,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET balance = balance + excluded.balance, updated_at = excluded.updated_at"
  ).bind(userId, delta, now, now).run();
  return getCredits(env, userId);
}
__name(addCredits, "addCredits");
// ---- Billing helpers: support per-request / per-token / per-time / free ----
// 免费模型名单：统一小写、去空白、去重，最多 50 条。
function freeModelList(raw) {
  const arr = Array.isArray(raw) ? raw : (typeof raw === "string" ? raw.split(/[\n,]+/) : []);
  const out = [];
  for (const v of arr) {
    const k = String(v || "").trim();
    if (k && out.indexOf(k) === -1) out.push(k);
    if (out.length >= 50) break;
  }
  return out;
}
__name(freeModelList, "freeModelList");
// 限时免费名单：[{ model, expireAt }]，expireAt 为毫秒时间戳，0/空表示长期。
// 到期后由每日清理任务自动移除，避免上游停止免费后用户突然大面积失败。
function freeTempList(raw) {
  const arr = Array.isArray(raw) ? raw : [];
  const out = [];
  const seen = {};
  for (const it of arr) {
    if (!it) continue;
    const model = String(it.model || "").trim();
    if (!model) continue;
    const key = model.toLowerCase();
    if (seen[key]) continue;
    seen[key] = 1;
    const expireAt = Number(it.expireAt) || 0;
    out.push({ model, expireAt: expireAt > 0 ? expireAt : 0 });
    if (out.length >= 50) break;
  }
  return out;
}
__name(freeTempList, "freeTempList");
// 判断是否命中「限时免费」且尚未到期（无到期时间视为长期有效）。
function freeTempHit(model, list, now) {
  const name = String(model || "").trim().toLowerCase();
  if (!name) return false;
  const t = Number(now) || Date.now();
  const arr = Array.isArray(list) ? list : [];
  for (const it of arr) {
    if (!it || !it.model) continue;
    const k = String(it.model).trim().toLowerCase();
    if (!k) continue;
    if (name === k || name.endsWith("/" + k)) {
      const exp = Number(it.expireAt) || 0;
      if (!exp || exp > t) return true;
    }
  }
  return false;
}
__name(freeTempHit, "freeTempHit");
// 清理任务用：把已过期的限时免费模型从配置里摘掉，返回移除条数（-1 表示出错）。
async function pruneExpiredFreeModels(env) {
  try {
    const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first();
    if (!row || !row.value) return 0;
    const cfg = JSON.parse(row.value);
    const list = Array.isArray(cfg?.credits?.freeTemp) ? cfg.credits.freeTemp : [];
    if (!list.length) return 0;
    const now = Date.now();
    const keep = [];
    const removed = [];
    for (const it of list) {
      if (!it || !it.model) continue;
      const exp = Number(it.expireAt) || 0;
      if (exp && exp <= now) removed.push(String(it.model).trim().toLowerCase());
      else keep.push(it);
    }
    if (!removed.length) return 0;
    cfg.credits = cfg.credits || {};
    cfg.credits.freeTemp = keep;
    // 光把模型从免费名单摘掉还不够：/ai 页和 App 的模型清单来自线路配置，
    // 到期模型会继续挂在列表里，用户点了才发现上游已停免费。这里一并摘掉，
    // 线路被摘空就顺手禁用，避免把死线路留在候选里反复重试。
    const hit = (id) => removed.some((r) => id === r || id.endsWith("/" + r) || r.endsWith("/" + id));
    if (Array.isArray(cfg.configs)) {
      for (const c of cfg.configs) {
        if (!c || !Array.isArray(c.models) || !c.models.length) continue;
        const before = c.models.length;
        c.models = c.models.filter((m) => {
          const id = String((m && m.id) || m || "").trim().toLowerCase();
          return !hit(id);
        });
        if (c.models.length !== before && !c.models.length && c.enabled !== false) c.enabled = false;
      }
    }
    await env.DB.prepare("UPDATE harness_pro_config SET value = ? WHERE key = 'ai_config'").bind(JSON.stringify(cfg)).run();
    return removed.length;
  } catch (e) {
    return -1;
  }
}
__name(pruneExpiredFreeModels, "pruneExpiredFreeModels");
// 命中免费白名单即视为完全免费。比较时忽略大小写，并兼容 "openai/xxx" 这类带前缀的写法。
function isFreeModel(model, list) {
  const name = String(model || "").trim().toLowerCase();
  if (!name) return false;
  const arr = Array.isArray(list) ? list : [];
  for (const v of arr) {
    const k = String(v || "").trim().toLowerCase();
    if (!k) continue;
    if (name === k || name.endsWith("/" + k)) return true;
  }
  return false;
}
__name(isFreeModel, "isFreeModel");

// 模型并发名单：[{ model, max }]。不在名单里的模型不限制并发（max=0 表示不限）。
// 名单存在 credits 里而不是写死代码，换模型/调容量时后台改一下即可。
function modelConcurrencyList(raw) {
  const arr = Array.isArray(raw) ? raw : [];
  const out = [];
  const seen = {};
  for (const it of arr) {
    if (!it) continue;
    const model = String(it.model || "").trim();
    if (!model) continue;
    const key = model.toLowerCase();
    if (seen[key]) continue;
    seen[key] = 1;
    const max = Math.min(64, Math.max(1, Math.round(Number(it.max) || 1)));
    out.push({ model, max });
    if (out.length >= 100) break;
  }
  return out;
}
__name(modelConcurrencyList, "modelConcurrencyList");
// 取某个模型的并发上限；0 表示不限制。兼容 openai/xxx 这类带前缀的写法。
function modelConcurrencyOf(model, list) {
  const name = String(model || "").trim().toLowerCase();
  if (!name) return 0;
  const arr = Array.isArray(list) ? list : [];
  for (const it of arr) {
    const k = String(it.model || "").trim().toLowerCase();
    if (!k) continue;
    // 双向认路径后缀：配置写 Qwen/Qwen3-8B、客户端请求 Qwen3-8B（或反过来）都算命中。
    if (name === k || name.endsWith("/" + k) || (name.length >= 3 && k.endsWith("/" + name))) {
      return Math.max(1, Math.round(Number(it.max) || 1));
    }
  }
  return 0;
}
__name(modelConcurrencyOf, "modelConcurrencyOf");

// ---- 免费模型排队 ----
// 免费模型（glm-4.7-flash、讯飞限时免费那几个）上游只给很小的并发，直接全量放过去
// 会有一大半被 429 打回，用户看到的就是"失败"。这里在 Worker 实例内对同一模型设并发上限，
// 超出的请求排队等位：排队期间不产生 token、不产生计费，等到了就正常请求。
// 注意 Worker 多实例之间不共享内存，这里只能平滑单实例突发；跨实例的收敛靠
// 上游 429/5xx 后的排队重试（freeRetryDelays）——两者叠加，压测下成功率明显高于直接失败。
const FREE_GATE = new Map();
let freeGateSeq = 0;

function freeGateCfg(cfg) {
  const c = (cfg && cfg.credits) || {};
  const waitRaw = Math.round(Number(c.freeQueueMs ?? 30000));
  // 排队窗口：等位最多等这么久。它和「上游重试窗口」是两笔独立预算，
  // 否则排到队时重试预算已经烧光，等于白排。
  const waitMs = Math.min(90000, Math.max(0, Number.isFinite(waitRaw) && waitRaw >= 0 ? waitRaw : 30000));
  return {
    waitMs,
    // 上游 429/5xx 的请求内重试窗口：0 = 不重试，直接把上游状态透出。
    // 每次重试都是一次真实的上游调用（免费池按请求数计），高频重试最费额度。
    retryMs: 0,
    modelConcurrency: modelConcurrencyList(c.modelConcurrency)
  };
}

// 上游限速后的重试节奏：免费池是全站共享的，空出来的窗口很短（往往几百毫秒），
// 长退避容易正好错过。这里用「短间隔、逐步拉长」的节奏，20 秒内能抢十几次机会；
// 免费额度不计费，多试几次没有成本。
function freeRetryDelays() {
  const out = [];
  let d = 500;
  for (let i = 0; i < 14; i++) {
    out.push(d);
    d = Math.min(2500, Math.round(d * 1.25));
  }
  return out;
}

function freeGateSlot(key, now) {
  let s = FREE_GATE.get(key);
  if (!s) {
    s = { holders: new Map(), queue: [] };
    FREE_GATE.set(key, s);
  }
  // 清理过期占位：流式响应被客户端提前掐断时 release 不一定会执行，靠过期兜底。
  for (const [token, exp] of s.holders) {
    if (exp <= now) s.holders.delete(token);
  }
  return s;
}

// 抢一个并发位；抢不到就排队，最长等 waitMs。返回 { ok, waited, ahead, release }。
async function freeGateAcquire(key, max, waitMs, queueLimit, signal) {
  const started = Date.now();
  const slot = freeGateSlot(key, started);
  const HOLD = 150000; // 单次占位最长 2.5 分钟，超过视为泄漏自动回收
  let released = false;
  const take = () => {
    freeGateSeq += 1;
    const token = freeGateSeq;
    slot.holders.set(token, Date.now() + HOLD);
    return () => {
      if (released) return;
      released = true;
      slot.holders.delete(token);
    };
  };
  if (slot.holders.size < max && slot.queue.length === 0) {
    return { ok: true, waited: 0, ahead: 0, release: take() };
  }
  // 排队窗口为 0：不排队，满了就直接告诉用户稍后再试。
  if (!(waitMs > 0)) {
    return { ok: false, full: false, waited: 0, ahead: Math.max(1, slot.holders.size + slot.queue.length + 1), release: () => {} };
  }
  const limit = Math.max(1, Number(queueLimit) || max * 3);
  if (slot.queue.length >= limit) {
    // 队伍已经排满：立刻告诉用户人多，比让他等 30 秒再失败更友好。
    return { ok: false, full: true, waited: 0, ahead: slot.queue.length + 1, release: () => {} };
  }
  const ticket = {};
  slot.queue.push(ticket);
  const ahead = slot.queue.length - 1;
  const dropTicket = () => {
    const i = slot.queue.indexOf(ticket);
    if (i >= 0) slot.queue.splice(i, 1);
  };
  while (Date.now() < started + waitMs) {
    await new Promise((r) => setTimeout(r, 150));
    // 客户端已经走了就别继续占着队伍：排队是为了让人拿到回答，
    // 没人等的时候继续排只会拖慢后来的人。
    if (signal && signal.aborted) {
      dropTicket();
      return { ok: false, aborted: true, waited: Date.now() - started, ahead: 0, release: () => {} };
    }
    freeGateSlot(key, Date.now());
    if (slot.queue[0] === ticket && slot.holders.size < max) {
      slot.queue.shift();
      return { ok: true, waited: Date.now() - started, ahead, release: take() };
    }
  }
  dropTicket();
  return { ok: false, waited: Date.now() - started, ahead: slot.queue.length + 1, release: () => {} };
}

const FREE_BUSY_HINT = "这是全站共享的免费模型，同一时间只放行少量请求；可以稍后重试，或在模型列表里换用其它模型。";
// ---- 全局并发闸（D1）----
// Worker 是多实例的，内存闸只能管住自己这个实例；要把「某模型最多 N 个并发」真正落到全局，
// 必须有一个共享计数器。这里用 D1 的一行做原子加减：抢到 changes>=1 才算占位成功。
// 代价是每个受限请求 2 次写，但队列上限只有上限的 3 倍，写压力可控；
// D1 抖动时自动降级到内存闸，不让数据库故障演变成"全站不能用"。
let gateDbDownUntil = 0;

async function dbGateTake(env, key, max) {
  const now = Date.now();
  const stale = now - 120000; // 租约 120 秒：覆盖免费池最慢的一次生成，超时视为泄漏
  const r = await env.DB.prepare(
    "INSERT INTO harness_pro_gate(key,holders,updated_at) VALUES(?,1,?) " +
    "ON CONFLICT(key) DO UPDATE SET " +
    "holders=CASE WHEN harness_pro_gate.updated_at < ? THEN 1 ELSE harness_pro_gate.holders + 1 END, " +
    "updated_at=excluded.updated_at " +
    "WHERE harness_pro_gate.holders < ? OR harness_pro_gate.updated_at < ?"
  ).bind(key, now, stale, max, stale).run();
  return !!(r && r.meta && r.meta.changes >= 1);
}

async function dbGateRelease(env, key) {
  // 让位失败会让这个模型在租约期内一个人都进不来，所以这里重试两次；
  // 仍然失败就交给租约过期兜底，至少不会永久卡死。
  for (let i = 0; i < 3; i++) {
    try {
      await env.DB.prepare(
        "UPDATE harness_pro_gate SET holders=CASE WHEN holders > 0 THEN holders - 1 ELSE 0 END, updated_at=? WHERE key=?"
      ).bind(Date.now(), key).run();
      return;
    } catch (e) {
      if (i === 2) console.error("[gate] release failed", key, (e && e.message) || e);
      else await new Promise((r) => setTimeout(r, 250));
    }
  }
}

async function dbGateAcquire(env, key, max, waitMs, signal) {
  const started = Date.now();
  const deadline = started + waitMs;
  for (;;) {
    if (await dbGateTake(env, key, max)) {
      let done = false;
      return {
        ok: true,
        waited: Date.now() - started,
        ahead: 0,
        release: async () => { if (done) return; done = true; await dbGateRelease(env, key); }
      };
    }
    if (signal && signal.aborted) return { ok: false, aborted: true, waited: Date.now() - started, ahead: 0, release: () => {} };
    if (Date.now() >= deadline) return { ok: false, waited: Date.now() - started, ahead: Math.max(1, max), release: () => {} };
    await new Promise((r) => setTimeout(r, 400));
  }
}

// 抢并发位：优先 D1（全局准确），D1 出问题时退回内存闸（只保证单实例）。
async function acquireGate(env, key, max, waitMs, signal, queueLimit) {
  if (Date.now() > gateDbDownUntil) {
    try {
      return await dbGateAcquire(env, key, max, waitMs, signal);
    } catch (e) {
      gateDbDownUntil = Date.now() + 60000;
      console.error("[gate] d1 failed, fallback to memory for 60s", (e && e.message) || e);
    }
  }
  return freeGateAcquire(key, max, waitMs, queueLimit, signal);
}
__name(acquireGate, "acquireGate");
function freeBusyBody(waitedMs, ahead, full) {
  const n = Math.max(0, Number(ahead) || 0);
  // 未开启排队（等待窗口 0）：直接说忙，不出现「已等 0 秒」这种奇怪文案。
  if (!full && !(Number(waitedMs) >= 1000)) {
    const busyAhead = Math.max(1, n);
    return { error: "free_busy", message: "免费通道正忙（前面还有 " + busyAhead + " 个请求），请过 20 秒再试一次。", hint: FREE_BUSY_HINT, queue: { ahead: busyAhead, full: false } };
  }
  if (full) {
    return { error: "free_busy", message: "免费通道排队的已有 " + n + " 人，暂时排不上了，请过 20 秒再试一次。", hint: FREE_BUSY_HINT, queue: { ahead: n, full: true } };
  }
  const sec = Math.max(1, Math.round((Number(waitedMs) || 0) / 1000));
  const tail = n > 0 ? "（前面还有 " + n + " 个人）" : "";
  return { error: "free_busy", message: "免费通道排队较长，已等 " + sec + " 秒" + tail + "，请过 20 秒再试一次。", hint: FREE_BUSY_HINT, queue: { ahead: n, full: false } };
}
function billingConfig(cfg) {
  const c = cfg?.credits || {};
  return {
    mode: c.mode || "per_request",
    perRequest: Number(c.perRequest ?? 1) || 1,
    pricePerKToken: Number(c.pricePerKToken ?? 1) || 0,
    pricePerMinute: Number(c.pricePerMinute ?? 1) || 0,
    tokenUnit: Math.max(1, Number(c.tokenUnit ?? 1000) || 1000),
    timeUnitSec: Math.max(1, Number(c.timeUnitSec ?? 60) || 60),
    dailyFree: Math.max(0, Number(c.dailyFree ?? 0) || 0),
    freeModels: freeModelList(c.freeModels),
    freeTemp: freeTempList(c.freeTemp)
  };
}
// 请求前预扣：按次模式直接扣全额；token/time 模式先扣 1 作为门槛，响应后多退少补
function preCharge(billing) {
  if (billing.mode === "free") return 0;
  if (billing.mode === "per_request") return billing.perRequest;
  // per_token / per_time 改为后付费：不预扣。否则新用户余额为 0 会被直接拒绝，
  // 表现为"平台 AI 打不开/提示额度不足"，而实际一次请求只花几分钱。
  return 0;
}
// ---- 每日免费额度 ----
// 按自然日（东八区）给每个用户一份免费积分：先用它抵扣，用满后才动余额。
// 单开一张表而不是往 balance 里加钱，是为了「当天用不完不累积、跨天自动重置」，
// 也省掉每天定时任务扫全表。
function dailyFreeDay() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
async function dailyFreeLeft(env, userId, limit) {
  const cap = Math.max(0, Math.round(Number(limit) || 0));
  if (!cap) return 0;
  try {
    const row = await env.DB.prepare("SELECT used FROM harness_pro_daily_free WHERE user_id = ? AND day = ?").bind(userId, dailyFreeDay()).first();
    return Math.max(0, cap - (Number(row?.used) || 0));
  } catch (e) {
    // 表还没建好时按「全额可用」处理：宁可多送，也不能让正常请求 500。
    return cap;
  }
}
/** 用当天剩余额度抵扣 cost，返回实际抵扣掉的积分。 */
async function consumeDailyFree(env, userId, cost, limit) {
  const want = Math.max(0, Math.ceil(Number(cost) || 0));
  if (!want) return 0;
  const left = await dailyFreeLeft(env, userId, limit);
  if (left <= 0) return 0;
  const take = Math.min(left, want);
  try {
    await env.DB.prepare(
      "INSERT INTO harness_pro_daily_free (user_id,day,used,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET used = used + excluded.used, updated_at = excluded.updated_at"
    ).bind(userId, dailyFreeDay(), take, nowSeconds()).run();
  } catch (e) {
    return 0;
  }
  return take;
}
// 从上游响应体里解析 token 用量（兼容 OpenAI / Responses / Anthropic 及流式 SSE）
function extractTokens(text, protocol) {
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (data) {
    const u = data.usage || {};
    const tin = Number(u.prompt_tokens ?? u.input_tokens ?? u.inputTokens ?? 0) || 0;
    const tout = Number(u.completion_tokens ?? u.output_tokens ?? u.outputTokens ?? 0) || 0;
    const total = Number(u.total_tokens ?? u.totalTokens ?? (tin + tout)) || 0;
    if (tin || tout || total) return { in: tin, out: tout, total: total || tin + tout };
  }
  // 流式 SSE：逐行找 usage
  let best = { in: 0, out: 0, total: 0 };
  const lines = String(text || "").split("\n");
  for (const line of lines) {
    let t = line.trim();
    if (!t.startsWith("data:")) continue;
    t = t.slice(5).trim();
    if (!t || t === "[DONE]") continue;
    let j = null;
    try { j = JSON.parse(t); } catch { continue; }
    const u = j.usage || j.response?.usage || {};
    const tin = Number(u.prompt_tokens ?? u.input_tokens ?? 0) || 0;
    const tout = Number(u.completion_tokens ?? u.output_tokens ?? 0) || 0;
    const total = Number(u.total_tokens ?? (tin + tout)) || 0;
    if (total > best.total) best = { in: tin, out: tout, total: total || tin + tout };
  }
  return best;
}
function calcCost(billing, info) {
  if (billing.mode === "free") return 0;
  if (billing.mode === "per_request") return billing.perRequest;
  if (billing.mode === "per_token") {
    const tok = info?.tokens || 0;
    return Math.ceil((tok / billing.tokenUnit) * billing.pricePerKToken);
  }
  if (billing.mode === "per_time") {
    const sec = info?.durationMs ? info.durationMs / 1000 : 0;
    return Math.ceil((sec / billing.timeUnitSec) * billing.pricePerMinute);
  }
  return billing.perRequest;
}
// 流式响应：透传字节给客户端，同时缓冲内容用于解析 token；流结束后结算差额
function billingStream(env, userId, billing, startedAt, model, protocol, onDone) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let received = "";
  // 推理模型流式兜底：边转发边记录「正文」和「推理」。若整条流一个字正文都没有
  // （预算全被 thinking 吃掉），在收尾处补发一条 delta.content，客户端就不会
  // 拿到一个空白回答。只对 OpenAI chat 格式的 SSE 做，别的协议有自己的事件类型。
  const isChatSse = protocol !== "anthropic-messages" && protocol !== "openai-responses";
  let textOut = "";
  let thinkOut = "";
  let meta = null;
  let held = "";
  let lineBuf = "";
  const scan = (chunkText) => {
    const parts = (lineBuf + chunkText).split("\n");
    // 最后一段可能被 chunk 边界切断，留到下一次拼。
    lineBuf = parts.pop() || "";
    const lines = parts;
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let j = null;
      try { j = JSON.parse(payload); } catch (e) { continue; }
      if (!meta && j && (j.id || j.model)) meta = { id: j.id, created: j.created, model: j.model };
      const ch = (j.choices || [])[0];
      const d = ch && (ch.delta || ch.message);
      if (!d) continue;
      textOut += gwTxt(d.content) || "";
      const r = d.reasoning_content !== void 0 ? d.reasoning_content : d.reasoning !== void 0 ? d.reasoning : d.thinking;
      if (typeof r === "string") thinkOut += r;
      else if (r) thinkOut += reasoningOf(r);
    }
  };
  return new TransformStream({
    transform(chunk, controller) {
      const s = decoder.decode(chunk, { stream: true });
      if (received.length < 2 * 1024 * 1024) received += s;
      if (isChatSse && s.indexOf("[DONE]") >= 0) {
        // [DONE] 之后客户端就停了，补偿必须赶在它前面：DONE 之前的部分照转，
        // 从 [DONE] 起扣住，flush 时若正文为空先补一条再放行。
        const idx = s.indexOf("[DONE]");
        // 回退到该行行首，别把 "data: " 前缀留在外面（否则 DONE 会变成裸文本）。
        const nl = s.lastIndexOf("\n", idx);
        const cut = nl >= 0 ? nl + 1 : 0;
        const before = s.slice(0, cut);
        if (before) {
          controller.enqueue(encoder.encode(before));
          scan(before);
        }
        held += s.slice(cut);
        return;
      }
      controller.enqueue(chunk);
      if (isChatSse) scan(s);
    },
    flush(controller) {
      try {
        if (isChatSse && !textOut.trim()) {
          const tail = reasoningTail(thinkOut, 1200);
          if (tail) {
            const chunk = {
              id: (meta && meta.id) || "chatcmpl-" + Date.now().toString(36),
              object: "chat.completion.chunk",
              created: (meta && meta.created) || Math.floor(Date.now() / 1000),
              model: (meta && meta.model) || model || "",
              choices: [{ index: 0, delta: { role: "assistant", content: tail }, finish_reason: null }]
            };
            controller.enqueue(encoder.encode("data: " + JSON.stringify(chunk) + "\n\n"));
          }
        }
        if (held) {
          controller.enqueue(encoder.encode(held));
          held = "";
        }
      } catch (e) {
        // 客户端已断开时 enqueue 会抛错，忽略即可。
      }
      const finish = async () => {
        try {
          const tokens = extractTokens(received, protocol);
          const durationMs = Date.now() - startedAt;
          const cost = calcCost(billing, { tokens: tokens.total, durationMs });
          await onDone({ tokens, durationMs, cost });
        } catch (e) {
          // 结算失败不影响已送达的响应
        }
      };
      return finish();
    }
  });
}
__name(billingConfig, "billingConfig");
__name(preCharge, "preCharge");
__name(extractTokens, "extractTokens");
__name(calcCost, "calcCost");
__name(billingStream, "billingStream");
function aiEndpoint(c) {
  const p = c.protocol || "openai-completions";
  const base = (c.baseUrl || "").replace(/\/+$/, "");
  if (p === "anthropic-messages") return base + "/v1/messages";
  if (p === "openai-responses") return base + "/responses";
  // cloudflare-ai 走 Workers AI 的 OpenAI 兼容层，形状与 chat 一致。
  return base + "/chat/completions";
}
__name(aiEndpoint, "aiEndpoint");
function modelsEndpoint(c) {
  const p = c.protocol || "openai-completions";
  const base = (c.baseUrl || "").replace(/\/+$/, "");
  // 后台显式填了模型清单地址就优先用它（任何协议都适用）。
  if (c.modelsPath) return c.modelsPath;
  // Cloudflare Workers AI：OpenAI 兼容端点没有 GET /models（405），
  // 模型目录在 accounts/<id>/ai/models/search，必须单独拼。
  if (p === "cloudflare-ai") {
    const m = base.match(/accounts\/([0-9a-f]{32})/i);
    if (m) return "https://api.cloudflare.com/client/v4/accounts/" + m[1] + "/ai/models/search?per_page=100";
    return base + "/models";
  }
  if (p === "anthropic-messages") return base + "/v1/models";
  if (p === "openai-responses") return base + "/models";
  return base + "/models";
}
__name(modelsEndpoint, "modelsEndpoint");
function aiHeaders(c) {
  const h = { "content-type": "application/json" };
  const key = c.apiKey || "";
  if ((c.protocol || "") === "anthropic-messages") {
    h["x-api-key"] = key;
    h["anthropic-version"] = "2023-06-01";
  } else {
    h["authorization"] = "Bearer " + key;
  }
  const extra = (c.headers || "").trim();
  if (extra) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(extra))) h[k] = String(v);
    } catch {
    }
  }
  return h;
}
__name(aiHeaders, "aiHeaders");
function aiBody(c, body) {
  const proto = c.protocol || "openai-completions";
  const params = c.params || {};
  const src = body || {};
  let out = Object.assign({}, src);
  // 关键：请求体必须按「上游线路」的协议构造。上游是 Responses 协议时不认
  // messages 字段，直接 400；上游是 Anthropic 协议时不认 input 字段。
  // 这里用统一中间结构做一次转换，旧路径与新网关的行为才对得上。
  if (proto === "openai-responses" && (src.input === void 0) && Array.isArray(src.messages)) {
    out = gwBuildResponses(gwIrFromChat(src), src.model || c.defaultModel || "", src.stream === true);
    out.model = src.model || c.defaultModel || out.model;
  } else if (proto === "anthropic-messages" && (src.messages === void 0) && src.input !== void 0) {
    out = gwBuildAnthropic(gwIrFromResponses(src), src.model || c.defaultModel || "", src.stream === true);
    out.model = src.model || c.defaultModel || out.model;
  }
  // 线路里的参数只是「缺省值」，不能覆盖调用方自己传的。
  if (!out.model && c.defaultModel) out.model = c.defaultModel;
  for (const k of ["temperature", "top_p", "max_tokens", "frequency_penalty", "presence_penalty"]) {
    if (params[k] !== void 0 && params[k] !== null && params[k] !== "" && out[k] === void 0) out[k] = params[k];
  }
  if (proto === "anthropic-messages") {
    if (out.max_tokens === void 0 && out.max_output_tokens !== void 0) out.max_tokens = out.max_output_tokens;
    if (!out.max_tokens) out.max_tokens = 4096;
    delete out.frequency_penalty;
    delete out.presence_penalty;
    delete out.top_p;
  }
  // 推理模型：客户端默认的小 max_tokens 会让正文被思考吃光，这里补到 4096。
  var _fam = proto === "anthropic-messages" ? "anthropic" : proto === "openai-responses" ? "responses" : "chat";
  applyReasoningBudget(out, out.model || c.defaultModel || "", _fam);
  return out;
}
__name(aiBody, "aiBody");
// ---------- 推理模型：输出预算下限 + 空正文兜底 ----------
// 推理模型（R1 / QwQ / o1 系 / GLM-Z1 / GLM-4.7 等）会先把 completion 预算花在
// reasoning 上。客户端默认的 max_tokens 常常只有 512~1024，上游把这些 token
// 全用在思考上，正文一个字都不剩，finish_reason=length。
// 线上实测：glm-4.7-flash 用 max_tokens=800 时 5 道题全部空正文。
var REASONING_MODEL_RE = /(^|[\/_\-. ])(r1|qwq|o1|o3|o4|reasoner|reasoning|thinking)([\/_\-. 0-9]|$)|deepseek-r1|glm-z1|glm-4\.7|glm-4\.5/i;
var REASONING_MIN_TOKENS = 4096;
function isReasoningModel(model) {
  var m = String(model || "");
  return !!m && REASONING_MODEL_RE.test(m);
}
__name(isReasoningModel, "isReasoningModel");
// 只抬不压：客户端自己要长回答（≥4096）就尊重；缺省或过小时补到 4096。
// family 决定字段名——Anthropic 只认 max_tokens，Responses 只认 max_output_tokens，
// 传错字段会被上游当未知参数拒绝。
function applyReasoningBudget(payload, model, family) {
  if (!payload || typeof payload !== "object" || !isReasoningModel(model)) return payload;
  var fam = family || "chat";
  var key = fam === "responses" ? "max_output_tokens" : "max_tokens";
  var cur = payload[key];
  var n = cur === void 0 || cur === null || cur === "" ? NaN : Number(cur);
  if (Number.isFinite(n) && n >= REASONING_MIN_TOKENS) return payload;
  // OpenAI 系允许两个字段并存，取较大的那个避免被另一字段压回去。
  if (fam === "chat" && payload.max_output_tokens !== void 0) {
    var alt = Number(payload.max_output_tokens);
    if (Number.isFinite(alt) && alt >= REASONING_MIN_TOKENS) return payload;
  }
  payload[key] = REASONING_MIN_TOKENS;
  return payload;
}
__name(applyReasoningBudget, "applyReasoningBudget");
function reasoningTail(s, maxChars) {
  var t = String(s || "").trim();
  if (!t) return "";
  var n = maxChars || 1500;
  if (t.length <= n) return t;
  return "…" + t.slice(t.length - n);
}
__name(reasoningTail, "reasoningTail");
// 各家放推理内容的位置都不一样：reasoning_content（DeepSeek/vLLM）、
// reasoning（OpenRouter）、thinking（部分国产网关）、reasoning_details（数组）。
function reasoningOf(v) {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) {
    var parts = [];
    for (var i = 0; i < v.length; i++) {
      var p = v[i];
      if (typeof p === "string") parts.push(p);
      else if (p && typeof p === "object") parts.push(gwStr(p.text || p.thinking || p.content || p.summary || ""));
    }
    return parts.join("");
  }
  if (typeof v === "object") return gwStr(v.text || v.thinking || v.content || v.summary || "");
  return "";
}
__name(reasoningOf, "reasoningOf");
function reasoningOfMessage(m) {
  if (!m || typeof m !== "object") return "";
  var keys = ["reasoning_content", "reasoning", "reasoning_text", "thinking", "reasoning_details"];
  for (var i = 0; i < keys.length; i++) {
    var t = reasoningOf(m[keys[i]]);
    if (String(t || "").trim()) return t;
  }
  return "";
}
__name(reasoningOfMessage, "reasoningOfMessage");
// 非流式响应的兜底：正文为空、只有推理时，把推理尾部当作正文回给客户端，
// 否则用户看到的就是一个空回复。带工具调用的响应不动（空正文是正常的）。
function patchReasoningText(text, protocol) {
  if (!text || typeof text !== "string") return text;
  var j = null;
  try { j = JSON.parse(text); } catch (e) { return text; }
  if (!j || typeof j !== "object") return text;
  var tail = "";
  if (protocol === "anthropic-messages") {
    var blocks = Array.isArray(j.content) ? j.content : [];
    if (blocks.some(function (b) { return b && b.type === "tool_use"; })) return text;
    if (blocks.some(function (b) { return b && b.type === "text" && String(b.text || "").trim(); })) return text;
    var think = "";
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b && (b.type === "thinking" || b.type === "redacted_thinking")) think += gwStr(b.thinking || b.data || "");
    }
    tail = reasoningTail(think, 1500);
    if (!tail) return text;
    j.content = blocks.concat([{ type: "text", text: tail }]);
  } else if (protocol === "openai-responses" || j.object === "response") {
    var output = Array.isArray(j.output) ? j.output : [];
    if (output.some(function (it) { return it && it.type === "function_call"; })) return text;
    var hasMsg = output.some(function (it) {
      if (!it || it.type !== "message") return false;
      if (Array.isArray(it.content)) return it.content.some(function (c) { return String(c && c.text || "").trim(); });
      return String(it.content || "").trim().length > 0;
    });
    if (hasMsg || String(j.output_text || "").trim()) return text;
    var rt = "";
    for (var k = 0; k < output.length; k++) {
      var it = output[k];
      if (it && it.type === "reasoning") rt += reasoningOf(it.summary) + reasoningOf(it.content);
    }
    tail = reasoningTail(rt, 1500);
    if (!tail) return text;
    output.push({ type: "message", id: gwId("msg_"), status: "completed", role: "assistant", content: [{ type: "output_text", text: tail, annotations: [] }] });
    j.output = output;
    j.output_text = String(j.output_text || "") + tail;
    if (j.status === "incomplete" || !j.status) j.status = "completed";
  } else {
    var ch = (j.choices || [])[0];
    var msg = ch && ch.message;
    if (!msg || typeof msg !== "object") return text;
    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length) return text;
    if (String(gwTxt(msg.content) || "").trim()) return text;
    // 有些实现把正文放在 choices[0].text（completion 形状）里，非空就不动。
    if (String(ch.text || "").trim()) return text;
    tail = reasoningTail(reasoningOfMessage(msg), 1500);
    if (!tail) return text;
    msg.content = tail;
  }
  try { return JSON.stringify(j); } catch (e) { return text; }
}
__name(patchReasoningText, "patchReasoningText");
async function aiConfigPublic(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const cfg = await readAiConfig(env);
  const bal = await getCredits(env, user.id);
  const origin = new URL(request.url).origin;
  const list = cfg ? cfg.configs.filter((c) => c.enabled).map((c) => publicConfig(c, origin)) : [];
  return json({
    enabled: !!(cfg && cfg.configs.some((c) => c.enabled)),
    autoMode: cfg?.autoMode === true,
    configs: list,
    credits: bal,
    perRequest: cfg?.credits?.perRequest ?? 1,
    billing: cfg ? billingConfig(cfg) : billingConfig(null),
    relayEndpoint: "/api/ai/relay",
    // 通用中转站：第三方程序直接用这个地址 + 平台令牌即可调用
    gateway: {
      baseUrl: origin + "/v1",
      modelsUrl: origin + "/v1/models",
      protocols: ["openai-completions", "openai-responses", "anthropic-messages"],
      endpoints: { chat: "/v1/chat/completions", responses: "/v1/responses", messages: "/v1/messages" }
    },
    // App 把每条线路写成引擎里一个独立 provider（名字取 name、route 取 id），
    // 所以这里必须把后台启用的线路**全部**返回，不能按名字去重——同名线路
    // 也是两条独立配置，合并会让其中一条在 App 里消失。hidden 仅用于后台
    // 临时隐藏某条渠道（能力仍在，网关照样能路由到它）。
    redeem: await redeemReadSettings(env),
    routes: list
      .filter((c) => c.hidden !== true)
      .map((c) => ({ id: c.id, name: String(c.name || c.id || "").trim(), protocol: c.protocol }))
      .filter((r) => r.name)
  });
}
__name(aiConfigPublic, "aiConfigPublic");
// relay 线路 id：支持路径式 /api/ai/relay/<id>/... 与旧的 ?config=<id>。
// 引擎拼 baseURL 时会追加 /chat/completions 之类，query 常被吞掉，
// 所以路径式才是可靠形式。
var RELAY_RESERVED_SEGMENTS = ["chat", "completions", "v1", "responses", "messages", "models", "beta"];
function relayConfigId(request) {
  const u = new URL(request.url);
  const q = u.searchParams.get("config");
  // 有些引擎会把后续路径段拼进 query，形如 config=cfg1/v1/messages，
  // 只取第一段即可正确命中线路。
  if (q) return q.split("/")[0];
  const m = u.pathname.match(/^\/api\/ai\/relay\/([^/]+)/);
  if (!m) return null;
  let seg;
  try { seg = decodeURIComponent(m[1]); } catch { seg = m[1]; }
  if (!seg || RELAY_RESERVED_SEGMENTS.indexOf(seg) >= 0) return null;
  return seg;
}
__name(relayConfigId, "relayConfigId");
async function aiRelay(env, request) {
  const user = await requireUser(env, request, relayToken(request));
  if (user instanceof Response) return user;
  const cfg = await readAiConfig(env);
  if (!cfg) return fail("ai_disabled", "\u5E73\u53F0 AI \u6682\u672A\u5F00\u653E\u3002", 503);
  const wantedId = relayConfigId(request);
  const allUsable = cfg.configs.filter((c) => c.enabled && c.apiKey && c.baseUrl);
  let candidates = allUsable;
  if (wantedId) {
    const hit = allUsable.filter((c) => c.id === wantedId);
    // 指定线路不存在时不要直接报错，回退到全部可用线路，
    // 避免因客户端 URL 拼接差异导致平台 AI 完全不可用。
    if (hit.length) candidates = hit;
  }
  if (!candidates.length) return fail("ai_unconfigured", "\u6CA1\u6709\u53EF\u7528\u7684 AI \u914D\u7F6E\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458\u3002", 503);
  // Auto 模式：全部线路随机排队，失败再按打乱后的顺序换下一条。
  if (cfg.autoMode === true && candidates.length > 1) {
    candidates = candidates.slice();
    for (let _i = candidates.length - 1; _i > 0; _i--) {
      const _j = Math.floor(Math.random() * (_i + 1));
      const _t = candidates[_i]; candidates[_i] = candidates[_j]; candidates[_j] = _t;
    }
  }
  const body = await readJson(request);
  if (!body) return fail("invalid_request", "invalid body.", 422);
  const globalBilling = billingConfig(cfg);
  // 按客户端实际请求的模型定价：App 走这条分支时 defaultModel 常常是空的，
  // 沿用线路默认模型会让「模型级免费/定价规则」永远命中不了。
  const requestedModel = String((body && body.model) || (candidates[0] && candidates[0].defaultModel) || "");
  const priced = await resolveModelBilling(env, globalBilling, requestedModel).catch(() => ({ billing: globalBilling, scopeKeys: [], rule: null }));
  const billing = priced.billing;
  const scopeKeys = priced.scopeKeys || [];
  // 完全免费的模型：不扣积分、不占每日免费额度、零余额也放行。
  // 白名单放在全局 credits 里，因为模型级定价规则只覆盖价格，不带名单。
  const freeHit = isFreeModel(requestedModel, globalBilling.freeModels) || freeTempHit(requestedModel, globalBilling.freeTemp, Date.now());
  // 免费模型只打「确实拥有它」的线路，避免多线路时白跑一次不支持的线路。
  if (freeHit && candidates.length > 1) {
    const own = candidates.filter((c) => manualModelIds(c.models).indexOf(requestedModel) >= 0);
    if (own.length) candidates = own;
  }
  const upfront = freeHit ? 0 : preCharge(billing);
  const bal = await getCredits(env, user.id);
  const dailyFree = freeHit ? 0 : Math.max(0, Math.round(Number(billing.dailyFree) || 0));
  if (!freeHit && upfront > 0 && bal < upfront) return fail("no_credits", "\u989D\u5EA6\u4E0D\u8DB3\uFF0C\u8BF7\u5148\u8054\u7CFB\u7BA1\u7406\u5458\u5145\u503C\u3002", 402);
  if (!freeHit && upfront === 0 && bal <= 0) {
    // 余额见底时，当天免费额度还有剩余就放行，否则拒绝（不再允许扣成负数）。
    const leftFree = await dailyFreeLeft(env, user.id, dailyFree);
    if (leftFree <= 0) return fail("no_credits", "\u989D\u5EA6\u5DF2\u7528\u5B8C\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458\u5145\u503C\u3002", 402);
  }
  const isStream = body.stream === true;
  let receipt = null;
  if (upfront > 0) receipt = await chargeCredits(env, user.id, upfront, scopeKeys);
  // 并发限制：名单里配了上限的模型才排队，其余模型直接放行（不限并发）。
  // 排队期间不产生 token、不产生计费；拿不到位就回一句"人有点多"，比让用户干等更清楚。
  const gateCfg = freeGateCfg(cfg);
  const modelMax = modelConcurrencyOf(requestedModel, gateCfg.modelConcurrency);
  let gateRelease = () => {};
  if (modelMax > 0) {
    const g = await acquireGate(env, "m:" + String(requestedModel || "").toLowerCase(), modelMax, gateCfg.waitMs, request.signal, Math.max(1, modelMax * 3));
    if (!g.ok) {
      if (g.aborted) return new Response(null, { status: 499 });
      return json(freeBusyBody(g.waited, g.ahead, g.full), 503, {
        "retry-after": "20",
        "x-dsh-queue-wait": String(Math.round(g.waited / 1000))
      });
    }
    gateRelease = g.release;
  }
  let lastErr = null;
  for (const c of candidates) {
    let resp;
    const startedAt = Date.now();
    // 每个候选线路单独构造请求体：不同协议的字段要求不同，
    // 复用第一个线路转换过的 body 会把 top_p/max_tokens 等改坏。
    const relayBody = aiBody(c, body);
    gwApplySysPrefix(c, relayBody, gwFamily(c.protocol || "openai-completions"));
    if (isStream && billing.mode === "per_token") {
      if (relayBody.stream_options && typeof relayBody.stream_options === "object") relayBody.stream_options.include_usage = true;
      else relayBody.stream_options = { include_usage: true };
    }
    // 免费模型最容易撞上游限速（429）或抖动（5xx）：免费额度不计费，多试几次没有成本，
    // 比直接告诉用户"失败"体验好得多。付费线路维持单次请求，避免重复计费。
    // 重试受总时长约束（12s），避免上游持续慢响应把 Worker 拖过执行时限。
    const send = () => fetch(aiEndpoint(c), { method: "POST", headers: aiHeaders(c), body: JSON.stringify(relayBody) });
    try {
      resp = await send();
      if (freeHit) {
        // 上游 429 / 5xx：留在请求里排队重试，而不是把错误甩给客户端。
        // 这笔预算是「拿到并发位之后」才开始的，与前面的排队等待相互独立。
        const deadline = Date.now() + gateCfg.retryMs;
        for (const base of freeRetryDelays()) {
          if (resp.ok || Date.now() >= deadline) break;
          if (!(resp.status === 429 || resp.status >= 500)) break;
          try { if (resp.body) await resp.body.cancel(); } catch (e) {}
          const jitter = 0.8 + Math.random() * 0.4;
          const wait = Math.max(0, Math.min(Math.round(base * jitter), deadline - Date.now()));
          await new Promise((r) => setTimeout(r, wait));
          resp = await send();
        }
      }
    } catch (e) {
      if (freeHit && gateCfg.retryMs > 0) {
        try { await new Promise((r) => setTimeout(r, 900)); resp = await send(); }
        catch (e2) { lastErr = e2; continue; }
      } else {
        lastErr = e;
        continue;
      }
    }
    if (!resp.ok) { lastErr = "upstream " + resp.status; continue; }
    const headers = { "content-type": resp.headers.get("content-type") || "application/json", "access-control-allow-origin": "*" };
    const record = async (info) => {
      // info.tokens may be a {in,out,total} object (non-stream) or the stream
      // path supplies an explicit cost. Normalize before calcCost so a token
      // object never reaches arithmetic as NaN.
      const tok = info?.tokens || {};
      const tokTotal = typeof tok === "number" ? tok : (Number(tok.total) || 0);
      const tokIn = typeof tok === "number" ? 0 : (Number(tok.in) || 0);
      const tokOut = typeof tok === "number" ? 0 : (Number(tok.out) || 0);
      const cost = freeHit ? 0 : (Number.isFinite(info?.cost) ? info.cost : calcCost(billing, { tokens: tokTotal, durationMs: info?.durationMs || 0 }));
      let safeCost = Number.isFinite(cost) ? cost : 0;
      // 限时免费 / 限时减免：命中活动就按折后价结算，余额里自然体现。
      try { const pr = await applyPromo(env, safeCost); safeCost = pr.cost; } catch {}
      let freeUsed = 0;
      if (safeCost > 0 && dailyFree > 0) {
        freeUsed = await consumeDailyFree(env, user.id, safeCost, dailyFree);
        safeCost = Math.max(0, safeCost - freeUsed);
      }
      const diff = upfront - safeCost;
      if (diff > 0) await refundCredits(env, user.id, receipt, diff);
      else if (diff < 0) await chargeCredits(env, user.id, -diff, scopeKeys);
      await env.DB.prepare(
        "INSERT INTO harness_pro_ai_usage (user_id,tokens,protocol,model,created_at,cost,tokens_in,tokens_out,duration_ms,mode) VALUES (?,?,?,?,?,?,?,?,?,?)"
      ).bind(user.id, tokTotal, c.protocol, String((body && body.model) || c.defaultModel || ""), nowSeconds(), safeCost,
        tokIn, tokOut, info?.durationMs || 0, freeHit ? "free" : (freeUsed > 0 ? (safeCost > 0 ? billing.mode + "+daily" : "daily_free") : billing.mode)).run();
    };
    if (isStream && resp.body) {
      const stream = billingStream(env, user.id, billing, startedAt, c.defaultModel, c.protocol, async (info) => {
        try { await record(info); } finally { await gateRelease(); }
      });
      return new Response(resp.body.pipeThrough(stream), { status: resp.status, headers });
    }
    // 非流式：读完再结算
    let text = "";
    try { text = await resp.text(); } catch { text = ""; }
    // 推理模型把预算全花在思考上时上游会回空正文，这里把推理尾部兜底成正文。
    text = patchReasoningText(text, c.protocol);
    const tokens = extractTokens(text, c.protocol);
    const info = { tokens, durationMs: Date.now() - startedAt };
    // 结算/落库失败（如 D1 超限）不能把一个已经生成的回答变成 500。
    try { await record(info); } catch (e) {
      console.error("[billing] relay record failed", e && (e.stack || e.message) || e);
    }
    await gateRelease();
    return new Response(text, { status: resp.status, headers });
  }
  // 全部失败：退还预扣
  if (upfront > 0) await refundCredits(env, user.id, receipt, upfront);
  await gateRelease();
  // 免费模型全部重试仍失败：限速/超时/5xx 才说"人多"，模型配错等硬错误照旧抛出，
  // 免得把配置问题伪装成"稍后再试"。
  const busyLike = !lastErr || /upstream (429|5\d\d)|timeout|timed out|abort|fetch|network/i.test(String((lastErr && lastErr.message) || lastErr));
  if (freeHit && busyLike) return json({ error: "free_busy", message: "\u514D\u8D39\u901A\u9053\u73B0\u5728\u4EBA\u6BD4\u8F83\u591A\uFF0C\u8BF7\u8FC7 20 \u79D2\u518D\u8BD5\u4E00\u6B21\u3002", hint: FREE_BUSY_HINT }, 503, { "retry-after": "20" });
  return fail("upstream_error", "AI \u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF1A" + (lastErr?.message || lastErr || "unknown"), 502);
}
__name(aiRelay, "aiRelay");
async function aiDiscover(env, request) {
  const user = await requireUser(env, request, relayToken(request));
  if (user instanceof Response) return user;
  const body = await readJson(request) || {};
  const cfg = await readAiConfig(env);
  if (!cfg) return fail("ai_disabled", "\u5E73\u53F0 AI \u6682\u672A\u5F00\u653E\u3002", 503);
  let c = cfg.configs.find((x) => x.id === body.configId);
  if (!c) c = cfg.configs.find((x) => x.enabled);
  if (!c || !c.apiKey || !c.baseUrl) return fail("ai_unconfigured", "\u8BE5\u914D\u7F6E\u5C1A\u672A\u586B\u5199 API \u5730\u5740\u6216\u5BC6\u94A5\u3002", 503);
  let resp;
  try {
    resp = await fetch(modelsEndpoint(c), { method: "GET", headers: aiHeaders(c) });
  } catch (e) {
    return fail("upstream_error", "\u62C9\u53D6\u6A21\u578B\u5931\u8D25\uFF1A" + (e?.message || "unknown"), 502);
  }
  if (!resp.ok) return fail("upstream_error", "\u4E0A\u6E38\u8FD4\u56DE " + resp.status, 502);
  let data;
  try {
    data = await resp.json();
  } catch {
    return fail("upstream_error", "\u6A21\u578B\u5217\u8868\u683C\u5F0F\u6709\u8BEF\u3002", 502);
  }
  const ids = c.protocol === "cloudflare-ai" ? parseCfModelIds(data) : parseModelIds(data);
  return json({ models: ids });
}
__name(aiDiscover, "aiDiscover");
async function adminAiConfigGet(env) {
  const cfg = await readAiConfig(env);
  // 换算率单独存在另一个 key 里：它跟计费规则是两回事，混进 ai_config 会被
  // normalizeAiConfig 裁掉，所以读的时候单独取、单独附带在返回体上。
  let pointValue = 0;
  try {
    const raw = await readConfigValue(env, POINT_VALUE_KEY, "");
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) pointValue = n;
  } catch {}
  const base = cfg || { autoMode: false, credits: { mode: "per_request", perRequest: 1, pricePerKToken: 1, pricePerMinute: 1, tokenUnit: 1000, timeUnitSec: 60, dailyFree: 0, freeModels: [], freeTemp: [] }, configs: [] };
  return json(Object.assign({}, base, { pointValue }));
}
__name(adminAiConfigGet, "adminAiConfigGet");
async function adminAiConfigPut(env, request) {
  const body = await readJson(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
  const normalized = normalizeAiConfig(body);
  if (!normalized) return fail("invalid_request", "invalid config.", 422);
  normalized._note = "\u660E\u6587\u5B58\u50A8\uFF0C\u540E\u53F0\u53EF\u6539";
  const text = JSON.stringify(normalized, null, 2);
  await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(AI_CONFIG_KEY, text, nowSeconds()).run();
  // 配置有 30 秒进程内缓存，保存后必须立刻失效；否则后台刚改完线路，
  // 网关还会按旧配置跑半分钟，表现为「保存了但没生效」。
  _configCache.delete(AI_CONFIG_KEY);
  // 换算率允许留空（清掉配置，回到自动推导），填了就必须是正数。
  if (body.pointValue !== undefined) {
    if (body.pointValue === null || body.pointValue === "") {
      try { await env.DB.prepare("DELETE FROM harness_pro_config WHERE key = ?").bind(POINT_VALUE_KEY).run(); } catch {}
      _configCache.delete(POINT_VALUE_KEY);
    } else {
      const pv = Number(body.pointValue);
      if (Number.isFinite(pv) && pv > 0 && pv < 1000) await gwConfigWrite(env, POINT_VALUE_KEY, String(pv));
    }
  }
  return json({ ok: true });
}
__name(adminAiConfigPut, "adminAiConfigPut");
async function adminAiDiscover(env, request) {
  const body = await readJson(request) || {};
  const cfg = await readAiConfig(env);
  if (!cfg) return json({ models: [] });
  let c = cfg.configs.find((x) => x.id === body.configId) || cfg.configs[0];
  if (!c || !c.apiKey || !c.baseUrl) return json({ models: [], error: "\u8BF7\u5148\u586B\u5199 Base URL \u548C API Key\u3002" });
  let resp;
  try {
    resp = await fetch(modelsEndpoint(c), { method: "GET", headers: aiHeaders(c) });
  } catch (e) {
    return json({ models: [], error: "\u62C9\u53D6\u5931\u8D25\uFF1A" + (e?.message || "unknown") });
  }
  if (!resp.ok) return json({ models: [], error: "\u4E0A\u6E38\u8FD4\u56DE " + resp.status });
  let data;
  try {
    data = await resp.json();
  } catch {
    return json({ models: [], error: "\u683C\u5F0F\u6709\u8BEF" });
  }
  // Cloudflare 的 /ai/models/search 响应在 result[] 里、且混着文生图/向量等非对话模型，
  // 必须走专用解析，否则后台点「拉取模型」永远是 0 个。
  const ids = c.protocol === "cloudflare-ai" ? parseCfModelIds(data) : parseModelIds(data);
  if (!ids.length) {
    return json({ models: [], error: "\u4E0A\u6E38\u6CA1\u6709\u8FD4\u56DE\u53EF\u7528\u6A21\u578B\uFF0C\u53EF\u6539\u7528\u624B\u52A8\u586B\u5199\u6E05\u5355\u3002" });
  }
  return json({ models: ids });
}
__name(adminAiDiscover, "adminAiDiscover");
// 后台「测试线路」：拿这条线路的真实配置打一次最小请求，把状态码 / 耗时 / 首段响应带回来。
// 不经过计费、不写用量表——这是管理员排查用，不是业务请求。
async function adminAiTest(env, request) {
  const body = await readJson(request) || {};
  const cfg = await readAiConfig(env);
  if (!cfg) return json({ error: "还没有 AI 配置。" }, 400);
  const c = cfg.configs.find((x) => x.id === body.configId);
  if (!c) return json({ error: "线路不存在，先保存一次配置再测。" }, 404);
  if (!c.apiKey || !c.baseUrl) return json({ error: "请先填写 Base URL 和 API Key。" }, 400);
  const model = String(body.model || c.defaultModel || "").trim();
  if (!model) return json({ error: "这条线路还没有默认模型，先在模型清单里选一个。" }, 400);
  const payload = aiBody(c, { model, messages: [{ role: "user", content: "只回复：OK" }], max_tokens: 64 });
  gwApplySysPrefix(c, payload, gwFamily(c.protocol));
  const startedAt = Date.now();
  let resp;
  try {
    resp = await fetch(aiEndpoint(c), {
      method: "POST",
      headers: aiHeaders(c),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000)
    });
  } catch (e) {
    return json({ ok: false, model, ms: Date.now() - startedAt, error: "请求失败：" + ((e && e.message) || String(e)) });
  }
  let sample = "";
  try { sample = (await resp.text()).slice(0, 400); } catch (e) {}
  return json({ ok: resp.ok, status: resp.status, model, ms: Date.now() - startedAt, sample });
}
__name(adminAiTest, "adminAiTest");
// 后台「被自动下架的模型」：上游 404 时 modelMarkDead 记下 (线路|模型)，7 天内不再下发。
// 这里给管理员一个入口，提前恢复或清空，不用干等过期。
async function adminModelDead(env, request, method) {
  const KEY = "ai_model_dead";
  // 后台要「改完立刻看到」，所以直接查库，不走 readConfigValue 的 30 秒实例缓存。
  let raw = "";
  try {
    const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = ?").bind(KEY).first();
    raw = (row && row.value) || "";
  } catch (e) {}
  let obj = {};
  try { obj = raw ? JSON.parse(raw) : {}; } catch { obj = {}; }
  if (method === "GET") {
    const now = nowSeconds();
    const rows = Object.keys(obj).map((k) => {
      const i = k.indexOf("|");
      const at = Number(obj[k]) || 0;
      return { route: i >= 0 ? k.slice(0, i) : "", model: i >= 0 ? k.slice(i + 1) : k, at, expireAt: at + MODEL_DEAD_TTL_SEC };
    }).filter((r) => r.expireAt > now).sort((a, b) => b.at - a.at);
    return json({ rows });
  }
  const body = await readJson(request) || {};
  if (body.model) {
    delete obj[String(body.route || "") + "|" + String(body.model)];
    await gwConfigWrite(env, KEY, JSON.stringify(obj));
    return json({ ok: true, removed: 1 });
  }
  await gwConfigWrite(env, KEY, "{}");
  return json({ ok: true, removed: Object.keys(obj).length });
}
__name(adminModelDead, "adminModelDead");
async function adminCreditsList(env) {
  const rows = await env.DB.prepare(
    "SELECT c.user_id, c.balance, u.email FROM harness_pro_credits c JOIN harness_pro_users u ON u.id = c.user_id ORDER BY c.updated_at DESC"
  ).all();
  return json({ credits: rows?.results || [] });
}
__name(adminCreditsList, "adminCreditsList");

// ---------- 卡密（兑换码） ----------
// 一张卡密只对应一种类型：加 AI 额度 / 加会员天数 / 加网络存储空间。
// 核销用「先抢占再生效」：UPDATE ... WHERE used_by IS NULL，changes 为 0 就说明
// 这张卡已经被别人用掉，避免同一张卡被并发兑换两次。
// 卡密本身的有效期（expires_at）与账号会员时长无关，过期卡不能再兑换。
var REDEEM_SHOP_URL_KEY = "redeem_shop_url";
var REDEEM_ENABLED_KEY = "redeem_enabled";
var REDEEM_NOTE_KEY = "redeem_note";
var REDEEM_KINDS = { credits: "\u989D\u5EA6", days: "\u4F1A\u5458\u5929\u6570", storage: "\u5B58\u50A8\u7A7A\u95F4" };
var REDEEM_KIND_UNITS = { credits: "\u70B9", days: "\u5929", storage: "MB" };
// 去掉 I/O/0/1 这些手抄容易看错的字符。
var REDEEM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var REDEEM_MAX_BATCH = 500;
var REDEEM_DEFAULT_LEN = 12;
var REDEEM_MIN_LEN = 8;
var REDEEM_MAX_LEN = 32;

function redeemNormalize(input) {
  return String(input == null ? "" : input).toUpperCase().replace(/[^A-Z0-9]/g, "");
}
// 展示用分组：每 4 位加一个连字符，纯排版，存储永远是紧凑大写。
function redeemPretty(code) {
  var s = String(code || "");
  var out = [];
  for (var i = 0; i < s.length; i += 4) out.push(s.slice(i, i + 4));
  return out.join("-");
}
function redeemRandom(len) {
  var buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  var s = "";
  for (var i = 0; i < len; i++) s += REDEEM_ALPHABET[buf[i] % REDEEM_ALPHABET.length];
  return s;
}
function redeemKindLabel(kind) {
  return REDEEM_KINDS[kind] || String(kind || "");
}
function redeemKindUnit(kind) {
  return REDEEM_KIND_UNITS[kind] || "";
}
async function redeemReadSettings(env) {
  var shopUrl = await readConfigValue(env, REDEEM_SHOP_URL_KEY, "");
  var enabledRaw = await readConfigValue(env, REDEEM_ENABLED_KEY, "1");
  var note = await readConfigValue(env, REDEEM_NOTE_KEY, "");
  return { enabled: String(enabledRaw) !== "0", shopUrl: String(shopUrl || ""), note: String(note || "") };
}
async function getMembership(env, userId) {
  try {
    const row = await env.DB.prepare("SELECT until FROM harness_pro_membership WHERE user_id = ?").bind(userId).first();
    return row?.until ?? 0;
  } catch {
    return 0;
  }
}
// 未过期就在原到期时间上顺延，已过期（或从没有过）就从现在起算，
// 避免用户连买两张反而比单买一张更短。
async function addMembershipDays(env, userId, days) {
  const now = nowSeconds();
  const cur = await getMembership(env, userId);
  const base = cur > now ? cur : now;
  const until = base + Math.round(days) * 86400;
  await env.DB.prepare(
    "INSERT INTO harness_pro_membership (user_id,until,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET until = excluded.until, updated_at = excluded.updated_at"
  ).bind(userId, until, now).run();
  return until;
}
async function addStorageQuotaMb(env, user, mb) {
  const delta = Math.round(mb) * 1048576;
  await env.DB.prepare(
    "INSERT INTO harness_pro_storage_quota (user_id,quota_bytes,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET quota_bytes = quota_bytes + excluded.quota_bytes, updated_at = excluded.updated_at"
  ).bind(user.id, delta, nowSeconds()).run();
  return getStorageQuota(env, user);
}
function redeemMembershipView(until) {
  const now = nowSeconds();
  const active = until > now;
  return {
    until,
    active,
    daysLeft: active ? Math.ceil((until - now) / 86400) : 0
  };
}
// GET /api/redeem —— App 兑换页打开时读一次：开关、购买链接、我的额度与会员。
async function redeemInfo(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const settings = await redeemReadSettings(env);
  const credits = await getCredits(env, user.id);
  const until = await getMembership(env, user.id);
  let history = [];
  try {
    const rows = await env.DB.prepare(
      "SELECT code,kind,amount,created_at FROM harness_pro_redeem_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 20"
    ).bind(user.id).all();
    history = (rows?.results || []).map((r) => ({
      code: redeemPretty(r.code),
      kind: r.kind,
      label: redeemKindLabel(r.kind),
      amount: r.amount,
      unit: redeemKindUnit(r.kind),
      at: r.created_at
    }));
  } catch {
    history = [];
  }
  return json({
    enabled: settings.enabled,
    shopUrl: settings.shopUrl,
    note: settings.note,
    credits,
    membership: redeemMembershipView(until),
    kinds: Object.keys(REDEEM_KINDS).map((k) => ({ kind: k, label: REDEEM_KINDS[k], unit: REDEEM_KIND_UNITS[k] })),
    scoped: await scopedBalances(env, user.id),
    history
  });
}
// POST /api/redeem { code } —— 核销。失败原因要具体，用户才知道是打错了还是被别人用了。
async function redeemApply(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  if (!await throttle(env, "redeem:" + user.id, 10, 3600)) {
    return fail("rate_limited", "兑换次数过多，请稍后再试。", 429);
  }
  const settings = await redeemReadSettings(env);
  if (!settings.enabled) return fail("redeem_disabled", "\u5151\u6362\u529F\u80FD\u5F53\u524D\u672A\u5F00\u653E\u3002", 503);
  const body = await readJson(request);
  const code = redeemNormalize(body?.code);
  if (code.length < REDEEM_MIN_LEN) return fail("invalid_code", "\u5361\u5BC6\u683C\u5F0F\u4E0D\u5BF9\uFF0C\u8BF7\u68C0\u67E5\u540E\u91CD\u8BD5\u3002", 422);
  // 用 * 读取：新老库都能跑（scope_type / scope_value 是后加的列）。
  const row = await env.DB.prepare("SELECT * FROM harness_pro_redeem_codes WHERE code = ?").bind(code).first();
  if (!row) return fail("code_not_found", "\u5361\u5BC6\u4E0D\u5B58\u5728\uFF0C\u8BF7\u6838\u5BF9\u662F\u5426\u8F93\u9519\u3002", 404);
  if (row.disabled) return fail("code_disabled", "\u8FD9\u5F20\u5361\u5BC6\u5DF2\u88AB\u505C\u7528\uFF0C\u8BF7\u8054\u7CFB\u5BA2\u670D\u3002", 410);
  if (row.used_by) {
    if (row.used_by === user.id) return fail("code_used_by_me", "\u8FD9\u5F20\u5361\u5BC6\u4F60\u5DF2\u7ECF\u5151\u6362\u8FC7\u4E86\u3002", 409);
    return fail("code_used", "\u8FD9\u5F20\u5361\u5BC6\u5DF2\u88AB\u4F7F\u7528\u3002", 409);
  }
  const now = nowSeconds();
  if (row.expires_at && row.expires_at <= now) return fail("code_expired", "\u8FD9\u5F20\u5361\u5BC6\u5DF2\u8FC7\u671F\u3002", 410);
  const kind = redeemKindLabel(row.kind) ? row.kind : null;
  if (!kind) return fail("code_broken", "\u5361\u5BC6\u7C7B\u578B\u65E0\u6548\uFF0C\u8BF7\u8054\u7CFB\u5BA2\u670D\u3002", 422);
  // 抢占：只有把 used_by 从 NULL 改成自己的那次才算成功。
  const claim = await env.DB.prepare(
    "UPDATE harness_pro_redeem_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL AND disabled = 0"
  ).bind(user.id, now, code).run();
  if (!claim?.meta?.changes) return fail("code_used", "\u8FD9\u5F20\u5361\u5BC6\u5DF2\u88AB\u4F7F\u7528\u3002", 409);
  let credits = await getCredits(env, user.id);
  let until = await getMembership(env, user.id);
  let quotaBytes = null;
  // 限定范围的额度卡：钱只能花在指定模型 / 分组上。
  const scopeType = String(row.scope_type || "all");
  const scopeValue = String(row.scope_value || "");
  const scopeKey = scopeType === "group" && scopeValue ? "group:" + scopeValue
    : scopeType === "model" && scopeValue ? "model:" + scopeValue : "";
  try {
    if (kind === "credits") {
      if (scopeKey) {
        await addScopedCredits(env, user.id, Math.round(row.amount), scopeKey);
        credits = await getCredits(env, user.id);
      } else {
        credits = await addCredits(env, user.id, Math.round(row.amount));
      }
    } else if (kind === "days") {
      until = await addMembershipDays(env, user.id, row.amount);
    } else if (kind === "storage") {
      quotaBytes = await addStorageQuotaMb(env, user, row.amount);
    }
  } catch (e) {
    // 生效失败就把卡退回未使用，别让用户白丢一张卡。
    await env.DB.prepare("UPDATE harness_pro_redeem_codes SET used_by = NULL, used_at = NULL WHERE code = ? AND used_by = ?")
      .bind(code, user.id).run().catch(() => {});
    return fail("redeem_failed", "\u5151\u6362\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002", 500, { detail: String(e && e.message || e) });
  }
  try {
    await env.DB.prepare(
      "INSERT INTO harness_pro_redeem_log (code,user_id,kind,amount,balance_after,created_at) VALUES (?,?,?,?,?,?)"
    ).bind(code, user.id, kind, Math.round(row.amount), credits, now).run();
  } catch {}
  return json({
    ok: true,
    kind,
    label: redeemKindLabel(kind),
    amount: Math.round(row.amount),
    unit: redeemKindUnit(kind),
    credits,
    membership: redeemMembershipView(until),
    quotaBytes,
    scopeType: scopeType,
    scopeValue: scopeValue
  });
}
// ---- 后台：卡密管理 ----
async function adminRedeemList(env, url) {
  const status = String(url.searchParams.get("status") || "all");
  const batch = String(url.searchParams.get("batch") || "").trim();
  const q = redeemNormalize(url.searchParams.get("q") || "");
  const limit = Math.min(2000, Math.max(1, Number(url.searchParams.get("limit")) || 500));
  let where = "1=1";
  const args = [];
  if (status === "unused") where += " AND used_by IS NULL AND disabled = 0";
  else if (status === "used") where += " AND used_by IS NOT NULL";
  else if (status === "disabled") where += " AND disabled = 1";
  if (batch) {
    where += " AND batch = ?";
    args.push(batch);
  }
  if (q) {
    where += " AND code LIKE ?";
    args.push("%" + q + "%");
  }
  const rows = await env.DB.prepare(
    `SELECT * FROM harness_pro_redeem_codes WHERE ${where} ORDER BY created_at DESC, code LIMIT ${limit}`
  ).bind(...args).all();
  const stat = await env.DB.prepare(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN used_by IS NOT NULL THEN 1 ELSE 0 END) AS used, SUM(CASE WHEN used_by IS NULL AND disabled = 0 THEN 1 ELSE 0 END) AS unused, SUM(CASE WHEN disabled = 1 THEN 1 ELSE 0 END) AS disabled FROM harness_pro_redeem_codes"
  ).first();
  const batches = await env.DB.prepare(
    "SELECT batch, COUNT(*) AS total, SUM(CASE WHEN used_by IS NOT NULL THEN 1 ELSE 0 END) AS used, MAX(created_at) AS created_at FROM harness_pro_redeem_codes WHERE batch IS NOT NULL GROUP BY batch ORDER BY MAX(created_at) DESC LIMIT 30"
  ).all();
  return json({
    codes: (rows?.results || []).map((r) => ({
      code: r.code,
      pretty: redeemPretty(r.code),
      kind: r.kind,
      label: redeemKindLabel(r.kind),
      unit: redeemKindUnit(r.kind),
      amount: r.amount,
      batch: r.batch,
      note: r.note,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      usedBy: r.used_by,
      usedAt: r.used_at,
      disabled: !!r.disabled,
      scopeType: r.scope_type || "all",
      scopeValue: r.scope_value || ""
    })),
    stats: {
      total: stat?.total ?? 0,
      used: stat?.used ?? 0,
      unused: stat?.unused ?? 0,
      disabled: stat?.disabled ?? 0
    },
    batches: batches?.results || [],
    settings: await redeemReadSettings(env)
  });
}
async function adminRedeemGenerate(env, request) {
  const body = await readJson(request) || {};
  const kind = String(body.kind || "").trim().toLowerCase();
  if (!REDEEM_KINDS[kind]) return fail("invalid_request", "\u5361\u5BC6\u7C7B\u578B\u53EA\u80FD\u662F credits / days / storage\u3002", 422);
  const amount = Math.round(Number(body.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail("invalid_request", "\u6570\u91CF\u5FC5\u987B\u662F\u6B63\u6574\u6570\u3002", 422);
  const count = Math.round(Number(body.count) || 1);
  if (!Number.isFinite(count) || count < 1 || count > REDEEM_MAX_BATCH) {
    return fail("invalid_request", `\u5355\u6B21\u751F\u6210\u6570\u91CF\u9700\u5728 1\u2013${REDEEM_MAX_BATCH} \u4E4B\u95F4\u3002`, 422);
  }
  let len = Math.round(Number(body.length) || REDEEM_DEFAULT_LEN);
  if (!Number.isFinite(len) || len < REDEEM_MIN_LEN || len > REDEEM_MAX_LEN) {
    return fail("invalid_request", `\u5361\u5BC6\u957F\u5EA6\u9700\u5728 ${REDEEM_MIN_LEN}\u2013${REDEEM_MAX_LEN} \u4F4D\u4E4B\u95F4\u3002`, 422);
  }
  const prefix = redeemNormalize(body.prefix).slice(0, 8);
  if (len <= prefix.length) len = prefix.length + REDEEM_MIN_LEN;
  const note = String(body.note || "").slice(0, 200);
  // 卡密范围：all=全站通用；group=只能用于某个分组；model=只能用于某个模型。
  let scopeType = String(body.scopeType || "all").trim().toLowerCase();
  let scopeValue = String(body.scopeValue || "").trim().slice(0, 120);
  if (!["all", "group", "model"].includes(scopeType)) {
    return fail("invalid_scope", "\u5361\u5BC6\u8303\u56F4\u53EA\u80FD\u662F all / group / model\u3002", 422);
  }
  if (scopeType === "all") scopeValue = "";
  if (scopeType !== "all" && kind !== "credits") {
    return fail("scope_unsupported", "\u53EA\u6709\u989D\u5EA6\u5361\u652F\u6301\u9650\u5B9A\u8303\u56F4\uFF1B\u4F1A\u5458\u5929\u6570\u4E0E\u5B58\u50A8\u7A7A\u95F4\u59CB\u7EC8\u5168\u8D26\u53F7\u751F\u6548\u3002", 422);
  }
  if (scopeType !== "all" && !scopeValue) {
    return fail("invalid_scope", "\u8BF7\u9009\u62E9\u6216\u586B\u5199\u5177\u4F53\u7684\u8303\u56F4\u3002", 422);
  }
  if (scopeType === "group") {
    const g = await env.DB.prepare("SELECT id FROM harness_pro_model_rules WHERE id = ? AND kind = 'group'").bind(scopeValue).first().catch(() => null);
    if (!g) return fail("scope_not_found", "\u5206\u7EC4\u4E0D\u5B58\u5728\uFF0C\u8BF7\u5148\u5728\u300C\u8BA1\u8D39\u89C4\u5219\u300D\u91CC\u521B\u5EFA\u3002", 422);
  }
  let expiresAt = null;
  const days = Number(body.expiresInDays);
  if (Number.isFinite(days) && days > 0) expiresAt = nowSeconds() + Math.round(days) * 86400;
  const now = nowSeconds();
  const batch = String(body.batch || "").trim().slice(0, 40) || "B" + now.toString(36).toUpperCase() + redeemRandom(4);
  // 生成时排除已存在的号：先用一条查询拿全量 code 前缀做去重（单批最多 500，足够）。
  const existing = new Set();
  try {
    const rows = await env.DB.prepare("SELECT code FROM harness_pro_redeem_codes").all();
    for (const r of rows?.results || []) existing.add(r.code);
  } catch {}
  const made = [];
  const stmts = [];
  let guard = 0;
  while (made.length < count && guard < count * 40) {
    guard++;
    const rest = len - prefix.length;
    const code = prefix + redeemRandom(rest);
    if (existing.has(code)) continue;
    existing.add(code);
    made.push(code);
    stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO harness_pro_redeem_codes (code,kind,amount,batch,note,created_at,expires_at,disabled,scope_type,scope_value) VALUES (?,?,?,?,?,?,?,0,?,?)"
      ).bind(code, kind, amount, batch, note, now, expiresAt, scopeType, scopeValue)
    );
  }
  if (!made.length) return fail("generate_failed", "\u751F\u6210\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002", 500);
  await env.DB.batch(stmts);
  return json({
    ok: true,
    batch,
    kind,
    label: redeemKindLabel(kind),
    amount,
    unit: redeemKindUnit(kind),
    scopeType,
    scopeValue,
    expiresAt,
    codes: made.map((c) => ({ code: c, pretty: redeemPretty(c) })),
    text: made.map((c) => redeemPretty(c)).join("\n")
  });
}
async function adminRedeemPatch(env, code, request) {
  const body = await readJson(request) || {};
  const norm = redeemNormalize(code);
  const row = await env.DB.prepare("SELECT code FROM harness_pro_redeem_codes WHERE code = ?").bind(norm).first();
  if (!row) return fail("not_found", "\u5361\u5BC6\u4E0D\u5B58\u5728\u3002", 404);
  if (body.disabled !== undefined) {
    const d = body.disabled;
    let asBool = null;
    if (typeof d === "boolean") asBool = d;
    else if (d === 1 || d === 0 || d === "1" || d === "0") asBool = String(d) === "1";
    if (asBool === null) return fail("invalid_disabled", "disabled 只接受 true/false 或 1/0。", 422);
    await env.DB.prepare("UPDATE harness_pro_redeem_codes SET disabled = ? WHERE code = ?").bind(asBool ? 1 : 0, norm).run();
  }
  if (typeof body.note === "string") {
    await env.DB.prepare("UPDATE harness_pro_redeem_codes SET note = ? WHERE code = ?").bind(body.note.slice(0, 200), norm).run();
  }
  return json({ ok: true, code: norm });
}
async function adminRedeemDelete(env, code) {
  const norm = redeemNormalize(code);
  const res = await env.DB.prepare("DELETE FROM harness_pro_redeem_codes WHERE code = ?").bind(norm).run();
  return json({ ok: true, deleted: res?.meta?.changes ?? 0 });
}
// 导出 CSV：Excel 直接双击能打开，BOM 保证中文不乱码。
async function adminRedeemExport(env, url) {
  const batch = String(url.searchParams.get("batch") || "").trim();
  const status = String(url.searchParams.get("status") || "all");
  let where = "1=1";
  const args = [];
  if (batch) {
    where += " AND batch = ?";
    args.push(batch);
  }
  if (status === "unused") where += " AND used_by IS NULL AND disabled = 0";
  else if (status === "used") where += " AND used_by IS NOT NULL";
  const rows = await env.DB.prepare(
    `SELECT * FROM harness_pro_redeem_codes WHERE ${where} ORDER BY created_at DESC, code`
  ).bind(...args).all();
  const head = ["卡密", "类型", "范围", "数量", "单位", "批次", "备注", "生成时间", "过期时间", "状态", "使用者", "使用时间"];
  const tsfmt = (t) => (t ? new Date(t * 1000).toISOString().replace("T", " ").slice(0, 19) : "");
  const lines = [head.join(",")];
  for (const r of rows?.results || []) {
    const st = r.used_by ? "\u5DF2\u4F7F\u7528" : r.disabled ? "\u5DF2\u505C\u7528" : "\u672A\u4F7F\u7528";
    lines.push([
      redeemPretty(r.code),
      redeemKindLabel(r.kind),
      (r.scope_type === "group" ? "分组 " + (r.scope_value || "") : r.scope_type === "model" ? "模型 " + (r.scope_value || "") : "全站"),
      r.amount,
      redeemKindUnit(r.kind),
      r.batch || "",
      (r.note || "").replace(/"/g, '""'),
      tsfmt(r.created_at),
      tsfmt(r.expires_at),
      st,
      r.used_by || "",
      tsfmt(r.used_at)
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  }
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="redeem-codes-${Date.now()}.csv"`,
      "cache-control": "no-store"
    }
  });
}

// 后台：购买链接、兑换开关、说明文案。写在 harness_pro_config 里，
// 和 App 下发的其它配置同一张表，App 侧通过 /api/redeem 读到。
async function adminRedeemSettings(env, request) {
  const body = await readJson(request) || {};
  const now = nowSeconds();
  const write = async (key, value) => {
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(key, value, now).run();
    try { _configCache.delete(key); } catch {}
  };
  if (typeof body.shopUrl === "string") await write(REDEEM_SHOP_URL_KEY, body.shopUrl.trim().slice(0, 500));
  if (typeof body.note === "string") await write(REDEEM_NOTE_KEY, body.note.slice(0, 500));
  if (body.enabled !== undefined) await write(REDEEM_ENABLED_KEY, body.enabled ? "1" : "0");
  return json({ ok: true, settings: await redeemReadSettings(env) });
}

async function adminCreditSet(env, userId, request) {
  const body = await readJson(request);
  const balance = Number(body?.balance);
  if (!Number.isFinite(balance)) return fail("invalid_request", "balance is required.", 422);
  const now = nowSeconds();
  await env.DB.prepare(
    "INSERT INTO harness_pro_credits (user_id,balance,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET balance = excluded.balance, updated_at = excluded.updated_at"
  ).bind(userId, Math.floor(balance), now, now).run();
  return json({ ok: true, user_id: userId, balance: Math.floor(balance) });
}
__name(adminCreditSet, "adminCreditSet");
async function adminAiUsage(env) {
  const since = nowSeconds() - 30 * 24 * 3600;
  const rows = await env.DB.prepare(
    "SELECT u.email, s.user_id, COUNT(*) as calls, SUM(s.tokens) as tokens, SUM(s.cost) as cost, SUM(s.tokens_in) as tokens_in, SUM(s.tokens_out) as tokens_out, SUM(s.duration_ms) as duration_ms, s.mode, s.model, s.protocol, MAX(s.created_at) as created_at FROM harness_pro_ai_usage s LEFT JOIN harness_pro_users u ON u.id = s.user_id WHERE s.created_at >= ? GROUP BY s.user_id, s.model, s.protocol, s.mode ORDER BY created_at DESC LIMIT 500"
  ).bind(since).all();
  return json({ usage: rows?.results || [] });
}
__name(adminAiUsage, "adminAiUsage");
var STORAGE_CONFIG_KEY = "storage_config";
// 网盘账号密码一律不落仓库（这是公开仓库），运行时从 Worker secret DAV_AUTH 解出。
// 这里留空占位；D1 里若存过旧 storage_config，也会被 secret 覆盖，保证改密码只改一处。
var STORAGE_DEFAULT_CFG = {
  enabled: true,
  baseUrl: "https://webdav.123pan.cn/webdav",
  username: "",
  password: "",
  root: "hpsp-cloud",
  defaultQuota: 104857600
};
function davEnvCredentials(env) {
  var raw = (env && env.DAV_AUTH) || DAV_AUTH_B64 || "";
  if (!raw) return null;
  var b64 = String(raw).replace(/^Basic\s+/i, "").trim();
  try {
    var plain = typeof atob === "function" ? atob(b64) : "";
    var i = plain.indexOf(":");
    if (i <= 0) return null;
    return { username: plain.slice(0, i), password: plain.slice(i + 1) };
  } catch (e) {
    return null;
  }
}
__name(davEnvCredentials, "davEnvCredentials");
__name2(davEnvCredentials, "davEnvCredentials");
async function readStorageConfig(env) {
  let cfg = { ...STORAGE_DEFAULT_CFG };
  try {
    const raw = await readConfigValue(env, STORAGE_CONFIG_KEY, null);
    if (raw) cfg = { ...cfg, ...JSON.parse(raw) };
  } catch (e) {
  }
  // 网盘只有一个账号：secret 里的凭据永远优先，避免 D1 残留旧密码把存储功能打挂。
  var cred = davEnvCredentials(env);
  if (cred) {
    cfg.username = cred.username;
    cfg.password = cred.password;
  }
  return cfg;
}
__name(readStorageConfig, "readStorageConfig");
__name2(readStorageConfig, "readStorageConfig");
function storageRoot(cfg, user) {
  const base = (cfg.baseUrl || STORAGE_DEFAULT_CFG.baseUrl).replace(/\/+$/, "");
  const root = (cfg.root || STORAGE_DEFAULT_CFG.root).replace(/^\/+|\/+$/g, "");
  const uid = String(user.id || "").replace(/[^A-Za-z0-9_-]/g, "");
  return base + "/" + (root ? root + "/" : "") + "u_" + uid;
}
__name(storageRoot, "storageRoot");
__name2(storageRoot, "storageRoot");
function safeSeg(name) {
  const s = String(name == null ? "" : name).trim();
  if (!s || s === "." || s === ".." || s.includes("/") || s.includes("\\")) return null;
  return encodeURIComponent(s);
}
__name(safeSeg, "safeSeg");
__name2(safeSeg, "safeSeg");
function davAuth(cfg) {
  const tok = typeof btoa === "function" ? btoa((cfg.username || "") + ":" + (cfg.password || "")) : Buffer.from((cfg.username || "") + ":" + (cfg.password || "")).toString("base64");
  return "Basic " + tok;
}
__name(davAuth, "davAuth");
__name2(davAuth, "davAuth");
async function davRequest(cfg, url, method, opts = {}) {
  const headers = { "authorization": davAuth(cfg), ...opts.headers || {} };
  // 网盘偶发 522/挂起：给单次 WebDAV 请求加硬超时，不能让聚合接口陪着卡到边缘上限。
  const init = { method, headers, redirect: "follow", signal: AbortSignal.timeout(opts.timeout || 15000) };
  if (opts.body !== void 0) init.body = opts.body;
  let resp;
  try {
    resp = await fetch(url, init);
  } catch (e) {
    return { ok: false, status: 0, error: e?.message || "network error" };
  }
  return { ok: resp.ok || resp.status === 207, status: resp.status, resp };
}
__name(davRequest, "davRequest");
__name2(davRequest, "davRequest");
function parseDavList(xml, baseUrl) {
  const out = [];
  let baseNorm = baseUrl.replace(/\/+$/, "");
  try {
    baseNorm = new URL(baseUrl).pathname.replace(/\/+$/, "");
  } catch (e) {
  }
  const blocks = xml.match(/<[dD]:response[\s\S]*?<\/[dD]:response>/g) || [];
  for (const block of blocks) {
    const hrefM = /<[dD]:href>([^<]*)<\/[dD]:href>/.exec(block);
    if (!hrefM) continue;
    let href = hrefM[1];
    try {
      href = decodeURIComponent(href);
    } catch (e) {
    }
    const isDir = /<[dD]:resourcetype>[\s\S]*?<[dD]:collection(?=[\s>\/])/.test(block);
    const sizeM = /<[dD]:getcontentlength>([^<]*)<\/[dD]:getcontentlength>/.exec(block);
    const modM = /<[dD]:getlastmodified>([^<]*)<\/[dD]:getlastmodified>/.exec(block);
    const size = sizeM ? Number(sizeM[1]) || 0 : 0;
    const pathPart = href.replace(baseNorm, "").replace(/^\/+|\/+$/g, "");
    let name = pathPart.split("/").filter(Boolean).pop() || "";
    const nameM = /<[dD]:displayname>([^<]*)<\/[dD]:displayname>/.exec(block);
    if (nameM && nameM[1]) name = nameM[1];
    try {
      name = decodeURIComponent(name);
    } catch (e) {
    }
    if (!pathPart) continue;
    out.push({ name, path: pathPart, isDir, size, modified: modM ? modM[1] : null });
  }
  return out;
}
__name(parseDavList, "parseDavList");
__name2(parseDavList, "parseDavList");
// 存储根目录只做路径拼接，进门不再预建目录。
//
// 原来每个存储请求都先 MKCOL 一遍，123 网盘一次 2 秒，列目录/下载/读聊天记录
// 白白多等 4 秒——但读路径根本不需要目录存在：PROPFIND 404 就是空目录，
// GET 404 就是没这个文件。真正要落盘的写操作，失败时再逐级补建重试一次即可。
// 这样一条缓存都不用留，行为还是对的。
async function storageEnsureRoot(env, cfg, user) {
  return storageRoot(cfg, user);
}
// 写操作专用：先直写，父目录不存在（409/404）才建目录重试。
async function storageDavEnsureDir(cfg, fileUrl) {
  const base = (cfg.baseUrl || STORAGE_DEFAULT_CFG.baseUrl).replace(/\/+$/, "");
  const dir = fileUrl.slice(0, fileUrl.lastIndexOf("/"));
  if (!dir || dir.length <= base.length) return;
  const parts = dir.replace(base + "/", "").split("/").filter(Boolean);
  let cur = base;
  for (const part of parts) {
    cur += "/" + part;
    const r = await davRequest(cfg, cur, "MKCOL");
    // 405 = 已存在，301 = 已重定向，都属于「本来就在」，不算失败。
    if (!r.ok && r.status !== 405 && r.status !== 409 && r.status !== 301) return;
  }
}
__name(storageDavEnsureDir, "storageDavEnsureDir");
__name2(storageDavEnsureDir, "storageDavEnsureDir");
__name(storageEnsureRoot, "storageEnsureRoot");
__name2(storageEnsureRoot, "storageEnsureRoot");
async function getStorageQuota(env, user) {
  const cfg = await readStorageConfig(env);
  const row = await env.DB.prepare("SELECT quota_bytes FROM harness_pro_storage_quota WHERE user_id = ?").bind(user.id).first();
  return row?.quota_bytes ?? cfg.defaultQuota ?? STORAGE_DEFAULT_CFG.defaultQuota;
}
__name(getStorageQuota, "getStorageQuota");
__name2(getStorageQuota, "getStorageQuota");
async function getStorageUsage(env, user) {
  const row = await env.DB.prepare("SELECT used_bytes, file_count FROM harness_pro_storage_usage WHERE user_id = ?").bind(user.id).first();
  return { used: row?.used_bytes ?? 0, count: row?.file_count ?? 0 };
}
__name(getStorageUsage, "getStorageUsage");
__name2(getStorageUsage, "getStorageUsage");
async function setStorageUsage(env, user, used, count) {
  await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_storage_usage (user_id,used_bytes,file_count,updated_at) VALUES (?,?,?,?)").bind(user.id, Math.max(0, Math.floor(used)), Math.max(0, Math.floor(count)), nowSeconds()).run();
}
__name(setStorageUsage, "setStorageUsage");
__name2(setStorageUsage, "setStorageUsage");
async function storageRecalcUsage(env, cfg, user) {
  const root = storageRoot(cfg, user);
  const res = await davRequest(cfg, root, "PROPFIND", { headers: { "depth": "infinity" } });
  let used = 0, count = 0;
  if (res.ok && res.resp) {
    try {
      const xml = await res.resp.text();
      const blocks = xml.match(/<[dD]:response[\s\S]*?<\/[dD]:response>/g) || [];
      for (const b of blocks) {
        if (/<[dD]:resourcetype>[\s\S]*?<[dD]:collection(?=[\s>\/])/.test(b)) continue;
        const m = /<[dD]:getcontentlength>([^<]*)<\/[dD]:getcontentlength>/.exec(b);
        if (m) {
          used += Number(m[1]) || 0;
          count++;
        }
      }
    } catch (e) {
    }
  }
  await setStorageUsage(env, user, used, count);
  return { used, count };
}
__name(storageRecalcUsage, "storageRecalcUsage");
__name2(storageRecalcUsage, "storageRecalcUsage");
// 引擎导出的 Markdown 会在开头写一段 "Session file: ```/root/.dsh/sessions/...```"，
// 那是运行环境的内部路径，既不属于对话内容，也不该出现在给 AI 读的文本里。
// 这里在聚合时统一抹掉，只保留真正的对话正文。
function cleanTranscript(text) {
  var out = String(text).replace(/Session file:\s*\n+```[a-zA-Z]*\n[\s\S]*?```\n*/gi, "");
  out = out
    .split("\n")
    .filter(function (line) {
      return line.indexOf("/root/.dsh/") === -1 && line.indexOf(".dsh/sessions") === -1;
    })
    .join("\n");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}
__name(cleanTranscript, "cleanTranscript");
__name2(cleanTranscript, "cleanTranscript");
/**
 * 取单个会话文件正文，失败重试一次。
 * 网盘偶发 5xx / 超时，之前直接放弃，14 个文件能丢 11 个。
 */
async function davGetText(cfg, url, tries, timeoutMs) {
  const n = Math.max(1, tries || 2);
  for (let i = 0; i < n; i++) {
    const r = await davRequest(cfg, url, "GET", { timeout: timeoutMs || 15000 });
    if (r.ok && r.resp) {
      try { return await r.resp.text(); } catch (e) {}
    }
    // 123 网盘同一个地址经常先甩一个 403/522，隔一会儿再来就正常了。
    // 所以这里必须真的等一下再重试，0 间隔的连击基本还是失败。
    if (i < n - 1) await new Promise((s) => setTimeout(s, 300 * (i + 1)));
  }
  return null;
}
__name(davGetText, "davGetText");
__name2(davGetText, "davGetText");

// 聊天备份聚合读取：把 chat-backups/<批次>/ 下的全部 .txt 拼成一份纯文本，
// 任何 AI 只需一个 URL + token 就能直接读完这名用户的全部聊天记录。
// GET /api/chatlog            -> 纯文本（默认最新批次，?folder= 指定批次）
// GET /api/chatlog/index      -> JSON（批次列表 + 文件清单）
//
// 这里是用户和 AI 都会直接打开的地址，所以两件事必须做对：
//   1. 不能串行拉。原来 14 个文件排着队 GET，一次 2~5 秒，加起来一分多钟，
//      而且中途超时就整个丢掉。改成一批 6 个并发，谁先到谁先写。
//   2. 不能等全部拼完再返回。改成流式：先把抬头写出去，会话边到边吐，
//      用户点开立刻有内容，AI 爬取也在第一批就拿到东西。
/**
 * 取一份会话正文：每次都回网盘读，服务端不留任何副本。
 * 单个文件最长 20 秒——网盘上确实有要 14 秒才吐完的会话，超时设太低会把它
 * 永久判成「读取失败」。配合整批预算，慢文件也不会拖住整页。
 */
async function chatlogFileText(cfg, f, dirUrl, budget) {
  // Workers 免费版一个请求最多 50 个子请求（每次 fetch 算一个）。几十个会话
  // 文件很容易贴上这条线，撞上就是整个接口 500，一个文件都拿不到。
  // 所以这里自己记账：正常读取各占 1 次，重试总共只给 4 次机会。
  if (!budget || budget.left <= 0) return null;
  budget.left--;
  let text = await davGetText(cfg, dirUrl + encodeURIComponent(f.name), 1, 20000);
  if (text == null && budget.retry > 0 && budget.left > 0) {
    budget.retry--;
    budget.left--;
    text = await davGetText(cfg, dirUrl + encodeURIComponent(f.name), 1, 20000);
  }
  return text;
}
__name(chatlogFileText, "chatlogFileText");
__name2(chatlogFileText, "chatlogFileText");

// 整批打包文件名：App 备份时会额外写一份，读到它就不用逐个下会话。
const BUNDLE_NAME = "_all.txt";

/**
 * 定位要读的批次与文件列表。
 * 带 ?folder= 就跳过「列出有哪些批次」这一趟（省 5 秒），AI 拿到的链接多半带。
 */
async function chatlogResolve(cfg, user, asked) {
  try {
    return await chatlogResolveInner(cfg, user, asked);
  } catch (e) {
    // 网盘中途断流时 resp.text() 会直接抛，冒到顶层就是整页 500。
    return { error: "读取异常：" + ((e && e.message) || e) };
  }
}
__name(chatlogResolve, "chatlogResolve");
__name2(chatlogResolve, "chatlogResolve");

async function chatlogResolveInner(cfg, user, asked) {
  const base = storageRoot(cfg, user) + "/chat-backups";
  const ok = (n) => /^[A-Za-z0-9._-]+$/.test(n);
  let batches = null;
  let wanted = null;
  if (asked && ok(asked)) {
    wanted = asked;
  } else {
    const res = await davRequest(cfg, base + "/", "PROPFIND", { headers: { depth: "1" } });
    if (res.status === 404) return { base, batches: [], wanted: null, files: [] };
    if (!res.ok || !res.resp) return { base, error: "读取聊天备份失败：" + res.status };
    batches = parseDavList(await res.resp.text(), base)
      .filter((x) => x.isDir)
      .map((x) => x.name)
      .filter(ok)
      .sort();
    if (!batches.length) return { base, batches: [], wanted: null, files: [] };
    wanted = batches[batches.length - 1];
  }
  const dirUrl = base + "/" + encodeURIComponent(wanted) + "/";
  const fres = await davRequest(cfg, dirUrl, "PROPFIND", { headers: { depth: "1" } });
  if (fres.status === 404) return { base, batches: batches || [], wanted, dirUrl, files: [], missing: true };
  if (!fres.ok || !fres.resp) return { base, error: "读取备份目录失败：" + fres.status };
  let files = parseDavList(await fres.resp.text(), dirUrl.replace(/\/+$/, ""))
    .filter((f) => !f.isDir && /\.txt$/i.test(f.name) && !/^index\.txt$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  const bundle = files.find((f) => f.name === BUNDLE_NAME) || null;
  if (bundle) files = files.filter((f) => f.name !== BUNDLE_NAME);
  return { base, batches, wanted, dirUrl, files, bundle };
}
__name(chatlogResolveInner, "chatlogResolveInner");
__name2(chatlogResolveInner, "chatlogResolveInner");

async function apiChatlog(env, request, path, user) {
  const cfg = await readStorageConfig(env);
  if (!cfg.enabled) return fail("storage_disabled", "网络存储未启用。", 503);
  const url = new URL(request.url);
  const asked = (url.searchParams.get("folder") || "").trim();

  // 索引接口要一份完整 JSON，没法流式，只能等两趟 PROPFIND 走完。
  if (path === "/api/chatlog/index") {
    const r = await chatlogResolve(cfg, user, asked);
    if (r.error) return fail("dav_error", r.error, 502);
    return json({
      folder: r.wanted,
      batches: r.batches || [],
      bundled: !!r.bundle,
      files: (r.files || []).map((f) => ({ name: f.name, size: f.size, modified: f.modified }))
    });
  }

  const cap = Math.max(65536, Math.min(Number(url.searchParams.get("max")) || 4194304, 8388608));
  if (url.searchParams.get("debug") === "1") {
    const r = await chatlogResolve(cfg, user, asked);
    if (r.error) return fail("dav_error", r.error, 502);
    const diag = [];
    for (const f of (r.files || [])) {
      const text = await davGetText(cfg, r.dirUrl + encodeURIComponent(f.name), 1);
      diag.push({ name: f.name, ok: text != null, rawLen: text ? text.length : 0, cleanLen: text ? cleanTranscript(text).length : 0 });
    }
    return json({ folder: r.wanted, diag });
  }

  // 正文走流式，且第一行不等任何网络请求就先写出去：
  // 网盘列一次目录要四五秒，等它回来才吐字节，用户盯着的就是白屏。
  const enc = new TextEncoder();
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();
  const pump = (async () => {
    let used = 0, failed = 0, sent = 0, nextOut = 0, cursor = 0, truncated = false;
    const ready = new Map();
    let draining = false;
    const drain = async (files) => {
      if (draining) return;
      draining = true;
      try {
        while (ready.has(nextOut)) {
          const raw = ready.get(nextOut);
          ready.delete(nextOut);
          const f = files[nextOut];
          nextOut++;
          if (raw == null) { failed++; continue; }
          const text = cleanTranscript(raw);
          if (!text) continue;
          const titleLine = (/^#\s+(.+)$/m.exec(text) || [])[1] || f.name.replace(/\.txt$/i, "");
          sent++;
          const block = "\n\n===== 会话 " + sent + "：" + titleLine.trim() + " =====\n（" + f.name + "）\n\n" + text.trim() + "\n";
          if (used + block.length > cap) {
            truncated = true;
            await writer.write(enc.encode("\n\n[已达单次输出上限 " + cap + " 字符，其余会话请用 ?folder= 批次名&max= 分批读取]\n"));
            used = cap;
            continue;
          }
          await writer.write(enc.encode(block));
          used += block.length;
        }
      } finally {
        draining = false;
      }
    };
    try {
      await writer.write(enc.encode("# DeepSeek Harness Pro · 全部聊天记录\n\n"));
      const r = await chatlogResolve(cfg, user, asked);
      if (r.error) {
        await writer.write(enc.encode("[读取失败：" + r.error + "]\n"));
        await writer.close();
        return;
      }
      const files = r.files || [];
      if (!files.length) {
        await writer.write(enc.encode(r.missing ? "# 未找到该备份批次\n" : "# 尚无聊天备份\n"));
        await writer.close();
        return;
      }
      const wanted = r.wanted;
      const dirUrl = r.dirUrl;
      await writer.write(enc.encode(
        "备份批次：" + wanted + "\n"
        + "会话数：" + files.length + "\n"
        + "生成时间：" + new Date().toISOString() + "\n"
        + "说明：每个会话以「===== 会话 N：标题 =====」分隔，内容为 Markdown 明文，可直接阅读。\n"
      ));
      if (r.bundle) {
        // 整批已打包：一次 GET 拿到全部正文，直接透传。
        const packed = await chatlogFileText(cfg, r.bundle, dirUrl, { left: 3, retry: 1 });
        if (packed != null) {
          const body = packed.length > cap ? packed.slice(0, cap) : packed;
          await writer.write(enc.encode("\n\n" + body.trim() + "\n"));
          if (packed.length > cap) {
            await writer.write(enc.encode("\n\n[已达单次输出上限 " + cap + " 字符，请用 ?max= 提高上限]\n"));
          }
          await writer.close();
          return;
        }
      }
      // 并发控制：123 网盘对同时起的 GET 敏感，6 路以上不再变快（实测 8 路和
      // 6 路一样，每个请求反而拖长），6 路是当前最优。
      const CONCURRENCY = 6;
      const deadline = Date.now() + 45000;
      // 子请求预算：50 是硬上限（免费版），前面已用掉 1~2 次 PROPFIND。
      // 正文 44 次、重试 3 次，最坏 47 + 2 = 49，留 1 次余量。
      const budget = { left: 44, retry: 3 };
      const runner = async () => {
        while (true) {
          if (truncated) return;
          const idx = cursor++;
          if (idx >= files.length) return;
          if (Date.now() > deadline) { ready.set(idx, null); await drain(files); continue; }
          const raw = await chatlogFileText(cfg, files[idx], dirUrl, budget);
          ready.set(idx, raw);
          await drain(files);
        }
      };
      const runners = [];
      for (let k = 0; k < Math.min(CONCURRENCY, files.length); k++) runners.push(runner());
      await Promise.all(runners);
      await drain(files);
      if (failed) await writer.write(enc.encode("\n\n[有 " + failed + " 个会话未能读取（网盘暂时不可用，或超出单次读取上限），可稍后重试或用 ?folder= 分批读取]\n"));
      await writer.close();
    } catch (e) {
      // 已经吐出去的内容收不回来，但至少把流正常关掉，别让用户看到 500。
      try {
        await writer.write(enc.encode("\n\n[读取中断：" + ((e && e.message) || e) + "]\n"));
        await writer.close();
      } catch (e2) {}
    }
  })();
  pump.catch(() => {});
  return new Response(stream.readable, {
    status: 200,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      // 明确不缓存：内容每次现拼，Cloudflare 边缘也不留副本。
      "cache-control": "no-store, no-cache, must-revalidate",
      "access-control-allow-origin": "*",
      "x-accel-buffering": "no"
    }
  });
}
__name(apiChatlog, "apiChatlog");
__name2(apiChatlog, "apiChatlog");
async function apiStorage(env, request, path, user) {
  const cfg = await readStorageConfig(env);
  if (!cfg.enabled) return fail("storage_disabled", "\u7F51\u7EDC\u5B58\u50A8\u672A\u542F\u7528\u3002", 503);
  const url = new URL(request.url);
  const method = request.method;
  const root = await storageEnsureRoot(env, cfg, user);
  const quota = await getStorageQuota(env, user);
  const usage = await getStorageUsage(env, user);
  if (path === "/api/storage/info" && method === "GET") {
    return json({
      enabled: true,
      quotaBytes: quota,
      usedBytes: usage.used,
      fileCount: usage.count,
      freeBytes: Math.max(0, quota - usage.used)
    });
  }
  if (path === "/api/storage/list" && method === "GET") {
    const relRaw = url.searchParams.get("path") || "";
    const segs = relRaw.split("/").filter(Boolean).map(safeSeg);
    if (segs.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const dirUrl = root + (segs.length ? "/" + segs.join("/") : "") + "/";
    const res = await davRequest(cfg, dirUrl, "PROPFIND", { headers: { "depth": "1" } });
    if (res.status === 404) return json({ path: relRaw, files: [] });
    if (!res.ok || !res.resp) return fail("dav_error", "\u8BFB\u53D6\u76EE\u5F55\u5931\u8D25\uFF1A" + res.status + (res.error ? " " + res.error : ""), 502);
    const xml = await res.resp.text();
    const files = parseDavList(xml, dirUrl.replace(/\/$/, ""));
    return json({ path: relRaw, files });
  }
  if (path === "/api/storage/mkdir" && (method === "POST" || method === "PUT")) {    const body = await readJson(request) || {};
    const segs = String(body.path || "").split("/").filter(Boolean).map(safeSeg);
    if (!segs.length || segs.includes(null)) return fail("bad_path", "\u76EE\u5F55\u540D\u4E0D\u5408\u6CD5\u3002", 400);
    let cur = root;
    for (const seg of segs) {
      cur += "/" + seg;
      const res = await davRequest(cfg, cur, "MKCOL");
      if (!res.ok && res.status !== 405 && res.status !== 409) return fail("dav_error", "\u521B\u5EFA\u6587\u4EF6\u5939\u5931\u8D25\uFF1A" + res.status, 502);
    }
    return json({ ok: true });
  }
  if (path === "/api/storage/upload" && (method === "POST" || method === "PUT")) {
    const name = url.searchParams.get("name");
    const seg = safeSeg(name);
    if (!seg) return fail("bad_name", "\u6587\u4EF6\u540D\u4E0D\u5408\u6CD5\u3002", 400);
    const rel = (url.searchParams.get("path") || "").split("/").filter(Boolean).map(safeSeg);
    if (rel.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const folder = rel.length ? "/" + rel.join("/") : "";
    const buf = await request.arrayBuffer();
    const size = buf.byteLength;
    if (usage.used + size > quota) return fail("quota_exceeded", "\u7A7A\u95F4\u4E0D\u8DB3\uFF1A\u5DF2\u7528 " + usage.used + "\uFF0C\u914D\u989D " + quota + "\uFF0C\u8FD8\u9700 " + size + " \u5B57\u8282\u3002", 413);
    const putUrl = root + folder + "/" + seg;
    const putOpts = { body: buf, headers: { "content-type": "application/octet-stream" } };
    let res = await davRequest(cfg, putUrl, "PUT", putOpts);
    // 目录可能还没建（读路径不再预建目录）：409/404 时补建一次再重试。
    if (!res.ok && (res.status === 409 || res.status === 404)) {
      await storageDavEnsureDir(cfg, putUrl);
      res = await davRequest(cfg, putUrl, "PUT", putOpts);
    }
    if (!res.ok) return fail("dav_error", "\u4E0A\u4F20\u5931\u8D25\uFF1A" + res.status + (res.error ? " " + res.error : ""), 502);
    await setStorageUsage(env, user, usage.used + size, usage.count + 1);
    return json({ ok: true, name: decodeURIComponent(seg), size });
  }
  if (path === "/api/storage/download" && method === "GET") {
    const name = url.searchParams.get("name");
    const seg = safeSeg(name);
    if (!seg) return fail("bad_name", "\u6587\u4EF6\u540D\u4E0D\u5408\u6CD5\u3002", 400);
    const rel = (url.searchParams.get("path") || "").split("/").filter(Boolean).map(safeSeg);
    if (rel.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const folder = rel.length ? "/" + rel.join("/") : "";
    const res = await davRequest(cfg, root + folder + "/" + seg, "GET");
    if (!res.ok || !res.resp) return fail("dav_error", "\u4E0B\u8F7D\u5931\u8D25\uFF1A" + res.status, 404);
    const headers = {
      "content-type": res.resp.headers.get("content-type") || "application/octet-stream",
      "content-disposition": 'attachment; filename="' + String(name).replace(/["\r\n]/g, "_") + '"',
      "access-control-allow-origin": "*"
    };
    return new Response(res.resp.body, { status: 200, headers });
  }
  if (path === "/api/storage/read" && method === "GET") {
    const name = url.searchParams.get("name");
    const seg = safeSeg(name);
    if (!seg) return fail("bad_name", "\u6587\u4EF6\u540D\u4E0D\u5408\u6CD5\u3002", 400);
    const rel = (url.searchParams.get("path") || "").split("/").filter(Boolean).map(safeSeg);
    if (rel.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const folder = rel.length ? "/" + rel.join("/") : "";
    const res = await davRequest(cfg, root + folder + "/" + seg, "GET");
    if (!res.ok || !res.resp) return fail("dav_error", "\u8BFB\u53D6\u5931\u8D25\uFF1A" + res.status, 404);
    const text = await res.resp.text();
    const max = 200 * 1024;
    const truncated = text.length > max;
    return json({ name, content: truncated ? text.slice(0, max) : text, truncated });
  }
  if (path === "/api/storage/write" && (method === "POST" || method === "PUT")) {
    const body = await readJson(request) || {};
    const seg = safeSeg(body.name);
    if (!seg || typeof body.content !== "string") return fail("bad_request", "name \u548C content \u5FC5\u586B\u3002", 422);
    const rel = String(body.path || "").split("/").filter(Boolean).map(safeSeg);
    if (rel.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const folder = rel.length ? "/" + rel.join("/") : "";
    const buf = new TextEncoder().encode(body.content);
    if (usage.used + buf.byteLength > quota) return fail("quota_exceeded", "\u7A7A\u95F4\u4E0D\u8DB3\u3002", 413);
    const putUrl = root + folder + "/" + seg;
    const putOpts = { body: buf, headers: { "content-type": "text/plain; charset=utf-8" } };
    let res = await davRequest(cfg, putUrl, "PUT", putOpts);
    if (!res.ok && (res.status === 409 || res.status === 404)) {
      await storageDavEnsureDir(cfg, putUrl);
      res = await davRequest(cfg, putUrl, "PUT", putOpts);
    }
    if (!res.ok) return fail("dav_error", "\u5199\u5165\u5931\u8D25\uFF1A" + res.status, 502);
    await setStorageUsage(env, user, usage.used + buf.byteLength, usage.count + 1);
    return json({ ok: true, name: body.name, size: buf.byteLength });
  }
  if (path === "/api/storage/delete" && (method === "POST" || method === "DELETE")) {
    const body = method === "POST" ? await readJson(request) || {} : Object.fromEntries(url.searchParams);
    const seg = safeSeg(body.name);
    if (!seg) return fail("bad_name", "\u6587\u4EF6\u540D\u4E0D\u5408\u6CD5\u3002", 400);
    const rel = String(body.path || "").split("/").filter(Boolean).map(safeSeg);
    if (rel.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const folder = rel.length ? "/" + rel.join("/") : "";
    const res = await davRequest(cfg, root + folder + "/" + seg, "DELETE");
    if (!res.ok) return fail("dav_error", "\u5220\u9664\u5931\u8D25\uFF1A" + res.status, 502);
    await storageRecalcUsage(env, cfg, user);
    return json({ ok: true });
  }
  if (path === "/api/storage/rename" && method === "POST") {
    const body = await readJson(request) || {};
    const oldSeg = safeSeg(body.from), newSeg = safeSeg(body.to);
    if (!oldSeg || !newSeg) return fail("bad_name", "\u6587\u4EF6\u540D\u4E0D\u5408\u6CD5\u3002", 400);
    const rel = String(body.path || "").split("/").filter(Boolean).map(safeSeg);
    if (rel.includes(null)) return fail("bad_path", "\u8DEF\u5F84\u4E0D\u5408\u6CD5\u3002", 400);
    const folder = rel.length ? "/" + rel.join("/") : "";
    const headers = { "destination": root + folder + "/" + newSeg, "overwrite": "F" };
    const res = await davRequest(cfg, root + folder + "/" + oldSeg, "MOVE", { headers });
    if (!res.ok) return fail("dav_error", "\u91CD\u547D\u540D\u5931\u8D25\uFF1A" + res.status, 502);
    return json({ ok: true });
  }
  return fail("not_found", "Not found.", 404);
}
__name(apiStorage, "apiStorage");
__name2(apiStorage, "apiStorage");
async function adminStorageGet(env) {
  const cfg = await readStorageConfig(env);
  return json({ storage: cfg });
}
__name(adminStorageGet, "adminStorageGet");
__name2(adminStorageGet, "adminStorageGet");
async function adminStoragePut(env, request) {
  const body = await readJson(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
  const cfg = { ...STORAGE_DEFAULT_CFG, ...body };
  cfg.defaultQuota = Math.max(0, Number(cfg.defaultQuota) || 0);
  await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(STORAGE_CONFIG_KEY, JSON.stringify(cfg, null, 2), Math.floor(Date.now() / 1e3)).run();
  _configCache.delete(STORAGE_CONFIG_KEY);
  return json({ ok: true, storage: cfg });
}
__name(adminStoragePut, "adminStoragePut");
__name2(adminStoragePut, "adminStoragePut");
async function adminStorageUsers(env) {
  const rows = await env.DB.prepare(
    "SELECT u.id, u.email, COALESCE(q.quota_bytes, 0) AS quota_bytes, COALESCE(s.used_bytes, 0) AS used_bytes, COALESCE(s.file_count, 0) AS file_count FROM harness_pro_users u LEFT JOIN harness_pro_storage_quota q ON q.user_id = u.id LEFT JOIN harness_pro_storage_usage s ON s.user_id = u.id ORDER BY u.created_at DESC LIMIT 500"
  ).all();
  const cfg = await readStorageConfig(env);
  return json({ users: rows?.results || [], defaultQuota: cfg.defaultQuota });
}
__name(adminStorageUsers, "adminStorageUsers");
__name2(adminStorageUsers, "adminStorageUsers");
async function adminStorageQuotaSet(env, userId, request) {
  const body = await readJson(request) || {};
  if (typeof body.quotaBytes !== "number" || body.quotaBytes < 0) return fail("invalid_request", "quotaBytes required.", 422);
  const user = await env.DB.prepare("SELECT id FROM harness_pro_users WHERE id = ?").bind(userId).first();
  if (!user) return fail("not_found", "\u7528\u6237\u4E0D\u5B58\u5728\u3002", 404);
  await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_storage_quota (user_id,quota_bytes,updated_at) VALUES (?,?,?)").bind(userId, Math.floor(body.quotaBytes), nowSeconds()).run();
  return json({ ok: true, userId, quotaBytes: Math.floor(body.quotaBytes) });
}
__name(adminStorageQuotaSet, "adminStorageQuotaSet");
__name2(adminStorageQuotaSet, "adminStorageQuotaSet");

// ==== 用户禁用标记（存 config，不改表结构）====
var USER_FLAGS_KEY = "user_flags";
var USER_FLAGS_DEFAULT = { disabled: [] };
async function readUserFlags(env) {
  var raw = await readConfigValue(env, USER_FLAGS_KEY, null);
  if (!raw) return { disabled: [] };
  try {
    var d = JSON.parse(raw);
    return { disabled: Array.isArray(d.disabled) ? d.disabled : [] };
  } catch { return { disabled: [] }; }
}
async function writeUserFlags(env, flags) {
  var text = JSON.stringify(flags);
  await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
    .bind(USER_FLAGS_KEY, text, Math.floor(Date.now() / 1e3)).run();
  _configCache.delete(USER_FLAGS_KEY);
}
function isUserDisabled(flags, id) {
  return !!(flags && Array.isArray(flags.disabled) && flags.disabled.indexOf(id) >= 0);
}
async function adminUserDisable(env, id, request) {
  var body = await readJson(request) || {};
  var user = await env.DB.prepare("SELECT id FROM harness_pro_users WHERE id = ?").bind(id).first();
  if (!user) return fail("not_found", "\u7528\u6237\u4E0D\u5B58\u5728\u3002", 404);
  var flags = await readUserFlags(env);
  var set = Array.isArray(flags.disabled) ? flags.disabled.slice() : [];
  if (body.disabled) { if (set.indexOf(id) < 0) set.push(id); }
  else { set = set.filter(function (x) { return x !== id; }); }
  flags.disabled = set;
  await writeUserFlags(env, flags);
  return json({ ok: true, userId: id, disabled: !!body.disabled });
}
// ==== 软件配置（公告 / 平台信息），存 config，安全下发给 App ====
var SOFTWARE_CONFIG_KEY = "software_config";
var SOFTWARE_CONFIG_DEFAULT = {
  announcement: { enabled: false, title: "", body: "", version: "1", oncePerVersion: true, confirmText: "" },
  platform: { name: "DeepSeek Harness Pro", supportUrl: "", note: "" }
};
async function readSoftwareConfig(env) {
  var raw = await readConfigValue(env, SOFTWARE_CONFIG_KEY, null);
  var a = Object.assign({}, SOFTWARE_CONFIG_DEFAULT.announcement);
  var p = Object.assign({}, SOFTWARE_CONFIG_DEFAULT.platform);
  if (!raw) return { announcement: a, platform: p };
  try {
    var d = JSON.parse(raw);
    if (d.announcement && typeof d.announcement === "object") a = Object.assign(a, d.announcement);
    if (d.platform && typeof d.platform === "object") p = Object.assign(p, d.platform);
  } catch {}
  return { announcement: a, platform: p };
}
async function writeSoftwareConfig(env, cfg) {
  var text = JSON.stringify(cfg);
  await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
    .bind(SOFTWARE_CONFIG_KEY, text, Math.floor(Date.now() / 1e3)).run();
  _configCache.delete(SOFTWARE_CONFIG_KEY);
}
async function adminSoftwareGet(env) { return json({ software: await readSoftwareConfig(env) }); }
async function adminSoftwarePut(env, request) {
  var body = await readJson(request) || {};
  var cur = await readSoftwareConfig(env);
  var announcement = Object.assign({}, cur.announcement, body.announcement && typeof body.announcement === "object" ? body.announcement : {});
  var platform = Object.assign({}, cur.platform, body.platform && typeof body.platform === "object" ? body.platform : {});
  announcement.enabled = !!announcement.enabled;
  announcement.oncePerVersion = !!announcement.oncePerVersion;
  announcement.title = String(announcement.title || "").slice(0, 200);
  announcement.body = String(announcement.body || "").slice(0, 8000);
  announcement.version = String(announcement.version || "1").slice(0, 40);
  announcement.confirmText = String(announcement.confirmText || "").slice(0, 80);
  var cfg = { announcement: announcement, platform: platform };
  await writeSoftwareConfig(env, cfg);
  return json({ ok: true, software: cfg });
}
// 公开：App 启动时拉取公告与平台信息（无需登录，安全字段白名单）
async function serveSoftwareConfig(env) {
  var cfg = await readSoftwareConfig(env);
  var a = cfg.announcement;
  var safe = {
    announcement: {
      enabled: !!a.enabled,
      title: String(a.title || ""),
      body: String(a.body || ""),
      version: String(a.version || "1"),
      oncePerVersion: !!a.oncePerVersion,
      confirmText: String(a.confirmText || "")
    },
    platform: {
      name: String(cfg.platform.name || ""),
      supportUrl: String(cfg.platform.supportUrl || ""),
      note: String(cfg.platform.note || "")
    },
    serverTime: Math.floor(Date.now() / 1e3)
  };
  return json(safe, 200, { "cache-control": "public, max-age=60" });
}
// 单用户 AI 用量（用户配置页「查看用量」）
async function adminUserAiUsage(env, id) {
  var since = nowSeconds() - 30 * 24 * 3600;
  var rows = await env.DB.prepare(
    "SELECT created_at, model, mode, tokens, tokens_in, tokens_out, duration_ms, cost, protocol FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 300"
  ).bind(id, since).all();
  return json({ usage: rows?.results || [] });
}
__name(readUserFlags, "readUserFlags");
__name(writeUserFlags, "writeUserFlags");
__name(isUserDisabled, "isUserDisabled");
__name(readSoftwareConfig, "readSoftwareConfig");
__name(serveSoftwareConfig, "serveSoftwareConfig");
__name(adminUserAiUsage, "adminUserAiUsage");

function adminPage() {
  return new Response(injectAdmin(ADMIN_PAGE), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": HTML_CSP,
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer"
    }
  });
}
__name(adminPage, "adminPage");
__name2(adminPage, "adminPage");
// HTML 页面安全策略：只允许同源与内联脚本。
// Cloudflare Zaraz 会把 51.la 等第三方统计/推广脚本注入到页面里，
// 甚至在页面浮层弹第三方广告。这里从响应层面直接拦掉外部脚本。
var HTML_CSP = "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://sdk.51.la https://js.51.la; connect-src 'self' https:; object-src 'none'; base-uri 'self'";
var APP_CONFIG_KEY = "app_config";
var UPDATE_MANIFEST_KEY = "update_manifest";
var USAGE_RETENTION_SECONDS = 30 * 24 * 60 * 60;
// 进程内短 TTL 缓存：配置极少变动，缓存命中可省去大量 D1 读取（免费版额度宝贵）。
// 后台写入后最多 CACHE_TTL_MS 生效；Worker 实例回收后缓存自然清空。
var CONFIG_CACHE_TTL_MS = 30000;
var _configCache = new Map();
async function readConfigValue(env, key, fallback) {
  var hit = _configCache.get(key);
  var now = Date.now();
  if (hit && now - hit.t < CONFIG_CACHE_TTL_MS) return hit.v;
  try {
    const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = ?").bind(key).first();
    const v = row?.value ?? fallback;
    _configCache.set(key, { t: now, v: v });
    return v;
  } catch {
    return fallback;
  }
}
__name(readConfigValue, "readConfigValue");
__name2(readConfigValue, "readConfigValue");
async function serveAppConfig(env) {
  const raw = await readConfigValue(env, APP_CONFIG_KEY, null) || BUILTIN_APP_CONFIG;
  if (!raw) return fail("not_configured", "App config is not configured.", 404);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("bad_config", "App config is not valid JSON.", 500);
  }
  return json(parsed, 200, { "cache-control": "public, max-age=300" });
}
__name(serveAppConfig, "serveAppConfig");
__name2(serveAppConfig, "serveAppConfig");
async function serveUpdateManifest(env, request) {
  const raw = await readConfigValue(env, UPDATE_MANIFEST_KEY, null) || BUILTIN_UPDATE_MANIFEST;
  if (!raw) return fail("not_configured", "Update manifest is not configured.", 404);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("bad_config", "Update manifest is not valid JSON.", 500);
  }
  // 为 arm64 APK 注入三个下载源，供主页与软件内更新使用（相对路径 -> 同源 Worker）。
  try {
    if (parsed && parsed.assets && parsed.assets.arm64) {
      var a = parsed.assets.arm64;
      // 绝对地址：App 也可能从 GitHub / 加速器拿到这份 manifest，
      // 相对路径会解析到那个源上（那里没有 /download/gitee），渠道就废了。
      var origin = new URL(request.url).origin;
      a.sources = [
        { id: "gitee", label: "Gitee\u4E0B\u8F7D", url: origin + "/download/gitee-direct" },
        { id: "gitee-proxy", label: "\u670D\u52A1\u5668\u4EE3\u7406Gitee\u4E0B\u8F7D", url: origin + "/download/gitee" },
        { id: "github", label: "GitHub\u4E0B\u8F7D", url: origin + "/download/github" },
        { id: "github-proxy", label: "\u670D\u52A1\u5668\u4EE3\u7406GitHub\u4E0B\u8F7D", url: origin + "/download/github-proxy" },
        { id: "dav", label: "\u7F51\u76D8\u4E0B\u8F7D", url: origin + "/download/dav" }
      ];
    }
  } catch (e) {}
  return json(parsed, 200, { "cache-control": "public, max-age=300" });
}
__name(serveUpdateManifest, "serveUpdateManifest");
__name2(serveUpdateManifest, "serveUpdateManifest");
async function recordUsage(env, request) {
  if (!await throttle(env, "usage:" + clientIp(request), 120, 60)) return fail("rate_limited", "上报过于频繁。", 429);
  if (!await throttle(env, "g:usage", 600, 60)) return fail("rate_limited", "服务繁忙。", 429);
  const body = await readJson(request);
  if (!body || typeof body !== "object") return fail("invalid_request", "JSON object required.", 422);
  const now = Math.floor(Date.now() / 1e3);
  const event = typeof body.event === "string" ? body.event.slice(0, 80) : "unknown";
  const payload = JSON.stringify(body).slice(0, 64e3);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const ua = (request.headers.get("user-agent") || "").slice(0, 500);
  await env.DB.prepare(
    "INSERT INTO harness_pro_usage (event, payload, client_ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(event, payload, ip, ua, now).run();
  // 清理旧数据很贵（全表 DELETE），按概率触发即可，避免每次上报都写一次 D1。
  if (Math.random() < 0.02) {
    try {
      await env.DB.prepare("DELETE FROM harness_pro_usage WHERE created_at < ?").bind(now - USAGE_RETENTION_SECONDS).run();
    } catch {
    }
  }
  return json({ ok: true }, 202);
}
__name(recordUsage, "recordUsage");
__name2(recordUsage, "recordUsage");
async function createGist(env, request) {
  if (!await throttle(env, "gist:" + clientIp(request), 30, 3600)) {
    return fail("rate_limited", "创建过于频繁，请稍后再试。", 429);
  }
  if (!await throttle(env, "g:gist", 100, 60)) return fail("rate_limited", "服务繁忙，请稍后再试。", 429);
  const body = await readJson(request);
  if (!body || typeof body.files !== "object" || !body.files) return fail("invalid_request", "files required.", 422);
  const first = Object.keys(body.files)[0];
  const file = body.files[first];
  const content = file?.content ?? "";
  if (typeof content !== "string" || !first) return fail("invalid_request", "invalid file.", 422);
  if (content.length > 512 * 1024) return fail("too_large", "内容超过 512KB。", 413);
  const auth = request.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim().slice(0, 500);
  const id = newToken().slice(0, 20);
  const now = Math.floor(Date.now() / 1e3);
  await env.DB.prepare(
    "INSERT INTO harness_pro_gists (id, filename, content, token, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(id, first, content, token, now).run();
  return json({ id, public: false, files: { [first]: { filename: first } } }, 201);
}
__name(createGist, "createGist");
__name2(createGist, "createGist");
async function getGist(env, id) {
  const row = await env.DB.prepare("SELECT * FROM harness_pro_gists WHERE id = ?").bind(id).first();
  if (!row) return fail("not_found", "Gist not found.", 404);
  return json({
    id: row.id,
    files: {
      [row.filename]: { filename: row.filename, content: row.content, truncated: false }
    }
  });
}
__name(getGist, "getGist");
__name2(getGist, "getGist");
var APK_CHUNK_SIZE = 24 * 1024 * 1024;
var APK_RELEASE_KEY = "apk_release";
var APK_RELEASE_DEFAULT = {
  size: 237601937,
  partSize: 16777216,
  sha256: "9dd30c92ddccc40bac80d0a9cf59d349caaad448fbbf0385bd6ffa5b1c674a61",
  filename: "DeepSeek-Harness-Pro-v1.2.0-clean-arm64.apk",
  url: "https://github.com/huangfeiyun/deepseek-harness-pro-releases/releases/download/v1.2.0-clean/DeepSeek-Harness-Pro-v1.2.0-clean-arm64.apk",
  parts: [ "https://github.com/huangfeiyun/deepseek-harness-pro-releases/releases/download/v1.2.0-clean/DeepSeek-Harness-Pro-v1.2.0-clean-arm64.apk" ]
};
function parseByteRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return "invalid";
  const startRaw = match[1] ?? "";
  const endRaw = match[2] ?? "";
  if (startRaw === "" && endRaw === "") return "invalid";
  let start;
  let end;
  if (startRaw === "") {
    const suffix = Number(endRaw);
    if (!Number.isFinite(suffix) || suffix <= 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(startRaw);
    end = endRaw === "" ? size - 1 : Number(endRaw);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return "invalid";
  if (end >= size) end = size - 1;
  return { start, end };
}
__name(parseByteRange, "parseByteRange");
__name2(parseByteRange, "parseByteRange");

// ==== 多下载源（Gitee 三分包由 Worker 合并 / GitHub 直存 / DAV 直存）====
// 内置清单兜底：D1 免费版每日读取额度可能耗尽，读取失败时用内置值，
// 彻底消除客户端"暂时检查不了更新"的偶发 404。
var BUILTIN_UPDATE_MANIFEST = "{\"schema\":1,\"version\":\"1.2.13+11281708\",\"tag\":\"v1.2.13\",\"title\":\"DeepSeek Harness Pro 1.2.13\",\"publishedAt\":\"2026-11-27T01:06:22Z\",\"notes\":\"## 本次更新\n\n- 平台 AI 改为**按后台线路各显示一条**：后台配几条线路，App 里就有几个独立入口（如「平台 AI『dgbmc』」「平台 AI『mota』」），各自只列自己的模型，不再合并成一个名字\n- 后台新增/删除线路后，App 同步时自动增删对应入口，并清理旧版的合并条目\n- 其余沿用 1.2.12：覆盖安装版本号只增不减、登录/注册校验与错误提示\n\",\"page\":\"https://deepseek-harness-pro.huangfeiyun.cn/about\",\"assets\":{\"arm64\":{\"name\":\"DeepSeek-Harness-Pro-1.2.13-arm64.apk\",\"url\":\"https://github.com/huangfeiyun/deepseek-harness-pro-releases/releases/download/v1.2.13/DeepSeek-Harness-Pro-1.2.13-arm64.apk\",\"size\":237637701,\"sha256\":\"73ecf0c31b87e23c0f28b87c72f63f6e6622e42fb39e42a217988d143eac3f45\",\"sources\":[{\"id\":\"gitee\",\"label\":\"Gitee下载\",\"url\":\"https://deepseek-harness-pro.huangfeiyun.cn/download/gitee-direct\"},{\"id\":\"gitee-proxy\",\"label\":\"服务器代理Gitee下载\",\"url\":\"https://deepseek-harness-pro.huangfeiyun.cn/download/gitee\"},{\"id\":\"github\",\"label\":\"GitHub下载\",\"url\":\"https://deepseek-harness-pro.huangfeiyun.cn/download/github\"},{\"id\":\"github-proxy\",\"label\":\"服务器代理GitHub下载\",\"url\":\"https://deepseek-harness-pro.huangfeiyun.cn/download/github-proxy\"},{\"id\":\"dav\",\"label\":\"网盘下载\",\"url\":\"https://deepseek-harness-pro.huangfeiyun.cn/download/dav\"}]}}}";
var BUILTIN_APP_CONFIG = "{\"schema\": 1, \"enabled\": true, \"endpoints\": {\"updateManifest\": \"https://deepseek-harness-pro.huangfeiyun.cn/update.json\", \"updateMirror\": \"https://deepseek-harness-pro.huangfeiyun.cn\", \"usage\": \"https://deepseek-harness-pro.huangfeiyun.cn/api/usage/v1\", \"forum\": \"https://deepseek-harness-pro.huangfeiyun.cn/forum\", \"shareHost\": \"https://deepseek-harness-pro.huangfeiyun.cn\", \"marketIndex\": \"https://deepseek-harness-pro.huangfeiyun.cn/market/index.json\", \"marketBases\": [\"https://deepseek-harness-pro.huangfeiyun.cn/market/\"], \"dshfindIndex\": \"https://deepseek-harness-pro.huangfeiyun.cn/market/dsh-index.json\", \"workshopOrigin\": \"https://deepseek-harness-pro.huangfeiyun.cn\", \"relayServer\": \"https://deepseek-harness-pro.huangfeiyun.cn/relay\", \"remoteConsole\": \"https://deepseek-harness-pro.huangfeiyun.cn/app\", \"syncBaseUrl\": \"https://deepseek-harness-pro.huangfeiyun.cn\", \"legacyShareLanding\": [\"https://deepseek-harness-pro.huangfeiyun.cn/share/\"], \"authorGithubUrl\": \"https://deepseek-harness-pro.huangfeiyun.cn/about\", \"marketSubmitUrl\": \"https://deepseek-harness-pro.huangfeiyun.cn/market/submit\", \"downloadLatest\": \"https://deepseek-harness-pro.huangfeiyun.cn/download/apk\"}, \"flags\": {\"usageEnabled\": true, \"updatesEnabled\": true}, \"meta\": {\"note\": \"\", \"updatedBy\": \"system\"}}";
var APK_FILENAME = "DeepSeek-Harness-Pro-1.2.14-arm64.apk";
var APK_TOTAL_SIZE = 237733460;
var APK_PART_SIZE = 79212111;
var APK_SHA256 = "13293a34bbb11897decdf1849485a7bc4c33c959013cc1261f7ed8f1f6ffd809";
var GITEE_PARTS_BASE = [
  "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.2.13/DSHP-1.2.13-arm64.apk.part0",
  "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.2.13/DSHP-1.2.13-arm64.apk.part1",
  "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.2.13/DSHP-1.2.13-arm64.apk.part2",
  "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.2.13/DSHP-1.2.13-arm64.apk.part3"
];
// 每次 release 重建后 Gitee CDN 会缓存旧分块；带随请求变化的 query 绕开缓存，
// 确保合并端点始终拉到当前 release 的分块内容。
var GITEE_PARTS = GITEE_PARTS_BASE;
// DAV 唯一账号（123pan WebDAV）。下载走 auth -> 302 签名 CDN 链（该链支持 Range）。
var DAV_BASE = "https://webdav.123pan.cn/webdav";
// 123pan 上真实文件名不带 "v" 前缀（与 GitHub/Gitee 的发布名不同），务必与此保持一致。
var DAV_PATH = "/apk/DeepSeek-Harness-Pro-1.2.14-arm64.apk";
// Windows 桌面版本地引擎包（win-x64）：node.exe 24.22.1 + dsh 0.2.2-rc.1。
// 与 APK 一样只走「Worker 流式代理网盘」这一条路：客户端只连本站，网盘账号不暴露。
var ENGINE_DAV_PATH = "/dsh-win/engine-win64-0.2.2-rc.1.zip";
var ENGINE_FILENAME = "engine-win64-0.2.2-rc.1.zip";
var ENGINE_TOTAL_SIZE = 133808221;
var ENGINE_SHA256 = "7e8844c9cfaae33a242f25feaa7e544e46b73b2e55fae66ebae995f223084bab";
// 网盘凭据只放在 Worker secret（DAV_AUTH）里，不写进仓库：这是公开仓库，
// base64 一解就是账号密码。留空时网盘通道自动跳过，回退 GitHub 中转。
var DAV_AUTH_B64 = "";
// 新用户注册赠送额度（点）。0 表示不赠送。
var DEFAULT_SIGNUP_CREDITS = 1000;
// 后付费模式下允许的最低余额（点），低于此值拒绝请求，避免无限欠费。
var CREDIT_FLOOR = -5000;
// 网盘预换取签名直链（构建时由唯一账号换取，免密码；到期回退 GitHub 中转）。
var DAV_SIGNED_URL = "";
var DAV_SIGNED_EXPIRES = 0;

function apkHeaders(start, end, total) {
  var h = {
    "content-type": "application/vnd.android.package-archive",
    "content-length": String(end - start + 1),
    "content-disposition": 'attachment; filename="' + APK_FILENAME + '"',
    "cache-control": "public, max-age=86400",
    "accept-ranges": "bytes",
    etag: '"' + APK_SHA256 + '"'
  };
  if (start > 0 || end < total - 1) h["content-range"] = "bytes " + start + "-" + end + "/" + total;
  return h;
}

// Gitee 三分包合并：Gitee 的 attach_files 下载链忽略 Range（总是返回整块），
// 因此这里逐块流式拉取，用全局游标把 [start,end] 区间切出来，内存里最多保留一个块。
async function serveGiteeApk(request) {
  var total = APK_TOTAL_SIZE;
  // Gitee 官方 CDN 经 Cloudflare 出口约 1.5-2.5MB/s，整包 226MB 要 100 秒以上，
  // 必然被边缘切断成短包。整包（浏览器点击、无 Range）改为 302 到本站的
  // 服务器代理通道（同字节内容、Worker 边拉边回传，已实测 20 秒级），
  // 既保证"点一下就下到完整文件"，也避免让客户端直连 GitHub 造成"代理不代理"。
  // 分块请求（App 断点续传）仍走实时合并，每块很小，不会触发限制。
  var rawRange = request.headers.get("range");
  // 1.2.14 起 Gitee 分卷尚未上传：分卷合并只能拼出旧版本的字节，
  // 高位 Range 会返回 206 但空体。统一改走代理通道（保留 Range，可续传）。
  if (request.method !== "HEAD") {
    return new Response(null, {
      status: 302,
      headers: {
        "location": "/download/github-proxy",
        "cache-control": "no-store",
        "content-disposition": 'attachment; filename="' + APK_FILENAME + '"'
      }
    });
  }
  var range = parseByteRange(rawRange, total);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { "content-range": "bytes */" + total, "accept-ranges": "bytes" } });
  }
  var start = range ? range.start : 0;
  var end = range ? range.end : total - 1;
  var status = range ? 206 : 200;
  var headers = apkHeaders(start, end, total);
  if (request.method === "HEAD") return new Response(null, { status: status, headers: headers });

  var cursor = start; // 全局已发送字节位置
  var partIndex = Math.floor(start / APK_PART_SIZE);
  var partBase = partIndex * APK_PART_SIZE;
  var skip = start - partBase; // 第一次进入分卷时需要丢弃的字节
  var reader = null;
  // 每个分卷的期望长度与实际已消费长度：Gitee CDN 偶尔会在传输中途截断，
  // 旧逻辑把截断当成"本卷结束"，结果合并出短包（客户端校验失败）。
  var partExpected = Math.min(APK_PART_SIZE, total - partBase);
  var partRead = skip;
  var drop = skip;
  var partAttempts = 0;
  // 每次请求生成唯一 query，绕开 Gitee CDN 对重建 release 分块的旧缓存。
  var cacheBust = "?v=" + encodeURIComponent(APK_FILENAME) + "&_=" + Date.now() + "-" + Math.random().toString(36).slice(2);
  var parts = GITEE_PARTS.map(function (u) { return u + cacheBust; });
  var stream = new ReadableStream({
    async pull(controller) {
      try {
        while (cursor <= end) {
          if (reader === null) {
            if (partIndex >= parts.length) {
              controller.error(new Error("gitee parts exhausted at " + cursor));
              return;
            }
            partBase = partIndex * APK_PART_SIZE;
            partExpected = Math.min(APK_PART_SIZE, total - partBase);
            if (partRead >= partExpected) { partIndex += 1; partRead = 0; drop = 0; partAttempts = 0; continue; }
            var resp = null;
            for (var attempt = 0; attempt < 3; attempt++) {
              try {
                var tag = partAttempts || attempt ? "&retry=" + partAttempts + "-" + attempt + "-" + Math.random().toString(36).slice(2) : "";
                var r0 = await fetch(parts[partIndex] + tag, { redirect: "follow" });
                if (r0.ok && r0.body) { resp = r0; break; }
              } catch (e) {}
            }
            if (!resp) {
              if (partAttempts < 3) { partAttempts += 1; continue; }
              controller.error(new Error("gitee part " + partIndex + " fetch failed"));
              return;
            }
            reader = resp.body.getReader();
            drop = partRead;
          }
          var r = await reader.read();
          if (r.done) {
            await reader.cancel().catch(function () {});
            reader = null;
            if (partRead < partExpected) {
              // 本卷被提前截断：重开同一卷，丢弃已发送部分后继续读。
              if (partAttempts < 4) { partAttempts += 1; continue; }
              controller.error(new Error("gitee part " + partIndex + " truncated " + partRead + "/" + partExpected));
              return;
            }
            partIndex += 1;
            partRead = 0;
            drop = 0;
            partAttempts = 0;
            continue;
          }
          var chunk = r.value;
          partRead += chunk.length;
          if (drop > 0) {
            if (drop >= chunk.length) { drop -= chunk.length; continue; }
            chunk = chunk.subarray(drop);
            drop = 0;
          }
          var need = end - cursor + 1;
          if (chunk.length > need) chunk = chunk.subarray(0, need);
          if (chunk.length > 0) {
            controller.enqueue(chunk);
            cursor += chunk.length;
          }
        }
        if (cursor <= end) {
          controller.error(new Error("gitee incomplete " + cursor + "/" + (end + 1)));
          return;
        }
        if (reader) { await reader.cancel().catch(function () {}); reader = null; }
        controller.close();
      } catch (e) {
        try { controller.error(e); } catch (_) {}
      }
    },
    cancel() {
      if (reader) { try { reader.cancel(); } catch (_) {} reader = null; }
    }
  });
  return new Response(stream, { status: status, headers: headers });
}

// 通用 CF 字节中转：Worker 从上游拉取 APK 字节流并原样回给客户端。
// 客户端全程只见本站域名，上游真实地址/凭据只在 Worker 内部，不泄露。
// 透传客户端 Range，支持断点续传；固定 APK 头（大小/sha/文件名）。
async function proxyStream(request, upstreamUrl, authHeader) {
  var total = APK_TOTAL_SIZE;
  var range = parseByteRange(request.headers.get("range"), total);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { "content-range": "bytes */" + total, "accept-ranges": "bytes" } });
  }
  var start = range ? range.start : 0;
  var end = range ? range.end : total - 1;
  var fwd = {};
  if (range) fwd["range"] = "bytes=" + start + "-" + end;
  if (authHeader) fwd["authorization"] = authHeader;
  var upstream = await fetch(upstreamUrl, { method: "GET", redirect: "follow", headers: fwd });
  if (!upstream.body || (!upstream.ok && upstream.status !== 206)) {
    return fail("proxy_upstream", "Upstream unavailable (" + upstream.status + ").", 502);
  }
  // 校验上游确实是本版本的文件：上游换版/残留旧文件时总大小会不一致，
  // 直接放行会让客户端拿到截断或错误版本的字节并校验失败。
  var cr = upstream.headers.get("content-range") || "";
  var crTotal = /\/(\d+)\s*$/.exec(cr);
  if (crTotal && Number(crTotal[1]) !== total) {
    return fail("proxy_mismatch", "Upstream size mismatch.", 502);
  }
  if (!crTotal && !range) {
    var cl = Number(upstream.headers.get("content-length") || 0);
    if (cl && cl !== total) return fail("proxy_mismatch", "Upstream size mismatch.", 502);
  }
  var headers = apkHeaders(start, end, total);
  var status = range ? 206 : 200;
  return new Response(upstream.body, { status: status, headers: headers });
}

// 网盘下载：全部由 CF Worker 字节中转，客户端只见本站域名，免密码。
// 上游用已内置的网盘签名链；CF 边缘对该 CDN 的直连可能不稳定，
// 失败则回退到 GitHub 同源字节中转（内容与网盘 APK 完全一致、SHA256 相同）。
async function serveDavApk(env, request) {
  // 全程由本站 Worker 流式代理：客户端只连本站域名，绝不 302 到网盘 CDN。
  // 直连网盘 CDN 在手机网络下会返回 50002（签名直链限制），因此整包也走中转。
  // proxyStream 透传 Range，浏览器/App 仍可断点续传；网盘账号与目录都不暴露。
  var nowSec = Date.now() / 1000;
  var fresh = DAV_SIGNED_URL && nowSec < DAV_SIGNED_EXPIRES;
  if (fresh) {
    try {
      var r = await proxyStream(request, DAV_SIGNED_URL, null);
      // 只有 2xx 才算命中：404/403/5xx 都要继续往下一个源兜底，
      // 否则网盘上少一个文件，整个下载入口就废了。
      if (r && r.ok) return r;
    } catch (e) {}
  }
  // 签名过期/网盘失败：回退到 WebDAV 带鉴权实时拉取，再退到 GitHub 直链中转。
  var davAuth = (env && env.DAV_AUTH) || DAV_AUTH_B64;
  if (davAuth) {
    try {
      var d = await proxyStream(request, DAV_BASE + "/" + DAV_PATH, davAuth.startsWith("Basic ") ? davAuth : ("Basic " + davAuth));
      if (d && d.ok) return d;
    } catch (e) {}
  }
  return proxyStream(request, APK_DIRECT_URL, null);
}

// Windows 引擎包：从 123 网盘实时流式回传。大小与 sha256 都钉死，
// 网盘上换版/残留旧文件时宁可直接 502，也不让客户端拿到错字节再校验失败。
async function serveEngineZip(env, request) {
  var auth = (env && env.DAV_AUTH) || DAV_AUTH_B64;
  if (!auth) return fail("not_configured", "DAV not configured.", 503);
  var headers = { authorization: auth.startsWith("Basic ") ? auth : ("Basic " + auth) };
  var range = request.headers.get("range");
  if (range) headers.range = range;
  var upstream = await fetch(DAV_BASE + ENGINE_DAV_PATH, {
    method: request.method === "HEAD" ? "HEAD" : "GET",
    redirect: "follow",
    headers: headers
  });
  if (!upstream.ok && upstream.status !== 206) {
    return fail("proxy_upstream", "Upstream unavailable (" + upstream.status + ").", 502);
  }
  var cr = upstream.headers.get("content-range") || "";
  var crTotal = /\/(\d+)\s*$/.exec(cr);
  if (crTotal && Number(crTotal[1]) !== ENGINE_TOTAL_SIZE) {
    return fail("proxy_mismatch", "Upstream size mismatch.", 502);
  }
  if (!crTotal && !range) {
    var cl = Number(upstream.headers.get("content-length") || 0);
    if (cl && cl !== ENGINE_TOTAL_SIZE) return fail("proxy_mismatch", "Upstream size mismatch.", 502);
  }
  var out = new Headers();
  out.set("content-type", "application/zip");
  out.set("content-disposition", 'attachment; filename="' + ENGINE_FILENAME + '"');
  out.set("accept-ranges", "bytes");
  out.set("cache-control", "public, max-age=3600");
  out.set("etag", '"' + ENGINE_SHA256 + '"');
  var len = upstream.headers.get("content-length");
  if (len) out.set("content-length", len);
  if (cr) out.set("content-range", cr);
  var status = upstream.status === 206 ? 206 : 200;
  return new Response(request.method === "HEAD" ? null : upstream.body, { status: status, headers: out });
}

// 服务器代理 GitHub：Worker 从 GitHub 拉字节流中转给客户端（隐藏 GitHub 直链）。
async function serveGithubProxy(env, request) {
  return proxyStream(request, APK_DIRECT_URL, null);
}

// Gitee 下载：Gitee 只接受分卷（单文件上限 100MB），整包由本站合并流回传。
// 这里直接 302 到合并端点，保证「点一下就下载」，而不是把用户丢到网页上。
async function serveGiteeDirect() {
  return new Response(null, {
    status: 302,
    headers: { "location": "/download/gitee", "cache-control": "no-store" }
  });
}

// 统一入口：按 source 选择下载源。github=现有 302 直链；gitee=三分包合并；dav=签名链。
var RELEASE_REPO = "huangfeiyun/deepseek-harness-pro-releases";
// 按版本文件名下载（App 内「自家副本」镜像走这里）：把
// /download/<tag>/<file> 流式代理到 GitHub release 的同名资产，支持 Range，
// 小于整包的东西（update.json / SHA256SUMS / 补丁）也能走。
async function serveVersionFile(request, tag, file) {
  if (!/^[A-Za-z0-9._-]+$/.test(file)) return fail("bad_request", "Bad file name.", 400);
  var version = String(tag).replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?$/.test(version)) return fail("not_found", "Not found.", 404);
  var url = "https://github.com/" + RELEASE_REPO + "/releases/download/v" + version + "/" + file;
  var range = request.headers.get("range");
  var upstream = await fetch(url, { method: request.method === "HEAD" ? "HEAD" : "GET", redirect: "follow", headers: range ? { range: range } : {} });
  if (!upstream.ok && upstream.status !== 206) {
    return fail("proxy_upstream", "Upstream unavailable (" + upstream.status + ").", upstream.status === 404 ? 404 : 502);
  }
  var headers = new Headers();
  for (var key of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    var value = upstream.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (!headers.has("content-type")) headers.set("content-type", "application/octet-stream");
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "public, max-age=3600");
  return new Response(request.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: headers });
}

async function serveApkSource(env, request, source) {
  if (source === "gitee") return serveGiteeApk(request);
  if (source === "gitee-direct") return serveGiteeDirect();
  if (source === "github-proxy") return serveGithubProxy(env, request);
  if (source === "dav") return serveDavApk(env, request);
  return serveApk(env, request); // github / 默认
}

var APK_DIRECT_URL = "https://github.com/huangfeiyun/deepseek-harness-pro-releases/releases/download/v1.2.14/DeepSeek-Harness-Pro-1.2.14-arm64.apk";
async function serveApk(env, request) {
  var target = APK_DIRECT_URL;
  try {
    var raw = await readConfigValue(env, UPDATE_MANIFEST_KEY, null) || BUILTIN_UPDATE_MANIFEST;
    if (raw) {
      var p = JSON.parse(raw);
      var a = p && p.assets && p.assets.arm64;
      if (a && a.url) target = a.url;
    }
  } catch (e) {}
  return new Response(null, { status: 302, headers: { "location": target, "cache-control": "no-store" } });
}
__name(serveApk, "serveApk");
__name2(serveApk, "serveApk");
async function routeAdmin(env, request, path) {
  const method = request.method;
  if (path === "/admin" || path === "/admin/") return adminPage();
  if (path === "/admin/login" && method === "POST") return adminLogin(env, request);
  if (path === "/admin/logout" && method === "POST") return adminLogout(env, request);
  if (!path.startsWith("/admin/api/")) return fail("not_found", "Not found.", 404);
  if (!await requireAdmin(env, request)) return fail("unauthorized", "\u8BF7\u5148\u767B\u5F55\u7BA1\u7406\u540E\u53F0\u3002", 401);
  if (path === "/admin/api/pricing" || path.startsWith("/admin/api/pricing/")) {
    const extra = await handleAdminPricing(env, request, path, method, { json, fail, readJson, requireAdmin });
    if (extra) return extra;
  }
  if (path.startsWith("/admin/api/notices") || path.startsWith("/admin/api/promos")) {
    const extra = await handleAdmin(env, request, path, method, { json, fail, readJson, requireAdmin });
    if (extra) return extra;
  }
  if (path === "/admin/api/software" && method === "GET") return adminSoftwareGet(env);
  if (path === "/admin/api/software" && method === "PUT") return adminSoftwarePut(env, request);
  if (path === "/admin/api/ai-usage" && method === "GET") return adminAiUsage(env);
  if (path === "/admin/api/ai-config" && method === "GET") return adminAiConfigGet(env);
  if (path === "/admin/api/ai-config" && method === "PUT") return adminAiConfigPut(env, request);
  if (path === "/admin/api/ai-discover" && method === "POST") return adminAiDiscover(env, request);
  if (path === "/admin/api/ai-test" && method === "POST") return adminAiTest(env, request);
  if (path === "/admin/api/ai-model-dead") return adminModelDead(env, request, method);
  if (path === "/admin/api/credits" && method === "GET") return adminCreditsList(env);
  if (path === "/admin/api/redeem" && method === "GET") return adminRedeemList(env, new URL(request.url));
  if (path === "/admin/api/redeem/batch" && method === "POST") return adminRedeemGenerate(env, request);
  if (path === "/admin/api/redeem/export" && method === "GET") return adminRedeemExport(env, new URL(request.url));
  if (path === "/admin/api/redeem/settings" && method === "PUT") return adminRedeemSettings(env, request);
  const redeemMatch = /^\/admin\/api\/redeem\/([^/]+)$/.exec(path);
  if (redeemMatch && method === "PUT") return adminRedeemPatch(env, decodeURIComponent(redeemMatch[1]), request);
  if (redeemMatch && method === "DELETE") return adminRedeemDelete(env, decodeURIComponent(redeemMatch[1]));
  if (path === "/admin/api/ai-usage" && method === "GET") return adminAiUsage(env);
  if (path === "/admin/api/storage" && method === "GET") return adminStorageGet(env);
  if (path === "/admin/api/storage" && method === "PUT") return adminStoragePut(env, request);
  if (path === "/admin/api/storage/users" && method === "GET") return adminStorageUsers(env);
  const quotaMatch = /^\/admin\/api\/storage\/quota\/([^/]+)$/.exec(path);
  if (quotaMatch && method === "PUT") return adminStorageQuotaSet(env, quotaMatch[1], request);
  const creditMatch = /^\/admin\/api\/credits\/([^/]+)$/.exec(path);
  if (creditMatch && method === "PUT") return adminCreditSet(env, creditMatch[1], request);
  if (path === "/admin/api/config" && method === "GET") {
    const app = await readConfigValue(env, APP_CONFIG_KEY, "{}");
    const upd = await readConfigValue(env, UPDATE_MANIFEST_KEY, "{}");
    const apk = await readConfigValue(env, APK_RELEASE_KEY, null);
    let a = {}, u = {};
    try {
      a = JSON.parse(app);
    } catch {
    }
    try {
      u = JSON.parse(upd);
    } catch {
    }
    let k;
    try {
      k = apk ? JSON.parse(apk) : APK_RELEASE_DEFAULT;
    } catch {
      k = APK_RELEASE_DEFAULT;
    }
    const credRaw = await readConfigValue(env, ADMIN_CRED_KEY, null);
    let cred = { username: "admin", password: "" };
    try {
      if (credRaw) cred = JSON.parse(credRaw);
    } catch {
    }
    const storage = await readStorageConfig(env);
    return json({ appConfig: a, updateManifest: u, apkRelease: k, adminCredentials: cred, storage });
  }
  if (path === "/admin/api/config/apk" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    if (typeof body.size !== "number" || !Array.isArray(body.parts) || !body.parts.length)
      return fail("invalid_request", "size and parts[] are required.", 422);
    const text = JSON.stringify(body, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(APK_RELEASE_KEY, text, Math.floor(Date.now() / 1e3)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/config/app" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    const text = JSON.stringify(body, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(APP_CONFIG_KEY, text, Math.floor(Date.now() / 1e3)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/config/update" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    if (!body.version) return fail("invalid_request", "version is required.", 422);
    const text = JSON.stringify(body, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(UPDATE_MANIFEST_KEY, text, Math.floor(Date.now() / 1e3)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/config/admin" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    if (typeof body.username !== "string" || !body.username) return fail("invalid_request", "username is required.", 422);
    if (typeof body.password !== "string" || !body.password) return fail("invalid_request", "password is required.", 422);
    const text = JSON.stringify({ username: body.username, password: body.password }, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)").bind(ADMIN_CRED_KEY, text, Math.floor(Date.now() / 1e3)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/usage" && method === "GET") {
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 200, 1), 2e3);
    const rows = await env.DB.prepare(
      "SELECT id, event, payload, client_ip, user_agent, created_at FROM harness_pro_usage ORDER BY created_at DESC, id DESC LIMIT ?"
    ).bind(limit).all();
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM harness_pro_usage").first();
    return json({ count: count?.n ?? 0, events: rows.results || [] });
  }
  if (path === "/admin/api/usage" && method === "DELETE") {
    const cutoff = Math.floor(Date.now() / 1e3) - USAGE_RETENTION_SECONDS;
    await env.DB.prepare("DELETE FROM harness_pro_usage WHERE created_at < ?").bind(cutoff).run();
    return json({ ok: true, cutoff });
  }
  // 手动跑一次定时清理（cron 里每天也会跑，这里是为了不用等到凌晨就能验证）。
  // GET 看上次自动清理的结果（cron 没有日志可翻，靠这条确认它真在跑）；
  // POST 立刻再跑一次，不用等到凌晨。
  if (path === "/admin/api/cleanup" && method === "GET") {
    let last = null;
    try {
      const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = ?").bind(CLEANUP_LAST_KEY).first();
      last = row && row.value ? JSON.parse(row.value) : null;
    } catch {
      last = null;
    }
    return json({ last, config: await cleanupSettings(env) });
  }
  if (path === "/admin/api/cleanup" && method === "POST") {
    let body = null;
    try { body = await readJson(request); } catch { body = null; }
    return json(await runCleanup(env, body || void 0));
  }
  if (path === "/admin/api/users" && method === "GET") return adminUsers(env);
  const match = /^\/admin\/api\/users\/([^/]+)(\/snapshot|\/disable|\/ai-usage)?$/.exec(path);
  const rawId = match?.[1];
  if (!match || !rawId) return fail("not_found", "Not found.", 404);
  const id = decodeURIComponent(rawId);
  const isSnapshot = !!match[2];
  if (match[2] === "/disable" && method === "PUT") return adminUserDisable(env, id, request);
  if (match[2] === "/ai-usage" && method === "GET") return adminUserAiUsage(env, id);
  if (isSnapshot && method === "PUT") return adminReplaceSnapshot(env, id, request);
  if (!isSnapshot && method === "GET") return adminUserDetail(env, id);
  if (!isSnapshot && method === "PUT") return adminUpdateUser(env, id, request);
  if (!isSnapshot && method === "DELETE") return adminDeleteUser(env, id);
  return fail("method_not_allowed", "Method not allowed.", 405);
}
__name(routeAdmin, "routeAdmin");
__name2(routeAdmin, "routeAdmin");
// ===================== 通用 AI 中转站 =====================
// 对外的三种兼容协议（任何第三方程序填「网关地址 + 平台令牌」即可调用）：
//   POST /v1/chat/completions   OpenAI Chat Completions
//   POST /v1/responses          OpenAI Responses
//   POST /v1/messages           Anthropic Messages
//   GET  /v1/models             实时汇总所有上游线路的模型
// 后台只维护「上游线路」，模型列表不再需要人工配置：网关按需从各上游 /models 拉取并缓存。
// 模型列表只在内存里放一小会儿：后台 D1 不再保存任何模型清单，
// 谁要用就在请求时向上游实时获取（同一 isolate 内 60 秒内复用，避免
// 每次对话都多打一轮上游 /models）。
var AI_MODELS_TTL_SEC = 60;
var _gwModelsMemo = { at: 0, sig: "", value: null };

function gwFamily(p) {
  if (p === "anthropic-messages") return "anthropic";
  if (p === "openai-responses") return "responses";
  return "chat";
}

/// 把上游 /models 的任意形状摊平成模型 id 数组：
///   [{id}] / ["a","b"] / {data:[...]} / {result:[{name:"@cf/..."}]}
function parseModelIds(data) {
  const arr = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.result)
        ? data.result
        : [];
  const ids = [];
  for (const m of arr) {
    const id = typeof m === "string" ? m : m?.id || m?.name;
    if (typeof id === "string" && id && ids.indexOf(id) < 0) ids.push(id);
  }
  return ids;
}

/// Cloudflare 的 /ai/models/search 返回全任务类型的模型（文生图、向量等），
/// 这里只留对话类，避免用户选到一个根本不能聊天的模型。
///
/// 下面的排除表来自 Cloudflare 官方文档 + 本账号（Workers 免费计划、未绑卡）实测：
/// - 官方定价页明确「Some models require a paid billing method」，免费计划调用直接 403
///   （kimi-k2.6、glm-5.2/5.3、deepseek-v4.1-flash 等）。
/// - clef / clairic 系列走的是专用 JSON 契约（model+state+questions / model+fields），
///   不是 chat/completions，塞进聊天列表只会 400。
/// - llama-guard 是内容审核模型，虽然能返回 200，但输出是审核结论，不能当聊天用。
/// - llama-3.2-11b-vision 需先在控制台同意模型条款，否则 403 Model Agreement；
///   eurollm-9b 当前上游未配置（400 AI model does not have config）。
var CF_BLOCKED_MODELS = [
  "@cf/moonshotai/kimi-k2.6",
  "@cf/moonshotai/kimi-k2.7-code",
  "@cf/zai-org/glm-5.2",
  "@cf/zai-org/glm-5.3",
  "@cf/zai-org/glm-5.3-flash",
  "@cf/deepseek-ai/deepseek-v4-flash-0731",
  "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
  "@cf/deepseek-ai/deepseek-v4-pro-0813",
  "@cf/thinkingmachines/inkling-2-small",
  "@cf/cloudflare/clef",
  "@cf/cloudflare/clef-omni",
  "@cf/cloudflare/clef-flash",
  "@cf/cloudflare/clairic",
  "@cf/cloudflare/clairic-flash",
  "@cf/meta/llama-guard-3-8b",
  "@cf/meta/llama-3.2-11b-vision-instruct",
  "@cf/utter-project/eurollm-9b-it",
  "@cf/swiss-ai/apertus-v1.5-8b"
];
function cfModelBlocked(id) {
  return CF_BLOCKED_MODELS.indexOf(String(id || "").trim()) >= 0;
}
function parseCfModelIds(data) {
  const arr = Array.isArray(data?.result) ? data.result : Array.isArray(data?.result?.models) ? data.result.models : [];
  const out = [];
  for (const m of arr) {
    const id = m?.name || m?.id;
    if (typeof id !== "string" || !id) continue;
    const task = String((m?.task && (m.task.name || m.task.id)) || "");
    if (task && !/text generation|text-generation|conversational/i.test(task)) continue;
    if (cfModelBlocked(id)) continue;
    if (out.indexOf(id) < 0) out.push(id);
  }
  return out;
}

/// 后台手工清单（c.models）→ 纯 id 数组，跳过被取消勾选的条目。
function manualModelIds(list) {
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    const id = typeof m === "string" ? m : m?.id;
    if (typeof id !== "string" || !id.trim()) continue;
    if (m && typeof m === "object" && m._off === true) continue;
    if (out.indexOf(id.trim()) < 0) out.push(id.trim());
  }
  return out;
}
/// 后台给模型起的显示名：`[{id,name}]` → `{id: name}`。
/// 之前网关只下发 id，后台改的名字永远到不了 App。
function modelNameMap(list) {
  const out = {};
  for (const m of Array.isArray(list) ? list : []) {
    if (!m || typeof m !== "object") continue;
    const id = typeof m.id === "string" ? m.id.trim() : "";
    const nm = typeof m.name === "string" ? m.name.trim() : "";
    if (id && nm) out[id] = nm;
  }
  return out;
}
function gwId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function gwStr(v) {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}
// 把 OpenAI/Anthropic/Responses 的 content 统一压成字符串
function gwTxt(v) {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) {
    var out = "";
    for (var i = 0; i < v.length; i++) {
      var p = v[i];
      if (typeof p === "string") out += p;
      else if (p && typeof p === "object") out += gwStr(p.text || p.content || "");
    }
    return out;
  }
  if (v && typeof v === "object") return gwStr(v.text || "");
  return "";
}
function gwObj(s) {
  if (s && typeof s === "object") return s;
  if (typeof s === "string" && s.trim()) {
    try { return JSON.parse(s); } catch (e) { return { _raw: s }; }
  }
  return {};
}
async function gwConfigWrite(env, key, value) {
  await env.DB.prepare(
    "INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)"
  ).bind(key, value, nowSeconds()).run();
  // 写后立刻让本实例的读缓存失效：否则后台改完要等 30 秒（CONFIG_CACHE_TTL_MS）
  // 才生效，点「保存」后马上刷新还看到旧值。
  try { _configCache.delete(key); } catch (e) {}
}

// ---------- 线路级 system 前缀 ----------
// 少数上游（例如星驰的 Claude 分组）在服务端校验 system 里有没有 Claude Code 的
// 标识，缺了直接 403 client_not_allowed。纯配置改不动 system，所以给线路留一个
// sysPrefix 字段：命中时把这段文字拼在客户端 system 的最前面，客户端自己的内容
// 原样保留。只对 anthropic 协议的线路生效（判断依据就写在 system 里）。
function gwApplySysPrefix(c, payload, family) {
  if (!c || !c.sysPrefix || family !== "anthropic" || !payload || typeof payload !== "object") return payload;
  const pre = String(c.sysPrefix);
  const s = payload.system;
  const flat = typeof s === "string" ? s : Array.isArray(s) ? s.map((b) => (b && (b.text || b.content)) || "").join("\n") : "";
  if (flat.indexOf("Claude Code") >= 0) return payload;
  if (s === void 0 || s === null) payload.system = [{ type: "text", text: pre }];
  else if (typeof s === "string") payload.system = [{ type: "text", text: pre + "\n\n" + s }];
  else if (Array.isArray(s)) payload.system = [{ type: "text", text: pre }].concat(s);
  return payload;
}
__name(gwApplySysPrefix, "gwApplySysPrefix");
// ---------- 模型发现：后台不存模型，每次向上游实时获取 ----------
function gwChatModel(id) {
  return !/(^|[-_/.])(embed|embedding|embeddig|rerank|whisper|tts|asr|speech|audio|moderation|image|video)([-_/.]|$)/i.test(id);
}
// ---------- 模型可用性（被动学习） ----------
// 上游 /models 会把「模型存在、但没对这个 key 开放推理」的条目也列出来，
// 用户选中后必然 404。这里把真实 404 的 (线路, 模型) 记下来，下发列表时剔除，
// 7 天后自动过期重试；只认 404/model_not_found，超时、限流一律不算坏。
var MODEL_DEAD_KEY = "ai_model_dead";
var MODEL_DEAD_TTL_SEC = 7 * 86400;

async function readModelDead(env) {
  try {
    const raw = await readConfigValue(env, MODEL_DEAD_KEY, "");
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === "object" ? obj : {};
  } catch (e) {
    return {};
  }
}

function modelIsDead(dead, routeId, model) {
  const t = dead[routeId + "|" + model];
  return typeof t === "number" && nowSeconds() - t < MODEL_DEAD_TTL_SEC;
}

async function markModelDead(env, routeId, model) {
  if (!routeId || !model) return;
  try {
    const dead = await readModelDead(env);
    const k = routeId + "|" + model;
    const prev = dead[k];
    if (typeof prev === "number" && nowSeconds() - prev < 600) return;
    dead[k] = nowSeconds();
    // 顺手清掉过期条目，避免这个 JSON 无限长大
    for (const key of Object.keys(dead)) {
      if (typeof dead[key] !== "number" || nowSeconds() - dead[key] > MODEL_DEAD_TTL_SEC * 2) delete dead[key];
    }
    const text = JSON.stringify(dead);
    _configCache.set(MODEL_DEAD_KEY, { t: Date.now(), v: text });
    _gwModelsMemo = { at: 0, sig: "", value: null };
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
      .bind(MODEL_DEAD_KEY, text, nowSeconds()).run();
  } catch (e) {}
}

function looksLikeNoModel(text) {
  // 各上游「这个模型我这儿没有」的说法都不一样，统一收在这里：
  //   ModelScope: Model id : x , has no provider supported
  //   OpenAI 系:  model_not_found / Invalid model id / The model `x` does not exist
  //   中转站:     No available channel for model x
  return /model_not_found|Invalid model id|No available channel for model|model_not_supported|has no provider supported|no provider supported|model[^.]{0,80}does not exist|does not support model|model_not_exist/i.test(String(text || ""));
}

async function gatewayModels(env, force) {
  const cfg = await readAiConfig(env);
  const dead = await readModelDead(env);
  const routes = (cfg?.configs || []).filter((c) => c.enabled && c.apiKey && c.baseUrl);
  // 签名必须包含「模型来源 + 手动清单」：后台改完清单要立刻生效，
  // 只签地址/协议会让用户继续看到旧列表，直到 60 秒缓存过期。
  const sig = routes
    .map((c) => {
      const nm = modelNameMap(c.models);
      const list = manualModelIds(c.models)
        .map((id) => (nm[id] ? id + "=" + nm[id] : id))
        .join(",");
      return [c.id, c.protocol, c.baseUrl, c.name || "", c.modelMode || "auto", list].join("|");
    })
    .join(";");
  if (!force && _gwModelsMemo.value && _gwModelsMemo.sig === sig && nowSeconds() - _gwModelsMemo.at < AI_MODELS_TTL_SEC) {
    return _gwModelsMemo.value;
  }
  const results = await Promise.all(
    routes.map(async (c) => {
      // 后台不保存模型：每条线路的模型都现场向上游要，要回来什么就下发什么。
      // 老的 c.models 字段即使还留在配置里也不参与，避免"后台改过就固化"。
      const manual = manualModelIds(c.models);
      let upstream = [];
      let error;
      // 手动模式：只认后台填的清单，不去打扰上游。
      if (c.modelMode === "manual" && manual.length) {
        upstream = manual.slice();
      } else {
        try {
          const r = await fetch(modelsEndpoint(c), { method: "GET", headers: aiHeaders(c) });
          if (!r.ok) error = "\u4E0A\u6E38\u8FD4\u56DE " + r.status;
          else {
            const d = await r.json();
            upstream = c.protocol === "cloudflare-ai" ? parseCfModelIds(d) : parseModelIds(d);
          }
        } catch (e) {
          error = String((e && e.message) || e);
        }
        // 拉不到（或拉回来是空）就退回手工清单——后台填过就不该让用户看到空列表。
        if (!upstream.length && manual.length) {
          upstream = manual.slice();
          if (error) error = error + "\uFF08\u5DF2\u56DE\u9000\u5230\u624B\u586B\u6E05\u5355\uFF09";
        }
      }
      return {
        id: c.id,
        name: c.name || c.id,
        protocol: c.protocol,
        models: upstream.filter(gwChatModel).filter((id) => !modelIsDead(dead, c.id, id)),
        names: modelNameMap(c.models),
        error
      };
    })
  );
  const models = [];
  const index = {};
  const labels = {};
  for (const r of results) {
    for (const id of r.models) {
      if (models.indexOf(id) < 0) models.push(id);
      if (!index[id]) index[id] = [];
      if (index[id].indexOf(r.id) < 0) index[id].push(r.id);
      if (!labels[id]) labels[id] = { name: r.names[id] || "", route: r.id, route_name: r.name };
    }
  }
  const out = { sig, at: nowSeconds(), routes: results, models, index, labels };
  // 只在当前 isolate 里记住，绝不落库。
  _gwModelsMemo = { at: out.at, sig, value: out };
  return out;
}

/// 对外公布的模型名必须是真能请求的 id：/ai 页、/api/relay/info、首页
/// 都用这份上游实时汇总，避免把后台的短名（丢 @cf/ 前缀）暴露给第三方。
async function gwLiveModelIds(env) {
  try {
    const gm = await gatewayModels(env, false);
    return gm && Array.isArray(gm.models) ? gm.models : [];
  } catch (e) {
    return [];
  }
}

// ---------- 请求体 → 统一中间结构 ----------
function gwMergeToolResults(msgs) {
  const out = [];
  for (const m of msgs) {
    const prev = out[out.length - 1];
    const allTool = m.blocks.length > 0 && m.blocks.every((b) => b.type === "tool_result");
    const prevTool = prev && prev.role === "user" && prev.blocks.length > 0 && prev.blocks.every((b) => b.type === "tool_result");
    if (allTool && prevTool) prev.blocks = prev.blocks.concat(m.blocks);
    else out.push(m);
  }
  return out;
}
function gwParseTools(tools, shape) {
  const out = [];
  for (const t of tools || []) {
    if (!t || typeof t !== "object") continue;
    if (shape === "chat") {
      const f = t.function || t;
      if (f && f.name) out.push({ name: f.name, description: gwStr(f.description || ""), parameters: f.parameters || { type: "object", properties: {} } });
    } else if (shape === "anthropic") {
      if (!t.name) continue;
      out.push({ name: t.name, description: gwStr(t.description || ""), parameters: t.input_schema || { type: "object", properties: {} } });
    } else {
      if (t.type && t.type !== "function") continue;
      const f = t.function || t;
      if (!f.name) continue;
      out.push({ name: f.name, description: gwStr(f.description || ""), parameters: f.parameters || { type: "object", properties: {} } });
    }
  }
  return out;
}
function gwParseToolChoice(v, shape) {
  if (!v) return null;
  if (typeof v === "string") return v;
  if (typeof v !== "object") return null;
  if (shape === "anthropic") {
    if (v.type === "auto") return "auto";
    if (v.type === "any") return "required";
    if (v.type === "none") return "none";
    if (v.type === "tool" && v.name) return { name: v.name };
    return null;
  }
  if (v.type === "function" && v.function?.name) return { name: v.function.name };
  if (v.type === "function" && v.name) return { name: v.name };
  if (v.type === "auto" || v.type === "none" || v.type === "required") return v.type;
  return null;
}

function gwIrFromChat(body) {
  const system = [];
  const msgs = [];
  for (const m of body.messages || []) {
    if (!m || typeof m !== "object") continue;
    if (m.role === "system" || m.role === "developer") {
      const t = gwTxt(m.content);
      if (t) system.push(t);
      continue;
    }
    if (m.role === "tool") {
      msgs.push({ role: "user", blocks: [{ type: "tool_result", toolUseId: gwStr(m.tool_call_id || ""), content: gwTxt(m.content) }] });
      continue;
    }
    if (m.role === "assistant") {
      const blocks = [];
      const t = gwTxt(m.content);
      if (t) blocks.push({ type: "text", text: t });
      for (const tc of m.tool_calls || []) {
        blocks.push({
          type: "tool_use",
          id: gwStr(tc.id || gwId("call_")),
          name: gwStr(tc.function?.name || ""),
          input: gwObj(tc.function?.arguments)
        });
      }
      if (blocks.length) msgs.push({ role: "assistant", blocks });
      continue;
    }
    const blocks = [];
    if (Array.isArray(m.content)) {
      for (const p of m.content) {
        if (typeof p === "string") { if (p) blocks.push({ type: "text", text: p }); continue; }
        if (!p || typeof p !== "object") continue;
        if (p.type === "text" || p.type === "input_text") blocks.push({ type: "text", text: gwStr(p.text || "") });
        else if (p.type === "image_url" || p.type === "input_image" || p.type === "image") {
          const u = typeof p.image_url === "string" ? p.image_url : p.image_url?.url || p.url || "";
          if (u) blocks.push({ type: "image", url: u });
        } else if (p.type === "input_audio" || p.type === "audio") {
          // 语音输入：只搬运 base64，不落盘、不转码。
          const a = p.input_audio || p.audio || {};
          const data = typeof a === "string" ? "" : a.data || "";
          if (data) blocks.push({ type: "audio", data: String(data), format: String(a.format || "wav") });
        }
      }
    } else if (typeof m.content === "string") {
      if (m.content) blocks.push({ type: "text", text: m.content });
    }
    if (blocks.length) msgs.push({ role: "user", blocks });
  }
  return {
    system,
    messages: gwMergeToolResults(msgs),
    tools: gwParseTools(body.tools, "chat"),
    toolChoice: gwParseToolChoice(body.tool_choice, "chat"),
    maxTokens: body.max_completion_tokens ?? body.max_tokens,
    temperature: body.temperature,
    topP: body.top_p,
    stop: body.stop,
    model: gwStr(body.model || ""),
    stream: body.stream === true
  };
}

function gwIrFromAnthropic(body) {
  const system = [];
  if (typeof body.system === "string") { if (body.system) system.push(body.system); }
  else if (Array.isArray(body.system)) {
    for (const b of body.system) if (b && (b.type === "text" || typeof b.text === "string")) system.push(gwStr(b.text || ""));
  }
  const msgs = [];
  for (const m of body.messages || []) {
    if (!m || typeof m !== "object") continue;
    const blocks = [];
    if (typeof m.content === "string") blocks.push({ type: "text", text: m.content });
    else for (const b of m.content || []) {
      if (!b || typeof b !== "object") continue;
      if (b.type === "text") blocks.push({ type: "text", text: gwStr(b.text || "") });
      else if (b.type === "image") {
        const s = b.source || {};
        blocks.push({ type: "image", data: s.data || "", mediaType: s.media_type || "", url: s.url || "" });
      } else if (b.type === "tool_use") {
        blocks.push({ type: "tool_use", id: gwStr(b.id || gwId("call_")), name: gwStr(b.name || ""), input: gwObj(b.input) });
      } else if (b.type === "tool_result") {
        blocks.push({ type: "tool_result", toolUseId: gwStr(b.tool_use_id || ""), content: gwTxt(b.content), isError: b.is_error === true });
      }
    }
    if (blocks.length) msgs.push({ role: m.role === "assistant" ? "assistant" : "user", blocks });
  }
  return {
    system,
    messages: gwMergeToolResults(msgs),
    tools: gwParseTools(body.tools, "anthropic"),
    toolChoice: gwParseToolChoice(body.tool_choice, "anthropic"),
    maxTokens: body.max_tokens,
    temperature: body.temperature,
    topP: body.top_p,
    stop: body.stop_sequences,
    model: gwStr(body.model || ""),
    stream: body.stream === true
  };
}

function gwIrFromResponses(body) {
  const system = [];
  if (body.instructions) system.push(gwTxt(body.instructions));
  const msgs = [];
  const input = body.input;
  if (typeof input === "string") {
    if (input) msgs.push({ role: "user", blocks: [{ type: "text", text: input }] });
  } else if (Array.isArray(input)) {
    for (const it of input) {
      if (!it) continue;
      if (typeof it === "string") { msgs.push({ role: "user", blocks: [{ type: "text", text: it }] }); continue; }
      if (it.type === "function_call") {
        msgs.push({ role: "assistant", blocks: [{ type: "tool_use", id: gwStr(it.call_id || it.id || gwId("call_")), name: gwStr(it.name || ""), input: gwObj(it.arguments) }] });
        continue;
      }
      if (it.type === "function_call_output") {
        msgs.push({ role: "user", blocks: [{ type: "tool_result", toolUseId: gwStr(it.call_id || ""), content: gwTxt(it.output) }] });
        continue;
      }
      const blocks = [];
      if (typeof it.content === "string") blocks.push({ type: "text", text: it.content });
      else for (const p of it.content || []) {
        if (!p || typeof p !== "object") continue;
        if (p.type === "input_text" || p.type === "output_text" || p.type === "text") blocks.push({ type: "text", text: gwStr(p.text || "") });
        else if (p.type === "input_image") {
          const u = typeof p.image_url === "string" ? p.image_url : p.image_url?.url || p.url || "";
          if (u) blocks.push({ type: "image", url: u });
        }
      }
      if (blocks.length) msgs.push({ role: it.role === "assistant" ? "assistant" : "user", blocks });
    }
  }
  return {
    system,
    messages: gwMergeToolResults(msgs),
    tools: gwParseTools(body.tools, "responses"),
    toolChoice: gwParseToolChoice(body.tool_choice, "responses"),
    maxTokens: body.max_output_tokens,
    temperature: body.temperature,
    topP: body.top_p,
    stop: body.stop,
    model: gwStr(body.model || ""),
    stream: body.stream === true
  };
}

// ---------- 统一中间结构 → 各协议请求体 ----------
function gwToolChoiceOut(tc, target) {
  if (!tc) return null;
  if (typeof tc === "object" && tc.name) {
    if (target === "anthropic") return { type: "tool", name: tc.name };
    if (target === "chat") return { type: "function", function: { name: tc.name } };
    return { type: "function", name: tc.name };
  }
  if (target === "anthropic") {
    if (tc === "required") return { type: "any" };
    if (tc === "none") return null;
    return { type: "auto" };
  }
  return tc;
}

function gwBuildChat(ir, model, stream) {
  const messages = [];
  if (ir.system.length) messages.push({ role: "system", content: ir.system.join("\n\n") });
  for (const m of ir.messages) {
    if (m.role === "assistant") {
      const text = m.blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
      const tcs = m.blocks.filter((b) => b.type === "tool_use");
      const msg = { role: "assistant", content: text || (tcs.length ? null : "") };
      if (tcs.length) {
        msg.tool_calls = tcs.map((b, i) => ({
          id: b.id || "call_" + i,
          type: "function",
          function: { name: b.name, arguments: JSON.stringify(b.input || {}) }
        }));
      }
      messages.push(msg);
      continue;
    }
    const parts = [];
    for (const b of m.blocks) {
      if (b.type === "text") parts.push({ type: "text", text: b.text });
      else if (b.type === "image" && b.url) parts.push({ type: "image_url", image_url: { url: b.url } });
      else if (b.type === "audio" && b.data) parts.push({ type: "input_audio", input_audio: { data: b.data, format: b.format || "wav" } });
    }
    if (parts.length) messages.push({ role: "user", content: parts.length === 1 && parts[0].type === "text" ? parts[0].text : parts });
    for (const b of m.blocks) {
      if (b.type === "tool_result") messages.push({ role: "tool", tool_call_id: b.toolUseId || "", content: b.content || "" });
    }
  }
  const out = { model, messages, stream: !!stream };
  if (ir.maxTokens != null) out.max_tokens = ir.maxTokens;
  if (ir.temperature != null) out.temperature = ir.temperature;
  if (ir.topP != null) out.top_p = ir.topP;
  if (ir.stop != null) out.stop = ir.stop;
  if (ir.tools.length) out.tools = ir.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const tc = gwToolChoiceOut(ir.toolChoice, "chat");
  if (tc) out.tool_choice = tc;
  return out;
}

function gwBuildAnthropic(ir, model, stream) {
  const messages = [];
  for (const m of ir.messages) {
    const content = [];
    for (const b of m.blocks) {
      if (b.type === "text") content.push({ type: "text", text: b.text });
      else if (b.type === "image") {
        // data URL 必须拆成 base64：Anthropic 不接受 source.type=url 里塞 data:。
        const dm = b.url ? String(b.url).match(/^data:([^;,]+);base64,([\s\S]*)$/) : null;
        if (b.data) content.push({ type: "image", source: { type: "base64", media_type: b.mediaType || "image/png", data: b.data } });
        else if (dm) content.push({ type: "image", source: { type: "base64", media_type: dm[1], data: dm[2] } });
        else if (b.url) content.push({ type: "image", source: { type: "url", url: b.url } });
      } else if (b.type === "tool_use") content.push({ type: "tool_use", id: b.id, name: b.name, input: b.input || {} });
      else if (b.type === "tool_result") {
        const tr = { type: "tool_result", tool_use_id: b.toolUseId, content: b.content || "" };
        if (b.isError) tr.is_error = true;
        content.push(tr);
      }
    }
    if (content.length) messages.push({ role: m.role, content });
  }
  const out = { model, messages, max_tokens: ir.maxTokens != null && ir.maxTokens > 0 ? ir.maxTokens : 4096, stream: !!stream };
  if (ir.system.length) out.system = ir.system.join("\n\n");
  if (ir.temperature != null) out.temperature = ir.temperature;
  if (ir.topP != null) out.top_p = ir.topP;
  if (ir.stop) out.stop_sequences = Array.isArray(ir.stop) ? ir.stop : [ir.stop];
  if (ir.tools.length) out.tools = ir.tools.map((t) => ({ name: t.name, description: t.description || "", input_schema: t.parameters || { type: "object", properties: {} } }));
  const tc = gwToolChoiceOut(ir.toolChoice, "anthropic");
  if (tc) out.tool_choice = tc;
  return out;
}

function gwBuildResponses(ir, model, stream) {
  const input = [];
  for (const m of ir.messages) {
    let parts = [];
    const flush = () => {
      if (parts.length) {
        input.push({ type: "message", role: m.role, content: parts });
        parts = [];
      }
    };
    for (const b of m.blocks) {
      if (b.type === "text") parts.push({ type: m.role === "assistant" ? "output_text" : "input_text", text: b.text });
      else if (b.type === "image" && b.url) parts.push({ type: "input_image", image_url: b.url });
      else if (b.type === "tool_use") {
        flush();
        input.push({ type: "function_call", call_id: b.id, name: b.name, arguments: JSON.stringify(b.input || {}) });
      } else if (b.type === "tool_result") {
        flush();
        input.push({ type: "function_call_output", call_id: b.toolUseId, output: b.content || "" });
      }
    }
    flush();
  }
  const out = { model, input, stream: !!stream };
  if (ir.system.length) out.instructions = ir.system.join("\n\n");
  if (ir.maxTokens != null) out.max_output_tokens = ir.maxTokens;
  if (ir.temperature != null) out.temperature = ir.temperature;
  if (ir.topP != null) out.top_p = ir.topP;
  if (ir.tools.length) out.tools = ir.tools.map((t) => ({ type: "function", name: t.name, description: t.description || "", parameters: t.parameters || { type: "object", properties: {} } }));
  const tc = gwToolChoiceOut(ir.toolChoice, "responses");
  if (tc) out.tool_choice = tc;
  return out;
}

// ---------- 上游响应 → 统一中间结构 ----------
function gwIrFromJson(proto, j) {
  const blocks = [];
  let finish = "stop";
  let usage = { in: 0, out: 0 };
  if (proto === "anthropic") {
    for (const b of j.content || []) {
      if (b.type === "text") blocks.push({ type: "text", text: gwStr(b.text || "") });
      else if (b.type === "tool_use") blocks.push({ type: "tool_use", id: gwStr(b.id || gwId("call_")), name: gwStr(b.name || ""), input: gwObj(b.input) });
    }
    if (!blocks.length) {
      // 只有 thinking 块、没有 text：把推理尾部当正文，避免下游拿到空消息。
      const think = (j.content || []).filter((b) => b && (b.type === "thinking" || b.type === "redacted_thinking")).map((b) => gwStr(b.thinking || b.data || "")).join("");
      const r = reasoningTail(think, 1500);
      if (r) blocks.push({ type: "text", text: r });
    }
    finish = j.stop_reason || "stop";
    usage = { in: Number(j.usage?.input_tokens) || 0, out: Number(j.usage?.output_tokens) || 0 };
  } else if (proto === "responses") {
    for (const it of j.output || []) {
      if (!it) continue;
      if (it.type === "function_call") blocks.push({ type: "tool_use", id: gwStr(it.call_id || it.id || ""), name: gwStr(it.name || ""), input: gwObj(it.arguments) });
      else if (it.type === "message") {
        for (const c of it.content || []) if (c.type === "output_text" || c.type === "text") blocks.push({ type: "text", text: gwStr(c.text || "") });
      }
    }
    if (j.status === "incomplete") finish = "length";
    // 有工具调用就必须报 tool_calls：否则 Anthropic 客户端会当成 end_turn，
    // 不再回传 tool_result，工具回路就此中断。
    else if (blocks.some((b) => b.type === "tool_use")) finish = "tool_calls";
    if (!blocks.length) {
      // 推理模型把预算烧在 reasoning item 上时，正文为空——取推理尾部兜底。
      let rt = "";
      for (const it of j.output || []) if (it && it.type === "reasoning") rt += reasoningOf(it.summary) + reasoningOf(it.content);
      const r = reasoningTail(rt, 1500);
      if (r) blocks.push({ type: "text", text: r });
    }
    usage = { in: Number(j.usage?.input_tokens) || 0, out: Number(j.usage?.output_tokens) || 0 };
  } else {
    const ch = (j.choices || [])[0] || {};
    const m = ch.message || {};
    const t = gwTxt(m.content);
    const toolCalls = m.tool_calls || [];
    if (t) blocks.push({ type: "text", text: t });
    else if (!toolCalls.length && !m.function_call) {
      // 推理模型常见：content 空、推理在 reasoning_content 里。转成 text 块，
      // 换协议给 Anthropic / Responses 客户端时才有话可说。
      const r = reasoningTail(reasoningOfMessage(m), 1500);
      if (r) blocks.push({ type: "text", text: r });
    }
    for (const tc of toolCalls) blocks.push({ type: "tool_use", id: gwStr(tc.id || ""), name: gwStr(tc.function?.name || ""), input: gwObj(tc.function?.arguments) });
    finish = m.function_call ? "tool_calls" : ch.finish_reason || "stop";
    usage = { in: Number(j.usage?.prompt_tokens) || 0, out: Number(j.usage?.completion_tokens) || 0 };
  }
  return { blocks, finish, usage, id: gwStr(j.id || ""), model: gwStr(j.model || "") };
}

function gwFinish(reason, target) {
  const r = reason || "stop";
  if (target === "anthropic") {
    if (r === "stop" || r === "end_turn" || r === "stop_sequence") return "end_turn";
    if (r === "length" || r === "max_tokens") return "max_tokens";
    if (r === "tool_calls" || r === "tool_use" || r === "function_call") return "tool_use";
    if (r === "content_filter") return "end_turn";
    return r;
  }
  if (r === "end_turn" || r === "stop_sequence") return "stop";
  if (r === "max_tokens") return "length";
  if (r === "tool_use") return "tool_calls";
  return r;
}

function gwToJson(proto, ir, model) {
  const text = ir.blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
  const tools = ir.blocks.filter((b) => b.type === "tool_use");
  if (proto === "anthropic") {
    const content = [];
    if (text) content.push({ type: "text", text });
    for (const t of tools) content.push({ type: "tool_use", id: t.id, name: t.name, input: t.input || {} });
    return {
      id: ir.id && ir.id.indexOf("msg_") === 0 ? ir.id : gwId("msg_"),
      type: "message",
      role: "assistant",
      model,
      content,
      stop_reason: gwFinish(ir.finish, "anthropic"),
      stop_sequence: null,
      usage: { input_tokens: ir.usage.in, output_tokens: ir.usage.out }
    };
  }
  if (proto === "responses") {
    const output = [];
    if (text) output.push({ type: "message", id: gwId("msg_"), status: "completed", role: "assistant", content: [{ type: "output_text", text, annotations: [] }] });
    for (const t of tools) output.push({ type: "function_call", id: gwId("fc_"), call_id: t.id, name: t.name, arguments: JSON.stringify(t.input || {}), status: "completed" });
    return {
      id: gwId("resp_"),
      object: "response",
      created_at: nowSeconds(),
      status: "completed",
      model,
      output,
      output_text: text,
      usage: { input_tokens: ir.usage.in, output_tokens: ir.usage.out, total_tokens: ir.usage.in + ir.usage.out }
    };
  }
  const msg = { role: "assistant", content: text || (tools.length ? null : "") };
  if (tools.length) msg.tool_calls = tools.map((t, i) => ({ id: t.id || "call_" + i, type: "function", function: { name: t.name, arguments: JSON.stringify(t.input || {}) } }));
  return {
    id: ir.id && ir.id.indexOf("chatcmpl") === 0 ? ir.id : gwId("chatcmpl-"),
    object: "chat.completion",
    created: nowSeconds(),
    model,
    choices: [{ index: 0, message: msg, finish_reason: gwFinish(ir.finish, "chat") }],
    usage: { prompt_tokens: ir.usage.in, completion_tokens: ir.usage.out, total_tokens: ir.usage.in + ir.usage.out }
  };
}

// ---------- 流式：协议无关的中间事件 + 目标协议编码器 ----------
function gwEmitterChat(send, meta) {
  let started = false, done = false, reason = "stop";
  const order = new Map();
  function chunk(delta, finish, usage) {
    const o = { id: meta.id, object: "chat.completion.chunk", created: meta.created, model: meta.model, choices: [{ index: 0, delta, finish_reason: finish || null }] };
    if (usage) o.usage = usage;
    send("data: " + JSON.stringify(o) + "\n\n");
  }
  return {
    start() { if (started) return; started = true; chunk({ role: "assistant", content: "" }); },
    text(d) { if (d) chunk({ content: d }); },
    toolStart(i, id, name) {
      if (order.has(i)) return;
      const n = order.size;
      order.set(i, n);
      chunk({ tool_calls: [{ index: n, id: id || "call_" + n, type: "function", function: { name: name || "", arguments: "" } }] });
    },
    toolArgs(i, d) {
      if (!d) return;
      const n = order.has(i) ? order.get(i) : 0;
      chunk({ tool_calls: [{ index: n, function: { arguments: d } }] });
    },
    toolEnd() {},
    finish(r) { reason = r || reason; },
    end(usage) {
      if (done) return;
      done = true;
      chunk({}, gwFinish(reason, "chat"), usage ? { prompt_tokens: usage.in, completion_tokens: usage.out, total_tokens: usage.in + usage.out } : undefined);
      send("data: [DONE]\n\n");
    }
  };
}

function gwEmitterAnthropic(send, meta) {
  let started = false, done = false, reason = null, block = -1, textOpen = false;
  const order = new Map();
  function ev(type, obj) {
    send("event: " + type + "\ndata: " + JSON.stringify(Object.assign({ type }, obj)) + "\n\n");
  }
  function closeBlock() {
    if (block >= 0) ev("content_block_stop", { index: block });
    block = -1;
    textOpen = false;
  }
  return {
    start() {
      if (started) return;
      started = true;
      ev("message_start", { message: { id: meta.id, type: "message", role: "assistant", model: meta.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } } });
    },
    text(d) {
      if (!d) return;
      if (!textOpen) {
        closeBlock();
        block += 1;
        textOpen = true;
        ev("content_block_start", { index: block, content_block: { type: "text", text: "" } });
      }
      ev("content_block_delta", { index: block, delta: { type: "text_delta", text: d } });
    },
    toolStart(i, id, name) {
      if (order.has(i)) return;
      closeBlock();
      block += 1;
      order.set(i, block);
      ev("content_block_start", { index: block, content_block: { type: "tool_use", id: id || gwId("toolu_"), name: name || "", input: {} } });
    },
    toolArgs(i, d) {
      if (!d || !order.has(i)) return;
      ev("content_block_delta", { index: order.get(i), delta: { type: "input_json_delta", partial_json: d } });
    },
    toolEnd() {},
    finish(r) { reason = r || reason; },
    end(usage) {
      if (done) return;
      done = true;
      closeBlock();
      ev("message_delta", { delta: { stop_reason: gwFinish(reason || "stop", "anthropic"), stop_sequence: null }, usage: { output_tokens: usage ? usage.out || 0 : 0 } });
      ev("message_stop", {});
    }
  };
}

function gwEmitterResponses(send, meta) {
  let started = false, done = false, reason = "stop", seq = 0, text = "";
  let msgId = gwId("msg_"), msgAdded = false, partAdded = false, outIndex = 0;
  const tools = [];
  function ev(type, obj) {
    send("event: " + type + "\ndata: " + JSON.stringify(Object.assign({ type, sequence_number: seq++ }, obj)) + "\n\n");
  }
  function finishMessage() {
    if (!msgAdded) return;
    ev("response.output_text.done", { item_id: msgId, output_index: 0, content_index: 0, text });
    ev("response.content_part.done", { item_id: msgId, output_index: 0, content_index: 0, part: { type: "output_text", text, annotations: [] } });
    ev("response.output_item.done", { output_index: 0, item: { id: msgId, type: "message", status: "completed", role: "assistant", content: [{ type: "output_text", text, annotations: [] }] } });
  }
  return {
    start() {
      if (started) return;
      started = true;
      ev("response.created", { response: { id: meta.id, object: "response", created_at: meta.created, status: "in_progress", model: meta.model, output: [] } });
    },
    text(d) {
      if (!d) return;
      if (!msgAdded) {
        msgAdded = true;
        outIndex = 0;
        ev("response.output_item.added", { output_index: 0, item: { id: msgId, type: "message", status: "in_progress", role: "assistant", content: [] } });
      }
      if (!partAdded) {
        partAdded = true;
        ev("response.content_part.added", { item_id: msgId, output_index: 0, content_index: 0, part: { type: "output_text", text: "", annotations: [] } });
      }
      text += d;
      ev("response.output_text.delta", { item_id: msgId, output_index: 0, content_index: 0, delta: d });
    },
    toolStart(i, id, name) {
      const item = { id: gwId("fc_"), type: "function_call", call_id: id || gwId("call_"), name: name || "", arguments: "", status: "in_progress" };
      const idx = msgAdded ? ++outIndex : outIndex++;
      tools.push({ src: i, idx, item });
      ev("response.output_item.added", { output_index: idx, item });
    },
    toolArgs(i, d) {
      if (!d) return;
      const t = tools.find((x) => x.src === i);
      if (!t) return;
      t.item.arguments += d;
      ev("response.function_call_arguments.delta", { item_id: t.item.id, output_index: t.idx, delta: d });
    },
    toolEnd(i) {
      const t = tools.find((x) => x.src === i);
      if (t) ev("response.function_call_arguments.done", { item_id: t.item.id, output_index: t.idx, arguments: t.item.arguments });
    },
    finish(r) { reason = r || reason; },
    end(usage) {
      if (done) return;
      done = true;
      finishMessage();
      const output = [];
      if (msgAdded) output.push({ id: msgId, type: "message", status: "completed", role: "assistant", content: [{ type: "output_text", text, annotations: [] }] });
      for (const t of tools) {
        t.item.status = "completed";
        ev("response.output_item.done", { output_index: t.idx, item: t.item });
        output.push({ id: t.item.id, type: "function_call", call_id: t.item.call_id, name: t.item.name, arguments: t.item.arguments, status: "completed" });
      }
      ev("response.completed", {
        response: {
          id: meta.id,
          object: "response",
          created_at: meta.created,
          status: "completed",
          model: meta.model,
          output,
          output_text: text,
          usage: { input_tokens: usage ? usage.in || 0 : 0, output_tokens: usage ? usage.out || 0 : 0, total_tokens: usage ? (usage.in || 0) + (usage.out || 0) : 0 }
        }
      });
    }
  };
}

function gwEmitEvent(em, e, usage, setReason) {
  if (e.t === "text") em.text(e.d);
  else if (e.t === "tool_start") em.toolStart(e.index, e.id, e.name);
  else if (e.t === "tool_args") em.toolArgs(e.index, e.d);
  else if (e.t === "tool_end") em.toolEnd(e.index);
  else if (e.t === "finish") { setReason(e.reason); em.finish(e.reason); }
  else if (e.t === "usage") {
    if (e.in) usage.in = Math.max(usage.in, e.in);
    if (e.out) usage.out = Math.max(usage.out, e.out);
  }
}

// 解析上游 SSE，产出中间事件
function gwParseSse(proto, data, usage, emit, setReason, onDone) {
  if (!data) return;
  if (data === "[DONE]") { onDone(); return; }
  let j;
  try { j = JSON.parse(data); } catch (e) { return; }
  if (!j || typeof j !== "object") return;
  if (proto === "anthropic") {
    const type = j.type;
    if (type === "message_start") {
      const u = j.message?.usage || {};
      if (u.input_tokens) emit({ t: "usage", in: u.input_tokens, out: 0 });
    } else if (type === "content_block_start") {
      const b = j.content_block || {};
      if (b.type === "tool_use") emit({ t: "tool_start", index: j.index ?? 0, id: b.id, name: b.name });
      else if (b.type === "text" && b.text) emit({ t: "text", d: b.text });
    } else if (type === "content_block_delta") {
      const d = j.delta || {};
      if (d.type === "text_delta" && d.text) emit({ t: "text", d: d.text });
      else if (d.type === "input_json_delta" && d.partial_json) emit({ t: "tool_args", index: j.index ?? 0, d: d.partial_json });
    } else if (type === "content_block_stop") {
      emit({ t: "tool_end", index: j.index ?? 0 });
    } else if (type === "message_delta") {
      const d = j.delta || {};
      if (d.stop_reason) { setReason(d.stop_reason); emit({ t: "finish", reason: d.stop_reason }); }
      if (j.usage?.output_tokens != null) emit({ t: "usage", in: 0, out: j.usage.output_tokens });
    } else if (type === "message_stop") {
      onDone();
    } else if (type === "error") {
      emit({ t: "error", message: j.error?.message || "upstream error" });
    }
    return;
  }
  if (proto === "responses") {
    const type = j.type;
    if (type === "response.output_text.delta") emit({ t: "text", d: j.delta || "" });
    else if (type === "response.function_call_arguments.delta") emit({ t: "tool_args", index: j.output_index ?? 0, d: j.delta || "" });
    else if (type === "response.output_item.added") {
      const it = j.item || {};
      if (it.type === "function_call") emit({ t: "tool_start", index: j.output_index ?? 0, id: it.call_id || it.id, name: it.name });
    } else if (type === "response.completed") {
      const u = j.response?.usage || {};
      if (u.input_tokens || u.output_tokens) emit({ t: "usage", in: Number(u.input_tokens) || 0, out: Number(u.output_tokens) || 0 });
      if (j.response?.status === "incomplete") { setReason("length"); emit({ t: "finish", reason: "length" }); }
      onDone();
    } else if (type === "response.failed" || type === "error") {
      emit({ t: "error", message: j.response?.error?.message || j.error?.message || "upstream error" });
    }
    return;
  }
  if (j.usage) emit({ t: "usage", in: Number(j.usage.prompt_tokens) || 0, out: Number(j.usage.completion_tokens) || 0 });
  const ch = (j.choices || [])[0];
  if (!ch) return;
  const d = ch.delta || {};
  const t = gwTxt(d.content);
  if (t) emit({ t: "text", d: t });
  for (const tc of d.tool_calls || []) {
    const i = tc.index ?? 0;
    if (tc.id || tc.function?.name) emit({ t: "tool_start", index: i, id: tc.id, name: tc.function?.name });
    if (tc.function?.arguments) emit({ t: "tool_args", index: i, d: tc.function.arguments });
  }
  if (ch.finish_reason) { setReason(ch.finish_reason); emit({ t: "finish", reason: ch.finish_reason }); }
}

function gwConvertStream(fromProto, toProto, meta, onUsage) {
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  let buf = "";
  let em = null;
  const usage = { in: 0, out: 0 };
  let reason = "stop";
  let ended = false;
  function onDone() { ended = true; }
  function frame(text) {
    if (!text) return;
    let data = "";
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (t.indexOf("data:") === 0) data += (data ? "\n" : "") + t.slice(5).trim();
    }
    if (!data) return;
    try {
      gwParseSse(fromProto, data, usage, (e) => gwEmitEvent(em, e, usage, (r) => { reason = r; }), (r) => { reason = r; }, onDone);
    } catch (e) {}
  }
  return new TransformStream({
    start(controller) {
      em = (toProto === "anthropic" ? gwEmitterAnthropic : toProto === "responses" ? gwEmitterResponses : gwEmitterChat)((s) => controller.enqueue(enc.encode(s)), meta);
      em.start();
    },
    transform(chunk, controller) {
      buf += dec.decode(chunk, { stream: true });
      let m;
      while ((m = /\r?\n\r?\n/.exec(buf))) {
        const f = buf.slice(0, m.index);
        buf = buf.slice(m.index + m[0].length);
        frame(f);
      }
    },
    flush() {
      if (buf.trim()) frame(buf);
      if (!ended) onDone();
      try { em.end(usage); } catch (e) {}
      try { onUsage && onUsage(usage, reason); } catch (e) {}
    }
  });
}

// ---------- 网关主体 ----------
function gwCandidates(cfg, allUsable, bodyModel, target, modelsInfo) {
  const owned = (bodyModel && modelsInfo && modelsInfo.index && modelsInfo.index[bodyModel]) || [];
  let pool = allUsable;
  if (bodyModel) {
    // 指定了模型就只打「确实拥有它」的线路：/v1/models 的归属表 + 后台手填清单。
    // 之前 index 为空（新加线路、缓存未刷新）时会按协议随便排，把 glm-4.7-flash
    // 发到魔搭，上游回一句 Invalid model id，反过来又把这个模型记成"已下线"。
    const owners = allUsable.filter(
      (c) => owned.indexOf(c.id) >= 0 || manualModelIds(c.models).indexOf(bodyModel) >= 0
    );
    if (owners.length) pool = owners;
  }
  let list = pool.slice();
  if (cfg.autoMode === true) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = list[i]; list[i] = list[j]; list[j] = t;
    }
  }
  const rank = (c) => (owned.indexOf(c.id) >= 0 ? 0 : 10) + (gwFamily(c.protocol) === target ? 0 : 1);
  list.sort((a, b) => rank(a) - rank(b));
  return list;
}

function gwFirstModelFor(modelsInfo, configId) {
  for (const r of modelsInfo?.routes || []) {
    if (r.id === configId && r.models.length) return r.models[0];
  }
  return "";
}

async function gwHandle(env, request, target) {
  const user = await requireUser(env, request, relayToken(request));
  if (user instanceof Response) return user;
  const cfg = await readAiConfig(env);
  if (!cfg) return fail("ai_disabled", "\u5E73\u53F0 AI \u6682\u672A\u5F00\u653E\u3002", 503);
  const allUsable = cfg.configs.filter((c) => c.enabled && c.apiKey && c.baseUrl);
  if (!allUsable.length) return fail("ai_unconfigured", "\u6CA1\u6709\u53EF\u7528\u7684 AI \u914D\u7F6E\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458\u3002", 503);
  const body = await readJson(request);
  if (!body) return fail("invalid_request", "invalid body.", 422);
  const ir = target === "anthropic" ? gwIrFromAnthropic(body) : target === "responses" ? gwIrFromResponses(body) : gwIrFromChat(body);
  // 空对话没有转发价值：上游只会回一句看不懂的 400，还可能被计入额度。
  if (!ir.messages.length) return fail("invalid_request", "\u8BF7\u6C42\u7F3A\u5C11\u5BF9\u8BDD\u5185\u5BB9\uFF08messages \u6216 input\uFF09\u3002", 422);
  const isStream = body.stream === true;
  let modelsInfo = null;
  try { modelsInfo = await gatewayModels(env, false); } catch (e) {}
  let model = ir.model;
  if (!model && modelsInfo && modelsInfo.models.length) model = modelsInfo.models[0];
  const candidates = gwCandidates(cfg, allUsable, model, target, modelsInfo);
  const globalBilling = billingConfig(cfg);
  const priced = await resolveModelBilling(env, globalBilling, model).catch(() => ({ billing: globalBilling, scopeKeys: [], rule: null }));
  const billing = priced.billing;
  const scopeKeys = priced.scopeKeys || [];
  // 与 /api/ai/relay 一致：免费白名单里的模型不扣积分、不占每日额度、零余额可调。
  const freeHit = isFreeModel(model, globalBilling.freeModels) || freeTempHit(model, globalBilling.freeTemp, Date.now());
  const upfront = freeHit ? 0 : preCharge(billing);
  const bal = await getCredits(env, user.id);
  const dailyFree = freeHit ? 0 : Math.max(0, Math.round(Number(billing.dailyFree) || 0));
  if (!freeHit && upfront > 0 && bal < upfront) return fail("no_credits", "\u989D\u5EA6\u4E0D\u8DB3\uFF0C\u8BF7\u5148\u8054\u7CFB\u7BA1\u7406\u5458\u5145\u503C\u3002", 402);
  if (!freeHit && upfront === 0 && bal <= 0) {
    // 余额见底时，当天免费额度还有剩余就放行，否则拒绝（不再允许扣成负数）。
    const leftFree = await dailyFreeLeft(env, user.id, dailyFree);
    if (leftFree <= 0) return fail("no_credits", "\u989D\u5EA6\u5DF2\u7528\u5B8C\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458\u5145\u503C\u3002", 402);
  }
  // 预扣按「模型额度 -> 分组额度 -> 全局」的顺序走，回执用于原路退款。
  let receipt = null;
  if (upfront > 0) receipt = await chargeCredits(env, user.id, upfront, scopeKeys);
  const record = async (info) => {
    const tok = info?.tokens || {};
    const tokTotal = typeof tok === "number" ? tok : Number(tok.total) || 0;
    const tokIn = typeof tok === "number" ? 0 : Number(tok.in) || 0;
    const tokOut = typeof tok === "number" ? 0 : Number(tok.out) || 0;
    const cost = freeHit ? 0 : (Number.isFinite(info?.cost) ? info.cost : calcCost(billing, { tokens: tokTotal, durationMs: info?.durationMs || 0 }));
    let safeCost = Number.isFinite(cost) ? cost : 0;
    // 限时免费 / 限时减免：命中活动就按折后价结算，余额里自然体现。
    try { const pr = await applyPromo(env, safeCost); safeCost = pr.cost; } catch {}
    let freeUsed = 0;
    if (safeCost > 0 && dailyFree > 0) {
      freeUsed = await consumeDailyFree(env, user.id, safeCost, dailyFree);
      safeCost = Math.max(0, safeCost - freeUsed);
    }
    const diff = upfront - safeCost;
    if (diff > 0) await refundCredits(env, user.id, receipt, diff);
    else if (diff < 0) await chargeCredits(env, user.id, -diff, scopeKeys);
    await env.DB.prepare(
      "INSERT INTO harness_pro_ai_usage (user_id,tokens,protocol,model,created_at,cost,tokens_in,tokens_out,duration_ms,mode) VALUES (?,?,?,?,?,?,?,?,?,?)"
    ).bind(user.id, tokTotal, target, info?.model || model, nowSeconds(), safeCost, tokIn, tokOut, info?.durationMs || 0, freeHit ? "free" : (freeUsed > 0 ? (safeCost > 0 ? billing.mode + "+daily" : "daily_free") : billing.mode)).run();
  };
  // 并发限制：与 /api/ai/relay 共用同一把闸（同一个模型的总并发一起算）。
  const gateCfg = freeGateCfg(cfg);
  const gateModel = model || "default";
  const modelMax = modelConcurrencyOf(gateModel, gateCfg.modelConcurrency);
  let gateRelease = () => {};
  if (modelMax > 0) {
    const g = await acquireGate(env, "m:" + String(gateModel).toLowerCase(), modelMax, gateCfg.waitMs, request.signal, Math.max(1, modelMax * 3));
    if (!g.ok) {
      if (g.aborted) return new Response(null, { status: 499 });
      return json(freeBusyBody(g.waited, g.ahead, g.full), 503, {
        "retry-after": "20",
        "x-dsh-queue-wait": String(Math.round(g.waited / 1000))
      });
    }
    gateRelease = g.release;
  }
  let lastErr = null;
  for (const c of candidates) {
    const fromProto = c.protocol || "openai-completions";
    const upFamily = gwFamily(fromProto);
    const same = upFamily === target;
    const useModel = model || c.defaultModel || gwFirstModelFor(modelsInfo, c.id) || "default";
    let payload;
    if (same) {
      payload = Object.assign({}, body, { model: useModel });
      if (target === "anthropic" && !payload.max_tokens) payload.max_tokens = 4096;
    } else {
      // 关键：请求体要按「上游线路」的协议构造，而不是客户端的协议。
      payload = upFamily === "anthropic" ? gwBuildAnthropic(ir, useModel, isStream) : upFamily === "responses" ? gwBuildResponses(ir, useModel, isStream) : gwBuildChat(ir, useModel, isStream);
    }
    // 部分上游要求 system 里带客户端标识（见 gwApplySysPrefix），在这里统一补。
    gwApplySysPrefix(c, payload, upFamily);
    // 线路里的附加参数只在客户端未指定时作为默认值补上，避免覆盖用户/程序自己的设置
    const extraParams = c.params && typeof c.params === "object" ? c.params : {};
    for (const k of Object.keys(extraParams)) {
      if (payload[k] === undefined && extraParams[k] !== null && extraParams[k] !== "") payload[k] = extraParams[k];
    }
    // 推理模型（R1 / GLM-4.7 / o1 系）统一把输出预算抬到 4096，避免正文被思考吃光。
    applyReasoningBudget(payload, useModel, upFamily);
    if (isStream && upFamily === "chat" && !same) {
      payload.stream_options = Object.assign({}, payload.stream_options, { include_usage: true });
    }
    if (isStream && same && fromProto === "openai-completions" && billing.mode === "per_token") {
      payload.stream_options = Object.assign({}, payload.stream_options, { include_usage: true });
    }
    const startedAt = Date.now();
    let resp;
    try {
      resp = await fetch(aiEndpoint(c), {
        method: "POST",
        headers: aiHeaders(c),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(180000)
      });
    } catch (e) {
      lastErr = (e && e.message) || String(e);
      continue;
    }
    if (!resp.ok) {
      let detail = "";
      try { detail = (await resp.text()).slice(0, 300); } catch (e) {}
      // 同一个 key 打同一个模型，第一次 429/Invalid model id、第二次就正常 ——
      // 免费模型共享池和边缘节点未同步都会这样。先重试一次再判死。
      const retryOnce = async (timeoutMs) => {
        try {
          const r2 = await fetch(aiEndpoint(c), {
            method: "POST",
            headers: aiHeaders(c),
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs || 180000)
          });
          if (r2.ok) {
            resp = r2;
            detail = "";
            return true;
          }
          try { detail = (await r2.text()).slice(0, 300); } catch (e) {}
        } catch (e) {}
        return false;
      };
      let recovered = false;
      if (resp.status === 429 || resp.status >= 500) {
        // 免费模型：留在请求里排队重试，而不是把 429 直接甩给客户端。
        // 付费线路仍只补一次，避免重复请求造成重复计费。
        const delays = freeHit ? freeRetryDelays() : [600];
        const deadline = Date.now() + (freeHit ? gateCfg.retryMs : 0);
        for (const base of delays) {
          if (recovered) break;
          if (freeHit && Date.now() >= deadline) break;
          const jitter = 0.8 + Math.random() * 0.4;
          const wait = freeHit
            ? Math.max(0, Math.min(Math.round(base * jitter), deadline - Date.now()))
            : base;
          await new Promise((r) => setTimeout(r, wait));
          recovered = await retryOnce(freeHit ? 60000 : 180000);
        }
      }
      if (!recovered && looksLikeNoModel(detail)) {
        recovered = await retryOnce();
        if (!recovered && looksLikeNoModel(detail)) {
          markModelDead(env, c.id, useModel).catch(() => {});
        }
      }
      if (!recovered) {
        lastErr = "upstream " + resp.status + (detail ? " " + detail : "");
        // 排障用：带 x-dsh-debug: 1 时回显实际发出的地址与请求体。
        if (request.headers.get("x-dsh-debug") === "1") {
          lastErr += " | url=" + aiEndpoint(c) + " | sent=" + JSON.stringify(payload).slice(0, 300);
        }
        continue;
      }
    }
    const ctype = resp.headers.get("content-type") || "";
    if (isStream && resp.body) {
      const meta = { id: gwId(target === "anthropic" ? "msg_" : target === "responses" ? "resp_" : "chatcmpl-"), created: nowSeconds(), model: useModel };
      const stream = same
        ? resp.body.pipeThrough(
            billingStream(env, user.id, billing, startedAt, useModel, fromProto, async (info) => {
              try {
                await record({ tokens: { in: info.tokens.in, out: info.tokens.out, total: info.tokens.total }, durationMs: info.durationMs, cost: info.cost, model: useModel });
              } finally { await gateRelease(); }
            })
          )
        : resp.body.pipeThrough(
            gwConvertStream(upFamily, target, meta, (usage, reason) => {
              const tokens = { in: usage.in, out: usage.out, total: usage.in + usage.out };
              const durationMs = Date.now() - startedAt;
              const cost = calcCost(billing, { tokens: tokens.total, durationMs });
              record({ tokens, durationMs, cost, model: useModel }).catch(() => {}).then(() => gateRelease());
            })
          );
      return new Response(stream, {
        status: 200,
        headers: {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          "x-accel-buffering": "no",
          "access-control-allow-origin": "*"
        }
      });
    }
    let text = "";
    try { text = await resp.text(); } catch (e) { text = ""; }
    let outText = text;
    let usage = { in: 0, out: 0, total: 0 };
    let finish = "stop";
    if (!same) {
      let j = null;
      try { j = JSON.parse(text); } catch (e) {}
      if (!j) { lastErr = "upstream returned non-JSON"; continue; }
      const upstreamIr = gwIrFromJson(upFamily, j);
      usage = { in: upstreamIr.usage.in, out: upstreamIr.usage.out, total: upstreamIr.usage.in + upstreamIr.usage.out };
      finish = upstreamIr.finish;
      outText = JSON.stringify(gwToJson(target, upstreamIr, useModel));
    } else {
      // 同协议直通：正文为空、只有推理时兜底成正文（否则客户端收到空回复）。
      outText = patchReasoningText(outText, fromProto);
      const t = extractTokens(text, fromProto);
      usage = { in: t.in, out: t.out, total: t.total };
    }
    try {
      await record({ tokens: usage, durationMs: Date.now() - startedAt, model: useModel, finish });
    } catch (e) {
      console.error("[billing] gw record failed", e && (e.stack || e.message) || e);
    }
    await gateRelease();
    return new Response(outText, {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*" }
    });
  }
  if (upfront > 0) await addCredits(env, user.id, upfront);
  await gateRelease();
  // 模型名在全部线路上都不存在时，回 404 比笼统的 502 更好排查。
  // 这类条目已经被 markModelDead 记下，下一次 /v1/models 就不会再出现。
  if (typeof lastErr === "string" && looksLikeNoModel(lastErr)) {
    return json({
      error: "model_not_found",
      message: "模型「" + model + "」当前不可用，已从列表中移除，请重新选择一个模型。",
      // 带上游原话，方便判断是"线路没这个模型"还是"账号没权限"。
      upstream: String(lastErr).slice(0, 240),
      removed: true
    }, 404);
  }
  // 免费模型：上游限速/抖动都不把技术错误抛给用户，统一提示稍后再试；
  // 其它硬错误（模型不存在、鉴权失败）仍按原样暴露，便于排查配置。
  const freeBusy = !lastErr || /upstream (429|5\d\d)|timeout|timed out|abort|fetch|network/i.test(String(lastErr));
  if (freeHit && freeBusy) {
    return json({ error: "free_busy", message: "\u514D\u8D39\u901A\u9053\u73B0\u5728\u4EBA\u6BD4\u8F83\u591A\uFF0C\u8BF7\u8FC7 20 \u79D2\u518D\u8BD5\u4E00\u6B21\u3002", hint: FREE_BUSY_HINT }, 503, { "retry-after": "20" });
  }
  if (/upstream 429/.test(String(lastErr || ""))) {
    return fail("rate_limited", "\u4E0A\u6E38\u5F53\u524D\u9650\u6D41\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002", 429);
  }
  return fail("upstream_error", "AI \u670D\u52A1\u6682\u65F6\u4E0D\u53EF\u7528\uFF1A" + (lastErr || "unknown"), 502);
}

/// 语音 / 图像这类「文件端点」的纯透传。
///
/// 设计前提：中转站不存任何文件 —— 请求体只在这一跳的内存里存在，
/// 不写 D1 / KV / R2，也不进日志和错误信息；响应体直接流回客户端。
function gwUpstreamBase(c, sub) {
  const base = (c.baseUrl || "").replace(/\/+$/, "");
  // baseUrl 已经带版本段（/v1、/v4/...）就不再补，避免拼成 /v1/v1。
  if (/\/v\d+$/i.test(base)) return base + sub;
  return base + "/v1" + sub;
}
function gwPickRoute(usable, model, modelsInfo) {
  if (!model) return usable[0];
  const ids = (modelsInfo && modelsInfo.index && modelsInfo.index[model]) || [];
  for (const id of ids) {
    const c = usable.find((x) => x.id === id);
    if (c) return c;
  }
  // 手填清单里的模型（可能不在 /v1/models 里，比如 whisper、图像模型）。
  const manual = usable.find((c) => manualModelIds(c.models).indexOf(model) >= 0);
  if (manual) return manual;
  // CF 的模型 ID 自带 @cf/ 前缀，语音/图像模型没进聊天清单也能认出来。
  if (/^@cf\//.test(model)) {
    const cf = usable.find((c) => (c.protocol || "") === "cloudflare-ai");
    if (cf) return cf;
  }
  return usable[0];
}
async function gwFileRelay(env, request, sub) {
  const user = await requireUser(env, request, relayToken(request));
  if (user instanceof Response) return user;
  const cfg = await readAiConfig(env);
  if (!cfg) return fail("ai_disabled", "\u5E73\u53F0 AI \u6682\u672A\u5F00\u653E\u3002", 503);
  const usable = (cfg.configs || []).filter((c) => c.enabled && c.apiKey && c.baseUrl);
  if (!usable.length) return fail("ai_unconfigured", "\u6CA1\u6709\u53EF\u7528\u7684 AI \u914D\u7F6E\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458\u3002", 503);

  const LIMIT = 30 * 1024 * 1024;
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > LIMIT) return fail("payload_too_large", "\u6587\u4EF6\u592A\u5927\uFF08\u4E0A\u9650 30MB\uFF09\u3002", 413);

  const ctype = request.headers.get("content-type") || "";
  let model = "";
  let raw;
  let jsonBody = null;
  let fileBuf = null;
  const fields = {};
  if (/multipart\/form-data/i.test(ctype)) {
    // multipart 必须原样转发：重新拼 boundary 会让上游解析失败。
    // 只额外读一份出来取 model / file，原件照发；两份都只在内存里。
    const buf = await request.arrayBuffer();
    if (buf.byteLength > LIMIT) return fail("payload_too_large", "\u6587\u4EF6\u592A\u5927\uFF08\u4E0A\u9650 30MB\uFF09\u3002", 413);
    raw = buf;
    // 自己按字节切 multipart：Workers 的 Response.formData() 对某些客户端拼的
    // boundary 会直接抛错，而这里只需要 model 和 file 两个字段。
    const bm = ctype.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    const boundary = bm ? (bm[1] || bm[2] || "").trim() : "";
    if (boundary) {
      const pick = (name) => {
        const part = mpPart(buf, name, boundary);
        return part ? new TextDecoder().decode(part).trim() : "";
      };
      model = pick("model");
      fields.language = pick("language");
      fields.prompt = pick("prompt");
      fields.filename = pick("filename");
      const f = mpPart(buf, "file", boundary);
      if (f && f.length) fileBuf = f;
    }
  } else {
    const text = await request.text();
    if (text.length > LIMIT) return fail("payload_too_large", "\u8BF7\u6C42\u592A\u5927\uFF08\u4E0A\u9650 30MB\uFF09\u3002", 413);
    raw = text;
    try {
      jsonBody = JSON.parse(text);
      if (jsonBody && typeof jsonBody.model === "string") model = jsonBody.model;
    } catch (e) {}
  }

  let modelsInfo = null;
  try { modelsInfo = await gatewayModels(env, false); } catch (e) {}
  const c = gwPickRoute(usable, model, modelsInfo);

  // Cloudflare 的 OpenAI 兼容层只有 /chat/completions，图像/语音必须走原生
  // /ai/run/<model>。这里做一层形状转换，把结果包成 OpenAI 的响应格式，
  // 客户端不用关心上游是哪种协议。全程内存中转，不落任何存储。
  if ((c.protocol || "") === "cloudflare-ai") {
    const runUrl = cfRunUrl(c.baseUrl, model);
    if (runUrl) {
      const out = await cfFileRun(runUrl, sub, c.apiKey, { json: jsonBody, fileBuf, fields });
      if (out) return out;
    }
  }

  const url = gwUpstreamBase(c, sub);
  const headers = { authorization: "Bearer " + (c.apiKey || "") };
  if (ctype) headers["content-type"] = ctype;
  const accept = request.headers.get("accept");
  if (accept) headers["accept"] = accept;

  const startedAt = Date.now();
  let resp;
  try {
    resp = await fetch(url, { method: "POST", headers, body: raw, signal: AbortSignal.timeout(300000) });
  } catch (e) {
    return fail("upstream_error", "\u4E0A\u6E38\u8FDE\u63A5\u5931\u8D25\uFF1A" + ((e && e.message) || e), 502);
  }
  const out = new Headers();
  for (const k of ["content-type", "content-length", "content-disposition"]) {
    const v = resp.headers.get(k);
    if (v) out.set(k, v);
  }
  out.set("access-control-allow-origin", "*");
  out.set("cache-control", "no-store");
  // 只记「谁在什么时候用了哪个模型」这种元数据，不存请求/响应内容。
  try {
    const kind = /audio\//.test(sub) ? "audio" : "images";
    await env.DB.prepare(
      "INSERT INTO harness_pro_ai_usage (user_id,tokens,protocol,model,created_at,cost,tokens_in,tokens_out,duration_ms,mode) VALUES (?,?,?,?,?,?,?,?,?,?)"
    ).bind(user.id, 0, kind, model || c.defaultModel || "", nowSeconds(), 0, 0, 0, Date.now() - startedAt, "file").run();
  } catch (e) {}
  return new Response(resp.body, { status: resp.status, headers: out });
}

function u8Index(hay, needle, from) {
  outer: for (let i = from || 0; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}
/// 取 multipart 里某个 part 的原始字节（不含头部与结尾 CRLF）。
function mpPart(buf, name, boundary) {
  try {
    const u8 = new Uint8Array(buf);
    const enc = new TextEncoder();
    const at = u8Index(u8, enc.encode('name="' + name + '"'), 0);
    if (at < 0) return null;
    const hdrEnd = u8Index(u8, enc.encode("\r\n\r\n"), at);
    if (hdrEnd < 0) return null;
    const start = hdrEnd + 4;
    let end = u8Index(u8, enc.encode("\r\n--" + boundary), start);
    if (end < 0) end = u8.length;
    return u8.subarray(start, end);
  } catch (e) {
    return null;
  }
}

/// CF 原生推理地址：把 .../ai/v1 换成 .../ai/run/<model>。
function cfRunUrl(baseUrl, model) {
  if (!model) return "";
  const m = String(baseUrl || "").match(/^(https?:\/\/[^/]+\/client\/v4\/accounts\/[0-9a-f]{32}\/ai)\/v\d+\/?$/i);
  if (!m) return "";
  return m[1] + "/run/" + model.replace(/^\/+/, "");
}
/// 三种文件端点的 CF 分支。返回 Response 表示已处理，null 表示交给通用透传。
async function cfFileRun(runUrl, sub, key, ctx) {
  const H = { authorization: "Bearer " + key, "content-type": "application/json" };
  const post = (body, timeout) =>
    fetch(runUrl, { method: "POST", headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout || 180000) });

  // 文生图：CF 回 {result:{image:"<base64>"}}，包成 OpenAI 的 b64_json。
  if (/images\/generations/.test(sub)) {
    const j = ctx.json || {};
    if (!j.prompt) return fail("invalid_request", "\u7F3A\u5C11 prompt\u3002", 422);
    // 不同图像模型的入参 schema 差很多（flux 只认 prompt/seed），
    // 多传字段会被拒，所以只带最通用的 prompt。
    const body = { prompt: String(j.prompt) };
    const r = await post(body);
    const text = await r.text();
    if (!r.ok) return fail("upstream_error", "\u751F\u56FE\u5931\u8D25\uFF1A" + text.slice(0, 200), 502);
    let d = null;
    try { d = JSON.parse(text); } catch (e) {}
    const img = d && d.result ? (d.result.image || (Array.isArray(d.result) ? d.result[0] : "")) : "";
    if (!img) return fail("upstream_error", "\u751F\u56FE\u5931\u8D25\uFF1A" + text.slice(0, 200), 502);
    return json({ created: nowSeconds(), data: [{ b64_json: img }] }, 200, { "access-control-allow-origin": "*" });
  }

  // 语音合成：CF 直接回音频二进制，把 input 映射成 text。
  if (/audio\/speech/.test(sub)) {
    const j = ctx.json || {};
    if (!j.input) return fail("invalid_request", "\u7F3A\u5C11 input\u3002", 422);
    const body = { text: String(j.input) };
    if (j.voice) body.speaker = String(j.voice);
    const r = await post(body);
    if (!r.ok) return fail("upstream_error", "\u8BED\u97F3\u5408\u6210\u5931\u8D25\uFF1A" + (await r.text()).slice(0, 200), 502);
    const h = new Headers();
    h.set("content-type", r.headers.get("content-type") || "audio/mpeg");
    h.set("cache-control", "no-store");
    h.set("access-control-allow-origin", "*");
    return new Response(r.body, { status: 200, headers: h });
  }

  // 语音转写：CF 只收字节数组（不是 base64），回 {result:{text}}。
  if (/audio\/transcriptions/.test(sub)) {
    if (!ctx.fileBuf) return fail("invalid_request", "\u7F3A\u5C11 file \u5B57\u6BB5\u3002", 422);
    if (ctx.fileBuf.byteLength > 10 * 1024 * 1024) return fail("payload_too_large", "\u97F3\u9891\u592A\u5927\uFF08\u4E0A\u9650 10MB\uFF09\u3002", 413);
    const body = { audio: Array.from(new Uint8Array(ctx.fileBuf)) };
    if (ctx.fields.language) body.language = String(ctx.fields.language);
    const r = await post(body, 300000);
    const text = await r.text();
    if (!r.ok) return fail("upstream_error", "\u8F6C\u5199\u5931\u8D25\uFF1A" + text.slice(0, 200), 502);
    let d = null;
    try { d = JSON.parse(text); } catch (e) {}
    const out = (d && d.result && (d.result.text || d.result.transcript)) || "";
    return json({ text: String(out) }, 200, { "access-control-allow-origin": "*" });
  }
  return null;
}

async function gwModels(env, request) {
  const user = await requireUser(env, request, relayToken(request));
  if (user instanceof Response) return user;
  const url = new URL(request.url);
  const force = url.searchParams.get("refresh") === "1";
  const info = await gatewayModels(env, force);
  return json({
    object: "list",
    // 每条同时带 OpenAI 与 Anthropic 两套字段：OpenAI SDK 读 object/owned_by，
    // Anthropic SDK 的 models.list 读 type/display_name/created_at，一套数据两边都能解析。
    data: info.models.map((id) => {
      const lb = (info.labels && info.labels[id]) || {};
      const display = lb.name || id;
      return {
        id, object: "model", created: info.at, owned_by: lb.route_name || "platform",
        type: "model", display_name: display, created_at: new Date(info.at * 1000).toISOString(),
        route: lb.route || null, route_name: lb.route_name || null
      };
    }),
    has_more: false,
    first_id: info.models[0] || null,
    last_id: info.models[info.models.length - 1] || null,
    routes: info.routes.map((r) => ({ id: r.id, name: r.name || r.id, protocol: r.protocol, count: r.models.length, error: r.error || null }))
  }, 200, { "access-control-allow-origin": "*" });
}

async function gwModelOne(env, request, id) {
  const user = await requireUser(env, request, relayToken(request));
  if (user instanceof Response) return user;
  const info = await gatewayModels(env, false);
  if (info.models.indexOf(id) < 0) return fail("model_not_found", "model not found", 404);
  const lb = (info.labels && info.labels[id]) || {};
  return json({
    id, object: "model", created: info.at, owned_by: lb.route_name || "platform",
    type: "model", display_name: lb.name || id, created_at: new Date(info.at * 1000).toISOString(),
    route: lb.route || null, route_name: lb.route_name || null
  }, 200, { "access-control-allow-origin": "*" });
}

// ===================== 每日清理（Cron Trigger）=====================
// 只清「只增不改、留着也没人看」的日志/临时数据：
//   harness_pro_probe          失败请求探针（排查用，几天前的没人看）
//   harness_pro_usage          App 上报的审计事件
//   harness_pro_ai_usage       AI 调用明细（后台对账要看，比日志留得久）
//   harness_pro_sessions       登录会话（过期即废）
//   harness_pro_admin_sessions 后台会话（过期即废）
//   harness_pro_daily_free     每日免费额度计数（跨天就归零，历史行无用）
//   ai_model_dead 记录         上游标成「坏模型」的 JSON（14 天后自动清）
// 账号、配置快照、卡密、兑换记录、gists、存储配额一律不动。
// 保留天数可在 harness_pro_config 的 cleanup 键里覆盖：
//   {"logDays": 7, "aiUsageDays": 30}
var CLEANUP_CONFIG_KEY = "cleanup";
// 上一次清理的结果留在配置里，后台 GET /admin/api/cleanup 能翻到。
var CLEANUP_LAST_KEY = "cleanup_last";
var CLEANUP_DEFAULTS = { logDays: 7, aiUsageDays: 30 };
// 一条 DELETE 命中太多行容易把 D1 拖到超时，按主键分批删。
var CLEANUP_BATCH = 400;
var CLEANUP_MAX_ROUNDS = 50;

async function cleanupSettings(env) {
  var cfg = { logDays: CLEANUP_DEFAULTS.logDays, aiUsageDays: CLEANUP_DEFAULTS.aiUsageDays };
  try {
    const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = ?").bind(CLEANUP_CONFIG_KEY).first();
    const parsed = row && row.value ? JSON.parse(row.value) : null;
    for (const key in cfg) {
      const n = Number(parsed && parsed[key]);
      if (Number.isFinite(n) && n >= 1 && n <= 365) cfg[key] = Math.floor(n);
    }
  } catch {
  }
  return cfg;
}

async function purgeRows(env, pk, table, where, binds) {
  const sql = "DELETE FROM " + table + " WHERE " + pk + " IN (SELECT " + pk + " FROM " + table + " WHERE " + where + " LIMIT " + CLEANUP_BATCH + ")";
  let total = 0;
  for (let round = 0; round < CLEANUP_MAX_ROUNDS; round += 1) {
    const res = await env.DB.prepare(sql).bind(...binds).run();
    const n = Number(res && res.meta ? res.meta.changes : 0) || 0;
    total += n;
    if (n < CLEANUP_BATCH) break;
  }
  return total;
}

// 「坏模型」记录是个 JSON，平时只在写新坏模型时顺手清；这里按 TTL 的两倍兜底，
// 保证它不会因为长期没人踩坑而一直留着几百个早就恢复的条目。
async function pruneModelDead(env, now) {
  try {
    const dead = await readModelDead(env);
    let removed = 0;
    for (const key of Object.keys(dead)) {
      const t = dead[key];
      if (typeof t !== "number" || now - t > MODEL_DEAD_TTL_SEC * 2) {
        delete dead[key];
        removed += 1;
      }
    }
    if (removed > 0) {
      await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
        .bind(MODEL_DEAD_KEY, JSON.stringify(dead), now).run();
      _configCache.delete(MODEL_DEAD_KEY);
    }
    return removed;
  } catch {
    return 0;
  }
}

async function runCleanup(env, options) {
  const started = Date.now();
  const now = Math.floor(started / 1000);
  const cfg = await cleanupSettings(env);
  const opts = options && typeof options === "object" ? options : {};
  const logDays = Math.min(Math.max(Math.floor(Number(opts.logDays) || cfg.logDays), 1), 365);
  const aiUsageDays = Math.min(Math.max(Math.floor(Number(opts.aiUsageDays) || cfg.aiUsageDays), 1), 365);
  const logCutoff = now - logDays * 86400;
  const aiCutoff = now - aiUsageDays * 86400;
  // 东八区自然日：免费额度按这一天分桶，比它早的桶已经没用。
  const shanghai = new Date(started + 8 * 3600 * 1000);
  const dailyCutoff = new Date(shanghai.getTime() - logDays * 86400000).toISOString().slice(0, 10);

  const report = {
    ok: true, at: new Date(started).toISOString(), logDays, aiUsageDays, deleted: {}
  };
  const jobs = [
    ["probe", () => purgeRows(env, "id", "harness_pro_probe", "ts < ?", [logCutoff])],
    ["usage", () => purgeRows(env, "id", "harness_pro_usage", "created_at < ?", [logCutoff])],
    ["aiUsage", () => purgeRows(env, "id", "harness_pro_ai_usage", "created_at < ?", [aiCutoff])],
    ["dailyFree", () => purgeRows(env, "rowid", "harness_pro_daily_free", "day < ?", [dailyCutoff])],
    ["modelDead", () => pruneModelDead(env, now)],
    // 限时免费的模型到期后自动摘除，防止上游停免后用户集体失败。
    ["freeExpired", () => pruneExpiredFreeModels(env)],
    ["sessions", () => purgeRows(env, "token", "harness_pro_sessions", "expires_at <= ?", [now])],
    ["adminSessions", () => purgeRows(env, "token", "harness_pro_admin_sessions", "expires_at <= ?", [now])]
  ];
  for (const [name, job] of jobs) {
    // 一张表出错（比如某个环境还没建）不该拖累其他表。
    try {
      report.deleted[name] = await job();
    } catch (err) {
      report.deleted[name] = -1;
      report.ok = false;
      if (!report.errors) report.errors = [];
      report.errors.push(name + ": " + String(err && err.message ? err.message : err));
    }
  }
  report.ms = Date.now() - started;
  try {
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
      .bind(CLEANUP_LAST_KEY, JSON.stringify(report), now).run();
    _configCache.delete(CLEANUP_LAST_KEY);
  } catch {
    // 记不上不影响清理本身。
  }
  return report;
}

var index_default = {
  async fetch(request, env) {
    try {
      return await __fetchImpl(request, env);
    } catch (e) {
      // 兜底：任何未预料的异常都不要变成 Cloudflare 的 1101 白页，至少给调用方
      // 一段能读的 JSON。堆栈不外泄，只留一句原因。
      const msg = String((e && e.message) || e);
      if (/exceeded D1's free tier/i.test(msg)) {
        return new Response(JSON.stringify({ error: "quota_exhausted", message: "服务今日额度已用尽，UTC 零点后自动恢复。" }), { status: 503, headers: { "content-type": "application/json; charset=utf-8" } });
      }
      return new Response(JSON.stringify({ error: "server_error", message: msg.slice(0, 160) }), { status: 500, headers: { "content-type": "application/json; charset=utf-8" } });
    }
  },
  // 每天 20:00 UTC（北京时间次日 04:00）由 Cron Trigger 调用，见 wrangler*.jsonc
  // 的 triggers.crons。清哪些表、留几天，全在 runCleanup 里。
  async scheduled(event, env, ctx) {
    const task = runCleanup(env).then((report) => {
      console.log("cleanup.done " + JSON.stringify(report));
      return report;
    }).catch((err) => {
      console.error("cleanup.failed " + String(err && err.message ? err.message : err));
    });
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(task);
      return;
    }
    await task;
  }
};
var COMMUNITY_PAGE = /* @__PURE__ */ __name((title, desc) => `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b1220"><title>${title} \xB7 DeepSeek Harness Pro</title>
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
<a class="brand" href="/"><span class="dot">\u{1F433}</span> DeepSeek Harness Pro</a>
<h1>${title}</h1><p>${desc}</p>
<a class="btn" href="/download/apk">\u4E0B\u8F7D\u624B\u673A\u7248</a>
<a class="btn ghost" href="/">\u8FD4\u56DE\u9996\u9875</a>
<small>DeepSeek Harness Pro \xB7 \u8352\u5E9F\u4E91\u5DE5\u4F5C\u5BA4<br>\u6240\u6709\u670D\u52A1\u5747\u8FD0\u884C\u5728\u672C\u57DF\u540D\uFF0C\u672A\u63A5\u5165\u4EFB\u4F55\u7B2C\u4E09\u65B9\u3002</small>
</div></body></html>`, "COMMUNITY_PAGE");
function communityPageResponse(title, desc) {
  return new Response(COMMUNITY_PAGE(title, desc), {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600", "content-security-policy": HTML_CSP }
  });
}
__name(communityPageResponse, "communityPageResponse");
function communityEmpty(kind) {
  const map = {
    workshopCatalog: { schema: 1, generatedAt: (/* @__PURE__ */ new Date(0)).toISOString(), features: { uploads: false, companion: false }, entries: [], withdrawn: [] },
    companionsCatalog: { schema: 1, generatedAt: (/* @__PURE__ */ new Date(0)).toISOString(), features: { uploads: false, companion: false }, entries: [], withdrawn: [] },
    pluginIndex: { format: 1, title: "DeepSeek Harness Pro \u63D2\u4EF6\u5E02\u573A", plugins: [] },
    pluginSidecar: { schema: 1, generatedAt: (/* @__PURE__ */ new Date(0)).toISOString(), plugins: {} },
    dshfindIndex: { format: 1, title: "DeepSeek Harness Pro \u63D2\u4EF6\u5E02\u573A", plugins: [] },
    workshopCapabilities: { schema: 1, kinds: [], licenses: [], limits: { archiveBytes: 20971520, expandedBytes: 134217728 }, maxMocVersion: 99, features: { uploads: false, companion: false }, account: { clientId: null } },
    forumSite: { categories: [], notification_types: {}, can_tag_topics: false },
    forumList: { topic_list: { topics: [], can_create_topic: false, more_topics_url: null }, users: [] },
    forumEmpty: {},
    relayInfo: { ok: true, relay: false, message: "relay unavailable" }
  };
  return json(map[kind] ?? {}, 200, { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" });
}
__name(communityEmpty, "communityEmpty");
async function communityRoute(path, method) {
  if (path === "/market/submit")
    return communityPageResponse("\u63D2\u4EF6\u63D0\u4EA4\u6682\u672A\u5F00\u653E", "\u63D2\u4EF6\u5E02\u573A\u63D0\u4EA4\u5165\u53E3\u5F53\u524D\u672A\u5F00\u653E\u3002\u8BF7\u5173\u6CE8\u540E\u7EED\u66F4\u65B0\uFF0C\u6216\u524D\u5F80\u9996\u9875\u4E0B\u8F7D\u6700\u65B0\u7248\u5BA2\u6237\u7AEF\u3002");
  if (path === "/about")
    return communityPageResponse("\u5173\u4E8E\u6211\u4EEC", "DeepSeek Harness Pro \u7531\u8352\u5E9F\u4E91\u5DE5\u4F5C\u5BA4\u7EF4\u62A4\u3002\u6240\u6709\u8054\u7F51\u670D\u52A1\u5747\u8FD0\u884C\u5728\u81EA\u6709\u57DF\u540D\uFF0C\u660E\u6587\u5B58\u50A8\u3001\u540E\u53F0\u53EF\u6539\u3001\u7EDF\u8BA1\u4FDD\u7559 30 \u5929\u3002");
  if (path === "/app")
    return communityPageResponse("\u8FDC\u7A0B\u63A7\u5236\u53F0\u6682\u672A\u5F00\u653E", "\u8FDC\u7A0B\u63A7\u5236\u53F0\u529F\u80FD\u5F53\u524D\u672A\u5F00\u653E\u3002\u624B\u673A\u7248\u5185\u7F6E\u672C\u673A\u8FD0\u884C\u73AF\u5883\uFF0C\u53EF\u76F4\u63A5\u5728\u8BBE\u5907\u4E0A\u4F7F\u7528\u5B8C\u6574\u529F\u80FD\u3002");
  if (path === "/share" || path === "/share/")
    return communityPageResponse("\u5728\u7EBF\u5206\u4EAB\u6682\u672A\u5F00\u653E", "\u5728\u7EBF\u5206\u4EAB\u529F\u80FD\u5F53\u524D\u672A\u5F00\u653E\u3002\u4F60\u53EF\u4EE5\u7EE7\u7EED\u4F7F\u7528\u672C\u5730\u5206\u4EAB\u7801\u5206\u4EAB\u914D\u7F6E\u4E0E\u4F1A\u8BDD\u3002");
  if (/^\/c\//.test(path))
    return communityPageResponse("\u5206\u4EAB\u94FE\u63A5\u6682\u672A\u5F00\u653E", "\u8BE5\u5206\u4EAB\u94FE\u63A5\u5BF9\u5E94\u7684\u5728\u7EBF\u67E5\u770B\u529F\u80FD\u5F53\u524D\u672A\u5F00\u653E\u3002");
  if (path === "/market/index.json") return communityEmpty("pluginIndex");
  if (path === "/market/dshp.json") return communityEmpty("pluginSidecar");
  if (path === "/market/dsh-index.json") return communityEmpty("dshfindIndex");
  if (path === "/market/workshop.json") return communityEmpty("workshopCatalog");
  if (path === "/market/companions.json") return communityEmpty("companionsCatalog");
  if (path === "/api/workshop/v1/capabilities") return communityEmpty("workshopCapabilities");
  if (path.startsWith("/api/workshop/v1/")) return json({ error: "unavailable" }, 503);
  if (path.startsWith("/market/workshop/")) {
    if (method === "GET" || method === "HEAD")
      return new Response(null, { status: 404, headers: { "content-type": "application/octet-stream" } });
    return json({ error: "unavailable" }, 503);
  }
  // /relay 精确路径交给前面的 AI 中转分支处理（旧客户端 relayServer 指向这里）；
  // 只在它后面的子路径继续返回"不可用"，避免误伤真实的 /relay 探测。
  if (path.startsWith("/relay/") && path !== "/relay/") return communityEmpty("relayInfo");
  if (path === "/forum" || path === "/forum/") return communityPageResponse("\u8BBA\u575B\u6682\u672A\u5F00\u653E", "\u793E\u533A\u8BBA\u575B\u5F53\u524D\u672A\u5F00\u653E\uFF0C\u656C\u8BF7\u671F\u5F85\u3002");
  if (path.startsWith("/forum/")) {
    const sub = path.slice("/forum/".length);
    if (sub === "site.json") return communityEmpty("forumSite");
    if (sub === "latest.json" || sub === "top.json" || /^c\//.test(sub)) return communityEmpty("forumList");
    if (/^t\//.test(sub) || sub === "search.json" || sub === "notifications.json") return communityEmpty("forumEmpty");
    if (method === "GET" || method === "HEAD") return communityEmpty("forumSite");
    return json({ error: "unavailable" }, 503);
  }
  if (path === "/api/v1/c" && method === "POST") return json({ error: "unavailable" }, 503);
  if (/^\/api\/v1\/c\//.test(path)) {
    if (method === "DELETE") return new Response(null, { status: 204 });
    return json({ error: "not_found" }, 404);
  }
  if (path === "/download" || path === "/download/") return communityPageResponse("\u4E0B\u8F7D\u624B\u673A\u7248", "\u8BF7\u4E0B\u8F7D\u6700\u65B0\u7248 DeepSeek Harness Pro \u5B89\u88C5\u5305\u3002");
  if (path === "/beta" || path.startsWith("/beta/")) return communityPageResponse("\u516C\u6D4B\u8BF4\u660E", "\u5F53\u524D\u4E3A\u516C\u5F00\u7248\u672C\uFF0C\u8BF7\u76F4\u63A5\u4E0B\u8F7D\u4F7F\u7528\u3002");
  return null;
}
__name(communityRoute, "communityRoute");
async function __fetchImpl(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method;
    // 诊断用：保留请求体（密码打码），用于判断 App 到底发了什么字段。
    let probeBody = "";
    if ((method === "POST" || method === "PUT") && path.indexOf("/api/") === 0) {
      try {
        probeBody = (await request.clone().text()).slice(0, 600)
          .replace(/("password"\s*:\s*")[^"]*(")/g, "$1***$2");
      } catch {
        probeBody = "";
      }
    }
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(env) });
    }
    let response;
    // 通用 AI 中转站：三种兼容协议 + 实时模型列表
    const gwTarget = path === "/v1/messages" ? "anthropic" : path === "/v1/responses" ? "responses" : path === "/v1/chat/completions" ? "chat" : null;
    if (path === "/v1/models" && method === "GET") {
      response = await gwModels(env, request);
    } else if (path.indexOf("/v1/models/") === 0 && method === "GET") {
      response = await gwModelOne(env, request, decodeURIComponent(path.slice("/v1/models/".length)));
    } else if (gwTarget && method === "POST") {
      response = await gwHandle(env, request, gwTarget);
    } else if ((path.indexOf("/v1/audio/") === 0 || path.indexOf("/v1/images/") === 0) && method === "POST") {
      // 语音转写/合成、图像生成/编辑：不解析内容，原样转发到上游线路。
      response = await gwFileRelay(env, request, path.replace(/^\/v1/, ""));
    } else if (path === "/api/v1/auth/oauth/providers" && method === "GET") {
      // 平台账号页打开时会先问「有哪些第三方登录方式」。我们没有配置任何
      // OAuth 应用，返回空列表即让页面退回邮箱/密码登录，而不是 404 报错。
      response = json({ items: [] }, 200);
    } else if ((path === "/api/v1/auth/oauth/status" || path === "/api/v1/auth/oauth/github/status") && method === "GET") {
      response = json({ configured: false }, 200);
    } else if (path === "/api/v1/devices/register" && method === "POST") {
      response = await deviceRegister(env, request);
    } else if (path === "/api/v1/auth/refresh" && method === "POST") {
      response = await deviceRefresh(env, request);
    } else if (path === "/api/v1/devices" && method === "GET") {
      // 本平台不做远程主机托管，账号下没有可连的设备。
      response = json({ items: [] }, 200);
    } else {
    const community = await communityRoute(path, method);
    if (community !== null) {
      response = community;
    } else if (path === "/api/redeem" && method === "GET") {
      response = await redeemInfo(env, request);
    } else if (path === "/api/redeem" && method === "POST") {
      response = await redeemApply(env, request);
    } else if (path === "/api/ai/config" && method === "GET") {
      response = await aiConfigPublic(env, request);
    } else if (path.startsWith("/api/ai/relay") && method === "POST") {
      response = await aiRelay(env, request);
    } else if (path === "/api/ai/discover-models" && method === "POST") {
      response = await aiDiscover(env, request);
    } else if (path === "/api/chatlog" || path === "/api/chatlog/index") {
      const qt = (url.searchParams.get("token") || request.headers.get("x-api-key") || "").trim();
      const u = await requireUser(env, request, qt || null);
      response = u instanceof Response ? u : await apiChatlog(env, request, path, u);
    } else if (path.startsWith("/api/storage/")) {
      const u = await requireUser(env, request);
      response = u instanceof Response ? u : await apiStorage(env, request, path, u);
    } else if (path === "/admin" || path.startsWith("/admin/")) {
      response = await routeAdmin(env, request, path);
    } else if ((path === "/account" || path === "/me") && method === "GET") {
      // 普通用户的控制台：登录/注册、余额、密钥、用量。管理员后台是 /admin，
      // 之前 /ai 页面的「登录 / 注册」错误地指向 /admin，用户会看到管理员登录框。
      response = new Response(accountPageHtml(url.origin), {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-cache, max-age=0",
          "content-security-policy": HTML_CSP
        }
      });
    } else if ((path === "/ai" || path === "/relay" || path === "/relay/") && method === "GET") {
      // 同一个地址有两种消费方：浏览器要页面，App / SDK 要 JSON 探测结果。
      // /relay 是 1.2.13 之前写进 BUILTIN_APP_CONFIG.relayServer 的旧地址，
      // 之前落到 communityRoute 会被判成 relay:false（"中转站不可用"），
      // 导致旧客户端认为中转站不存在。这里与 /ai 走同一套逻辑，保持兼容。
      // 用 Accept 协商，比拆成两个路径更省事，也不会破坏 App 里已经写死的
      // relayServer 地址（BUILTIN_APP_CONFIG.relayServer 就是 /relay）。
      const origin = url.origin;
      const info = await relayInfo(env, origin, await gwLiveModelIds(env));
      const wantsHtml = String(request.headers.get("accept") || "").indexOf("text/html") >= 0;
      if (wantsHtml) {
        const nlist = await activeNotices(env).catch(() => []);
        response = new Response(relayPageHtml(info, nlist), {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-cache, max-age=0",
            "content-security-policy": HTML_CSP
          }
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
          freeModels: info.freeModels || [],
          freeNow: info.freeNow,
          promos: info.promos,
          pricing: info.pricing || null
        });
      }
    } else if (
      path === "/api/notices" || path === "/api/promo" || path === "/api/relay/info" ||
      path === "/api/account/summary" || path === "/api/account/logs" ||
      path === "/api/keys" || path.startsWith("/api/keys/")
    ) {
      const extra = await handlePublic(env, request, path, method, { json, fail, requireUser, readJson, liveModels: () => gwLiveModelIds(env) });
      response = extra || fail("not_found", "Not found.", 404);
    } else if (path === "/" && method === "GET") {
      const origin = url.origin;
      const nlist = await activeNotices(env).catch(() => []);
      let rinfo = { baseUrl: origin + "/v1", anthropicBaseUrl: origin, modelsUrl: origin + "/v1/models", models: [], promos: [] };
      try { rinfo = await relayInfo(env, origin, await gwLiveModelIds(env)); } catch {}
      response = new Response(injectLanding(LANDING_HTML, nlist, rinfo), {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-cache, max-age=0",
          "content-security-policy": HTML_CSP
        }
      });
    } else if (path === "/api" && method === "GET") {
      response = json({
        service: SERVICE,
        version: SERVICE_VERSION,
        storage: "plaintext",
        endpoints: [
          "/health",
          "/api/v1/auth/register",
          "/api/v1/auth/login",
          "/api/v1/me",
          "/api/v1/sync",
          "/admin",
          "/download/apk",
          "/app-config.json",
          "/app-meta.json",
          "/update.json",
          "/api/usage/v1",
          "/api/chatlog",
          "/api/chatlog/index"
        ]
      });
    } else if (path === "/health" && method === "GET") {
      response = json({ ok: true, service: SERVICE, version: SERVICE_VERSION, time: Date.now() });
    } else if (path === "/app-meta.json" && method === "GET") {
      response = await serveSoftwareConfig(env);
    } else if (path === "/app-config.json" && method === "GET") {
      response = await serveAppConfig(env);
    } else if (path === "/update.json" && method === "GET") {
      response = await serveUpdateManifest(env, request);
    } else if (path === "/api/usage/v1" && method === "POST") {
      response = await recordUsage(env, request);
    } else if (path === "/api/gists" && method === "POST") {
      response = await createGist(env, request);
    } else if (path.startsWith("/api/gists/") && method === "GET") {
      response = await getGist(env, path.slice("/api/gists/".length));
    } else if ((method === "GET" || method === "HEAD") && /^\/download\/v?\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?\/[A-Za-z0-9._-]+$/.test(path)) {
      const _vf = /^\/download\/([^/]+)\/([^/]+)$/.exec(path);
      response = await serveVersionFile(request, _vf[1], _vf[2]);
    } else if ((path === "/download/windows-engine" || path === "/download/engine" ||
                path === "/download/engine-win64") && (method === "GET" || method === "HEAD")) {
      response = await serveEngineZip(env, request);
    } else if ((path === "/download/gitee" || path === "/download/gitee-direct" || path === "/download/github" ||
                path === "/download/github-proxy" || path === "/download/dav" ||
                path === "/download/apk" || path === "/apk") && (method === "GET" || method === "HEAD")) {
      // /download/apk 是首页按钮与「跳转浏览器下载」的落点：默认走网盘签名直链
      // （CDN 直出、快且可续传）。GitHub 直链仍保留在 /download/github 与 ?source=github。
      var _src = "dav";
      if (path === "/download/gitee") _src = "gitee";
      else if (path === "/download/gitee-direct") _src = "gitee-direct";
      else if (path === "/download/github") _src = "github";
      else if (path === "/download/github-proxy") _src = "github-proxy";
      else if (path === "/download/dav") _src = "dav";
      else if (path === "/download/apk" || path === "/apk") {
        var _q = new URL(request.url).searchParams.get("source");
        if (_q === "gitee" || _q === "dav" || _q === "github") _src = _q;
      }
      response = await serveApkSource(env, request, _src);
    } else if (path === "/api/v1/auth/register" && method === "POST") {
      response = await register(env, request);
    } else if (path === "/api/v1/auth/login" && method === "POST") {
      response = await login(env, request);
    } else if (path === "/api/v1/me" && method === "GET") {
      response = await me(env, request);
    } else if (path === "/api/v1/auth/me" && method === "GET") {
      // 平台账号协议里账号资料就挂在 /api/v1/auth/me 下。
      response = await me(env, request);
    } else if (path === "/api/v1/sync" && method === "GET") {
      response = await pullSnapshot(env, request);
    } else if (path === "/api/v1/sync" && method === "PUT") {
      response = await pushSnapshot(env, request);
    } else if (path === "/api/v1/sync" && method === "DELETE") {
      response = await deleteSnapshot(env, request);
    } else {
      response = fail("not_found", "Not found.", 404);
    }
    }
    // 诊断用：只记录失败的账号接口（4xx/5xx），用来排查「App 提示出错」。
    // 两天前的自动清理，避免占用 D1 的免费额度。
    if (path.indexOf("/api/v1/auth/") === 0 && response.status >= 400) {
      try {
        let code = "";
        try {
          code = (await response.clone().json())?.error || "";
        } catch {
          code = "";
        }
        const nowMs = Math.floor(Date.now() / 1e3);
        await env.DB.prepare(
          "INSERT INTO harness_pro_probe (ts,method,path,status,code,ua,body) VALUES (?,?,?,?,?,?,?)"
        ).bind(nowMs, method, path, response.status, String(code).slice(0, 60),
          String(request.headers.get("user-agent") || "").slice(0, 120), probeBody).run();
        await env.DB.prepare(
          "DELETE FROM harness_pro_probe WHERE ts < ?"
        ).bind(nowMs - 172800).run();
      } catch {
      }
    }
    if (!path.startsWith("/admin")) {
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors(env))) headers.set(key, value);
      response = new Response(response.body, { status: response.status, headers });
    }
    return response;
  }
__name(__fetchImpl, "__fetchImpl");
__name2(__fetchImpl, "__fetchImpl");

export {
  index_default as default
};
//# sourceMappingURL=index.js.map
