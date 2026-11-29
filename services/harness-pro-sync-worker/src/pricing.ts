// @ts-nocheck
//
// 与 dist/pricing.js 是同一份实现，逐字一致（原因同 extras.ts：
// 线上跑的是打包产物，源码只作维护参考，两份不复制逻辑、只同步文本）。
//
// 改动流程：改 dist/pricing.js 后，把下面这段整体替换成新内容。

// 细化计费：模型 / 分组级定价规则 + 按范围隔离的额度。
//
// 设计要点（改之前先读）：
//   1. harness_pro_credits.balance 始终是「总额」，包含限定用途的额度。
//      限定额度单独记在 harness_pro_credit_scopes，
//      可自由支配 = balance - SUM(scope.balance)。
//   2. 扣费顺序：模型额度 → 分组额度 → 全局额度。退款按扣费的反向顺序退回，
//      保证「限时免费」这类事后调价不会把用户的限定额度吃掉。
//   3. 规则表读得非常频繁（每次请求都要解析），所以带 30 秒进程内缓存；
//      后台增删改会主动失效。读表失败一律回退到全局计费，绝不让网关 500。
//
// 这个文件不 import index.js：json / fail / readJson 由调用方通过 ctx 传入。

const CACHE_MS = 30 * 1000;
let RULES_CACHE = { at: 0, rows: null };

export function invalidatePricingCache() {
  RULES_CACHE = { at: 0, rows: null };
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function toNum(v, def) {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

/** 把 * 通配转成正则；其余字符全部转义。 */
function globToRe(pattern) {
  const escaped = String(pattern)
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp('^' + escaped + '$', 'i');
}

function splitPatterns(raw) {
  return String(raw || '')
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 规则是否覆盖某个模型；精确名优先，其次通配。 */
function ruleMatches(rule, model) {
  const name = String(model || '').trim();
  if (!name) return false;
  const pats = splitPatterns(rule.pattern);
  for (const p of pats) {
    if (p.toLowerCase() === name.toLowerCase()) return true;
  }
  for (const p of pats) {
    if (p.indexOf('*') >= 0 || p.indexOf('?') >= 0) {
      try {
        if (globToRe(p).test(name)) return true;
      } catch {
        /* 非法通配忽略 */
      }
    }
  }
  return false;
}

/** 后台规则行 -> 统一的计费对象（缺失字段回退到全局默认）。 */
function ruleBilling(rule, fallback) {
  const mode = rule.mode && rule.mode !== 'inherit' ? rule.mode : fallback.mode;
  return {
    mode,
    perRequest: toNum(rule.per_request, fallback.perRequest),
    pricePerKToken: toNum(rule.price_per_k_token, fallback.pricePerKToken),
    tokenUnit: Math.max(1, Math.round(toNum(rule.token_unit, fallback.tokenUnit))),
    pricePerMinute: toNum(rule.price_per_minute, fallback.pricePerMinute),
    timeUnitSec: Math.max(1, Math.round(toNum(rule.time_unit_sec, fallback.timeUnitSec))),
  };
}

export async function listRules(env) {
  const now = Date.now();
  if (RULES_CACHE.rows && now - RULES_CACHE.at < CACHE_MS) return RULES_CACHE.rows;
  const { results } = await env.DB.prepare(
    'SELECT * FROM harness_pro_model_rules WHERE enabled = 1 ORDER BY priority DESC, created_at ASC',
  ).all();
  const rows = results || [];
  RULES_CACHE = { at: now, rows };
  return rows;
}

/**
 * 给某个模型算出实际计费与可用的额度作用域。
 * scopeKeys 的顺序就是扣费顺序：模型专属 → 所属分组 → 全局。
 */
export async function resolveModelBilling(env, fallback, model) {
  const scopeKeys = [];
  const name = String(model || '').trim();
  if (name) scopeKeys.push('model:' + name);
  let rules = [];
  try {
    rules = await listRules(env);
  } catch {
    return { billing: fallback, rule: null, groupId: null, scopeKeys };
  }
  const modelRule = rules.find((r) => r.kind === 'model' && ruleMatches(r, name)) || null;
  const groupRule = rules.find((r) => r.kind === 'group' && ruleMatches(r, name)) || null;
  const rule = modelRule || groupRule || null;
  if (groupRule) scopeKeys.push('group:' + groupRule.id);
  return {
    billing: rule ? ruleBilling(rule, fallback) : fallback,
    rule: rule ? { id: rule.id, name: rule.name, kind: rule.kind } : null,
    groupId: groupRule ? groupRule.id : null,
    scopeKeys,
  };
}

/** 总额增减（与 index.js 的 addCredits 等价，独立实现避免循环依赖）。 */
async function bumpTotal(env, userId, delta) {
  const now = nowSec();
  await env.DB.prepare(
    'INSERT INTO harness_pro_credits (user_id,balance,created_at,updated_at) VALUES (?,?,?,?) ' +
      'ON CONFLICT(user_id) DO UPDATE SET balance = balance + excluded.balance, updated_at = excluded.updated_at',
  )
    .bind(userId, delta, now, now)
    .run();
}

async function readScope(env, userId, scope) {
  try {
    const row = await env.DB.prepare(
      'SELECT balance FROM harness_pro_credit_scopes WHERE user_id = ? AND scope = ?',
    )
      .bind(userId, scope)
      .first();
    return Number(row?.balance) || 0;
  } catch {
    return 0;
  }
}

/**
 * 扣额度。返回回执，供退款时按原路返回。
 * 表还没建（迁移未执行）时自动退化为纯全局扣费，不影响线上。
 */
export async function chargeCredits(env, userId, amount, scopeKeys) {
  let need = Math.max(0, Math.round(toNum(amount, 0)));
  const receipt = { total: 0, taken: [], global: 0 };
  if (!need) return receipt;
  // 先扣限定额度
  for (const key of Array.isArray(scopeKeys) ? scopeKeys : []) {
    if (need <= 0) break;
    if (!key) continue;
    try {
      const bal = await readScope(env, userId, key);
      if (bal <= 0) continue;
      const use = Math.min(bal, need);
      await env.DB.prepare(
        'UPDATE harness_pro_credit_scopes SET balance = balance - ?, updated_at = ? WHERE user_id = ? AND scope = ?',
      )
        .bind(use, nowSec(), userId, key)
        .run();
      receipt.taken.push({ scope: key, amount: use });
      receipt.total += use;
      need -= use;
    } catch {
      /* 作用域表不可用：整笔走全局 */
    }
  }
  if (need > 0) {
    receipt.global = need;
    receipt.total += need;
  }
  await bumpTotal(env, userId, -receipt.total);
  return receipt;
}

/**
 * 退款：按回执**反向**退回（先全局、再分组、再模型），
 * 这样打折/免费导致的少扣，会优先还回用户最受限的那部分额度。
 */
export async function refundCredits(env, userId, receipt, amount) {
  if (!receipt) return;
  let left = Math.max(0, Math.round(toNum(amount, 0)));
  if (!left) return;
  const cap = Math.max(0, Math.round(toNum(receipt.total, 0)));
  if (left > cap) left = cap;
  const parts = [];
  if (receipt.global > 0) parts.push({ scope: null, amount: receipt.global });
  for (let i = (receipt.taken || []).length - 1; i >= 0; i--) {
    const t = receipt.taken[i];
    if (t && t.amount > 0) parts.push({ scope: t.scope, amount: t.amount });
  }
  let refunded = 0;
  for (const p of parts) {
    if (left <= 0) break;
    const back = Math.min(p.amount, left);
    if (p.scope) {
      try {
        await env.DB.prepare(
          'UPDATE harness_pro_credit_scopes SET balance = balance + ?, updated_at = ? WHERE user_id = ? AND scope = ?',
        )
          .bind(back, nowSec(), userId, p.scope)
          .run();
      } catch {
        /* 忽略，余额仍会通过总额补回 */
      }
    }
    refunded += back;
    left -= back;
  }
  await bumpTotal(env, userId, refunded);
}

/** 给「限定用途」的额度卡入账：总额与作用域同时增加。 */
export async function addScopedCredits(env, userId, amount, scope) {
  const add = Math.round(toNum(amount, 0));
  if (!add) return;
  const key = String(scope || '').trim();
  if (!key) {
    await bumpTotal(env, userId, add);
    return;
  }
  try {
    await env.DB.prepare(
      'INSERT INTO harness_pro_credit_scopes (user_id,scope,balance,updated_at) VALUES (?,?,?,?) ' +
        'ON CONFLICT(user_id,scope) DO UPDATE SET balance = balance + excluded.balance, updated_at = excluded.updated_at',
    )
      .bind(userId, key, add, nowSec())
      .run();
  } catch {
    // 作用域表不可用：退化成全局额度，至少不让用户白兑
    await bumpTotal(env, userId, add);
    return;
  }
  await bumpTotal(env, userId, add);
}

/** 某用户的限定额度明细（不含全局）。 */
export async function scopedBalances(env, userId) {
  try {
    const { results } = await env.DB.prepare(
      'SELECT scope, balance FROM harness_pro_credit_scopes WHERE user_id = ? AND balance > 0 ORDER BY balance DESC',
    )
      .bind(userId)
      .all();
    return (results || []).map((r) => ({ scope: r.scope, balance: Number(r.balance) || 0 }));
  } catch {
    return [];
  }
}

// ------------------------------------------------------------------ 后台接口

function cleanRule(body, fallbackMode) {
  const kind = body?.kind === 'group' ? 'group' : 'model';
  const name = String(body?.name || '').trim().slice(0, 60);
  const pattern = String(body?.pattern || '').trim().slice(0, 4000);
  const modes = ['inherit', 'free', 'per_request', 'per_token', 'per_time'];
  const mode = modes.includes(body?.mode) ? body.mode : 'inherit';
  return {
    kind,
    name,
    pattern,
    mode: mode === 'inherit' ? 'inherit' : mode,
    perRequest: Math.max(0, toNum(body?.perRequest, 1)),
    pricePerKToken: Math.max(0, toNum(body?.pricePerKToken, 0)),
    tokenUnit: Math.max(1, Math.round(toNum(body?.tokenUnit, 1000))),
    pricePerMinute: Math.max(0, toNum(body?.pricePerMinute, 0)),
    timeUnitSec: Math.max(1, Math.round(toNum(body?.timeUnitSec, 60))),
    priority: Math.round(toNum(body?.priority, 0)),
    enabled: body?.enabled === false ? 0 : 1,
    note: String(body?.note || '').slice(0, 200),
    fallbackMode,
  };
}

export async function handleAdminPricing(env, request, path, method, ctx) {
  if (path === '/admin/api/pricing' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM harness_pro_model_rules ORDER BY kind ASC, priority DESC, created_at ASC',
    ).all();
    const { results: used } = await env.DB.prepare(
      'SELECT scope, SUM(balance) AS balance, COUNT(*) AS users FROM harness_pro_credit_scopes GROUP BY scope',
    ).all();
    return ctx.json({
      rules: (results || []).map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind,
        pattern: r.pattern,
        mode: r.mode,
        perRequest: r.per_request,
        pricePerKToken: r.price_per_k_token,
        tokenUnit: r.token_unit,
        pricePerMinute: r.price_per_minute,
        timeUnitSec: r.time_unit_sec,
        priority: r.priority,
        enabled: !!r.enabled,
        note: r.note || '',
        createdAt: r.created_at,
      })),
      scopes: (used || []).map((r) => ({
        scope: r.scope,
        balance: Number(r.balance) || 0,
        users: r.users,
      })),
    });
  }

  if (path === '/admin/api/pricing' && method === 'POST') {
    const body = await ctx.readJson(request);
    const r = cleanRule(body);
    if (!r.name) return ctx.fail('invalid_name', '规则名称不能为空。', 422);
    if (!r.pattern) return ctx.fail('invalid_pattern', '请填写模型名或匹配规则。', 422);
    const id = 'r' + Math.random().toString(36).slice(2, 10);
    const now = nowSec();
    await env.DB.prepare(
      'INSERT INTO harness_pro_model_rules ' +
        '(id,name,kind,pattern,mode,per_request,price_per_k_token,token_unit,price_per_minute,time_unit_sec,priority,enabled,note,created_at,updated_at) ' +
        'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    )
      .bind(
        id, r.name, r.kind, r.pattern, r.mode, r.perRequest, r.pricePerKToken, r.tokenUnit,
        r.pricePerMinute, r.timeUnitSec, r.priority, r.enabled, r.note, now, now,
      )
      .run();
    invalidatePricingCache();
    return ctx.json({ ok: true, id });
  }

  const m = /^\/admin\/api\/pricing\/([A-Za-z0-9]+)$/.exec(path);
  if (m) {
    const id = m[1];
    const row = await env.DB.prepare('SELECT * FROM harness_pro_model_rules WHERE id = ?').bind(id).first();
    if (!row) return ctx.fail('not_found', '规则不存在。', 404);
    if (method === 'PUT') {
      const body = await ctx.readJson(request);
      const merged = {
        kind: body?.kind !== undefined ? body.kind : row.kind,
        name: body?.name !== undefined ? body.name : row.name,
        pattern: body?.pattern !== undefined ? body.pattern : row.pattern,
        mode: body?.mode !== undefined ? body.mode : row.mode,
        perRequest: body?.perRequest !== undefined ? body.perRequest : row.per_request,
        pricePerKToken: body?.pricePerKToken !== undefined ? body.pricePerKToken : row.price_per_k_token,
        tokenUnit: body?.tokenUnit !== undefined ? body.tokenUnit : row.token_unit,
        pricePerMinute: body?.pricePerMinute !== undefined ? body.pricePerMinute : row.price_per_minute,
        timeUnitSec: body?.timeUnitSec !== undefined ? body.timeUnitSec : row.time_unit_sec,
        priority: body?.priority !== undefined ? body.priority : row.priority,
        enabled: body?.enabled !== undefined ? body.enabled : !!row.enabled,
        note: body?.note !== undefined ? body.note : row.note,
      };
      const r = cleanRule(merged);
      if (!r.name) return ctx.fail('invalid_name', '规则名称不能为空。', 422);
      if (!r.pattern) return ctx.fail('invalid_pattern', '请填写模型名或匹配规则。', 422);
      await env.DB.prepare(
        'UPDATE harness_pro_model_rules SET name=?,kind=?,pattern=?,mode=?,per_request=?,price_per_k_token=?,token_unit=?,price_per_minute=?,time_unit_sec=?,priority=?,enabled=?,note=?,updated_at=? WHERE id=?',
      )
        .bind(
          r.name, r.kind, r.pattern, r.mode, r.perRequest, r.pricePerKToken, r.tokenUnit,
          r.pricePerMinute, r.timeUnitSec, r.priority, r.enabled, r.note, nowSec(), id,
        )
        .run();
      invalidatePricingCache();
      return ctx.json({ ok: true });
    }
    if (method === 'DELETE') {
      // 分组下还有没花完的限定额度时不允许删，否则用户的钱会变成孤儿。
      if (row.kind === 'group') {
        const held = await env.DB.prepare(
          'SELECT COALESCE(SUM(balance),0) AS n FROM harness_pro_credit_scopes WHERE scope = ?',
        )
          .bind('group:' + id)
          .first()
          .catch(() => null);
        if ((Number(held?.n) || 0) > 0) {
          return ctx.fail(
            'scope_in_use',
            '这个分组下还有未用完的限定额度，删除后用户将无法使用。请先处理这些额度，或改为「停用」。',
            409,
          );
        }
      }
      await env.DB.prepare('DELETE FROM harness_pro_model_rules WHERE id = ?').bind(id).run();
      invalidatePricingCache();
      return ctx.json({ ok: true });
    }
  }

  return null;
}

/** 公开：每个模型的最终单价，给中转站页面展示。 */
export async function publicPricing(env, fallback) {
  let rules = [];
  try {
    rules = await listRules(env);
  } catch {
    return { default: fallback, rules: [] };
  }
  return {
    default: fallback,
    rules: rules.map((r) => ({
      name: r.name,
      kind: r.kind,
      pattern: r.pattern,
      mode: r.mode === 'inherit' ? fallback.mode : r.mode,
      perRequest: Number(r.per_request) || 0,
      pricePerKToken: Number(r.price_per_k_token) || 0,
      tokenUnit: Number(r.token_unit) || 1000,
      pricePerMinute: Number(r.price_per_minute) || 0,
      timeUnitSec: Number(r.time_unit_sec) || 60,
    })),
  };
}
