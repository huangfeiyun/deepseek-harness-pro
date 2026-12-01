import { publicPricing, resolveModelBilling, scopedBalances } from './pricing.js';
// 「运营能力」扩展模块：网站公告、限时营销、AI 中转站落地页、API 密钥。
//
// 为什么单独成文件：dist/index.js 是 5000+ 行的打包产物，把新功能直接塞进去
// 既难定位也难回滚。这里用 ESM 导出，wrangler 打包时会把它内联成同一个 Worker，
// 运行时没有额外开销，但代码边界是清楚的。
//
// 依赖的方向是单向的：本文件不 import index.js，只通过 ctx 接收内核能力
// （json / fail / now / getCredits / requireUser），避免循环引用。

// ------------------------------------------------------------------ 小工具

const LEVELS = ['info', 'ok', 'warn', 'danger'];

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toInt(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : def;
}

/** 秒级时间戳 -> 本地可读日期（YYYY-MM-DD HH:mm），空值返回空串。 */
function fmtTime(sec) {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 后台表单里的 datetime-local 值（本地时间）转秒级时间戳；空 -> null。 */
function parseTime(v) {
  if (v == null || v === '') return null;
  // 前端现在直接送「秒级时间戳」，避免 datetime-local 的本地时区被当成 UTC。
  if (typeof v === 'number') return Math.trunc(v);
  const str = String(v).trim();
  if (/^\d{9,}$/.test(str)) return Number(str);
  const t = Date.parse(str);
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

// ------------------------------------------------------------- 数据读取层

/** 当前生效的网站公告（已启用 + 在时间窗口内），置顶在前。 */
export async function activeNotices(env) {
  const now = Math.floor(Date.now() / 1000);
  const { results } = await env.DB.prepare(
    `SELECT id, title, body, level, pinned, starts_at, ends_at, created_at
       FROM harness_pro_site_notices
      WHERE enabled = 1
        AND (starts_at IS NULL OR starts_at <= ?)
        AND (ends_at IS NULL OR ends_at >= ?)
      ORDER BY pinned DESC, created_at DESC
      LIMIT 20`,
  )
    .bind(now, now)
    .all();
  return (results || []).map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body || '',
    level: LEVELS.includes(r.level) ? r.level : 'info',
    pinned: !!r.pinned,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
  }));
}

// 活动读得非常频繁（每次计费都要看），缓存 30 秒，避免把 D1 读爆。
let PROMO_CACHE = { at: 0, rows: null };

export async function activePromos(env, force) {
  const now = Math.floor(Date.now() / 1000);
  if (!force && PROMO_CACHE.rows && now - PROMO_CACHE.at < 30) return PROMO_CACHE.rows;
  const { results } = await env.DB.prepare(
    `SELECT id, name, kind, scope, value, starts_at, ends_at, note
       FROM harness_pro_promos
      WHERE enabled = 1 AND starts_at <= ? AND ends_at >= ?
      ORDER BY id DESC`,
  )
    .bind(now, now)
    .all();
  const rows = (results || []).map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    scope: r.scope,
    value: toInt(r.value, 0),
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    note: r.note || '',
  }));
  PROMO_CACHE = { at: now, rows };
  return rows;
}

export function invalidatePromoCache() {
  PROMO_CACHE = { at: 0, rows: null };
}

/**
 * 把「原始应扣额度」按当前生效活动打折。
 * 多条活动同时命中时取对用户最有利的一条，不叠加（否则可能被刷成负成本）。
 * 返回 { cost, promo }，promo 为命中的活动或 null。
 */
export async function applyPromo(env, cost) {
  if (!(cost > 0)) return { cost: 0, promo: null };
  let rows = [];
  try {
    rows = await activePromos(env);
  } catch {
    return { cost, promo: null };
  }
  const ai = rows.filter((r) => r.scope === 'ai' || r.scope === 'all');
  if (!ai.length) return { cost, promo: null };
  let best = cost;
  let hit = null;
  for (const p of ai) {
    let next = cost;
    if (p.kind === 'free') next = 0;
    else if (p.kind === 'discount') {
      const pct = Math.min(100, Math.max(1, p.value));
      // 至少收 1 点，避免「1 折」把零头抹成 0 造成完全免费。
      next = Math.max(1, Math.ceil((cost * pct) / 100));
    }
    if (next < best) {
      best = next;
      hit = p;
    }
  }
  return { cost: best, promo: hit };
}

// ------------------------------------------------------------- API 密钥

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function randHex(bytes) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return Array.from(b)
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}

/** 用 sk- 密钥换出用户；不是 sk- 开头返回 null（交回给调用方按普通令牌处理）。 */
export async function userFromApiKey(env, rawKey, ctx) {
  const key = String(rawKey || '').trim();
  if (!key.startsWith('sk-hp-')) return null;
  const hash = await sha256Hex(key);
  const row = await env.DB.prepare(
    `SELECT k.id AS key_id, k.user_id, u.*
       FROM harness_pro_api_keys k
       JOIN harness_pro_users u ON u.id = k.user_id
      WHERE k.key_hash = ? AND k.revoked = 0`,
  )
    .bind(hash)
    .first();
  if (!row) return { error: ctx.fail('invalid_token', '密钥无效或已被吊销。', 401) };
  const now = Math.floor(Date.now() / 1000);
  // 记录最近使用时间，但不必每次都写：5 分钟粒度足够看「这把钥匙还在用吗」。
  try {
    await env.DB.prepare(
      'UPDATE harness_pro_api_keys SET last_used_at = ? WHERE id = ? AND (last_used_at IS NULL OR last_used_at < ?)',
    )
      .bind(now, row.key_id, now - 300)
      .run();
  } catch {}
  const user = {
    id: row.id,
    email: row.email,
    password: row.password,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
  return { user };
}

/**
 * 读出后台「AI 与计费」里配置的模型名（去重、只取启用的线路）。
 * 键名是 ai_config —— 和 index.ts 里的 AI_CONFIG_KEY 保持一致。
 */
function billingFromConfig(cfg) {
  const c = (cfg && cfg.credits) || {};
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    mode: c.mode || 'per_request',
    perRequest: num(c.perRequest, 1),
    pricePerKToken: num(c.pricePerKToken, 0),
    pricePerMinute: num(c.pricePerMinute, 0),
    tokenUnit: Math.max(1, Math.round(num(c.tokenUnit, 1000))),
    timeUnitSec: Math.max(1, Math.round(num(c.timeUnitSec, 60))),
    dailyFree: Math.max(0, Math.round(num(c.dailyFree, 0))),
    // 完全免费的模型名单：与 worker 计费侧同名同义，供 /ai 页与 App 展示「免费」标记。
    // 限时免费的模型只要还没到期，也一并算作免费，页面与 App 都能看到标记。
    freeModels: (function () {
      const out = Array.isArray(c.freeModels)
        ? c.freeModels.map((v) => String(v || '').trim()).filter(Boolean).slice(0, 50)
        : [];
      const now = Date.now();
      const temps = Array.isArray(c.freeTemp) ? c.freeTemp : [];
      for (const it of temps) {
        if (!it || !it.model) continue;
        const exp = Number(it.expireAt) || 0;
        if (exp && exp <= now) continue;
        const m = String(it.model).trim();
        if (m && out.indexOf(m) === -1) out.push(m);
        if (out.length >= 50) break;
      }
      return out;
    })(),
  };
}

/**
 * 把后台清单里的条目解析回「上游真正认得的模型 id」。
 *
 * 后台的 models 条目可能是 `{id,name}`，也可能只是字符串；管理员还常把
 * 显示名写成 `『日常够用』granite-4.0-h-micro`，而真实 id 是
 * `@cf/ibm-granite/granite-4.0-h-micro`。对外公布的清单必须是能直接请求的
 * id，否则第三方照抄会拿到上游的 `Invalid model id`。
 *
 * 按「完整 id 命中 → 末段命中」两级匹配，取最短命中项（短 id 通常是专用线路）。
 * 匹配不到就原样返回：管理员可能是有意写别名，不能静默丢弃。
 */
function matchLiveModelId(label, liveIds) {
  if (!label || !Array.isArray(liveIds) || !liveIds.length) return '';
  const text = String(label).toLowerCase();
  const hits = [];
  for (const id of liveIds) {
    if (!id) continue;
    const low = String(id).toLowerCase();
    if (text === low) return id;
    if (text.includes(low)) {
      hits.push({ id, rank: 0 });
      continue;
    }
    const seg = low.split('/').filter(Boolean).pop();
    if (seg && text.includes(seg)) hits.push({ id, rank: 1 });
  }
  if (!hits.length) return '';
  hits.sort((a, b) => a.rank - b.rank || a.id.length - b.id.length);
  return hits[0].id;
}

async function readConfiguredModels(env, liveIds) {
  const models = [];
  try {
    const cfgRaw = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first();
    if (cfgRaw && cfgRaw.value) {
      const cfg = JSON.parse(cfgRaw.value);
      for (const c of cfg.configs || []) {
        if (c.enabled === false) continue;
        for (const m of c.models || []) {
          if (m && typeof m === 'object' && m._off === true) continue;
          const raw = typeof m === 'string' ? m : m && (m.id || m.name);
          if (!raw) continue;
          const name = matchLiveModelId(raw, liveIds) || raw;
          if (!models.includes(name)) models.push(name);
        }
      }
    }
  } catch {}
  return models;
}

/**
 * 后台给模型填的显示名：模型 id（小写）→ 名称。
 * 只用于页面展示，调用和计费仍然用 id；id 与名称相同的不记，避免多一次无用查询结果。
 */
async function readModelNames(env) {
  const map = {};
  try {
    const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first();
    if (row && row.value) {
      const cfg = JSON.parse(row.value);
      for (const c of cfg.configs || []) {
        if (c.enabled === false) continue;
        for (const m of c.models || []) {
          if (!m || typeof m !== 'object' || m._off === true) continue;
          const id = String(m.id || '').trim().toLowerCase();
          const name = String(m.name || '').trim();
          if (id && name && name.toLowerCase() !== id) map[id] = name;
        }
      }
    }
  } catch {}
  return map;
}

/** 中转站对外信息（模型、地址、活动），首页与 /ai 页共用。 */
export async function relayInfo(env, origin, liveIds) {
  const rows = await activePromos(env).catch(() => []);
  const aiPromo = rows.find((r) => r.kind === 'free' && (r.scope === 'ai' || r.scope === 'all')) || null;
  const models = await readConfiguredModels(env, liveIds);
  const live = Array.isArray(liveIds) ? liveIds : [];
  let fallbackBilling = billingFromConfig(null);
  try {
    const cfgRaw = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first();
    if (cfgRaw && cfgRaw.value) fallbackBilling = billingFromConfig(JSON.parse(cfgRaw.value));
  } catch {}
  const pricing = await publicPricing(env, fallbackBilling).catch(() => ({ default: fallbackBilling, rules: [] }));
  return {
    baseUrl: origin + '/v1',
    anthropicBaseUrl: origin,
    modelsUrl: origin + '/v1/models',
    protocols: ['openai-chat', 'openai-responses', 'anthropic-messages'],
    models: (models.length ? models : live).slice(0, 200),
    modelNames: await readModelNames(env),
    freeModels: (fallbackBilling && fallbackBilling.freeModels) || [],
    promos: rows.map((r) => ({ name: r.name, kind: r.kind, value: r.value, endsAt: r.endsAt, note: r.note })),
    freeNow: !!aiPromo,
    pricing,
  };
}


// ------------------------------------------------------------- 公开接口

export async function handlePublic(env, request, path, method, ctx) {
  const url = new URL(request.url);

  if (path === '/api/notices' && method === 'GET') {
    const notices = await activeNotices(env);
    return ctx.json({ notices }, 200, { 'cache-control': 'no-store' });
  }

  if (path === '/api/promo' && method === 'GET') {
    const rows = await activePromos(env);
    return ctx.json(
      {
        active: rows.filter((r) => r.scope === 'ai' || r.scope === 'all'),
      },
      200,
      { 'cache-control': 'no-store' },
    );
  }

  // 中转站公开信息：给落地页和第三方客户端看，不含任何密钥。
  if (path === '/api/relay/info' && method === 'GET') {
    const rows = await activePromos(env);
    const aiPromo = rows.find((r) => r.kind === 'free' && (r.scope === 'ai' || r.scope === 'all')) || null;
    let live = [];
    try { live = ctx && typeof ctx.liveModels === 'function' ? await ctx.liveModels() : []; } catch {}
    if (!Array.isArray(live)) live = [];
    const models = await readConfiguredModels(env, live);
    // 公开页展示的价格必须是后台真实配置：原来这里传的是默认值 null，
    // 导致 /api/relay/info 永远显示 per_request 1 点，与实际计费不符。
    let liveBilling = billingFromConfig(null);
    try {
      const cfgRaw = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first();
      if (cfgRaw && cfgRaw.value) liveBilling = billingFromConfig(JSON.parse(cfgRaw.value));
    } catch {}
    const origin = url.origin;
    return ctx.json(
      {
        baseUrl: origin + '/v1',
        anthropicBaseUrl: origin,
        modelsUrl: origin + '/v1/models',
        protocols: ['openai-chat', 'openai-responses', 'anthropic-messages'],
        models: (models.length ? models : live).slice(0, 200),
        freeModels: (liveBilling && liveBilling.freeModels) || [],
        promos: rows.map((r) => ({ name: r.name, kind: r.kind, value: r.value, endsAt: r.endsAt, note: r.note })),
        freeNow: !!aiPromo,
        pricing: await publicPricing(env, liveBilling).catch(() => null),
      },
      200,
      { 'cache-control': 'no-store' },
    );
  }

  // ---- 用户中心概览（必须登录）----
  // 一次拿齐：余额与限定额度、每日赠送、今日/本月/累计用量、近 N 天趋势、
  // 模型排行、最近调用日志、密钥、兑换流水、模型价目表、中转站地址。
  // 页面只发一次请求就能整屏渲染，手机端不会出现「先白屏再一块块跳」。
  // 所有查询并发，单条失败只影响对应卡片（各自兜底），不让整页 500。
  if (path === '/api/account/summary' && method === 'GET') {
    const u = await ctx.requireUser(env, request);
    if (u instanceof Response) return u;
    const now = Math.floor(Date.now() / 1000);
    const days = Math.min(30, Math.max(7, Number(url.searchParams.get('days')) || 14));
    const since30 = now - 30 * 86400;
    const sinceSeries = now - days * 86400;
    const dayStart = bjDayStart(now);
    const dayKey = bjDayKey(now);
    const monthStart = bjMonthStart(now);
    const safe = (p, d) => Promise.resolve(p).catch(() => d);
    const [
      cred, keysRes, agg30, aggToday, aggMonth, aggTotal,
      serRes, modRes, logRes, cfgRaw, rateRow, dfRow, memRow, scopeList, redRes,
    ] = await Promise.all([
      safe(env.DB.prepare('SELECT balance FROM harness_pro_credits WHERE user_id = ?').bind(u.id).first(), null),
      safe(env.DB.prepare(
        'SELECT id,name,key_prefix,created_at,last_used_at,revoked FROM harness_pro_api_keys WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
      ).bind(u.id).all(), null),
      // 近 30 天汇总：输入/输出拆开，方便页面显示「输入 xx / 输出 xx」。
      safe(env.DB.prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(tokens),0) AS tokens,
                COALESCE(SUM(tokens_in),0) AS tin, COALESCE(SUM(tokens_out),0) AS tout,
                COALESCE(SUM(cost),0) AS cost, COALESCE(SUM(duration_ms),0) AS ms,
                COALESCE(SUM(CASE WHEN mode IN ('free','daily_free') THEN 1 ELSE 0 END),0) AS free_calls
           FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ?`,
      ).bind(u.id, since30).first(), null),
      safe(env.DB.prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(tokens),0) AS tokens, COALESCE(SUM(cost),0) AS cost
           FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ?`,
      ).bind(u.id, dayStart).first(), null),
      safe(env.DB.prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(tokens),0) AS tokens, COALESCE(SUM(cost),0) AS cost
           FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ?`,
      ).bind(u.id, monthStart).first(), null),
      safe(env.DB.prepare(
        `SELECT COUNT(*) AS calls, COALESCE(SUM(tokens),0) AS tokens, COALESCE(SUM(cost),0) AS cost
           FROM harness_pro_ai_usage WHERE user_id = ?`,
      ).bind(u.id).first(), null),
      // 按东八区自然日聚合，缺的那天在 JS 里补 0，柱子不会跳位。
      safe(env.DB.prepare(
        `SELECT date(created_at + 28800, 'unixepoch') AS d, COUNT(*) AS calls,
                COALESCE(SUM(tokens),0) AS tokens, COALESCE(SUM(cost),0) AS cost
           FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ?
          GROUP BY d ORDER BY d`,
      ).bind(u.id, sinceSeries).all(), null),
      safe(env.DB.prepare(
        `SELECT model, COUNT(*) AS calls, COALESCE(SUM(tokens),0) AS tokens,
                COALESCE(SUM(cost),0) AS cost
           FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ?
          GROUP BY model ORDER BY cost DESC, calls DESC LIMIT 20`,
      ).bind(u.id, since30).all(), null),
      safe(env.DB.prepare(
        `SELECT model,protocol,tokens,tokens_in,tokens_out,cost,duration_ms,mode,created_at
           FROM harness_pro_ai_usage WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 20`,
      ).bind(u.id).all(), null),
      safe(env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first(), null),
      // 「1 点折合多少人民币」的换算率，后台可改；只影响展示，不影响真实扣费。
      safe(env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'point_value_cny'").first(), null),
      // 今日赠送额度的已用量：与网关扣费读的是同一张表同一行，口径不会漂。
      safe(env.DB.prepare('SELECT used FROM harness_pro_daily_free WHERE user_id = ? AND day = ?').bind(u.id, dayKey).first(), null),
      safe(env.DB.prepare('SELECT until FROM harness_pro_membership WHERE user_id = ?').bind(u.id).first(), null),
      safe(scopedBalances(env, u.id), []),
      safe(env.DB.prepare(
        'SELECT code,kind,amount,created_at FROM harness_pro_redeem_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 12',
      ).bind(u.id).all(), null),
    ]);

    let billing = billingFromConfig(null);
    let cfg = null;
    try {
      if (cfgRaw && cfgRaw.value) {
        cfg = JSON.parse(cfgRaw.value);
        billing = billingFromConfig(cfg);
      }
    } catch {}
    const names = await readModelNames(env).catch(() => ({}));
    const num = (v) => Number(v) || 0;
    const agg = agg30 || {};
    const todayRow = aggToday || {};
    const monthRow = aggMonth || {};
    const totalRow = aggTotal || {};
    const cap = Math.max(0, Math.round(num(billing.dailyFree)));
    const usedFree = Math.max(0, Math.round(num(dfRow && dfRow.used)));
    const membership = (function () {
      const until = Math.round(num(memRow && memRow.until));
      return {
        until,
        active: until > now,
        daysLeft: until > now ? Math.ceil((until - now) / 86400) : 0,
      };
    })();
    // 模型价目表：逐个套用「模型规则 → 分组规则 → 全局默认」，与真实扣费同源。
    const catalog = [];
    const modelIds = await readConfiguredModels(env, []).catch(() => []);
    for (const id of modelIds.slice(0, 40)) {
      let b = billing;
      try {
        const got = await resolveModelBilling(env, billing, id);
        if (got && got.billing) b = got.billing;
      } catch {}
      catalog.push({
        id,
        name: names[String(id).toLowerCase()] || id,
        mode: b.mode,
        perRequest: num(b.perRequest),
        pricePerKToken: num(b.pricePerKToken),
        tokenUnit: Math.max(1, Math.round(num(b.tokenUnit) || 1000)),
      });
    }
    const origin = new URL(request.url).origin;
    return ctx.json(
      {
        account: u.email,
        balance: num(cred && cred.balance),
        scoped: scopeList || [],
        // 每天（东八区）重置的一份免费额度，先用它抵扣，用满才动余额。
        dailyFree: {
          day: dayKey,
          cap,
          used: usedFree,
          left: Math.max(0, cap - usedFree),
          resetAt: dayStart + 86400,
        },
        membership,
        // 点 -> 人民币的折算率。页面上的「≈¥」全部由它算出，扣费仍按点走，两者互不影响。
        fx: {
          pointValue: pointValueCny(rateRow && rateRow.value, billing),
          updatedAt: now,
        },
        billing: {
          mode: billing.mode,
          perRequest: billing.perRequest,
          pricePerKToken: billing.pricePerKToken,
          tokenUnit: billing.tokenUnit,
          dailyFree: billing.dailyFree,
        },
        usage: {
          days: 30,
          calls: num(agg.calls),
          tokens: num(agg.tokens),
          tin: num(agg.tin),
          tout: num(agg.tout),
          cost: num(agg.cost),
          freeCalls: num(agg.free_calls),
          avgMs: num(agg.calls) ? Math.round(num(agg.ms) / num(agg.calls)) : 0,
        },
        today: { calls: num(todayRow.calls), tokens: num(todayRow.tokens), cost: num(todayRow.cost) },
        month: { calls: num(monthRow.calls), tokens: num(monthRow.tokens), cost: num(monthRow.cost) },
        total: { calls: num(totalRow.calls), tokens: num(totalRow.tokens), cost: num(totalRow.cost) },
        series: bjSeries(serRes && serRes.results, days, now),
        models: ((modRes && modRes.results) || []).map((r) => ({
          model: r.model || '未知模型',
          name: names[String(r.model || '').toLowerCase()] || r.model || '未知模型',
          calls: num(r.calls),
          tokens: num(r.tokens),
          cost: num(r.cost),
        })),
        logs: ((logRes && logRes.results) || []).map((r) => ({
          at: num(r.created_at),
          model: r.model || '',
          name: names[String(r.model || '').toLowerCase()] || r.model || '',
          protocol: protocolLabel(r.protocol),
          tokens: num(r.tokens),
          tin: num(r.tokens_in),
          tout: num(r.tokens_out),
          cost: num(r.cost),
          ms: num(r.duration_ms),
          mode: r.mode || '',
        })),
        keys: ((keysRes && keysRes.results) || []).map((r) => ({
          id: r.id,
          name: r.name,
          prefix: r.key_prefix,
          createdAt: r.created_at,
          lastUsedAt: r.last_used_at,
          revoked: !!r.revoked,
        })),
        relay: {
          baseUrl: origin + '/v1',
          modelsUrl: origin + '/v1/models',
          anthropicBaseUrl: origin,
          protocols: ['openai-chat', 'openai-responses', 'anthropic-messages'],
        },
        catalog,
        freeModels: billing.freeModels || [],
        redeem: {
          history: ((redRes && redRes.results) || []).map((r) => ({
            code: redeemMask(r.code),
            kind: r.kind,
            label: redeemKindText(r.kind),
            amount: num(r.amount),
            at: num(r.created_at),
          })),
        },
      },
      200,
      { 'cache-control': 'no-store' },
    );
  }

  // ---- 调用日志翻页（必须登录）----
  // summary 只给最近 20 条，页面「加载更多」走这里；用 offset 分页，
  // 不带总数，页面按「返回条数 < limit 就到底」判断结束，省一次 COUNT。
  if (path === '/api/account/logs' && method === 'GET') {
    const u = await ctx.requireUser(env, request);
    if (u instanceof Response) return u;
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 20));
    const offset = Math.min(5000, Math.max(0, Number(url.searchParams.get('offset')) || 0));
    const rows = await env.DB.prepare(
      `SELECT model,protocol,tokens,tokens_in,tokens_out,cost,duration_ms,mode,created_at
         FROM harness_pro_ai_usage WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    )
      .bind(u.id, limit, offset)
      .all()
      .catch(() => ({ results: [] }));
    const names = await readModelNames(env).catch(() => ({}));
    return ctx.json(
      {
        limit,
        offset,
        items: (rows.results || []).map((r) => ({
          at: Number(r.created_at) || 0,
          model: r.model || '',
          name: names[String(r.model || '').toLowerCase()] || r.model || '',
          protocol: protocolLabel(r.protocol),
          tokens: Number(r.tokens) || 0,
          tin: Number(r.tokens_in) || 0,
          tout: Number(r.tokens_out) || 0,
          cost: Number(r.cost) || 0,
          ms: Number(r.duration_ms) || 0,
          mode: r.mode || '',
        })),
      },
      200,
      { 'cache-control': 'no-store' },
    );
  }

  // ---- API 密钥（必须登录）----
  if (path === '/api/keys' && (method === 'GET' || method === 'POST')) {
    const u = await ctx.requireUser(env, request);
    if (u instanceof Response) return u;
    if (method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT id, name, key_prefix, created_at, last_used_at, revoked
           FROM harness_pro_api_keys WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
      )
        .bind(u.id)
        .all();
      return ctx.json({
        keys: (results || []).map((r) => ({
          id: r.id,
          name: r.name,
          prefix: r.key_prefix,
          createdAt: r.created_at,
          lastUsedAt: r.last_used_at,
          revoked: !!r.revoked,
        })),
      });
    }
    const body = await ctx.readJson(request);
    const name = String(body?.name || '').trim().slice(0, 40) || '默认密钥';
    const { results } = await env.DB.prepare(
      'SELECT count(*) AS n FROM harness_pro_api_keys WHERE user_id = ? AND revoked = 0',
    )
      .bind(u.id)
      .all();
    if (toInt(results?.[0]?.n, 0) >= 10) {
      return ctx.fail('too_many_keys', '每账号最多 10 把有效密钥，请先吊销不用的。', 429);
    }
    const plain = 'sk-hp-' + randHex(24);
    const id = 'k' + randHex(8);
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare(
      'INSERT INTO harness_pro_api_keys (id,user_id,name,key_hash,key_prefix,created_at,revoked) VALUES (?,?,?,?,?,?,0)',
    )
      .bind(id, u.id, name, await sha256Hex(plain), plain.slice(0, 12) + '…' + plain.slice(-4), now)
      .run();
    // 明文只在这里返回一次，之后库里只有哈希。
    return ctx.json({ id, name, key: plain, createdAt: now }, 200);
  }

  const keyDel = /^\/api\/keys\/([A-Za-z0-9]+)$/.exec(path);
  if (keyDel && method === 'DELETE') {
    const u = await ctx.requireUser(env, request);
    if (u instanceof Response) return u;
    const res = await env.DB.prepare(
      'UPDATE harness_pro_api_keys SET revoked = 1 WHERE id = ? AND user_id = ? AND revoked = 0',
    )
      .bind(keyDel[1], u.id)
      .run();
    if (!res?.meta?.changes) return ctx.fail('not_found', '密钥不存在。', 404);
    return ctx.json({ ok: true });
  }

  return null;
}

// ------------------------------------------------------------- 后台接口

export async function handleAdmin(env, request, path, method, ctx) {
  // ---------------- 公告 ----------------
  if (path === '/admin/api/notices') {
    if (method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT id,title,body,level,pinned,enabled,starts_at,ends_at,created_at,updated_at
           FROM harness_pro_site_notices ORDER BY pinned DESC, created_at DESC LIMIT 200`,
      ).all();
      return ctx.json({
        notices: (results || []).map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body || '',
          level: r.level,
          pinned: !!r.pinned,
          enabled: !!r.enabled,
          startsAt: r.starts_at,
          endsAt: r.ends_at,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
      });
    }
    if (method === 'POST') {
      const b = await ctx.readJson(request);
      const title = String(b?.title || '').trim().slice(0, 120);
      if (!title) return ctx.fail('invalid_title', '公告标题不能为空。', 422);
      const now = Math.floor(Date.now() / 1000);
      const level = LEVELS.includes(b?.level) ? b.level : 'info';
      const res = await env.DB.prepare(
        `INSERT INTO harness_pro_site_notices (title,body,level,pinned,enabled,starts_at,ends_at,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      )
        .bind(
          title,
          String(b?.body || '').slice(0, 4000),
          level,
          b?.pinned ? 1 : 0,
          b?.enabled === false ? 0 : 1,
          parseTime(b?.startsAt),
          parseTime(b?.endsAt),
          now,
          now,
        )
        .run();
      return ctx.json({ ok: true, id: res?.meta?.last_row_id ?? null }, 200);
    }
  }

  const noticeId = /^\/admin\/api\/notices\/(\d+)$/.exec(path);
  if (noticeId) {
    const id = Number(noticeId[1]);
    if (method === 'PUT') {
      const b = await ctx.readJson(request);
      const now = Math.floor(Date.now() / 1000);
      const fields = [];
      const args = [];
      if (typeof b?.title === 'string') {
        const t = b.title.trim().slice(0, 120);
        if (!t) return ctx.fail('invalid_title', '公告标题不能为空。', 422);
        fields.push('title = ?');
        args.push(t);
      }
      if (typeof b?.body === 'string') {
        fields.push('body = ?');
        args.push(b.body.slice(0, 4000));
      }
      if (typeof b?.level === 'string') {
        fields.push('level = ?');
        args.push(LEVELS.includes(b.level) ? b.level : 'info');
      }
      if (b?.pinned !== undefined) {
        fields.push('pinned = ?');
        args.push(b.pinned ? 1 : 0);
      }
      if (b?.enabled !== undefined) {
        fields.push('enabled = ?');
        args.push(b.enabled ? 1 : 0);
      }
      if (b?.startsAt !== undefined) {
        fields.push('starts_at = ?');
        args.push(parseTime(b.startsAt));
      }
      if (b?.endsAt !== undefined) {
        fields.push('ends_at = ?');
        args.push(parseTime(b.endsAt));
      }
      if (!fields.length) return ctx.fail('nothing_to_update', '没有可更新的字段。', 422);
      fields.push('updated_at = ?');
      args.push(now, id);
      const res = await env.DB.prepare(
        `UPDATE harness_pro_site_notices SET ${fields.join(', ')} WHERE id = ?`,
      )
        .bind(...args)
        .run();
      if (!res?.meta?.changes) return ctx.fail('not_found', '公告不存在。', 404);
      return ctx.json({ ok: true });
    }
    if (method === 'DELETE') {
      const res = await env.DB.prepare('DELETE FROM harness_pro_site_notices WHERE id = ?').bind(id).run();
      if (!res?.meta?.changes) return ctx.fail('not_found', '公告不存在。', 404);
      return ctx.json({ ok: true });
    }
  }

  // ---------------- 营销活动 ----------------
  if (path === '/admin/api/promos') {
    if (method === 'GET') {
      const { results } = await env.DB.prepare(
        `SELECT id,name,kind,scope,value,starts_at,ends_at,enabled,note,created_at
           FROM harness_pro_promos ORDER BY id DESC LIMIT 200`,
      ).all();
      return ctx.json({
        promos: (results || []).map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.kind,
          scope: r.scope,
          value: r.value,
          startsAt: r.starts_at,
          endsAt: r.ends_at,
          enabled: !!r.enabled,
          note: r.note || '',
          createdAt: r.created_at,
        })),
      });
    }
    if (method === 'POST') {
      const b = await ctx.readJson(request);
      const name = String(b?.name || '').trim().slice(0, 80);
      if (!name) return ctx.fail('invalid_name', '活动名称不能为空。', 422);
      const kind = b?.kind === 'free' ? 'free' : 'discount';
      const scope = ['ai', 'redeem', 'all'].includes(b?.scope) ? b.scope : 'ai';
      const value = kind === 'free' ? 0 : Math.min(100, Math.max(1, toInt(b?.value, 50)));
      const startsAt = parseTime(b?.startsAt);
      const endsAt = parseTime(b?.endsAt);
      if (startsAt == null || endsAt == null) {
        return ctx.fail('invalid_window', '请填写活动开始与结束时间。', 422);
      }
      if (endsAt <= startsAt) return ctx.fail('invalid_window', '结束时间必须晚于开始时间。', 422);
      const res = await env.DB.prepare(
        `INSERT INTO harness_pro_promos (name,kind,scope,value,starts_at,ends_at,enabled,note,created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      )
        .bind(name, kind, scope, value, startsAt, endsAt, b?.enabled === false ? 0 : 1, String(b?.note || '').slice(0, 200), Math.floor(Date.now() / 1000))
        .run();
      invalidatePromoCache();
      return ctx.json({ ok: true, id: res?.meta?.last_row_id ?? null }, 200);
    }
  }

  const promoId = /^\/admin\/api\/promos\/(\d+)$/.exec(path);
  if (promoId) {
    const id = Number(promoId[1]);
    if (method === 'PUT') {
      const b = await ctx.readJson(request);
      const fields = [];
      const args = [];
      if (typeof b?.name === 'string') {
        const n = b.name.trim().slice(0, 80);
        if (!n) return ctx.fail('invalid_name', '活动名称不能为空。', 422);
        fields.push('name = ?');
        args.push(n);
      }
      if (typeof b?.kind === 'string') {
        fields.push('kind = ?');
        args.push(b.kind === 'free' ? 'free' : 'discount');
      }
      if (typeof b?.scope === 'string') {
        fields.push('scope = ?');
        args.push(['ai', 'redeem', 'all'].includes(b.scope) ? b.scope : 'ai');
      }
      if (b?.value !== undefined) {
        fields.push('value = ?');
        args.push(Math.min(100, Math.max(1, toInt(b.value, 50))));
      }
      if (b?.startsAt !== undefined) {
        fields.push('starts_at = ?');
        args.push(parseTime(b.startsAt));
      }
      if (b?.endsAt !== undefined) {
        fields.push('ends_at = ?');
        args.push(parseTime(b.endsAt));
      }
      if (b?.enabled !== undefined) {
        fields.push('enabled = ?');
        args.push(b.enabled ? 1 : 0);
      }
      if (typeof b?.note === 'string') {
        fields.push('note = ?');
        args.push(b.note.slice(0, 200));
      }
      if (!fields.length) return ctx.fail('nothing_to_update', '没有可更新的字段。', 422);
      args.push(id);
      const res = await env.DB.prepare(`UPDATE harness_pro_promos SET ${fields.join(', ')} WHERE id = ?`)
        .bind(...args)
        .run();
      if (!res?.meta?.changes) return ctx.fail('not_found', '活动不存在。', 404);
      invalidatePromoCache();
      return ctx.json({ ok: true });
    }
    if (method === 'DELETE') {
      const res = await env.DB.prepare('DELETE FROM harness_pro_promos WHERE id = ?').bind(id).run();
      if (!res?.meta?.changes) return ctx.fail('not_found', '活动不存在。', 404);
      invalidatePromoCache();
      return ctx.json({ ok: true });
    }
  }

  return null;
}

// ------------------------------------------------------------- 首页注入

const LANDING_CSS = `<style>
.hpn-bar{max-width:1140px;margin:14px auto 0;padding:0 20px;display:flex;flex-direction:column;gap:8px}
.hpn{display:flex;gap:10px;align-items:flex-start;background:rgba(77,163,255,.10);border:1px solid rgba(77,163,255,.28);border-radius:14px;padding:11px 14px;font-size:13.5px;line-height:1.6;color:#dbe6fb}
.hpn.ok{background:rgba(55,211,153,.10);border-color:rgba(55,211,153,.30)}
.hpn.warn{background:rgba(255,196,84,.10);border-color:rgba(255,196,84,.32)}
.hpn.danger{background:rgba(255,122,198,.10);border-color:rgba(255,122,198,.32)}
.hpn-tag{flex:none;font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.85;padding-top:2px}
.hpn b{color:#fff}
.hpn-src{flex:none;font-size:11px;opacity:.6;padding-top:3px}
.promo-chip{display:inline-flex;align-items:center;gap:6px;background:linear-gradient(135deg,rgba(255,196,84,.18),rgba(255,122,198,.18));border:1px solid rgba(255,196,84,.4);color:#ffe0a3;border-radius:999px;padding:5px 12px;font-size:12.5px;margin-bottom:14px}
.relay-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:26px}
.relay-card{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.10);border-radius:18px;padding:20px}
.relay-card h3{margin:0 0 8px;font-size:15px;color:#e8edf7}
.relay-card p{margin:0;color:#9aa7c2;font-size:13px;line-height:1.65}
.relay-endpoint{margin-top:12px;background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;color:#9fe0ff;word-break:break-all}
.relay-models{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.relay-models span{font-size:11.5px;color:#c9d5ea;background:rgba(255,255,255,.06);border-radius:999px;padding:3px 9px}
.relay-cta{margin-top:26px;display:flex;gap:12px;flex-wrap:wrap}
</style>`;

function noticeBarHtml(notices) {
  if (!notices || !notices.length) return '';
  const items = notices
    .slice(0, 3)
    .map((n) => {
      const body = esc(n.body).replace(/\n/g, '<br>');
      return `<div class="hpn ${esc(n.level)}"><span class="hpn-tag">公告</span><div><b>${esc(n.title)}</b>${body ? `<br>${body}` : ''}</div></div>`;
    })
    .join('');
  return `<div class="hpn-bar" id="hpNotices">${items}</div>`;
}

function promoBanner(promos) {
  if (!promos || !promos.length) return '';
  const free = promos.find((p) => p.kind === 'free');
  if (free) {
    const until = free.endsAt ? ` · ${fmtTime(free.endsAt)} 结束` : '';
    return `<div class="promo-chip">限时免费进行中：${esc(free.name)}${esc(until)}</div>`;
  }
  const d = promos.find((p) => p.kind === 'discount');
  if (d) {
    const until = d.endsAt ? ` · ${fmtTime(d.endsAt)} 结束` : '';
    return `<div class="promo-chip">限时 ${(d.value / 10).toFixed(1).replace(/\.0$/, '')} 折：${esc(d.name)}${esc(until)}</div>`;
  }
  return '';
}

function relaySectionHtml(info) {
  const models = (info.models || []).slice(0, 12);
  const nameMap = info.modelNames || {};
  const dispName = (m) => nameMap[String(m || '').trim().toLowerCase()] || m;
  const freeSet = new Set((info.freeModels || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean));
  const modelTags = models.length
    ? `<div class="relay-models">${models.map((m) => {
        const free = freeSet.has(String(m || '').trim().toLowerCase());
        return `<span>${esc(dispName(m))}${free ? ' <b style="color:#18a058;font-weight:600">免费</b>' : ''}</span>`;
      }).join('')}</div>`
    : '';
  return `<section id="relay">
  <div class="wrap">
    <div class="sec-head">
      <div class="eyebrow">AI Relay</div>
      <h2>平台 AI 中转站</h2>
      <p>和 App 用的是同一个账号、同一份额度。把下面的 Base URL 填进 Cursor、Cherry Studio 或任意 OpenAI / Anthropic SDK，用平台密钥即可直接调用，不用另外申请。</p>
      ${promoBanner(info.promos || [])}
    </div>
    <div class="relay-grid">
      <div class="relay-card">
        <h3>OpenAI 兼容</h3>
        <p>Chat Completions 与 Responses 两种协议，直接替换 SDK 的 base_url。</p>
        <div class="relay-endpoint">${esc(info.baseUrl)}</div>
      </div>
      <div class="relay-card">
        <h3>Anthropic 兼容</h3>
        <p>Claude 协议原生支持，填根地址即可，路径自动拼接 /v1/messages。</p>
        <div class="relay-endpoint">${esc(info.anthropicBaseUrl)}</div>
      </div>
      <div class="relay-card">
        <h3>账号与额度互通</h3>
        <p>中转站不单独记账：调用消耗的是你在平台的 AI 额度，App 里能实时看到余额变化。</p>
        <div class="relay-endpoint">同一账号 · 同一余额</div>
      </div>
    </div>
    ${modelTags}
    <div class="relay-cta">
      <a class="btn btn-primary" href="/ai">查看接入方式</a>
      <a class="btn btn-ghost" href="/account">登录 / 注册</a>
    </div>
  </div>
</section>`;
}

/** 计费对象 -> 一句人话，页面和后台共用。 */
function billingText(b) {
  if (!b) return '默认';
  if (b.mode === 'free') return '免费';
  if (b.mode === 'per_token') return `${b.pricePerKToken} 点 / ${b.tokenUnit} tokens`;
  if (b.mode === 'per_time') return `${b.pricePerMinute} 点 / ${b.timeUnitSec} 秒`;
  return `${b.perRequest} 点 / 次`;
}

/** 数字加千分位，页面上的价格/额度都用它。 */
function fmtInt(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '0';
  return v.toLocaleString('en-US');
}

/** 「100 点」够用多少：按当前计费方式折算成人能理解的数量。 */
function quotaText(def, points) {
  const p = Number(points) || 0;
  if (!p || !def) return '';
  if (def.mode === 'per_token') {
    const per = Number(def.pricePerKToken) || 0;
    const unit = Math.max(1, Number(def.tokenUnit) || 1000);
    if (per <= 0) return '';
    const tokens = Math.round((p / per) * unit);
    if (tokens >= 10000) return (tokens / 10000).toFixed(1).replace(/\.0$/, '') + ' 万 tokens';
    return fmtInt(tokens) + ' tokens';
  }
  if (def.mode === 'per_request') return fmtInt(Math.round(p / (Number(def.perRequest) || 1))) + ' 次调用';
  if (def.mode === 'per_time') return fmtInt(Math.round(p / (Number(def.pricePerMinute) || 1))) + ' 分钟';
  return '';
}

/** 表格里的一行价格：点和单位都说清楚。 */
function priceLine(b) {
  if (!b) return '默认';
  if (b.mode === 'free') return '免费';
  if (b.mode === 'per_token') {
    return `${fmtInt(b.pricePerKToken)} 点 / ${fmtInt(Math.max(1, b.tokenUnit || 1000))} tokens`;
  }
  if (b.mode === 'per_time') return `${fmtInt(b.pricePerMinute)} 点 / ${Math.max(1, b.timeUnitSec || 60)} 秒`;
  return `${fmtInt(b.perRequest)} 点 / 次`;
}

/** 中转站页面的「计费标准」表。 */
function pricingTableHtml(pricing) {
  if (!pricing || !pricing.rules || !pricing.rules.length) {
    return `<div class="note">当前按统一标准计费：<b>${esc(priceLine(pricing && pricing.default))}</b>。管理员可在后台按模型或分组单独定价。</div>`;
  }
  const rows = pricing.rules
    .map(
      (r) => `<tr><td>${esc(r.name)}</td><td class="mono">${esc(r.pattern)}</td><td>${esc(r.kind === 'group' ? '分组' : '单模型')}</td><td>${esc(priceLine(r))}</td></tr>`,
    )
    .join('');
  return `<div class="tablewrap"><table class="ptable">
    <thead><tr><th>规则</th><th>匹配模型</th><th>类型</th><th>价格</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <div class="note">未命中任何规则的模型按默认标准计费：<b>${esc(priceLine(pricing.default))}</b>。多条规则同时命中时，单模型规则优先于分组规则。</div>`;
}

// ------------------------------------------------------- 中转站独立落地页

export function relayPageHtml(info, notices) {
  const models = (info.models || []).slice(0, 200);
  const freeSet = new Set(
    (info.freeModels || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean),
  );
  const isFree = (m) => freeSet.has(String(m || '').trim().toLowerCase());
  const nameMap = info.modelNames || {};
  const dispName = (m) => nameMap[String(m || '').trim().toLowerCase()] || m;
  const freeCount = models.filter(isFree).length;
  const pricing = info.pricing || {};
  const def = pricing.default || { mode: 'per_request', perRequest: 1 };
  const dailyFree = Math.max(0, Number(def.dailyFree) || 0);
  const dailyEq = quotaText(def, dailyFree);
  const defPrice = priceLine(def);

  // 示例模型：优先挑一个不在免费名单里、名字又不带上游路径前缀的，复制出去最像「正常模型名」。
  const example =
    models.find((m) => /deepseek/i.test(String(m)) && String(m).indexOf('/') < 0) ||
    models.find((m) => String(m).indexOf('/') < 0) ||
    models[0] ||
    'deepseek-chat';

  const base = info.baseUrl || '';
  const root = info.anthropicBaseUrl || '';
  const modelsUrl = info.modelsUrl || '';

  const modelRows = models.length
    ? models
        .map((m) => {
          const free = isFree(m);
          const disp = dispName(m);
          const key = String(disp === m ? m : `${m} ${disp}`).toLowerCase();
          return `<div class="mrow" data-name="${esc(key)}" data-free="${free ? '1' : '0'}">
        <span class="mname">${esc(disp)}</span>
        <span class="tag ${free ? 'free' : 'paid'}">${free ? '免费' : '按量'}</span>
        <button class="copy" data-copy="${esc(m)}" type="button">复制</button>
      </div>`;
        })
        .join('')
    : '<div class="mrow"><span class="mname" style="color:#8f9cba">暂未配置模型线路，请稍后再来。</span></div>';

  const modelChips = models.slice(0, 18).map((m) => `<span class="pill">${esc(dispName(m))}</span>`).join('');

  const noticeHtml = (notices || [])
    .slice(0, 2)
    .map((n) => `<div class="topbar-note"><b>${esc(n.title)}</b>${n.body ? ' · ' + esc(n.body) : ''}</div>`)
    .join('');

  const promoHtml = (function () {
    const list = info.promos || [];
    const free = list.find((p) => p.kind === 'free');
    if (free) return `<div class="promo">限时免费进行中：<b>${esc(free.name)}</b>${free.endsAt ? ' · ' + esc(fmtTime(free.endsAt)) + ' 结束' : ''}</div>`;
    const d = list.find((p) => p.kind === 'discount');
    if (d) return `<div class="promo">限时 ${(d.value / 10).toFixed(1).replace(/\.0$/, '')} 折：<b>${esc(d.name)}</b>${d.endsAt ? ' · ' + esc(fmtTime(d.endsAt)) + ' 结束' : ''}</div>`;
    return '';
  })();

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#060911">
<title>AI 中转站 · 一个 Key 接入全部大模型 · DeepSeek Harness Pro</title>
<meta name="description" content="OpenAI / Anthropic 双协议 AI 中转站：一个 Base URL、一个密钥即可调用 DeepSeek、Qwen、GLM、Gemma 等模型，与 App 共用额度，失败不计费。">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%235aa9ff'/%3E%3Cstop offset='1' stop-color='%238b7bff'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3Cpath d='M20 42 32 18l12 24' stroke='%23fff' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<style>
:root{--bg:#060911;--panel:rgba(255,255,255,.038);--line:rgba(255,255,255,.09);--txt:#e9eefb;--muted:#8f9cba;--dim:#6b7894;--brand:#5aa9ff;--brand2:#8b7bff;--mint:#3ddc97;--gold:#ffc45c;--radius:18px;--max:1120px}
*{margin:0;padding:0;box-sizing:border-box}
html{scroll-behavior:smooth}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--txt);line-height:1.7;-webkit-font-smoothing:antialiased;overflow-x:hidden}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(880px 560px at 8% -6%,rgba(90,169,255,.20),transparent 62%),radial-gradient(760px 520px at 96% 2%,rgba(139,123,255,.18),transparent 60%),radial-gradient(600px 500px at 50% 100%,rgba(61,220,151,.07),transparent 60%),linear-gradient(180deg,#060911,#080d18 55%,#060911)}
a{color:inherit}
.wrap{max-width:var(--max);margin:0 auto;padding:0 22px}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}

/* 顶部导航 */
.top{position:sticky;top:0;z-index:60;background:rgba(6,9,17,.74);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:18px;height:64px}
.brand{display:flex;align-items:center;gap:9px;font-weight:700;font-size:15px;text-decoration:none;white-space:nowrap}
.brand i{width:9px;height:9px;border-radius:50%;background:linear-gradient(135deg,var(--brand),var(--brand2));box-shadow:0 0 14px rgba(90,169,255,.9)}
.navlinks{display:flex;gap:24px;font-size:13.5px}
.navlinks a{color:var(--muted);text-decoration:none;transition:color .16s}
.navlinks a:hover{color:#fff}
.navcta{display:flex;gap:10px;align-items:center}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:11px 19px;border-radius:11px;font-size:14px;font-weight:600;text-decoration:none;border:1px solid transparent;cursor:pointer;font-family:inherit;transition:transform .16s,box-shadow .16s,background .16s,border-color .16s}
.btn:hover{transform:translateY(-1px)}
.btn-primary{background:linear-gradient(135deg,#5aa9ff,#8b7bff);color:#fff;box-shadow:0 14px 30px -16px rgba(90,169,255,.95)}
.btn-primary:hover{box-shadow:0 18px 36px -14px rgba(90,169,255,1)}
.btn-ghost{background:rgba(255,255,255,.055);border-color:var(--line);color:var(--txt)}
.btn-ghost:hover{border-color:rgba(120,170,255,.42);background:rgba(255,255,255,.08)}
.btn-sm{padding:8px 13px;font-size:12.5px;border-radius:9px;white-space:nowrap}

/* 首屏 */
.hero{display:grid;grid-template-columns:1.06fr .94fr;gap:46px;align-items:center;padding:64px 0 30px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:11.5px;letter-spacing:.15em;text-transform:uppercase;color:#a8ccff;background:rgba(90,169,255,.10);border:1px solid rgba(90,169,255,.26);padding:6px 12px;border-radius:999px;margin-bottom:18px}
.eyebrow b{width:6px;height:6px;border-radius:50%;background:var(--mint);box-shadow:0 0 8px var(--mint)}
h1{font-size:clamp(30px,4.2vw,50px);line-height:1.13;letter-spacing:-.022em;font-weight:800;margin-bottom:16px}
h1 em{font-style:normal;background:linear-gradient(96deg,#6fb6ff,#a99bff 58%,#ff9ad5);-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{color:var(--muted);font-size:15.5px;line-height:1.78;max-width:580px}
.hero-actions{display:flex;gap:12px;flex-wrap:wrap;margin:26px 0 16px}
.hero-meta{display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;color:var(--dim)}
.hero-meta span:before{content:"✓";color:var(--mint);margin-right:6px}
.promo{display:inline-flex;align-items:center;gap:6px;margin-top:16px;font-size:12.5px;color:#ffe0a3;background:linear-gradient(135deg,rgba(255,196,84,.14),rgba(255,122,198,.12));border:1px solid rgba(255,196,84,.34);border-radius:999px;padding:6px 13px}

/* 终端卡片 */
.term{background:linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.026));border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 40px 80px -50px #000,inset 0 1px 0 rgba(255,255,255,.05)}
.term-bar{display:flex;align-items:center;gap:7px;padding:11px 14px;border-bottom:1px solid var(--line);background:rgba(0,0,0,.26)}
.term-bar i{width:10px;height:10px;border-radius:50%;background:#ff5f57}
.term-bar i:nth-child(2){background:#febc2e}
.term-bar i:nth-child(3){background:#28c840}
.term-bar span{margin-left:8px;font-size:11.5px;color:var(--dim);font-family:ui-monospace,Menlo,monospace}
.term pre{margin:0;padding:16px 16px 18px;font-size:12.2px;line-height:1.8;color:#c7d4ec;overflow:auto;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.term pre .k{color:#7fd3ff}
.term pre .s{color:#a5e6a5}
.term pre .c{color:#5f6f8c}
.term-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--dim)}
.term-foot>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.copy{flex:none;white-space:nowrap;border:1px solid var(--line);background:rgba(255,255,255,.05);border-radius:8px;color:var(--muted);font-size:11.5px;padding:5px 10px;cursor:pointer;font-family:inherit;transition:color .16s,border-color .16s}
.copy:hover{color:#fff;border-color:rgba(120,170,255,.45)}
.copy.ok{color:var(--mint);border-color:rgba(61,220,151,.45)}

/* 数据条 */
.stats{display:grid;grid-template-columns:repeat(5,1fr);border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-top:38px}
.stats div{padding:20px 18px;border-right:1px solid var(--line)}
.stats div:last-child{border-right:0}
.stats b{display:block;font-size:23px;font-weight:800;letter-spacing:-.02em;margin-bottom:2px}
.stats b.sm{font-size:19px;line-height:1.35}
.stats span{font-size:12px;color:var(--dim)}

/* 通用区块 */
.sec{padding:64px 0 10px;scroll-margin-top:78px}
.sec-head{max-width:700px;margin-bottom:26px}
.sec-head h2{font-size:clamp(22px,2.6vw,30px);letter-spacing:-.016em;margin:10px 0 10px;font-weight:750}
.sec-head p{color:var(--muted);font-size:14px;line-height:1.78}
.eyebrow2{font-size:11.5px;letter-spacing:.16em;text-transform:uppercase;color:#7fa8dd}
.cards{display:grid;gap:14px}
.c3{grid-template-columns:repeat(3,1fr)}
.c2{grid-template-columns:repeat(2,1fr)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:20px;transition:border-color .18s,transform .18s,background .18s}
.card:hover{border-color:rgba(120,170,255,.34);transform:translateY(-2px);background:rgba(255,255,255,.05)}
.card .ico{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(90,169,255,.12);border:1px solid rgba(90,169,255,.22);margin-bottom:13px;color:#8dc4ff}
.card h3{font-size:14.5px;font-weight:650;margin-bottom:7px}
.card p{font-size:13px;color:var(--muted);line-height:1.72}
.pills{display:flex;flex-wrap:wrap;gap:7px;margin-top:18px}
.pill{font-size:11.5px;color:#c9d5ea;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.07);border-radius:999px;padding:5px 11px}

/* 模型广场 */
.modelbox{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden}
.model-tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:13px 15px;border-bottom:1px solid var(--line);background:rgba(0,0,0,.16)}
.search{flex:1;min-width:190px;background:rgba(0,0,0,.34);border:1px solid var(--line);border-radius:10px;padding:9px 12px;color:var(--txt);font-size:13px;font-family:inherit;outline:none;transition:border-color .16s}
.search:focus{border-color:rgba(120,170,255,.5)}
.search::placeholder{color:#5f6f8c}
.chips{display:flex;gap:6px}
.chip{font-size:12px;padding:7px 12px;border-radius:999px;background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--muted);cursor:pointer;font-family:inherit;transition:all .16s}
.chip.on{background:rgba(90,169,255,.16);border-color:rgba(90,169,255,.42);color:#cfe4ff}
.mcount{font-size:12px;color:var(--dim);padding:9px 15px;border-bottom:1px solid rgba(255,255,255,.055)}
.mrow{display:flex;align-items:center;gap:12px;padding:11px 15px;border-top:1px solid rgba(255,255,255,.05)}
.mrow:first-child{border-top:0}
.mrow .mname{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;color:#cfdcf5;word-break:break-all}
.tag{font-size:11px;padding:3px 9px;border-radius:999px;border:1px solid transparent;white-space:nowrap}
.tag.free{background:rgba(61,220,151,.12);border-color:rgba(61,220,151,.32);color:#7ff0bd}
.tag.paid{background:rgba(255,255,255,.05);border-color:var(--line);color:var(--dim)}
.mnote{padding:12px 15px;border-top:1px solid rgba(255,255,255,.05);font-size:12px;color:var(--dim);line-height:1.7}

/* 三步 */
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.step{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:20px}
.step b{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:8px;background:linear-gradient(135deg,#5aa9ff,#8b7bff);color:#fff;font-size:13px;margin-bottom:11px}
.step h3{font-size:14px;margin-bottom:6px}
.step p{font-size:12.8px;color:var(--muted);line-height:1.72}
.step p .mono{display:inline;background:rgba(255,255,255,.07);padding:1px 5px;border-radius:4px;font-size:12px;color:#a8ccff}
.epbar{display:flex;align-items:center;gap:14px;background:rgba(0,0,0,.26);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-top:10px}
.epbar span{flex:none;font-size:12px;color:var(--dim);width:150px}
.epbar code{flex:1;font-size:12.5px;color:#9fe0ff;overflow-wrap:anywhere}

/* 接入代码 */
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.tab{font-size:12.5px;padding:8px 13px;border-radius:9px;background:transparent;border:1px solid transparent;color:var(--dim);cursor:pointer;font-family:inherit;transition:all .16s}
.tab:hover{color:#cfdcf5}
.tab.on{background:rgba(255,255,255,.06);border-color:var(--line);color:#fff}
.pane{display:none}
.pane.on{display:block}
pre.code{margin:0;background:rgba(0,0,0,.36);border:1px solid var(--line);border-radius:14px;padding:16px;overflow:auto;font-size:12.2px;line-height:1.78;color:#c7d4ec;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre}
.codehead{display:flex;justify-content:flex-end;margin-bottom:8px}
.hint{font-size:12.5px;color:var(--dim);margin-top:10px;line-height:1.7}
.hint code{background:rgba(255,255,255,.07);padding:1px 6px;border-radius:5px;font-size:12px;color:#a8ccff}

/* 价格 */
.price-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.plan{position:relative;background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:22px}
.plan.hot{border-color:rgba(120,170,255,.46);background:linear-gradient(180deg,rgba(90,169,255,.11),rgba(139,123,255,.045));box-shadow:0 30px 70px -46px rgba(90,169,255,.95)}
.plan .badge{position:absolute;top:-10px;left:20px;font-size:11px;padding:3px 11px;border-radius:999px;background:linear-gradient(135deg,#5aa9ff,#8b7bff);color:#fff;letter-spacing:.02em}
.plan h3{font-size:13px;color:var(--muted);font-weight:600;margin-bottom:10px}
.plan .amount{font-size:27px;font-weight:800;letter-spacing:-.02em;line-height:1.2}
.plan .amount small{font-size:12.5px;font-weight:500;color:var(--dim);margin-left:5px}
.plan .sub{font-size:12px;color:var(--dim);margin-top:4px;min-height:18px}
.plan ul{list-style:none;margin:15px 0 0;display:flex;flex-direction:column;gap:8px;font-size:12.8px;color:var(--muted)}
.plan li:before{content:"✓";color:var(--mint);margin-right:8px}

/* 表格 */
.tablewrap{overflow:auto;border:1px solid var(--line);border-radius:14px;background:rgba(0,0,0,.14)}
.ptable{width:100%;border-collapse:collapse;font-size:12.8px;min-width:520px}
.ptable th{text-align:left;padding:11px 14px;color:var(--dim);font-weight:500;font-size:12px;border-bottom:1px solid var(--line)}
.ptable td{padding:11px 14px;border-bottom:1px solid rgba(255,255,255,.05);color:#cfdcf5}
.ptable tr:last-child td{border-bottom:0}
.note{background:rgba(255,196,84,.09);border:1px solid rgba(255,196,84,.26);color:#ffe0a3;border-radius:12px;padding:12px 14px;font-size:12.8px;line-height:1.7;margin-top:14px}
.note b{color:#fff}

/* FAQ */
details{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px}
summary{cursor:pointer;font-size:14px;font-weight:600;list-style:none;display:flex;justify-content:space-between;gap:14px;align-items:center}
summary::-webkit-details-marker{display:none}
summary:after{content:"+";color:var(--dim);font-size:17px;line-height:1}
details[open] summary:after{content:"−"}
details p{margin:10px 0 0;color:var(--muted);font-size:13px;line-height:1.78}

/* 底部 CTA + 页脚 */
.cta{margin:70px 0 0;padding:38px 34px;border-radius:24px;border:1px solid rgba(120,170,255,.30);background:linear-gradient(135deg,rgba(90,169,255,.16),rgba(139,123,255,.12) 55%,rgba(255,122,198,.10));display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap}
.cta h2{font-size:clamp(20px,2.4vw,27px);letter-spacing:-.015em;margin-bottom:7px}
.cta p{color:#b9c6e0;font-size:13.5px}
footer{padding:34px 0 44px;color:var(--dim);font-size:12.5px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;border-top:1px solid var(--line);margin-top:34px}
footer a{color:var(--dim);text-decoration:none;margin-left:16px}
footer a:hover{color:#fff}
.topbar-note{font-size:12.5px;color:#cfe0ff;background:rgba(90,169,255,.10);border:1px solid rgba(90,169,255,.24);border-radius:10px;padding:9px 13px;margin-top:12px}

@media(max-width:940px){
  .hero{grid-template-columns:1fr;gap:32px;padding-top:42px}
  .stats{grid-template-columns:repeat(2,1fr)}
  .stats div{border-right:0;border-bottom:1px solid var(--line)}
  .stats div:nth-child(2n){border-right:0}
  .c3,.c2,.steps,.price-grid{grid-template-columns:1fr}
  .hero-meta{gap:10px 16px}
}
@media(max-width:760px){
  .navlinks{display:none}
}
@media(max-width:560px){
  .wrap{padding:0 16px}
  .navcta .btn-ghost{display:none}
  .opt{display:none}
  .stats div:last-child{grid-column:1/-1;border-bottom:0}
  .top .wrap{height:58px;gap:10px}
  .brand{font-size:13.5px}
  .hero-actions .btn{flex:1}
  .cta{padding:26px 20px}
  .cta .btn{flex:1}
  .mcount{display:none}
}
</style>
</head>
<body>

<nav class="top"><div class="wrap">
  <a class="brand" href="/"><i></i>DeepSeek Harness Pro</a>
  <div class="navlinks">
    <a href="#why">为什么用它</a>
    <a href="#models">模型广场</a>
    <a href="#start">接入方式</a>
    <a href="#price">计费</a>
    <a href="#faq">常见问题</a>
  </div>
  <div class="navcta">
    <a class="btn btn-ghost btn-sm" href="/account">用户中心</a>
    <a class="btn btn-primary btn-sm" href="/account">免费开始</a>
  </div>
</div></nav>

<div class="wrap">
  ${noticeHtml}

  <section class="hero">
    <div>
      <div class="eyebrow"><b></b>OpenAI · Anthropic 双协议 · 国内直连</div>
      <h1>一个 Key，<br>接入<em>全部主流大模型</em></h1>
      <p class="lead">不用自建网关、不用海外信用卡。把 Base URL 换成这里，Cursor、Cherry Studio、Claude Code 或你自己的应用立刻就能用上 DeepSeek、Qwen、GLM、Gemma 等模型。额度与 App 共用同一份余额，失败不计费。</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="/account">免费注册<span class="opt">，领每日额度</span></a>
        <a class="btn btn-ghost" href="#start">查看接入代码</a>
      </div>
      <div class="hero-meta"><span>注册即用</span><span>无需绑卡</span><span>失败不计费</span><span>三协议兼容</span></div>
      ${promoHtml}
    </div>
    <div class="term">
      <div class="term-bar"><i></i><i></i><i></i><span>terminal · 第一条请求</span></div>
      <pre id="heroCode"><span class="c"># 1. 在用户中心生成密钥（sk-hp- 开头）</span>
<span class="c"># 2. 把 $BASE 换成你的 Base URL（见下方）</span>

curl <span class="s">"$BASE/chat/completions"</span> \\
  -H <span class="s">"Authorization: Bearer $API_KEY"</span> \\
  -H <span class="s">"Content-Type: application/json"</span> \\
  -d <span class="s">'{"model":"${esc(example)}",</span>
<span class="s">       "messages":[{"role":"user","content":"你好"}]}'</span></pre>
      <div class="term-foot">
        <span>base_url = <span class="mono">${esc(base)}</span></span>
        <button class="copy" data-copy-target="heroCode" data-base="${esc(base)}" type="button">复制命令</button>
      </div>
    </div>
  </section>

  <div class="stats">
    <div><b>${fmtInt(models.length)}</b><span>在线模型</span></div>
    <div><b>${freeCount ? fmtInt(freeCount) : '全部'}</b><span>${freeCount ? '永久免费模型' : '模型按量计费'}</span></div>
    <div><b>3</b><span>兼容协议</span></div>
    <div><b>${dailyFree ? fmtInt(dailyFree) + ' 点' : '不限'}</b><span>${dailyFree ? '每日赠送额度' : '按量计费'}</span></div>
    <div><b class="sm">${esc(priceLine(def))}</b><span>默认计费标准</span></div>
  </div>

  <section class="sec" id="why">
    <div class="sec-head">
      <div class="eyebrow2">Why us</div>
      <h2>该有的都有，不该操心的都不用管</h2>
      <p>自建网关要维护多路上游、密钥轮换、失败重试和计费对账，上线一次要一周。这里把这些都做完，你只拿到一个地址和一个密钥。</p>
    </div>
    <div class="cards c3">
      <div class="card">
        <div class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 7V4M15 7V4"/><rect x="5" y="7" width="14" height="10" rx="3"/><path d="M9 12h6"/></svg></div>
        <h3>零改造接入</h3>
        <p>只换 base_url，OpenAI / Anthropic 官方 SDK 原样可用，Spring、LangChain、LobeChat 这类框架同样只要改一个地址。</p>
      </div>
      <div class="card">
        <div class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="M3 13l9 5 9-5"/></svg></div>
        <h3>三种协议同一个 Key</h3>
        <p>Chat Completions、Responses、Anthropic Messages 都支持，聊天、Agent、代码补全可以共用一套凭证，不用按客户端分别申请。</p>
      </div>
      <div class="card">
        <div class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg></div>
        <h3>原生流式输出</h3>
        <p>SSE 逐字返回，首字延迟低。对话框和代码补全的体验与直连官方一致，不会等整段生成完才一起吐出来。</p>
      </div>
      <div class="card">
        <div class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 15h2"/></svg></div>
        <h3>额度与 App 互通</h3>
        <p>中转站不单独记账：消耗的就是平台 AI 额度。App 里能实时看到余额变化，一份余额两处使用，不必维护两套账单。</p>
      </div>
      <div class="card">
        <div class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 7.9 8 9 4.6-1.1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg></div>
        <h3>失败不计费</h3>
        <p>上游报错、超时、空回复一律不扣额也不写流水。只有真正拿到结果才算钱，跑批时不会因为一次抖动白烧预算。</p>
      </div>
      <div class="card">
        <div class="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M3 8h18M12 8v12M8 8c0-2.2 1.2-4 4-4s4 1.8 4 4"/></svg></div>
        <h3>${freeCount ? fmtInt(freeCount) + ' 个模型长期免费' : '按量计费不设门槛'}</h3>
        <p>${freeCount ? '免费模型不扣额度、不占每日额度，适合试跑、批处理和轻量任务。想省钱可以先从它们开始。' : '用多少扣多少，余额不过期。注册即送每日额度，跑通再决定要不要充。'}</p>
      </div>
    </div>
    <div class="pills">
      <span class="pill">Cursor</span><span class="pill">Claude Code</span><span class="pill">Cherry Studio</span><span class="pill">LobeChat</span><span class="pill">OpenAI SDK</span><span class="pill">Anthropic SDK</span><span class="pill">LangChain</span><span class="pill">Dify</span><span class="pill">自研后端</span>
    </div>
  </section>

  <section class="sec" id="models">
    <div class="sec-head">
      <div class="eyebrow2">Models</div>
      <h2>模型广场</h2>
      <p>${freeCount ? '清单由网关向上游线路实时汇总，随时可能增减。标「免费」的模型不扣额度，其余按下面的标准计费。' : '清单由网关向上游线路实时汇总，随时可能增减。全部模型统一按量计费：先扣每人每日赠送额度，用满后扣余额。'}</p>
    </div>
    <div class="modelbox">
      <div class="model-tools">
        <input class="search" id="mSearch" type="search" placeholder="搜索模型名，例如 deepseek / glm / qwen" autocomplete="off">
        <div class="chips">
          <button class="chip on" data-filter="all" type="button">全部</button>
          ${freeCount ? '<button class="chip" data-filter="free" type="button">仅免费</button>' : ''}
        </div>
      </div>
      <div class="mcount" id="mCount">共 ${fmtInt(models.length)} 个模型 · ${freeCount ? '免费 ' + fmtInt(freeCount) + ' 个' : '全部按量计费'}</div>
      <div id="mList">${modelRows}</div>
      <div class="mnote">模型接口：<span class="mono">GET ${esc(modelsUrl)}</span>（需带密钥）。请求时 model 一律填这里的完整名字。</div>
    </div>
  </section>

  <section class="sec" id="start">
    <div class="sec-head">
      <div class="eyebrow2">Get started</div>
      <h2>三步接入，五分钟跑通</h2>
      <p>不需要备案、不需要企业资质，注册完就能拿到密钥。</p>
    </div>
    <div class="steps">
      <div class="step"><b>1</b><h3>注册并生成密钥</h3><p>打开用户中心注册，进入「API 密钥」新建一把 <span class="mono">sk-hp-</span> 开头的密钥。明文只显示一次，记得立刻复制。</p></div>
      <div class="step"><b>2</b><h3>替换 Base URL</h3><p>OpenAI 兼容客户端填带 <span class="mono">/v1</span> 的地址；Anthropic 兼容客户端填根地址，不要带 <span class="mono">/v1</span>。两个地址都在下方可一键复制。</p></div>
      <div class="step"><b>3</b><h3>发第一个请求</h3><p>把密钥填进 Authorization 头即可。先用便宜的模型验证连通，再切到正式要用的模型。</p></div>
    </div>

    <div class="epbar"><span>OpenAI Base URL</span><code class="mono">${esc(base)}</code><button class="copy" data-copy="${esc(base)}" type="button">复制</button></div>
    <div class="epbar"><span>Anthropic Base URL</span><code class="mono">${esc(root)}</code><button class="copy" data-copy="${esc(root)}" type="button">复制</button></div>

    <div style="margin-top:22px">
      <div class="tabs" id="tabs">
        <button class="tab on" data-tab="curl" type="button">cURL</button>
        <button class="tab" data-tab="py" type="button">Python</button>
        <button class="tab" data-tab="node" type="button">Node.js</button>
        <button class="tab" data-tab="anthropic" type="button">Anthropic SDK</button>
        <button class="tab" data-tab="claude" type="button">Claude Code</button>
        <button class="tab" data-tab="cursor" type="button">Cursor</button>
        <button class="tab" data-tab="cherry" type="button">Cherry Studio</button>
      </div>

      <div class="pane on" id="pane-curl">
        <div class="codehead"><button class="copy" data-copy-target="code-curl" type="button">复制</button></div>
        <pre class="code" id="code-curl">export OPENAI_BASE_URL="${esc(base)}"
export OPENAI_API_KEY="sk-hp-你的密钥"

curl "$OPENAI_BASE_URL/chat/completions" \\
  -H "Authorization: Bearer $OPENAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${esc(example)}",
    "messages": [{"role": "user", "content": "用三句话介绍你自己"}],
    "stream": true
  }'</pre>
      </div>

      <div class="pane" id="pane-py">
        <div class="codehead"><button class="copy" data-copy-target="code-py" type="button">复制</button></div>
        <pre class="code" id="code-py"># pip install openai
from openai import OpenAI

client = OpenAI(
    base_url="${esc(base)}",
    api_key="sk-hp-你的密钥",
)

stream = client.chat.completions.create(
    model="${esc(example)}",
    messages=[{"role": "user", "content": "用三句话介绍你自己"}],
    stream=True,
)

for chunk in stream:
    print(chunk.choices[0].delta.content or "", end="", flush=True)</pre>
      </div>

      <div class="pane" id="pane-node">
        <div class="codehead"><button class="copy" data-copy-target="code-node" type="button">复制</button></div>
        <pre class="code" id="code-node">// npm i openai
import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${esc(base)}",
  apiKey: "sk-hp-你的密钥",
});

const stream = await client.chat.completions.create({
  model: "${esc(example)}",
  messages: [{ role: "user", content: "用三句话介绍你自己" }],
  stream: true,
});

for await (const part of stream) {
  process.stdout.write(part.choices[0]?.delta?.content || "");
}</pre>
      </div>

      <div class="pane" id="pane-anthropic">
        <div class="codehead"><button class="copy" data-copy-target="code-anthropic" type="button">复制</button></div>
        <pre class="code" id="code-anthropic"># pip install anthropic
from anthropic import Anthropic

client = Anthropic(
    base_url="${esc(root)}",
    api_key="sk-hp-你的密钥",
)

msg = client.messages.create(
    model="${esc(example)}",
    max_tokens=1024,
    messages=[{"role": "user", "content": "用三句话介绍你自己"}],
)
print(msg.content[0].text)</pre>
      </div>

      <div class="pane" id="pane-claude">
        <div class="codehead"><button class="copy" data-copy-target="code-claude" type="button">复制</button></div>
        <pre class="code" id="code-claude"># 在终端里设置两个环境变量，再照常运行 claude
export ANTHROPIC_BASE_URL="${esc(root)}"
export ANTHROPIC_AUTH_TOKEN="sk-hp-你的密钥"

claude</pre>
        <div class="hint">Claude Code 走 Anthropic 协议，base 填根地址，不要带 <code>/v1</code>。</div>
      </div>

      <div class="pane" id="pane-cursor">
        <pre class="code">1. 打开 Cursor → Settings → Models
2. 在 OpenAI API Key 里填入：sk-hp-你的密钥
3. 打开 Override OpenAI Base URL，填：${esc(base)}
4. 点 Add model，手动输入模型名（例如 ${esc(example)}），保存后即出现在模型列表</pre>
        <div class="hint">Cursor 的 Base URL 需要带 <code>/v1</code>；自定义模型必须先在下面的模型广场里确认存在。</div>
      </div>

      <div class="pane" id="pane-cherry">
        <pre class="code">1. 设置 → 模型服务 → 添加提供商 → 类型选 OpenAI
2. API 地址填：${esc(root)}      （根地址，系统会自动补 /v1）
3. API 密钥填：sk-hp-你的密钥
4. 点「获取模型列表」或手动添加模型，然后设为默认助手模型</pre>
        <div class="hint">Cherry Studio 填根地址，和 Cursor 的填法不同，别把 <code>/v1</code> 重复写进去。</div>
      </div>
    </div>
  </section>

  <section class="sec" id="price">
    <div class="sec-head">
      <div class="eyebrow2">Pricing</div>
      <h2>计费透明，先免费用再决定</h2>
      <p>所有价格以「点」为单位，1 点 = 平台额度。新用户注册即送每日额度，按东八区自然日重置，用满后自动转为扣余额。</p>
    </div>
    <div class="price-grid">
      <div class="plan">
        <h3>免费体验</h3>
        <div class="amount">¥0<small>/ 永久</small></div>
        <div class="sub">${dailyFree ? '每日 ' + fmtInt(dailyFree) + ' 点额度自动到账' : '按量计费，无月费'}</div>
        <ul>
          ${dailyFree && dailyEq ? `<li>每日 ${fmtInt(dailyFree)} 点 ≈ ${esc(dailyEq)}</li>` : '<li>注册即可调用全部模型</li>'}
          <li>${freeCount ? fmtInt(freeCount) + ' 个免费模型不扣额度' : '每日额度用满后按量扣余额'}</li>
          <li>三种协议、流式输出全开</li>
          <li>失败请求不计费</li>
        </ul>
      </div>
      <div class="plan hot">
        <div class="badge">推荐</div>
        <h3>按量计费</h3>
        <div class="amount">${esc(priceLine(def))}</div>
        <div class="sub">用多少扣多少，余额长期有效</div>
        <ul>
          <li>与 App 共用同一份余额</li>
          <li>卡密充值，随兑随用</li>
          <li>每日额度先抵扣，超出才扣余额</li>
          <li>后台可查每一笔调用流水</li>
        </ul>
      </div>
      <div class="plan">
        <h3>卡密充值</h3>
        <div class="amount">即兑即用</div>
        <div class="sub">额度、会员、存储都能兑</div>
        <ul>
          <li>App「设置 → 卡密兑换」输入兑换码</li>
          <li>兑换后额度立刻到账</li>
          <li>不绑卡、不订阅、不自动续费</li>
          <li>余额不足时 App 与中转站同步暂停</li>
        </ul>
      </div>
    </div>

    <h3 style="font-size:15px;margin:30px 0 12px">计费规则</h3>
    ${pricingTableHtml(pricing)}
  </section>

  <section class="sec" id="faq">
    <div class="sec-head">
      <div class="eyebrow2">FAQ</div>
      <h2>常见问题</h2>
    </div>
    <details open><summary>需要海外信用卡或者翻墙吗？</summary><p>都不需要。Base URL 在国内可直连，注册和充值都在站内完成，付费走卡密，不绑卡。</p></details>
    <details><summary>密钥在哪里生成？丢了怎么办？</summary><p>登录后进入「用户中心 → API 密钥」新建，明文只显示一次。丢了无法找回，吊销后重新生成一把即可，旧密钥立刻失效。</p></details>
    <details><summary>中转站和 App 的额度是分开的吗？</summary><p>不是。两边消耗同一个余额，App 里看到的余额就是中转站可用的余额。余额不足时两边会同时停下，兑换或充值后立刻恢复。</p></details>
    <details><summary>支持流式输出和工具调用吗？</summary><p>流式（SSE）原生支持。请求参数会透传给上游，tools / tool_choice 这类能力取决于所选模型本身支持到什么程度，具体以模型实际返回为准。</p></details>
    <details><summary>请求失败了会扣钱吗？</summary><p>不会。上游报错、超时、空回复都不扣额度也不写流水。只有正常返回结果的请求才计费。</p></details>
    ${freeCount ? '<details><summary>免费模型为什么偶尔要排队？</summary><p>免费模型的并发是有上限的，高峰期需要短暂排队（一般几十秒内）。付费模型不受这个限制。如果任务比较急，换一个按量计费的模型即可。</p></details>' : `<details><summary>每日额度怎么计算？</summary><p>按东八区自然日统计，每天 0 点重置，每个账号 ${fmtInt(dailyFree)} 点。调用时先扣这份额度，用满后自动转为扣余额，不会中断服务。</p></details>`}
    <details><summary>有并发限制吗？</summary><p>按模型配置。个别成本较高的模型会限制同时进行的请求数，超出时会排队等待或提示换模型，不会直接报错扣费。</p></details>
  </section>

  <div class="cta">
    <div>
      <h2>现在注册，五分钟接上第一个模型</h2>
      <p>注册即得每日 ${fmtInt(dailyFree)} 点额度，全部模型都能用；额度用完自动转扣余额。</p>
    </div>
    <div style="display:flex;gap:12px;flex-wrap:wrap">
      <a class="btn btn-primary" href="/account">免费注册</a>
      <a class="btn btn-ghost" href="/account">登录用户中心</a>
    </div>
  </div>
</div>

<div class="wrap">
  <footer>
    <div>DeepSeek Harness Pro · 荒废云工作室</div>
    <div><a href="/">首页</a><a href="/account">用户中心</a><a href="/health">接口状态</a></div>
  </footer>
</div>

<script>
(function () {
  // 复制：优先读目标节点的纯文本，保证复制到的是干净代码
  function copyText(text, btn) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = '已复制';
      btn.className = btn.className.replace(' ok', '') + ' ok';
      setTimeout(function () {
        btn.textContent = old;
        btn.className = btn.className.replace(' ok', '');
      }, 1500);
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  var copyBtns = document.querySelectorAll('[data-copy], [data-copy-target]');
  Array.prototype.forEach.call(copyBtns, function (btn) {
    btn.addEventListener('click', function () {
      var sel = btn.getAttribute('data-copy-target');
      var text = '';
      if (sel) {
        var node = document.getElementById(sel);
        text = node ? node.textContent : '';
      } else {
        text = btn.getAttribute('data-copy') || '';
      }
      var baseUrl = btn.getAttribute('data-base');
      if (baseUrl && text.indexOf('$BASE') >= 0) {
        text = text.split('$BASE').join(baseUrl);
      }
      if (text) copyText(text, btn);
    });
  });

  // 代码 Tab
  var tabs = document.querySelectorAll('.tab');
  Array.prototype.forEach.call(tabs, function (tab) {
    tab.addEventListener('click', function () {
      var name = tab.getAttribute('data-tab');
      Array.prototype.forEach.call(tabs, function (t) { t.className = t.className.replace(' on', ''); });
      tab.className += ' on';
      var panes = document.querySelectorAll('.pane');
      Array.prototype.forEach.call(panes, function (p) { p.className = p.className.replace(' on', ''); });
      var pane = document.getElementById('pane-' + name);
      if (pane) pane.className += ' on';
    });
  });

  // 模型搜索 / 仅免费
  var search = document.getElementById('mSearch');
  var rows = document.querySelectorAll('#mList .mrow');
  var count = document.getElementById('mCount');
  var chips = document.querySelectorAll('.chip');
  var onlyFree = false;
  var total = rows.length;

  function apply() {
    var q = (search && search.value || '').trim().toLowerCase();
    var shown = 0;
    Array.prototype.forEach.call(rows, function (row) {
      var name = row.getAttribute('data-name') || '';
      var free = row.getAttribute('data-free') === '1';
      var ok = (!q || name.indexOf(q) >= 0) && (!onlyFree || free);
      row.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    if (count) {
      count.textContent = q || onlyFree
        ? '筛选出 ' + shown + ' 个模型' + (onlyFree ? '（仅免费）' : '')
        : '共 ' + total + ' 个模型';
    }
  }

  if (search) search.addEventListener('input', apply);
  Array.prototype.forEach.call(chips, function (chip) {
    chip.addEventListener('click', function () {
      Array.prototype.forEach.call(chips, function (c) { c.className = c.className.replace(' on', ''); });
      chip.className += ' on';
      onlyFree = chip.getAttribute('data-filter') === 'free';
      apply();
    });
  });
})();
</script>
</body>
</html>`;
}

/** 往首页 HTML 里插：公告条 + 导航项 + 中转站区块。 */
export function injectLanding(html, notices, relayInfo) {
  let out = html;
  out = out.replace('</head>', LANDING_CSS + '</head>');
  // 公告条放在 hero 之前、导航之后
  out = out.replace('<header class="hero"', noticeBarHtml(notices) + '<header class="hero"');
  // 导航加「中转站」
  out = out.replace(
    '<a href="#faq">',
    '<a href="#relay">中转站</a><a href="#faq">',
  );
  // 首屏按钮区加「AI 中转站」入口：首页最显眼的位置就能进独立页
  out = out.replace(
    '<a href="#guide" class="btn btn-ghost">查看使用教程</a>',
    '<a href="/ai" class="btn btn-ghost">AI 中转站</a><a href="#guide" class="btn btn-ghost">查看使用教程</a>',
  );
  // 中转站区块放在下载区之前
  out = out.replace('<section id="download">', relaySectionHtml(relayInfo) + '<section id="download">');
  return out;
}

// ------------------------------------------------------------- 后台注入

const NOTICE_PAGE = `
      <!-- 网站公告 -->
      <section class="page" data-page="notice">
        <div class="page-head"><h2>网站公告</h2><p>发布后立刻显示在首页顶部，不用发版。和「软件配置」里的启动公告不同：那个是 App 内的弹窗，这里只管网页。</p></div>
        <div class="card">
          <h3>发布新公告</h3>
          <div class="grid2">
            <div class="field"><label>标题</label><span class="desc">一行话说清重点。</span><input id="ntTitle" placeholder="例如：AI 中转站上线，注册送 5000 额度"></div>
            <div class="field"><label>样式</label><span class="desc">决定首页横幅的颜色。</span><select id="ntLevel"><option value="info">普通（蓝）</option><option value="ok">好消息（绿）</option><option value="warn">提醒（黄）</option><option value="danger">重要（粉）</option></select></div>
            <div class="field"><label>开始时间</label><span class="desc">留空表示立即生效。</span><input id="ntStart" type="datetime-local"></div>
            <div class="field"><label>结束时间</label><span class="desc">留空表示一直显示。</span><input id="ntEnd" type="datetime-local"></div>
          </div>
          <div class="field"><label>正文</label><span class="desc">支持换行，展示在标题下方。</span><textarea id="ntBody" spellcheck="false" style="min-height:110px" placeholder="补充说明…"></textarea></div>
          <div class="grid2">
            <div class="field"><label>置顶</label><span class="desc">置顶的排在首页最前。</span><select id="ntPinned"><option value="0">不置顶</option><option value="1">置顶</option></select></div>
            <div class="field"><label>状态</label><span class="desc">关闭后首页立刻不显示。</span><select id="ntEnabled"><option value="1">启用</option><option value="0">停用</option></select></div>
          </div>
          <div class="actions"><button class="btn" id="ntSave">发布公告</button></div>
        </div>
        <div class="card">
          <h3>全部公告</h3>
          <div id="ntList"><div class="empty">加载中…</div></div>
        </div>
      </section>`;

const PROMO_PAGE = `
      <!-- 限时活动 -->
      <section class="page" data-page="promo">
        <div class="page-head"><h2>限时活动</h2><p>限时免费 / 限时减免。活动期间 AI 调用按规则结算，结束后自动恢复原价，不需要手动关。</p></div>
        <div class="card">
          <h3>新建活动</h3>
          <div class="grid2">
            <div class="field"><label>活动名称</label><span class="desc">显示在首页横幅上。</span><input id="prName" placeholder="例如：双十二全场三折"></div>
            <div class="field"><label>类型</label><span class="desc">免费 = 不扣额度；减免 = 打折结算。</span><select id="prKind"><option value="discount">限时减免（打折）</option><option value="free">限时免费</option></select></div>
            <div class="field"><label>折扣</label><span class="desc">只对「减免」有效：50 = 五折，10 = 一折。</span><input id="prValue" type="number" min="1" max="100" value="50"></div>
            <div class="field"><label>范围</label><span class="desc">影响哪些消费。</span><select id="prScope"><option value="ai">AI 调用</option><option value="all">全站</option></select></div>
            <div class="field"><label>开始时间</label><span class="desc">必填。</span><input id="prStart" type="datetime-local"></div>
            <div class="field"><label>结束时间</label><span class="desc">必填，到点自动失效。</span><input id="prEnd" type="datetime-local"></div>
          </div>
          <div class="field"><label>备注</label><span class="desc">内部说明，不对外展示。</span><input id="prNote" placeholder="例如：拉新活动"></div>
          <div class="actions"><button class="btn" id="prSave">创建活动</button></div>
        </div>
        <div class="card">
          <h3>全部活动</h3>
          <div id="prList"><div class="empty">加载中…</div></div>
        </div>
      </section>`;

const ADMIN_EXTRAS_JS = `
<script>
(function(){
  function q(id){return document.getElementById(id)}
  function api(path,opt){return fetch(path,Object.assign({credentials:'include',headers:{'content-type':'application/json'}},opt||{})).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||('HTTP '+r.status));return j})})}
  function toast(msg,bad){if(window.toast)return window.toast(msg,bad);alert(msg)}
  function local(sec){if(!sec)return '';var d=new Date(sec*1000);function p(n){return String(n).padStart(2,'0')}return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes())}
  function epoch(v){if(!v)return null;var t=new Date(v).getTime();return Number.isFinite(t)?Math.floor(t/1000):null}

  // ---------- 公告 ----------
  var NOTICES=[];
  function loadNotices(){
    api('/admin/api/notices').then(function(d){NOTICES=d.notices||[];renderNotices()}).catch(function(e){q('ntList').innerHTML='<div class="empty">'+e.message+'</div>'})
  }
  function renderNotices(){
    if(!NOTICES.length){q('ntList').innerHTML='<div class="empty">还没有公告。</div>';return}
    var h='<div style="display:flex;flex-direction:column;gap:10px">';
    NOTICES.forEach(function(n){
      var state=n.enabled?'<span style="color:#37d399">显示中</span>':'<span style="color:#9aa7c2">已停用</span>';
      h+='<div style="border:1px solid rgba(255,255,255,.10);border-radius:12px;padding:12px 14px">'
        +'<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">'
        +'<div><b>'+esc(n.title)+'</b>'+(n.pinned?' <span style="font-size:11px;color:#ffc454">置顶</span>':'')+'</div>'
        +'<div style="font-size:12px;white-space:nowrap">'+state+'</div></div>'
        +(n.body?'<div style="color:#9aa7c2;font-size:13px;margin-top:4px;white-space:pre-wrap">'+esc(n.body)+'</div>':'')
        +'<div style="color:#6f7d99;font-size:12px;margin-top:6px">'+(n.startsAt?('生效 '+local(n.startsAt).replace('T',' ')):'立即生效')+(n.endsAt?(' · 至 '+local(n.endsAt).replace('T',' ')):' · 长期')+'</div>'
        +'<div style="margin-top:8px;display:flex;gap:8px">'
        +'<button class="btn ghost sm" data-nt-toggle="'+n.id+'">'+(n.enabled?'停用':'启用')+'</button>'
        +'<button class="btn ghost sm" data-nt-pin="'+n.id+'">'+(n.pinned?'取消置顶':'置顶')+'</button>'
        +'<button class="btn ghost sm" data-nt-del="'+n.id+'" style="color:#ff7ac6">删除</button>'
        +'</div></div>';
    });
    h+='</div>';
    q('ntList').innerHTML=h;
    q('ntList').querySelectorAll('[data-nt-toggle]').forEach(function(b){b.addEventListener('click',function(){
      var n=NOTICES.find(function(x){return String(x.id)===b.getAttribute('data-nt-toggle')});
      api('/admin/api/notices/'+n.id,{method:'PUT',body:JSON.stringify({enabled:!n.enabled})}).then(function(){toast('已更新');loadNotices()}).catch(function(e){toast(e.message,true)})
    })});
    q('ntList').querySelectorAll('[data-nt-pin]').forEach(function(b){b.addEventListener('click',function(){
      var n=NOTICES.find(function(x){return String(x.id)===b.getAttribute('data-nt-pin')});
      api('/admin/api/notices/'+n.id,{method:'PUT',body:JSON.stringify({pinned:!n.pinned})}).then(function(){toast('已更新');loadNotices()}).catch(function(e){toast(e.message,true)})
    })});
    q('ntList').querySelectorAll('[data-nt-del]').forEach(function(b){b.addEventListener('click',function(){
      if(!confirm('确定删除这条公告？'))return;
      api('/admin/api/notices/'+b.getAttribute('data-nt-del'),{method:'DELETE'}).then(function(){toast('已删除');loadNotices()}).catch(function(e){toast(e.message,true)})
    })});
  }
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

  var ntSave=q('ntSave');
  if(ntSave)ntSave.addEventListener('click',function(){
    var body={title:q('ntTitle').value,body:q('ntBody').value,level:q('ntLevel').value,pinned:q('ntPinned').value==='1',enabled:q('ntEnabled').value==='1',startsAt:epoch(q('ntStart').value),endsAt:epoch(q('ntEnd').value)};
    api('/admin/api/notices',{method:'POST',body:JSON.stringify(body)}).then(function(){toast('已发布');q('ntTitle').value='';q('ntBody').value='';loadNotices()}).catch(function(e){toast(e.message,true)})
  });

  // ---------- 活动 ----------
  var PROMOS=[];
  function loadPromos(){
    api('/admin/api/promos').then(function(d){PROMOS=d.promos||[];renderPromos()}).catch(function(e){q('prList').innerHTML='<div class="empty">'+e.message+'</div>'})
  }
  function renderPromos(){
    if(!PROMOS.length){q('prList').innerHTML='<div class="empty">还没有活动。</div>';return}
    var now=Math.floor(Date.now()/1000);
    var h='<div style="display:flex;flex-direction:column;gap:10px">';
    PROMOS.forEach(function(p){
      var live=p.enabled&&p.startsAt<=now&&p.endsAt>=now;
      var label=p.kind==='free'?'限时免费':('限时 '+(p.value/10).toFixed(1).replace(/\\.0$/,'')+' 折');
      h+='<div style="border:1px solid rgba(255,255,255,.10);border-radius:12px;padding:12px 14px">'
        +'<div style="display:flex;justify-content:space-between;gap:10px"><b>'+esc(p.name)+'</b>'
        +'<span style="font-size:12px;color:'+(live?'#37d399':'#9aa7c2')+'">'+(live?'进行中':(p.enabled?'未开始/已结束':'已停用'))+'</span></div>'
        +'<div style="color:#9aa7c2;font-size:13px;margin-top:4px">'+label+' · 范围 '+(p.scope==='all'?'全站':'AI 调用')+'</div>'
        +'<div style="color:#6f7d99;font-size:12px;margin-top:4px">'+local(p.startsAt).replace('T',' ')+' → '+local(p.endsAt).replace('T',' ')+'</div>'
        +'<div style="margin-top:8px;display:flex;gap:8px">'
        +'<button class="btn ghost sm" data-pr-toggle="'+p.id+'">'+(p.enabled?'停用':'启用')+'</button>'
        +'<button class="btn ghost sm" data-pr-del="'+p.id+'" style="color:#ff7ac6">删除</button>'
        +'</div></div>';
    });
    h+='</div>';
    q('prList').innerHTML=h;
    q('prList').querySelectorAll('[data-pr-toggle]').forEach(function(b){b.addEventListener('click',function(){
      var p=PROMOS.find(function(x){return String(x.id)===b.getAttribute('data-pr-toggle')});
      api('/admin/api/promos/'+p.id,{method:'PUT',body:JSON.stringify({enabled:!p.enabled})}).then(function(){toast('已更新');loadPromos()}).catch(function(e){toast(e.message,true)})
    })});
    q('prList').querySelectorAll('[data-pr-del]').forEach(function(b){b.addEventListener('click',function(){
      if(!confirm('确定删除这个活动？'))return;
      api('/admin/api/promos/'+b.getAttribute('data-pr-del'),{method:'DELETE'}).then(function(){toast('已删除');loadPromos()}).catch(function(e){toast(e.message,true)})
    })});
  }
  var prSave=q('prSave');
  if(prSave)prSave.addEventListener('click',function(){
    var body={name:q('prName').value,kind:q('prKind').value,value:Number(q('prValue').value)||50,scope:q('prScope').value,startsAt:epoch(q('prStart').value),endsAt:epoch(q('prEnd').value),note:q('prNote').value};
    api('/admin/api/promos',{method:'POST',body:JSON.stringify(body)}).then(function(){toast('已创建');q('prName').value='';loadPromos()}).catch(function(e){toast(e.message,true)})
  });

  document.querySelectorAll('#nav button').forEach(function(b){
    var p=b.getAttribute('data-page');
    if(p==='notice')b.addEventListener('click',loadNotices);
    if(p==='promo')b.addEventListener('click',loadPromos);
  });
})();
</script>`;

/** 往后台 HTML 里插：导航项 + 两个页面 + 脚本。 */
export function injectAdmin(html) {
  let out = html;
  out = out.replace(
    '<button data-page="ai">',
    '<button data-page="notice">网站公告<small>首页展示的站内通知</small></button>\n      <button data-page="promo">限时活动<small>限时免费、限时减免</small></button>\n      <button data-page="ai">',
  );
  out = out.replace('      <!-- AI -->', NOTICE_PAGE + PROMO_PAGE + '\n\n      <!-- AI -->');
  out = out.replace('</body>', ADMIN_EXTRAS_JS + '</body>');
  // 计费页要放在最后注入：它的锚点（promo 按钮、网站公告区块）是上面刚插进去的。
  return injectPricingAdmin(out);
}

// ------------------------------------------------------------- 后台：计费规则

const PRICING_PAGE = `
      <!-- 计费规则 -->
      <section class="page" data-page="pricing">
        <div class="page-head"><h2>计费规则</h2><p>按单个模型或整个分组单独定价，优先级高于「AI 与计费」里的统一标准。规则只影响扣费，不影响能否调用。</p></div>
        <div class="card">
          <h3>新建规则</h3>
          <div class="grid2">
            <div class="field"><label>规则名称</label><span class="desc">只给后台看，例如「DeepSeek 官方线」。</span><input id="pgName" placeholder="DeepSeek 官方线"></div>
            <div class="field"><label>类型</label><span class="desc">单模型按精确名匹配；分组支持 * 通配。</span><select id="pgKind"><option value="model">单模型</option><option value="group">分组</option></select></div>
            <div class="field"><label>计费方式</label><span class="desc">继承 = 用统一标准。</span><select id="pgMode"><option value="inherit">继承统一标准</option><option value="per_request">按次</option><option value="per_token">按量（token）</option><option value="per_time">按时长</option><option value="free">免费</option></select></div>
            <div class="field"><label>优先级</label><span class="desc">数值大的先匹配，默认 0。</span><input id="pgPriority" value="0" inputmode="numeric"></div>
          </div>
          <div class="field"><label>匹配模型</label><span class="desc">一行一个，或用逗号分隔。分组可写 deepseek-*、claude-3-* 这样的通配。</span><textarea id="pgPattern" spellcheck="false" style="min-height:88px" placeholder="deepseek-chat&#10;deepseek-reasoner"></textarea></div>
          <div class="grid2">
            <div class="field"><label>按次单价（点）</label><span class="desc">「按次」时每次请求扣多少。</span><input id="pgPerReq" value="1" inputmode="decimal"></div>
            <div class="field"><label>每 N tokens 单价（点）</label><span class="desc">「按量」时 (tokens / N) * 单价。</span><input id="pgTokPrice" value="0" inputmode="decimal"></div>
            <div class="field"><label>token 单位</label><span class="desc">通常 1000。</span><input id="pgTokUnit" value="1000" inputmode="numeric"></div>
            <div class="field"><label>每 N 秒单价（点）</label><span class="desc">「按时长」时 (秒 / N) * 单价。</span><input id="pgTimePrice" value="0" inputmode="decimal"></div>
            <div class="field"><label>时长单位（秒）</label><span class="desc">通常 60。</span><input id="pgTimeUnit" value="60" inputmode="numeric"></div>
            <div class="field"><label>状态</label><span class="desc">停用后立刻回落到统一标准。</span><select id="pgEnabled"><option value="1">启用</option><option value="0">停用</option></select></div>
          </div>
          <div class="field"><label>备注</label><span class="desc">内部说明，不对外展示。</span><input id="pgNote" placeholder="例如：高价模型单独计价"></div>
          <div class="actions"><button class="btn" id="pgSave">保存规则</button></div>
        </div>
        <div class="card">
          <h3>全部规则</h3>
          <p class="lead">同一个模型被多条规则命中时：单模型规则优先，其次看优先级。</p>
          <div id="pgList"><div class="empty">加载中…</div></div>
        </div>
        <div class="card">
          <h3>限定用途额度</h3>
          <p class="lead">卡密可以限定「只能用于某个分组 / 某个模型」。这里能看到各范围下还没花完的额度，删除分组规则前请先确认这里为空。</p>
          <div id="pgScopes"><div class="empty">加载中…</div></div>
        </div>
      </section>`;

const PRICING_JS = `
<script>
(function(){
  function q(id){return document.getElementById(id)}
  function api(path,opt){return fetch(path,Object.assign({credentials:'include',headers:{'content-type':'application/json'}},opt||{})).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||('HTTP '+r.status));return j})})}
  function toast(msg,bad){if(window.toast)return window.toast(msg,bad);alert(msg)}
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function money(b){
    if(b.mode==='free')return '免费';
    if(b.mode==='per_token')return b.pricePerKToken+' 点 / '+b.tokenUnit+' tokens';
    if(b.mode==='per_time')return b.pricePerMinute+' 点 / '+b.timeUnitSec+' 秒';
    if(b.mode==='inherit')return '继承（'+b.perRequest+' 点/次 起）';
    return b.perRequest+' 点 / 次';
  }
  var RULES=[];
  function loadPricing(){
    api('/admin/api/pricing').then(function(d){RULES=d.rules||[];renderRules(d.scopes||[])}).catch(function(e){
      q('pgList').innerHTML='<div class="empty">'+esc(e.message)+'</div>';
      q('pgScopes').innerHTML='<div class="empty">'+esc(e.message)+'</div>';
    });
  }
  function renderRules(scopes){
    if(!RULES.length){q('pgList').innerHTML='<div class="empty">还没有单独定价，全部按统一标准。</div>'}
    else{
      var h='<div style="display:flex;flex-direction:column;gap:10px">';
      RULES.forEach(function(r){
        var m=r.mode==='inherit'?{mode:'inherit',perRequest:r.perRequest,pricePerKToken:r.pricePerKToken,tokenUnit:r.tokenUnit,pricePerMinute:r.pricePerMinute,timeUnitSec:r.timeUnitSec}:{mode:r.mode,perRequest:r.perRequest,pricePerKToken:r.pricePerKToken,tokenUnit:r.tokenUnit,pricePerMinute:r.pricePerMinute,timeUnitSec:r.timeUnitSec};
        h+='<div style="border:1px solid rgba(255,255,255,.10);border-radius:12px;padding:12px 14px">'
          +'<div style="display:flex;justify-content:space-between;gap:10px"><b>'+esc(r.name)+'</b>'
          +'<span style="font-size:12px;color:'+(r.enabled?'#37d399':'#9aa7c2')+'">'+(r.enabled?'启用':'停用')+'</span></div>'
          +'<div style="color:#9aa7c2;font-size:13px;margin-top:4px">'+esc(r.kind==='group'?'分组':'单模型')+' · '+esc(money(m))+' · 优先级 '+r.priority+'</div>'
          +'<div style="color:#6f7d99;font-size:12px;margin-top:4px;font-family:ui-monospace,Menlo,monospace;white-space:pre-wrap">'+esc(r.pattern)+'</div>'
          +(r.note?'<div style="color:#6f7d99;font-size:12px;margin-top:4px">'+esc(r.note)+'</div>':'')
          +'<div style="margin-top:8px;display:flex;gap:8px">'
          +'<button class="btn ghost sm" data-pg-toggle="'+r.id+'">'+(r.enabled?'停用':'启用')+'</button>'
          +'<button class="btn ghost sm" data-pg-del="'+r.id+'" style="color:#ff7ac6">删除</button>'
          +'</div></div>';
      });
      h+='</div>';
      q('pgList').innerHTML=h;
      q('pgList').querySelectorAll('[data-pg-toggle]').forEach(function(b){b.addEventListener('click',function(){
        var r=RULES.find(function(x){return x.id===b.getAttribute('data-pg-toggle')});
        api('/admin/api/pricing/'+r.id,{method:'PUT',body:JSON.stringify({enabled:!r.enabled})}).then(function(){toast('已更新');loadPricing()}).catch(function(e){toast(e.message,true)})
      })});
      q('pgList').querySelectorAll('[data-pg-del]').forEach(function(b){b.addEventListener('click',function(){
        if(!confirm('删除这条规则？删除后该模型回落到统一标准。'))return;
        api('/admin/api/pricing/'+b.getAttribute('data-pg-del'),{method:'DELETE'}).then(function(){toast('已删除');loadPricing()}).catch(function(e){toast(e.message,true)})
      })});
    }
    if(!scopes.length){q('pgScopes').innerHTML='<div class="empty">还没有限定额度。</div>';return}
    var t='<div style="display:flex;flex-direction:column;gap:8px">';
    scopes.forEach(function(s){
      t+='<div style="display:flex;justify-content:space-between;border:1px solid rgba(255,255,255,.10);border-radius:10px;padding:9px 12px;font-size:13px">'
        +'<span style="font-family:ui-monospace,Menlo,monospace">'+esc(s.scope)+'</span>'
        +'<span>'+s.balance+' 点 · '+s.users+' 人</span></div>';
    });
    t+='</div>';
    q('pgScopes').innerHTML=t;
  }
  var save=q('pgSave');
  if(save)save.addEventListener('click',function(){
    var body={
      name:q('pgName').value,kind:q('pgKind').value,pattern:q('pgPattern').value,
      mode:q('pgMode').value,priority:Number(q('pgPriority').value)||0,
      perRequest:Number(q('pgPerReq').value)||0,
      pricePerKToken:Number(q('pgTokPrice').value)||0,
      tokenUnit:Number(q('pgTokUnit').value)||1000,
      pricePerMinute:Number(q('pgTimePrice').value)||0,
      timeUnitSec:Number(q('pgTimeUnit').value)||60,
      enabled:q('pgEnabled').value==='1',note:q('pgNote').value
    };
    api('/admin/api/pricing',{method:'POST',body:JSON.stringify(body)}).then(function(){toast('已保存');q('pgName').value='';q('pgPattern').value='';loadPricing()}).catch(function(e){toast(e.message,true)})
  });
  document.querySelectorAll('#nav button').forEach(function(b){
    if(b.getAttribute('data-page')==='pricing')b.addEventListener('click',loadPricing);
  });
})();
</script>`;

/** 往后台 HTML 里插：计费规则页。 */
export function injectPricingAdmin(html) {
  let out = html;
  out = out.replace(
    '<button data-page="promo">',
    '<button data-page="pricing">计费规则<small>按模型 / 分组单独定价</small></button>\n      <button data-page="promo">',
  );
  out = out.replace('      <!-- 网站公告 -->', PRICING_PAGE + '\n      <!-- 网站公告 -->');
  out = out.replace('</body>', PRICING_JS + '</body>');
  return out;
}

// ------------------------------------------------------------- 用户中心

/**
 * 用户中心：登录/注册、余额与每日赠送、用量趋势、模型排行、调用日志、
 * API 密钥、卡密兑换、中转站接入信息与价目表。
 *
 * 参考开放平台的做法：进来第一眼看到「还剩多少钱、今天花了多少、
 * 钱花在哪个模型上、最近一次调用成功没有」，而不是只有四个数字。
 * 数据来自 /api/account/summary（一次请求），日志翻页走 /api/account/logs。
 */
export function accountPageHtml(origin) {
  const base = esc(origin || '');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b1220">
<title>用户中心 · DeepSeek Harness Pro</title>
<link rel="icon" href="/favicon.ico">
<style>
:root{--bg:#070b16;--card:rgba(255,255,255,.045);--line:rgba(255,255,255,.10);--txt:#e8edf7;--muted:#9aa7c2;--brand:#4da3ff;--ok:#18a058;--warn:#f0a020;--bad:#e5534b}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--txt);line-height:1.7;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(900px 600px at 12% -5%,rgba(77,163,255,.18),transparent 60%),radial-gradient(760px 560px at 92% 8%,rgba(124,107,255,.16),transparent 60%),linear-gradient(180deg,#070b16,#0a1120)}
.wrap{max-width:1020px;margin:0 auto;padding:0 20px}
nav{padding:18px 0;border-bottom:1px solid var(--line)}
nav .wrap{display:flex;justify-content:space-between;align-items:center}
nav a{color:var(--txt);text-decoration:none;font-size:14px}
nav .brand{font-weight:700}
nav .links{display:flex;gap:18px}
nav .links a{color:var(--muted)}
nav .links a.on{color:var(--txt)}
h1{font-size:24px;margin:0;line-height:1.35}
h2{font-size:15.5px;margin:0 0 3px}
h3{font-size:13.5px;margin:0 0 2px;color:var(--txt)}
.sub{color:var(--muted);font-size:13px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin:16px 0}
.card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px}
.card-head h2{margin:0}
.pagehead{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:26px 0 4px;flex-wrap:wrap}
.pagehead .acts{display:flex;gap:8px;flex-wrap:wrap}
.auth{max-width:400px;margin:10vh auto}
.tabs{display:flex;gap:8px;margin-bottom:14px}
.tabs button{flex:1;background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--muted);padding:9px;border-radius:10px;font-size:14px;cursor:pointer}
.tabs button.on{background:var(--brand);border-color:var(--brand);color:#fff}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 0}
input{width:100%;margin-top:5px;background:rgba(0,0,0,.28);border:1px solid var(--line);border-radius:10px;padding:10px 12px;color:var(--txt);font-size:14px;outline:none;font-family:inherit}
input:focus{border-color:var(--brand)}
.btn{display:inline-block;border:0;border-radius:10px;padding:10px 16px;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;color:#fff;background:linear-gradient(135deg,#4da3ff,#7c6bff);font-family:inherit;white-space:nowrap}
.btn.sm{padding:6px 12px;font-size:12.5px;border-radius:8px}
.btn.ghost{background:rgba(255,255,255,.06);border:1px solid var(--line);color:var(--txt)}
.btn.danger{background:rgba(229,83,75,.16);border:1px solid rgba(229,83,75,.4);color:#ffb4ae}
.btn[disabled]{opacity:.55;cursor:default}
.wide{width:100%;margin-top:16px}
.err{color:#ff9b94;font-size:13px;min-height:20px;margin-top:8px}
.hint{color:var(--muted);font-size:13px}
/* .btn 之类的类自带 display，会盖掉浏览器对 [hidden] 的默认样式，这里补回来。 */
[hidden]{display:none!important}
/* ---- 余额主卡 ---- */
.balc{position:relative;display:grid;grid-template-columns:1.1fr 1fr;gap:20px;margin:18px 0 14px;padding:22px 24px;border-radius:20px;overflow:hidden;
  background:linear-gradient(135deg,rgba(77,163,255,.15),rgba(124,107,255,.10) 46%,rgba(255,255,255,.03));border:1px solid rgba(77,163,255,.30)}
.balc::after{content:"";position:absolute;right:-70px;top:-80px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(77,163,255,.30),transparent 70%);pointer-events:none}
.bal-main{position:relative;z-index:1}
.bal-label{font-size:12.5px;color:#a9c4e8;letter-spacing:.04em}
.bal-num{display:flex;align-items:baseline;gap:7px;margin:2px 0 4px}
.bal-num b{font-size:42px;line-height:1.1;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.bal-num em{font-style:normal;font-size:13px;color:var(--muted)}
.bal-hint{font-size:12.5px;color:#b7c6e4;min-height:20px}
/* 点数下面那行人民币估算：比点数小一号，避免和主数字抢注意力。 */
.bal-cny{font-size:15px;font-weight:600;color:#9fd2ff;letter-spacing:.01em;margin:-1px 0 6px;font-variant-numeric:tabular-nums}
.bal-cny s{color:var(--muted);font-weight:500;text-decoration:none;font-size:12px;margin-left:5px}
/* 卡片里跟在点数后面的小额折算。 */
.cny{font-style:normal;font-size:11px;font-weight:500;color:var(--muted);margin-left:5px;white-space:nowrap}
.bal-acts{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.bal-side{position:relative;z-index:1;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:10px}
.mini{background:rgba(0,0,0,.24);border:1px solid rgba(255,255,255,.09);border-radius:12px;padding:10px 12px;min-width:0}
.mini span{display:block;font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini b{display:block;font-size:17px;margin-top:1px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini b.sm{font-size:14px}
.bar{display:block;height:5px;background:rgba(255,255,255,.12);border-radius:999px;overflow:hidden;margin-top:7px}
.bar u{display:block;height:100%;background:linear-gradient(90deg,#18a058,#4dd08a);border-radius:999px;text-decoration:none;transition:width .4s}
/* ---- 指标卡 ---- */
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:12px;margin:14px 0}
.stat{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:13px 15px;min-width:0}
.stat b{display:block;font-size:21px;line-height:1.3;font-variant-numeric:tabular-nums}
.stat span{color:var(--muted);font-size:12.5px}
.stat i{display:block;font-style:normal;font-size:11.5px;color:#8ea0c2;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* ---- 图表 ---- */
.segs{display:flex;gap:6px;flex:none}
.segs button{background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--muted);font-size:12px;padding:5px 11px;border-radius:999px;cursor:pointer;font-family:inherit}
.segs button.on{background:rgba(77,163,255,.18);border-color:rgba(77,163,255,.45);color:#cfe6ff}
.chart{display:flex;align-items:flex-end;justify-content:space-between;gap:4px;height:158px;padding-top:10px}
.bcol{flex:1;min-width:0;max-width:56px;height:100%;display:flex;flex-direction:column;justify-content:flex-end}
.bcol .track{flex:1;display:flex;align-items:flex-end;border-radius:6px;transition:background .15s}
.bcol:hover .track{background:rgba(255,255,255,.05)}
.bcol .fill{width:100%;border-radius:6px 6px 3px 3px;background:linear-gradient(180deg,#66b3ff,#4d7cff);min-height:2px;transition:height .35s}
.bcol.today .fill{background:linear-gradient(180deg,#4dd08a,#18a058)}
/* 有调用但花了 0 点（走赠送额度）的那天画一条灰底：否则图上是一片空白，
   用户会以为当天没调过。 */
.bcol .fill.zero{background:rgba(154,167,194,.45)}
/* 当天一次都没调用：连底噪都不留，否则平白多出一条蓝线，看着像有数据。 */
.bcol .fill.none{min-height:0;height:0}
.bcol.today .fill.zero{background:rgba(77,208,138,.55)}
.bcol:hover .fill{filter:brightness(1.25)}
.bcol em{display:block;text-align:center;font-size:10.5px;color:var(--muted);margin-top:6px;font-style:normal;white-space:nowrap;line-height:1.4}
/* ---- 排行 ---- */
.rank{padding:11px 0;border-top:1px solid rgba(255,255,255,.06)}
.rank:first-child{border-top:0;padding-top:2px}
.rank-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:13.5px}
.rank-h b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rank-h span{color:#9fe0ff;font-variant-numeric:tabular-nums;flex:none;font-size:13px}
.rank-t{height:6px;background:rgba(255,255,255,.07);border-radius:999px;margin-top:7px;overflow:hidden}
.rank-t u{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#7c6bff,#4da3ff);transition:width .4s}
.rank-m{font-size:11.5px;color:var(--muted);margin-top:5px}
/* ---- 表格 ---- */
.tw{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:12.8px;min-width:600px}
th{text-align:left;color:var(--muted);font-weight:500;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap;font-size:11.5px}
th.r,td.r{text-align:right}
td{padding:9px 10px;border-bottom:1px solid rgba(255,255,255,.05);white-space:nowrap;font-variant-numeric:tabular-nums;color:#d5deee}
tbody tr:hover{background:rgba(255,255,255,.03)}
td.mono{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#9fe0ff}
.pill{display:inline-block;font-size:11px;padding:1px 8px;border-radius:999px;background:rgba(77,163,255,.16);color:#9fd0ff;line-height:1.7}
.pill.free{background:rgba(24,160,88,.18);color:#7fe3ad}
.pill.daily{background:rgba(240,160,32,.16);color:#ffce8a}
.pill.mute{background:rgba(255,255,255,.07);color:var(--muted)}
/* ---- 密钥 / 兑换 / 接入 ---- */
.keyrow{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-top:1px solid rgba(255,255,255,.07)}
.keyrow:first-child{border-top:0}
.keyrow b{font-size:14px;display:block}
.keyrow span{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:#9fe0ff}
.keyrow em{display:block;font-size:12px;color:var(--muted);font-style:normal}
.empty{color:var(--muted);font-size:13px;padding:12px 0;text-align:center}
code{display:block;background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:#9fe0ff;word-break:break-all}
pre{background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px;overflow:auto;font-size:12.5px;color:#c9d5ea;line-height:1.6}
.tags{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}
.tags span{font-size:12px;color:#c9d5ea;background:rgba(255,255,255,.06);border-radius:999px;padding:4px 10px}
.copy{background:rgba(255,255,255,.07);border:1px solid var(--line);color:var(--muted);border-radius:8px;font-size:11.5px;padding:3px 9px;cursor:pointer;font-family:inherit;flex:none}
.copy:hover{color:#fff;border-color:rgba(77,163,255,.5)}
.line{display:flex;align-items:center;gap:8px;margin-top:5px}
.line code{flex:1;margin:0}
.redeem-box{display:flex;gap:8px;margin-top:10px}
.redeem-box input{margin:0;flex:1}
.hist{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid rgba(255,255,255,.06);font-size:12.8px}
.hist:first-child{border-top:0}
.hist span{color:var(--muted)}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.toast{position:fixed;bottom:26px;left:50%;transform:translateX(-50%) translateY(12px);background:#111827;color:#fff;padding:10px 18px;border-radius:999px;font-size:13px;opacity:0;transition:.2s;pointer-events:none;z-index:20;border:1px solid rgba(255,255,255,.12)}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.toast.err{background:#7f2a26;border-color:rgba(229,83,75,.5)}
footer{padding:34px 0;color:#6f7d99;font-size:12.5px;text-align:center}
@media(max-width:760px){
  .balc{grid-template-columns:1fr;padding:18px}
  .bal-num b{font-size:36px}
  .grid2{grid-template-columns:1fr}
  nav .links{gap:12px;font-size:13px}
  .stats{grid-template-columns:1fr 1fr}
  .chart{height:132px}
}
/* 窄屏的日志表只留「时间 / 模型 / 计费 / 扣费」：手机上一眼看的是「花了多少」，
   token 明细可以到电脑上看。剩下的四列正好放得下，不用横向拖。 */
@media(max-width:560px){
  .card-head{flex-wrap:wrap}
  #logTable{min-width:0}
  #logTable th:nth-child(3),#logTable td:nth-child(3),
  #logTable th:nth-child(4),#logTable td:nth-child(4),
  #logTable th:nth-child(5),#logTable td:nth-child(5),
  #logTable th:nth-child(6),#logTable td:nth-child(6){display:none}
  #logTable th,#logTable td{padding:8px 6px;font-size:12px}
  #logTable td:nth-child(2){max-width:130px;overflow:hidden;text-overflow:ellipsis}
  .pagehead .acts{width:100%}
}
</style>
</head>
<body>
<nav><div class="wrap"><a class="brand" href="/">DeepSeek Harness Pro</a><div class="links"><a href="/">首页</a><a href="/ai">AI 中转站</a><a href="/account" class="on">用户中心</a></div></div></nav>
<div class="wrap">

  <section id="authView" hidden>
    <div class="card auth">
      <div class="tabs"><button id="tabLogin" class="on">登录</button><button id="tabReg">注册</button></div>
      <p class="hint" id="authHint">用平台账号登录。中转站和 App 共用同一个账号与额度。</p>
      <label>邮箱<input id="email" type="email" autocomplete="username" placeholder="you@example.com"></label>
      <label>密码<input id="pass" type="password" autocomplete="current-password" placeholder="至少 8 位"></label>
      <button class="btn wide" id="doAuth">登录</button>
      <div class="err" id="authErr"></div>
    </div>
  </section>

  <section id="appView" hidden>
    <div class="pagehead">
      <div><h1>用户中心</h1><p class="sub" id="meEmail">—</p></div>
      <div class="acts">
        <a class="btn ghost sm" href="/ai">模型广场</a>
        <button class="btn ghost sm" id="refresh">刷新</button>
        <button class="btn ghost sm" id="logout">退出登录</button>
      </div>
    </div>

    <div class="balc">
      <div class="bal-main">
        <div class="bal-label">可用余额</div>
        <div class="bal-num"><b id="stBal">—</b><em>点</em></div>
        <p class="bal-cny" id="stBalCny">≈ —</p>
        <p class="bal-hint" id="balHint">正在读取…</p>
        <div class="bal-acts">
          <button class="btn sm" id="goRedeem">兑换卡密</button>
          <a class="btn ghost sm" href="/ai">查看模型价格</a>
        </div>
      </div>
      <div class="bal-side">
        <div class="mini">
          <span>今日赠送额度</span><b id="stFreeLeft">—</b>
          <i class="bar"><u id="freeBar" style="width:0"></u></i>
        </div>
        <div class="mini"><span>今日消费</span><b id="stTodayCost">—</b></div>
        <div class="mini"><span>本月消费</span><b id="stMonthCost">—</b></div>
        <div class="mini"><span>今日调用</span><b id="stTodayCalls">—</b></div>
      </div>
    </div>

    <div class="stats" id="statRow">
      <div class="stat"><b id="stCalls">—</b><span>近 30 天调用</span><i id="stCallsSub">—</i></div>
      <div class="stat"><b id="stTokens">—</b><span>近 30 天 Token</span><i id="stTokensSub">—</i></div>
      <div class="stat"><b id="stCost">—</b><span>近 30 天消费（点）</span><i id="stCostSub">—</i></div>
      <div class="stat"><b id="stTotal">—</b><span>累计消费（点）</span><i id="stTotalSub">—</i></div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h2>用量趋势</h2><p class="sub" id="chartSub">近 14 天，按北京时间自然日统计</p></div>
        <div class="segs" id="metrics">
          <button data-m="cost" class="on">积分</button><button data-m="tokens">Token</button><button data-m="calls">次数</button>
        </div>
      </div>
      <div class="chart" id="chart"></div>
    </div>

    <div class="card">
      <div class="card-head"><div><h2>模型消耗</h2><p class="sub" id="rankSub">近 30 天，按积分从高到低</p></div></div>
      <div id="rank"><div class="empty">加载中…</div></div>
    </div>

    <div class="card">
      <div class="card-head">
        <div><h2>调用日志</h2><p class="sub">每一笔扣费都能对得上账</p></div>
        <button class="btn ghost sm" id="moreLogs" hidden>加载更多</button>
      </div>
      <div class="tw"><table id="logTable">
        <thead><tr><th>时间</th><th>模型</th><th>协议</th><th class="r">输入</th><th class="r">输出</th><th class="r">耗时</th><th>计费</th><th class="r">扣费</th></tr></thead>
        <tbody id="logBody"><tr><td colspan="8" class="empty">加载中…</td></tr></tbody>
      </table></div>
    </div>

    <div class="grid2">
      <div class="card" style="margin:0">
        <div class="card-head"><div><h2>兑换卡密</h2><p class="sub">充值额度、会员时长、存储空间</p></div></div>
        <div class="redeem-box"><input id="codeInput" placeholder="输入卡密，例如 DHP-XXXX-XXXX" autocomplete="off"><button class="btn" id="doRedeem">兑换</button></div>
        <div class="err" id="redeemErr"></div>
        <div id="redeemHist" style="margin-top:6px"></div>
      </div>
      <div class="card" style="margin:0">
        <div class="card-head"><div><h2>账户与额度</h2><p class="sub">额度与 App 共用，余额不足时两边同时停</p></div></div>
        <div id="acctInfo"><div class="empty">加载中…</div></div>
      </div>
    </div>

    <div class="card" id="keysCard">
      <div class="card-head">
        <div><h2>我的 API 密钥</h2><p class="sub">每把密钥都能调用中转站，明文只在创建时显示一次。</p></div>
        <button class="btn sm" id="newKey">新建密钥</button>
      </div>
      <div id="newKeyBox" hidden style="margin-bottom:14px">
        <p class="sub" style="margin-bottom:6px">新密钥（只显示这一次，请立刻复制保存）：</p>
        <code id="newKeyVal"></code>
        <div style="margin-top:10px;display:flex;gap:8px"><button class="btn sm" id="copyKey">复制</button><button class="btn ghost sm" id="closeKey">我已保存</button></div>
      </div>
      <div id="keyList"><div class="empty">加载中…</div></div>
    </div>

    <div class="card">
      <div class="card-head"><div><h2>接入中转站</h2><p class="sub">把地址填进任意 OpenAI / Anthropic 兼容客户端，密钥填上面生成的 sk-hp- 开头那一串。</p></div></div>
      <p class="sub">OpenAI 兼容 Base URL</p>
      <div class="line"><code id="baseUrl">—</code><button class="copy" data-copy="baseUrl">复制</button></div>
      <p class="sub" style="margin-top:12px">Anthropic 兼容 Base URL</p>
      <div class="line"><code id="anthUrl">—</code><button class="copy" data-copy="anthUrl">复制</button></div>
      <p class="sub" style="margin-top:12px">模型列表</p>
      <div class="line"><code id="modelsUrl">—</code><button class="copy" data-copy="modelsUrl">复制</button></div>
      <p class="sub" style="margin-top:14px">调用示例</p>
      <pre id="curlDemo">curl ${base}/v1/chat/completions \\
  -H "Authorization: Bearer sk-hp-你的密钥" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"glm-4.7-flash","messages":[{"role":"user","content":"你好"}]}'</pre>
    </div>

    <div class="card">
      <div class="card-head"><div><h2>模型价目表</h2><p class="sub" id="priceSub">按后台配置的计费规则实时生成</p></div></div>
      <div class="tw"><table id="priceTable">
        <thead><tr><th>模型</th><th>计费方式</th><th class="r">单价</th></tr></thead>
        <tbody id="priceBody"><tr><td colspan="3" class="empty">加载中…</td></tr></tbody>
      </table></div>
    </div>

    <p class="hint" id="footHint">额度与 App 共用：余额不足时 App 和中转站会同时停止，充值或兑换卡密后立刻恢复。</p>
  </section>
</div>
<footer>DeepSeek Harness Pro · 荒废云工作室</footer>
<div class="toast" id="toast"></div>
<script>
(function(){
  var T = localStorage.getItem('dshp_token') || '';
  var MODE = 'login';
  var DATA = null;
  var METRIC = 'cost';
  // 1 点折合多少元，来自后端 fx.pointValue；拿不到时按 1 点 = 1 分钱兜底。
  var FX = 0.01;

  /** 元金额 -> 「¥12.34」。不足一分钱时写「<¥0.01」，否则 ¥0.00 看着像免费。 */
  function cnyText(cny) {
    var v = Number(cny) || 0;
    if (!v) return '¥0.00';
    var abs = Math.abs(v);
    if (abs < 0.01) return v > 0 ? '<¥0.01' : '>-¥0.01';
    // 上千加千分位：6809.31 和 6,809.31 读起来差很多。
    var body = abs >= 1000
      ? abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : abs.toFixed(2);
    return (v < 0 ? '-¥' : '¥') + body;
  }

  /** 点 -> 「¥12.34」。unit 是 1 点折合多少元。 */
  function pointsToCny(points, unit) {
    var r = Number(unit) > 0 ? Number(unit) : 0.01;
    return cnyText((Number(points) || 0) * r);
  }
  var LOG_OFFSET = 0;
  var $ = function(id){ return document.getElementById(id); };
  function h(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function num(n){ n = Number(n) || 0; return n; }
  function fmtN(n){ n = num(n); return n.toLocaleString('zh-CN'); }
  function fmtP(n){ n = num(n); if (n === 0) return '0'; if (Math.abs(n) >= 1000) return fmtN(Math.round(n)); return (Math.round(n * 100) / 100).toString(); }
  function fmtTok(n){ n = num(n); if (n >= 1e9) return (n/1e9).toFixed(2) + 'B'; if (n >= 1e6) return (n/1e6).toFixed(1) + 'M'; if (n >= 1e3) return (n/1e3).toFixed(1) + 'k'; return String(n); }
  function dt(sec){ if (!sec) return '—'; var d = new Date(sec * 1000); return ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2) + ' ' + ('0'+d.getHours()).slice(-2) + ':' + ('0'+d.getMinutes()).slice(-2); }
  function dateOf(sec){ if (!sec) return ''; var d = new Date(sec * 1000); return d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2); }
  function mmdd(day){ return String(day || '').slice(5).replace('-', '/'); }
  function toast(msg, bad){ var t = $('toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' err' : ''); setTimeout(function(){ t.className = 'toast' + (bad ? ' err' : ''); }, 2600); }
  function msgOf(e){
    var code = e && e.code;
    if (code === 'invalid_credentials') return '邮箱或密码不正确';
    if (code === 'email_taken') return '这个邮箱已经注册过了，直接登录即可';
    if (code === 'invalid_email') return '邮箱格式不正确';
    if (code === 'invalid_password') return '密码长度不符合要求（8–72 位）';
    if (code === 'rate_limited') return '操作太频繁，请稍后再试';
    if (code === 'account_disabled') return '账号已被禁用，请联系管理员';
    if (code === 'invalid_token') return '登录已过期，请重新登录';
    if (code === 'code_not_found') return '卡密不存在，请核对是否输错';
    if (code === 'code_used' || code === 'code_used_by_me') return '这张卡密已经被用过了';
    if (code === 'code_expired') return '这张卡密已过期';
    if (code === 'code_disabled') return '这张卡密已被停用，请联系客服';
    if (code === 'redeem_disabled') return '兑换功能当前未开放';
    return (e && e.message) || '网络错误，请稍后再试';
  }
  function api(path, opt){
    opt = opt || {};
    opt.headers = Object.assign({ 'accept': 'application/json' }, opt.headers || {});
    if (opt.body && typeof opt.body !== 'string') { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(opt.body); }
    if (T) opt.headers['authorization'] = 'Bearer ' + T;
    return fetch(path, opt).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(d){
        if (!r.ok) { var e = new Error(d.message || ('HTTP ' + r.status)); e.code = d.error; throw e; }
        return d;
      });
    });
  }
  function showAuth(){ $('authView').hidden = false; $('appView').hidden = true; }
  function showApp(){ $('authView').hidden = true; $('appView').hidden = false; }

  $('tabLogin').onclick = function(){ MODE = 'login'; $('tabLogin').className = 'on'; $('tabReg').className = ''; $('doAuth').textContent = '登录'; $('authHint').textContent = '用平台账号登录。中转站和 App 共用同一个账号与额度。'; $('authErr').textContent = ''; };
  $('tabReg').onclick = function(){ MODE = 'reg'; $('tabReg').className = 'on'; $('tabLogin').className = ''; $('doAuth').textContent = '注册并登录'; $('authHint').textContent = '注册即送初始额度，注册后自动登录。'; $('authErr').textContent = ''; };

  function submitAuth(){
    var email = $('email').value.trim(), pass = $('pass').value;
    if (!email || !pass) { $('authErr').textContent = '请填写邮箱和密码'; return; }
    var btn = $('doAuth'); btn.disabled = true; $('authErr').textContent = '';
    api(MODE === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register', { method: 'POST', body: { email: email, password: pass } })
      .then(function(d){ T = d.token; localStorage.setItem('dshp_token', T); $('pass').value = ''; boot(); })
      .catch(function(e){ $('authErr').textContent = msgOf(e); })
      .then(function(){ btn.disabled = false; });
  }
  $('doAuth').onclick = submitAuth;
  $('pass').addEventListener('keydown', function(e){ if (e.key === 'Enter') submitAuth(); });

  $('logout').onclick = function(){ T = ''; localStorage.removeItem('dshp_token'); DATA = null; showAuth(); toast('已退出登录'); };
  $('refresh').onclick = function(){ boot(); toast('已刷新'); };

  // ---------------- 渲染 ----------------
  function renderBalance(d){
    var bal = num(d.balance);
    $('stBal').textContent = fmtP(bal);
    // 余额见底时用警示色：这是用户进页面最需要立刻知道的一件事。
    $('stBal').style.color = bal <= 0 ? '#ff9b94' : '';
    // 点数下面补一行人民币估算：用户对「点」没有价格直觉，对钱有。
    $('stBalCny').innerHTML = '≈ ' + pointsToCny(bal, FX) + '<s>按 1 点 ≈ ' + pointsToCny(1, FX) + ' 折算</s>';
    $('stFreeLeft').style.color = (num(d.dailyFree && d.dailyFree.cap) && num(d.dailyFree.left) <= 0) ? '#ffce8a' : '';
    var hint = [];
    var perCall = d.usage.calls ? d.usage.cost / d.usage.calls : 1;
    var perDay = d.usage.cost / 30;
    if (bal <= 0) hint.push('余额已用完，兑换卡密或充值后即可继续调用');
    else if (perDay > 0) {
      var leftDays = Math.floor(bal / perDay);
      hint.push('按近 30 天用量约还能用 ' + (leftDays > 365 ? '一年以上' : leftDays + ' 天'));
      if (perCall > 0) hint.push('约 ' + fmtN(Math.floor(bal / perCall)) + ' 次调用');
    } else {
      hint.push('还没消耗过，先去模型广场试试');
    }
    if (d.scoped && d.scoped.length) hint.push('含 ' + d.scoped.length + ' 个模型的专属额度');
    $('balHint').textContent = hint.join(' · ');

    var df = d.dailyFree || {};
    var cap = num(df.cap), left = num(df.left), used = num(df.used);
    $('stFreeLeft').textContent = cap ? (fmtP(left) + ' / ' + fmtP(cap) + ' 点') : '未开启';
    $('freeBar').style.width = cap ? Math.max(0, Math.min(100, Math.round(left / cap * 100))) + '%' : '0';
    $('stTodayCost').innerHTML = fmtP(d.today.cost) + ' 点<i class="cny">≈' + pointsToCny(d.today.cost, FX) + '</i>';
    $('stMonthCost').innerHTML = fmtP(d.month.cost) + ' 点<i class="cny">≈' + pointsToCny(d.month.cost, FX) + '</i>';
    $('stTodayCalls').textContent = fmtN(d.today.calls) + ' 次';

    $('stCalls').textContent = fmtN(d.usage.calls);
    $('stCallsSub').textContent = d.usage.freeCalls ? ('其中赠送额度抵扣 ' + fmtN(d.usage.freeCalls) + ' 次') : '全部为计费调用';
    $('stTokens').textContent = fmtTok(d.usage.tokens);
    $('stTokensSub').textContent = '输入 ' + fmtTok(d.usage.tin) + ' · 输出 ' + fmtTok(d.usage.tout);
    $('stCost').textContent = fmtP(d.usage.cost);
    // 这里是「每次」的平均价，别把总额折成钱挂上来，会算出「平均 1742 点/次 ≈¥1951」这种离谱数。
    var avgCost = d.usage.calls ? d.usage.cost / d.usage.calls : 0;
    $('stCostSub').textContent = d.usage.calls
      ? ('平均 ' + fmtP(avgCost) + ' 点 / 次 · ≈' + pointsToCny(avgCost, FX) + ' / 次')
      : '暂无数据';
    $('stTotal').textContent = fmtP(d.total.cost);
    $('stTotalSub').textContent = d.total.calls
      ? (fmtN(d.total.calls) + ' 次 · ' + fmtTok(d.total.tokens) + ' Token · ≈' + pointsToCny(d.total.cost, FX))
      : '暂无数据';
  }

  function seriesValue(it){
    if (METRIC === 'tokens') return num(it.tokens);
    if (METRIC === 'calls') return num(it.calls);
    return num(it.cost);
  }
  function renderChart(d){
    var s = d.series || [];
    var max = 0;
    for (var i = 0; i < s.length; i++) max = Math.max(max, seriesValue(s[i]));
    var box = $('chart');
    if (!s.length) { box.innerHTML = '<div class="empty" style="width:100%">暂无数据</div>'; return; }
    if (max <= 0) {
      box.innerHTML = '<div class="empty" style="width:100%">近 ' + s.length + ' 天还没有调用记录，调用一次这里就会画出柱子</div>';
      $('chartSub').textContent = mmdd(s[0].day) + ' – ' + mmdd(s[s.length - 1].day) + '（北京时间自然日）';
      return;
    }
    var todayKey = s[s.length - 1] && s[s.length - 1].day;
    var parts = [];
    for (var j = 0; j < s.length; j++){
      var it = s[j];
      var v = seriesValue(it);
      var pct = max > 0 ? Math.max(v > 0 ? 4 : 0, Math.round(v / max * 100)) : 0;
      // 按积分看，走赠送额度的那天是 0；给它留 4% 的灰条，别让那天凭空消失。
      var zero = METRIC === 'cost' && num(it.cost) === 0 && num(it.calls) > 0;
      var none = !zero && !(v > 0) && num(it.calls) === 0;
      if (zero) pct = 4;
      var tip = it.day + '：' + fmtP(it.cost) + ' 点 · ' + fmtN(it.calls) + ' 次 · ' + fmtTok(it.tokens) + ' Token';
      // 只标日号：柱子里放不下 "11/18"，月份放在副标题的区间里，不会看错年跨月。
      var label = String(it.day || '').slice(8);
      parts.push('<div class="bcol' + (it.day === todayKey ? ' today' : '') + '" title="' + h(tip) + '">'
        + '<div class="track"><div class="fill' + (zero ? ' zero' : (none ? ' none' : '')) + '" style="height:' + pct + '%"></div></div>'
        + '<em>' + h(label) + '</em></div>');
    }
    box.innerHTML = parts.join('');
    var unit = METRIC === 'tokens' ? 'Token' : (METRIC === 'calls' ? '次' : '点');
    var span = s.length ? (mmdd(s[0].day) + ' – ' + mmdd(s[s.length - 1].day)) : '';
    $('chartSub').textContent = span + '（北京时间自然日）· 峰值 ' + (METRIC === 'tokens' ? fmtTok(max) : fmtN(max)) + ' ' + unit;
  }

  function renderRank(d){
    var list = d.models || [];
    if (!list.length) { $('rank').innerHTML = '<div class="empty">近 30 天还没有调用记录</div>'; return; }
    // 全站大部分调用走赠送额度，花费是 0。这时候按积分排名会全是「0 点」，
    // 换成按调用次数排名，用户才看得出自己到底在用什么模型。
    var totalCost = 0;
    for (var i = 0; i < list.length; i++) totalCost += num(list[i].cost);
    var byCost = totalCost > 0;
    var max = 0;
    for (var j = 0; j < list.length; j++) max = Math.max(max, byCost ? num(list[j].cost) : num(list[j].calls));
    $('rankSub').textContent = byCost ? '近 30 天，按积分从高到低' : '近 30 天，按调用次数从高到低（这段时间都走了赠送额度）';
    // 只列前 8 个：一屏看完才有意义，剩下的一次调用一个模型全铺开会变成流水账。
    var shown = list.slice(0, 8);
    var html = shown.map(function(m){
      var v = byCost ? num(m.cost) : num(m.calls);
      var pct = max > 0 ? Math.max(3, Math.round(v / max * 100)) : 0;
      var val = byCost ? (fmtP(m.cost) + ' 点') : (fmtN(m.calls) + ' 次');
      return '<div class="rank"><div class="rank-h"><b>' + h(m.name || m.model) + '</b><span>' + val + '</span></div>'
        + '<div class="rank-t"><u style="width:' + pct + '%"></u></div>'
        + '<div class="rank-m">' + fmtN(m.calls) + ' 次 · ' + fmtTok(m.tokens) + ' Token'
        + (m.name && m.name !== m.model ? ' · ' + h(m.model) : '') + '</div></div>';
    }).join('');
    if (list.length > shown.length) {
      var restCalls = 0, restCost = 0;
      for (var k = shown.length; k < list.length; k++) { restCalls += num(list[k].calls); restCost += num(list[k].cost); }
      html += '<div class="rank-m" style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(255,255,255,.06);text-align:center">'
        + '其余 ' + (list.length - shown.length) + ' 个模型：' + fmtN(restCalls) + ' 次 · ' + fmtP(restCost) + ' 点</div>';
    }
    $('rank').innerHTML = html;
  }

  function modePill(mode){
    if (mode === 'free') return '<span class="pill free">免费</span>';
    if (mode === 'daily_free') return '<span class="pill daily">赠送额度</span>';
    if (mode === 'file') return '<span class="pill mute">文件</span>';
    if (mode && mode.indexOf('daily') >= 0) return '<span class="pill daily">额度+余额</span>';
    var map = { per_request: '按次', per_token: '按量', per_time: '按时长' };
    return '<span class="pill">' + h(map[mode] || mode || '计费') + '</span>';
  }
  function logRow(r){
    return '<tr><td>' + h(dt(r.at)) + '</td>'
      + '<td title="' + h(r.model) + '">' + h(r.name || r.model || '—') + '</td>'
      + '<td>' + h(r.protocol || '—') + '</td>'
      + '<td class="r">' + fmtN(r.tin) + '</td>'
      + '<td class="r">' + fmtN(r.tout) + '</td>'
      + '<td class="r">' + (r.ms ? fmtN(r.ms) + ' ms' : '—') + '</td>'
      + '<td>' + modePill(r.mode) + '</td>'
      + '<td class="r">' + fmtP(r.cost) + '</td></tr>';
  }
  function renderLogs(items, append){
    var body = $('logBody');
    if (!items || !items.length){
      if (!append) body.innerHTML = '<tr><td colspan="8" class="empty">还没有调用记录。用密钥调用一次，这里就会出现明细。</td></tr>';
      $('moreLogs').hidden = true;
      return;
    }
    var html = items.map(logRow).join('');
    if (append) body.insertAdjacentHTML('beforeend', html);
    else body.innerHTML = html;
    LOG_OFFSET += items.length;
    $('moreLogs').hidden = items.length < 20;
  }

  function renderKeys(keys){
    var box = $('keyList');
    if (!keys || !keys.length) { box.innerHTML = '<div class="empty">还没有密钥，点右上角「新建密钥」生成一把。</div>'; return; }
    box.innerHTML = keys.map(function(k){
      var state = k.revoked ? '已吊销' : (k.lastUsedAt ? '最近使用 ' + dt(k.lastUsedAt) : '尚未使用');
      var cls = k.revoked ? 'pill mute' : 'pill free';
      return '<div class="keyrow"><div><b>' + h(k.name || '默认密钥') + ' <span class="' + cls + '">' + (k.revoked ? '已吊销' : '有效') + '</span></b>'
        + '<span>' + h(k.prefix) + '…</span>'
        + '<em>' + h(state) + ' · 创建于 ' + dateOf(k.createdAt) + '</em></div>'
        + (k.revoked ? '' : '<button class="btn danger sm" data-del="' + h(k.id) + '">吊销</button>') + '</div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-del]'), function(b){
      b.onclick = function(){
        if (!confirm('吊销后使用这把密钥的程序会立刻失效，确定吗？')) return;
        api('/api/keys/' + encodeURIComponent(b.getAttribute('data-del')), { method: 'DELETE' })
          .then(function(){ toast('已吊销'); boot(); })
          .catch(function(e){ toast(msgOf(e), true); });
      };
    });
  }

  function renderAcct(d){
    var rows = [];
    rows.push(['账号', h(d.account)]);
    var m = d.membership || {};
    rows.push(['会员有效期', m.active ? (dateOf(m.until) + '（剩 ' + m.daysLeft + ' 天）') : '未开通']);
    var cap = num(d.dailyFree && d.dailyFree.cap);
    rows.push(['每日赠送额度', cap
      ? (fmtP(cap) + ' 点 / 天<i class="cny">≈' + pointsToCny(cap, FX) + '</i>，每日 0 点重置')
      : '未开启，全部按量计费']);
    rows.push(['计费模式', d.billing.mode === 'free' ? '全站免费' : (d.billing.mode === 'per_token' ? ('按量计费（' + fmtP(d.billing.pricePerKToken) + ' 点 / ' + fmtN(d.billing.tokenUnit) + ' tokens）') : ('按次计费（' + fmtP(d.billing.perRequest) + ' 点 / 次）'))]);
    if (d.scoped && d.scoped.length) {
      var sc = d.scoped.map(function(s){
        var sc2 = String(s.scope || '');
        var tag = sc2.indexOf('group:') === 0 ? '分组 ' : '模型 ';
        return tag + h(sc2.replace(/^(model|group):/, '')) + ' · ' + fmtP(s.balance) + ' 点<i class="cny">≈' + pointsToCny(s.balance, FX) + '</i>';
      }).join('<br>');
      rows.push(['限定用途额度', sc]);
    }
    rows.push(['累计调用', fmtN(d.total.calls) + ' 次']);
    $('acctInfo').innerHTML = rows.map(function(r){
      return '<div class="hist"><span>' + r[0] + '</span><div style="text-align:right;max-width:62%">' + r[1] + '</div></div>';
    }).join('');
  }

  function renderRedeem(d){
    var hist = (d.redeem && d.redeem.history) || [];
    if (!hist.length) { $('redeemHist').innerHTML = '<p class="hint" style="margin-top:8px">还没有兑换记录。</p>'; return; }
    $('redeemHist').innerHTML = hist.map(function(r){
      // 只有额度类卡密能折算成钱，天数/存储跟着换算会算出离谱的数字。
      var extra = r.kind === 'credits' ? '<i class="cny">≈' + pointsToCny(r.amount, FX) + '</i>' : '';
      return '<div class="hist"><span>' + h(dt(r.at)) + ' · ' + h(r.label) + '</span><div>' + h(r.code) + ' +' + fmtP(r.amount) + extra + '</div></div>';
    }).join('');
  }

  function renderPrice(d){
    var cat = d.catalog || [];
    if (!cat.length) { $('priceBody').innerHTML = '<tr><td colspan="3" class="empty">后台还没有配置模型</td></tr>'; return; }
    $('priceBody').innerHTML = cat.map(function(m){
      var mode = '按量计费', price = '—';
      if (m.mode === 'free') { mode = '免费'; price = '0'; }
      else if (m.mode === 'per_request') { mode = '按次'; price = fmtP(m.perRequest) + ' 点 / 次'; }
      else if (m.mode === 'per_time') { mode = '按时长'; price = fmtP(m.pricePerKToken) + ' 点 / 单位'; }
      else { mode = '按量'; price = fmtP(m.pricePerKToken) + ' 点 / ' + fmtN(m.tokenUnit) + ' tokens'; }
      var tag = m.mode === 'free' ? '<span class="pill free">免费</span>' : '<span class="pill">' + mode + '</span>';
      // 价格列补一行「≈¥」，点数和钱对照着看，才判断得出贵不贵。
      var cny = '';
      if (m.mode === 'per_request') cny = '≈' + pointsToCny(num(m.perRequest), FX) + ' / 次';
      else if (m.mode === 'per_time') cny = '≈' + pointsToCny(num(m.pricePerKToken), FX) + ' / 单位';
      else if (m.mode !== 'free') {
        var per1k = num(m.pricePerKToken) * 1000 / Math.max(1, num(m.tokenUnit));
        cny = '≈' + pointsToCny(per1k, FX) + ' / 千 tokens';
      }
      var priceCell = h(price) + (cny ? '<i class="cny">' + h(cny) + '</i>' : '');
      return '<tr><td title="' + h(m.id) + '">' + h(m.name) + '</td><td>' + tag + '</td><td class="r">' + priceCell + '</td></tr>';
    }).join('');
    $('priceSub').textContent = '共 ' + cat.length + ' 个模型，先扣每日赠送额度，用满后扣余额';
  }

  // ---------------- 数据 ----------------
  function boot(){
    if (!T) { showAuth(); return; }
    LOG_OFFSET = 0;
    api('/api/account/summary').then(function(d){
      DATA = d;
      if (d.fx && num(d.fx.pointValue) > 0) FX = num(d.fx.pointValue);
      $('meEmail').textContent = d.account;
      renderBalance(d);
      setMetric(pickMetric(d));
      renderChart(d);
      renderRank(d);
      renderLogs(d.logs || [], false);
      renderKeys(d.keys);
      renderAcct(d);
      renderRedeem(d);
      renderPrice(d);
      $('baseUrl').textContent = d.relay.baseUrl;
      $('anthUrl').textContent = d.relay.anthropicBaseUrl;
      $('modelsUrl').textContent = d.relay.modelsUrl;
      showApp();
    }).catch(function(e){
      if (e && e.code === 'invalid_token') { T = ''; localStorage.removeItem('dshp_token'); }
      showAuth();
      $('authErr').textContent = e && e.code === 'invalid_token' ? '登录已过期，请重新登录' : msgOf(e);
    });
  }

  function setMetric(m){
    METRIC = m;
    Array.prototype.forEach.call($('metrics').querySelectorAll('button'), function(x){
      x.className = x.getAttribute('data-m') === m ? 'on' : '';
    });
  }
  // 全站大多是「每日赠送额度」抵扣的免费调用，这时积分曲线会是一条平的 0，
  // 看着像坏了。默认指标按数据自己挑：有花钱就看积分，没花钱就看次数。
  function pickMetric(d){
    var c = 0, k = 0, t = 0;
    (d.series || []).forEach(function(it){
      c = Math.max(c, num(it.cost));
      k = Math.max(k, num(it.calls));
      t = Math.max(t, num(it.tokens));
    });
    if (c > 0) return 'cost';
    if (k > 0) return 'calls';
    if (t > 0) return 'tokens';
    return 'cost';
  }
  Array.prototype.forEach.call($('metrics').querySelectorAll('button'), function(b){
    b.onclick = function(){
      setMetric(b.getAttribute('data-m'));
      if (DATA) renderChart(DATA);
    };
  });

  $('moreLogs').onclick = function(){
    var btn = $('moreLogs'); btn.disabled = true;
    api('/api/account/logs?offset=' + LOG_OFFSET + '&limit=20')
      .then(function(d){ renderLogs(d.items || [], true); })
      .catch(function(e){ toast(msgOf(e), true); })
      .then(function(){ btn.disabled = false; });
  };

  $('newKey').onclick = function(){
    var name = prompt('给这把密钥起个名字，例如「Cursor」', '');
    if (name === null) return;
    api('/api/keys', { method: 'POST', body: { name: (name || '').trim().slice(0, 40) || '默认密钥' } })
      .then(function(d){
        $('newKeyVal').textContent = d.key;
        $('newKeyBox').hidden = false;
        toast('已生成，明文只显示这一次');
        boot();
      })
      .catch(function(e){ toast(msgOf(e), true); });
  };
  $('copyKey').onclick = function(){ copyText($('newKeyVal').textContent || ''); };
  $('closeKey').onclick = function(){ $('newKeyBox').hidden = true; $('newKeyVal').textContent = ''; };

  function copyText(v){
    function done(){ toast('已复制'); }
    function fail(){ toast('复制失败，请手动选中', true); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done).catch(fail);
    else fail();
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-copy]'), function(b){
    b.onclick = function(){ copyText(($(b.getAttribute('data-copy')) || {}).textContent || ''); };
  });

  $('goRedeem').onclick = function(){
    $('codeInput').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function(){ $('codeInput').focus(); }, 320);
  };
  $('doRedeem').onclick = function(){
    var code = $('codeInput').value.trim();
    if (!code) { $('redeemErr').textContent = '请输入卡密'; return; }
    var btn = $('doRedeem'); btn.disabled = true; $('redeemErr').textContent = '';
    api('/api/redeem', { method: 'POST', body: { code: code } })
      .then(function(d){
        $('codeInput').value = '';
        toast('兑换成功：' + (d.label || '') + ' +' + fmtP(d.amount) + (d.unit || ''));
        boot();
      })
      .catch(function(e){ $('redeemErr').textContent = msgOf(e); })
      .then(function(){ btn.disabled = false; });
  };
  $('codeInput').addEventListener('keydown', function(e){ if (e.key === 'Enter') $('doRedeem').click(); });

  boot();
})();
</script>
</body>
</html>`;
}

// ------------------------------------------------------------- 用户中心工具

// 时间一律按东八区算：与 harness_pro_daily_free.day、后台统计同口径。
// D1 存的是 unix 秒，页面显示的是「北京时间的自然日」，两者差 8 小时，
// 全部在这里换算，别在页面里再算一遍。

/** 东八区当天 00:00 的 unix 秒。 */
function bjDayStart(sec) {
  const t = Math.floor(Number(sec) || Date.now() / 1000);
  return Math.floor((t + 28800) / 86400) * 86400 - 28800;
}

/** 东八区「今天」的日期串 YYYY-MM-DD。 */
function bjDayKey(sec) {
  const t = Math.floor(Number(sec) || Date.now() / 1000);
  return new Date((t + 28800) * 1000).toISOString().slice(0, 10);
}

/** 东八区当月 1 日 00:00 的 unix 秒。 */
function bjMonthStart(sec) {
  const t = Math.floor(Number(sec) || Date.now() / 1000);
  const d = new Date((t + 28800) * 1000);
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000) - 28800;
}

/**
 * 把「按日聚合的查询结果」补成连续的 N 天，缺的那天填 0。
 * 不补的话，中间没调用的日子会直接从图里消失，柱子和日期对不上。
 */
function bjSeries(rows, days, now) {
  const map = {};
  for (const r of rows || []) if (r && r.d) map[r.d] = r;
  const n = Math.min(31, Math.max(1, Number(days) || 14));
  const base = Math.floor((Math.floor(Number(now) || Date.now() / 1000) + 28800) / 86400) * 86400;
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = new Date((base - i * 86400) * 1000).toISOString().slice(0, 10);
    const r = map[key] || {};
    out.push({
      day: key,
      calls: Number(r.calls) || 0,
      tokens: Number(r.tokens) || 0,
      cost: Number(r.cost) || 0,
    });
  }
  return out;
}

/** 卡密脱敏：只留头尾各 4 位，页面上没必要把整串摊开。 */
function redeemMask(code) {
  const s = String(code || '');
  if (s.length <= 10) return s;
  return s.slice(0, 4) + '····' + s.slice(-4);
}

/**
 * 1 点折合多少人民币。
 *
 * 站内所有计费都以「点」为单位，用户看不出点值多少钱。展示侧统一按这个率折算，
 * 只影响页面上的「≈¥」，真实扣费仍然按点走。
 *
 * 优先读后台配的 point_value_cny；没配就按当前计价推导：市场同类 API 综合价约
 * ¥10 / 百万 tokens，那么 1 点（= tokenUnit 个 token）就值 tokenUnit/1e6*10 元。
 * 按次计费没有 token 锚点，退回「一次调用约一分钱」。
 */
const POINT_MARKET_CNY_PER_MILLION = 10;

function pointValueCny(raw, billing) {
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return n;
  const b = billing || {};
  if (String(b.mode) === 'per_token') {
    const unit = Math.max(1, Math.round(Number(b.tokenUnit) || 1000));
    // 取到分位：1050 token 锚出来是 0.0105，直接展示会和旁边那句
    // 「1 点 ≈ ¥0.01」对不上，用户按一分钱心算总差一点。
    return Math.max(0.01, Math.round((unit / 1e6) * POINT_MARKET_CNY_PER_MILLION * 100) / 100);
  }
  return 0.01;
}

/** 网关内部记的协议短名 -> 页面显示名。 */
function protocolLabel(p) {
  const s = String(p || '');
  if (s === 'chat') return 'Chat';
  if (s === 'anthropic') return 'Messages';
  if (s === 'responses') return 'Responses';
  if (s === 'file' || s === 'image' || s === 'audio') return 'File';
  return s || '—';
}

/** 卡密类型的中文名（与后台一致）。 */
function redeemKindText(kind) {
  const k = String(kind || '');
  if (k === 'credits') return 'AI 额度';
  if (k === 'days') return '会员天数';
  if (k === 'storage') return '网络存储';
  return k || '其他';
}
