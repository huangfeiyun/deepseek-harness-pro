import { publicPricing } from './pricing.js';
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
  // 页面一次拿齐余额、用量、密钥、中转站地址，避免前端串四次请求。
  if (path === '/api/account/summary' && method === 'GET') {
    const u = await ctx.requireUser(env, request);
    if (u instanceof Response) return u;
    const now = Math.floor(Date.now() / 1000);
    const since = now - 30 * 86400;
    const [cred, keysRes, useRes, cfgRaw] = await Promise.all([
      env.DB.prepare('SELECT balance FROM harness_pro_credits WHERE user_id = ?').bind(u.id).first(),
      env.DB.prepare(
        'SELECT id,name,key_prefix,created_at,last_used_at,revoked FROM harness_pro_api_keys WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
      )
        .bind(u.id)
        .all(),
      env.DB.prepare(
        "SELECT count(*) AS calls, coalesce(sum(tokens),0) AS tokens, coalesce(sum(cost),0) AS cost, coalesce(sum(case when mode = 'free' then 1 else 0 end),0) AS freeCalls FROM harness_pro_ai_usage WHERE user_id = ? AND created_at >= ?",
      )
        .bind(u.id, since)
        .all(),
      env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = 'ai_config'").first(),
    ]);
    let billing = billingFromConfig(null);
    try {
      if (cfgRaw && cfgRaw.value) billing = billingFromConfig(JSON.parse(cfgRaw.value));
    } catch {}
    const agg = (useRes && useRes.results && useRes.results[0]) || {};
    const origin = new URL(request.url).origin;
    return ctx.json(
      {
        account: u.email,
        balance: Number(cred && cred.balance) || 0,
        usage: {
          days: 30,
          calls: Number(agg.calls) || 0,
          tokens: Number(agg.tokens) || 0,
          cost: Number(agg.cost) || 0,
          freeCalls: Number(agg.freeCalls) || 0,
        },
        keys: ((keysRes && keysRes.results) || []).map((r) => ({
          id: r.id,
          name: r.name,
          prefix: r.key_prefix,
          createdAt: r.created_at,
          lastUsedAt: r.last_used_at,
          revoked: !!r.revoked,
        })),
        relay: { baseUrl: origin + '/v1', modelsUrl: origin + '/v1/models', anthropicBaseUrl: origin },
        freeModels: billing.freeModels || [],
        billing: { mode: billing.mode, perRequest: billing.perRequest, dailyFree: billing.dailyFree },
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
  const freeSet = new Set((info.freeModels || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean));
  const modelTags = models.length
    ? `<div class="relay-models">${models.map((m) => {
        const free = freeSet.has(String(m || '').trim().toLowerCase());
        return `<span>${esc(m)}${free ? ' <b style="color:#18a058;font-weight:600">免费</b>' : ''}</span>`;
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

/** 中转站页面的「计费标准」表。 */
function pricingTableHtml(pricing) {
  if (!pricing || !pricing.rules || !pricing.rules.length) {
    return `<div class="note">当前按统一标准计费：${esc(billingText(pricing && pricing.default))}。管理员可在后台按模型或分组单独定价。</div>`;
  }
  const rows = pricing.rules
    .map((r) => `<tr><td>${esc(r.name)}</td><td><code>${esc(r.pattern)}</code></td><td>${esc(r.kind === 'group' ? '分组' : '单模型')}</td><td>${esc(billingText(r))}</td></tr>`)
    .join('');
  return `<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">
    <thead><tr style="color:#9aa7c2;text-align:left"><th style="padding:8px 10px">规则</th><th style="padding:8px 10px">匹配</th><th style="padding:8px 10px">类型</th><th style="padding:8px 10px">价格</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <div class="note">未命中任何规则的模型按默认标准计费：${esc(billingText(pricing.default))}。多条规则命中时，单模型规则优先于分组规则。</div>`;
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

// ------------------------------------------------------- 中转站独立落地页

export function relayPageHtml(info, notices) {
  const freeSet = new Set((info.freeModels || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean));
  const modelList = (info.models || [])
    .map((m) => {
      const free = freeSet.has(String(m || '').trim().toLowerCase());
      return `<span>${esc(m)}${free ? ' <b style="color:#18a058;font-weight:600">免费</b>' : ''}</span>`;
    })
    .join('');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b1220">
<title>AI 中转站 · DeepSeek Harness Pro</title>
<link rel="icon" href="/favicon.ico">
<style>
:root{--bg:#070b16;--card:rgba(255,255,255,.045);--line:rgba(255,255,255,.10);--txt:#e8edf7;--muted:#9aa7c2;--brand:#4da3ff}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--txt);line-height:1.7;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(900px 600px at 12% -5%,rgba(77,163,255,.18),transparent 60%),radial-gradient(760px 560px at 92% 8%,rgba(124,107,255,.16),transparent 60%),linear-gradient(180deg,#070b16,#0a1120)}
.wrap{max-width:1080px;margin:0 auto;padding:0 20px}
nav{padding:18px 0;border-bottom:1px solid var(--line)}
nav .wrap{display:flex;justify-content:space-between;align-items:center}
nav a{color:var(--txt);text-decoration:none;font-size:14px}
nav .brand{font-weight:700}
nav .links{display:flex;gap:18px}
nav .links a{color:var(--muted)}
header{padding:56px 0 26px}
h1{font-size:clamp(26px,4vw,40px);line-height:1.25;margin-bottom:14px}
h1 span{background:linear-gradient(90deg,#4da3ff,#7c6bff);-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{color:var(--muted);font-size:15.5px;max-width:720px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin:28px 0}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px}
.card h3{margin:0 0 8px;font-size:15px}
.card p{color:var(--muted);font-size:13.5px;margin:0 0 12px}
code,.ep{display:block;background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:#9fe0ff;word-break:break-all}
pre{background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px;overflow:auto;font-size:12.5px;color:#c9d5ea;line-height:1.6}
h2{font-size:19px;margin:34px 0 12px}
.tags{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}
.tags span{font-size:12px;color:#c9d5ea;background:rgba(255,255,255,.06);border-radius:999px;padding:4px 10px}
.btn{display:inline-block;padding:11px 20px;border-radius:12px;text-decoration:none;font-size:14px;font-weight:600}
.btn-primary{background:linear-gradient(135deg,#4da3ff,#7c6bff);color:#fff}
.btn-ghost{background:rgba(255,255,255,.06);color:var(--txt);border:1px solid var(--line)}
.note{background:rgba(255,196,84,.10);border:1px solid rgba(255,196,84,.30);color:#ffe0a3;border-radius:12px;padding:12px 14px;font-size:13px;margin:16px 0}
.notice{background:rgba(77,163,255,.10);border:1px solid rgba(77,163,255,.28);border-radius:12px;padding:12px 14px;font-size:13px;margin:10px 0;color:#dbe6fb}
tbody tr:nth-child(odd){background:rgba(255,255,255,.03)}
td{border-top:1px solid rgba(255,255,255,.07)}
footer{padding:40px 0;color:#6f7d99;font-size:12.5px;text-align:center}
</style>
</head>
<body>
<nav><div class="wrap"><a class="brand" href="/">DeepSeek Harness Pro</a><div class="links"><a href="/">首页</a><a href="/account">用户中心</a></div></div></nav>
<div class="wrap">
  ${(notices || []).map((n) => `<div class="notice"><b>${esc(n.title)}</b>${n.body ? ' · ' + esc(n.body) : ''}</div>`).join('')}
  <header>
    <h1>平台 <span>AI 中转站</span></h1>
    <p class="lead">一个 Base URL，三种协议。用你现有的平台账号就能调用，消耗的是平台 AI 额度，不需要另外注册、另外充值。</p>
    <div class="tags"><span>OpenAI Chat Completions</span><span>OpenAI Responses</span><span>Anthropic Messages</span><span>流式输出</span><span>按次 / 按量 / 按时计费</span></div>
  </header>

  <div class="grid">
    <div class="card"><h3>OpenAI 兼容</h3><p>把 base_url 换成这个，SDK 里其它代码不用改。</p><code>${esc(info.baseUrl)}</code></div>
    <div class="card"><h3>Anthropic 兼容</h3><p>Claude SDK 的 base_url 填根地址，路径自动拼 /v1/messages。</p><code>${esc(info.anthropicBaseUrl)}</code></div>
    <div class="card"><h3>模型列表</h3><p>模型由网关向上游实时汇总，随时可能变。</p><code>${esc(info.modelsUrl)}</code></div>
  </div>

  <h2>怎么用</h2>
  <pre># 1. 在「用户中心」生成一把密钥（sk-hp- 开头）
# 2. 填进任意 OpenAI 兼容客户端

export OPENAI_BASE_URL="${esc(info.baseUrl)}"
export OPENAI_API_KEY="sk-hp-你的密钥"

curl "$OPENAI_BASE_URL/chat/completions" \\
  -H "Authorization: Bearer $OPENAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"deepseek-chat","messages":[{"role":"user","content":"hi"}]}'</pre>
  <div class="tags">${modelList || '<span>暂未配置模型线路</span>'}</div>

  <h2>计费标准</h2>
  ${pricingTableHtml(info.pricing)}

  <div class="note">额度是共享的：中转站和 App 消耗同一个余额。余额不足时两边都会停下，充值或兑换卡密后立刻恢复。</div>

  <h2>开始使用</h2>
  <p class="lead">还没有账号？先注册，注册即送初始额度。</p>
  <div style="margin-top:16px;display:flex;gap:12px;flex-wrap:wrap">
    <a class="btn btn-primary" href="/account">登录 / 注册</a>
    <a class="btn btn-ghost" href="/">返回首页</a>
  </div>
</div>
<footer>DeepSeek Harness Pro · 荒废云工作室</footer>
</body>
</html>`;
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

/** 用户中心：登录/注册、余额、用量、API 密钥、中转站接入信息。 */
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
:root{--bg:#070b16;--card:rgba(255,255,255,.045);--line:rgba(255,255,255,.10);--txt:#e8edf7;--muted:#9aa7c2;--brand:#4da3ff;--ok:#18a058;--bad:#e5534b}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;background:var(--bg);color:var(--txt);line-height:1.7;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(900px 600px at 12% -5%,rgba(77,163,255,.18),transparent 60%),radial-gradient(760px 560px at 92% 8%,rgba(124,107,255,.16),transparent 60%),linear-gradient(180deg,#070b16,#0a1120)}
.wrap{max-width:980px;margin:0 auto;padding:0 20px}
nav{padding:18px 0;border-bottom:1px solid var(--line)}
nav .wrap{display:flex;justify-content:space-between;align-items:center}
nav a{color:var(--txt);text-decoration:none;font-size:14px}
nav .brand{font-weight:700}
nav .links{display:flex;gap:18px}
nav .links a{color:var(--muted)}
nav .links a.on{color:var(--txt)}
h1{font-size:24px;margin:28px 0 4px}
h2{font-size:16px;margin:0 0 4px}
.sub{color:var(--muted);font-size:13.5px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin:16px 0}
.card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}
.stat{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.stat b{display:block;font-size:22px;line-height:1.3}
.stat span{color:var(--muted);font-size:12.5px}
.auth{max-width:400px;margin:10vh auto}
.tabs{display:flex;gap:8px;margin-bottom:14px}
.tabs button{flex:1;background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--muted);padding:9px;border-radius:10px;font-size:14px;cursor:pointer}
.tabs button.on{background:var(--brand);border-color:var(--brand);color:#fff}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 0}
input{width:100%;margin-top:5px;background:rgba(0,0,0,.28);border:1px solid var(--line);border-radius:10px;padding:10px 12px;color:var(--txt);font-size:14px;outline:none}
input:focus{border-color:var(--brand)}
.btn{display:inline-block;border:0;border-radius:10px;padding:10px 16px;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none;color:#fff;background:linear-gradient(135deg,#4da3ff,#7c6bff)}
.btn.sm{padding:6px 12px;font-size:12.5px;border-radius:8px}
.btn.ghost{background:rgba(255,255,255,.06);border:1px solid var(--line);color:var(--txt)}
.btn.danger{background:rgba(229,83,75,.16);border:1px solid rgba(229,83,75,.4);color:#ffb4ae}
.btn[disabled]{opacity:.55;cursor:default}
.wide{width:100%;margin-top:16px}
.err{color:#ff9b94;font-size:13px;min-height:20px;margin-top:8px}
.hint{color:var(--muted);font-size:13px}
.keyrow{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-top:1px solid rgba(255,255,255,.07)}
.keyrow:first-child{border-top:0}
.keyrow b{font-size:14px;display:block}
.keyrow span{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:#9fe0ff}
.keyrow em{display:block;font-size:12px;color:var(--muted);font-style:normal}
.empty{color:var(--muted);font-size:13px;padding:10px 0}
code{display:block;background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 12px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:#9fe0ff;word-break:break-all}
pre{background:rgba(0,0,0,.34);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px;overflow:auto;font-size:12.5px;color:#c9d5ea;line-height:1.6}
.tags{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}
.tags span{font-size:12px;color:#c9d5ea;background:rgba(255,255,255,.06);border-radius:999px;padding:4px 10px}
.toast{position:fixed;bottom:26px;left:50%;transform:translateX(-50%) translateY(12px);background:#111827;color:#fff;padding:10px 18px;border-radius:999px;font-size:13px;opacity:0;transition:.2s;pointer-events:none;z-index:20}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.toast.err{background:var(--bad)}
footer{padding:34px 0;color:#6f7d99;font-size:12.5px;text-align:center}
@media(max-width:560px){nav .links{gap:12px;font-size:13px}.stats{grid-template-columns:1fr 1fr}}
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
    <div class="card-head" style="margin-top:26px;align-items:center">
      <div><h1 style="margin:0">用户中心</h1><p class="sub" id="meEmail">—</p></div>
      <button class="btn ghost sm" id="logout">退出登录</button>
    </div>

    <div class="stats">
      <div class="stat"><b id="stBal">—</b><span>剩余额度（点）</span></div>
      <div class="stat"><b id="stCalls">—</b><span>近 30 天调用</span></div>
      <div class="stat"><b id="stTokens">—</b><span>消耗 Token</span></div>
      <div class="stat"><b id="stCost">—</b><span>消耗积分</span></div>
    </div>

    <div class="card">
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
      <div class="card-head"><div><h2>接入中转站</h2><p class="sub">把 Base URL 填进任意 OpenAI / Anthropic 兼容客户端，密钥填上面生成的 sk-hp- 开头那一串。</p></div></div>
      <p class="sub" style="margin-bottom:6px">OpenAI 兼容</p><code id="baseUrl">—</code>
      <p class="sub" style="margin:12px 0 6px">模型列表</p><code id="modelsUrl">—</code>
      <p class="sub" style="margin:14px 0 6px">调用示例</p>
      <pre id="curlDemo">curl ${base}/v1/chat/completions \\
  -H "Authorization: Bearer sk-hp-你的密钥" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"glm-4.7-flash","messages":[{"role":"user","content":"你好"}]}'</pre>
      <div class="tags" id="freeTags"></div>
    </div>

    <p class="hint">额度与 App 共用：余额不足时 App 和中转站会同时停止，充值或兑换卡密后立刻恢复。</p>
  </section>
</div>
<footer>DeepSeek Harness Pro · 荒废云工作室</footer>
<div class="toast" id="toast"></div>
<script>
(function(){
  var T = localStorage.getItem('dshp_token') || '';
  var MODE = 'login';
  var $ = function(id){ return document.getElementById(id); };
  function h(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function fmt(n){ n = Number(n) || 0; if (n >= 1000000) return (n/1000000).toFixed(1) + 'M'; if (n >= 1000) return (n/1000).toFixed(1) + 'k'; return String(n); }
  function dateOf(sec){ if (!sec) return ''; var d = new Date(sec * 1000); return d.getFullYear() + '-' + ('0'+(d.getMonth()+1)).slice(-2) + '-' + ('0'+d.getDate()).slice(-2); }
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

  $('logout').onclick = function(){ T = ''; localStorage.removeItem('dshp_token'); showAuth(); toast('已退出登录'); };

  function renderKeys(keys){
    var box = $('keyList');
    if (!keys || !keys.length) { box.innerHTML = '<div class="empty">还没有密钥，点右上角「新建密钥」生成一把。</div>'; return; }
    box.innerHTML = keys.map(function(k){
      var state = k.revoked ? '已吊销' : (k.lastUsedAt ? '最近使用 ' + dateOf(k.lastUsedAt) : '未使用');
      return '<div class="keyrow"><div><b>' + h(k.name || '默认密钥') + '</b><span>' + h(k.prefix) + '</span>'
        + '<em>' + state + ' · 创建于 ' + dateOf(k.createdAt) + '</em></div>'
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
  $('copyKey').onclick = function(){
    var v = $('newKeyVal').textContent || '';
    function done(){ toast('已复制'); }
    function fail(){ toast('复制失败，请手动选中', true); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done).catch(fail);
    else fail();
  };
  $('closeKey').onclick = function(){ $('newKeyBox').hidden = true; $('newKeyVal').textContent = ''; };

  function boot(){
    if (!T) { showAuth(); return; }
    api('/api/account/summary').then(function(d){
      $('meEmail').textContent = d.account;
      $('stBal').textContent = Number(d.balance) || 0;
      $('stCalls').textContent = d.usage.calls;
      $('stTokens').textContent = fmt(d.usage.tokens);
      $('stCost').textContent = d.usage.cost;
      renderKeys(d.keys);
      $('baseUrl').textContent = d.relay.baseUrl;
      $('modelsUrl').textContent = d.relay.modelsUrl;
      var fs = d.freeModels || [];
      $('freeTags').innerHTML = fs.length
        ? fs.map(function(m){ return '<span>' + h(m) + ' <b style="color:#18a058">免费</b></span>'; }).join('')
        : '<span>当前没有免费模型</span>';
      showApp();
    }).catch(function(e){
      if (e && e.code === 'invalid_token') { T = ''; localStorage.removeItem('dshp_token'); }
      showAuth();
      $('authErr').textContent = e && e.code === 'invalid_token' ? '登录已过期，请重新登录' : msgOf(e);
    });
  }

  boot();
})();
</script>
</body>
</html>`;
}
