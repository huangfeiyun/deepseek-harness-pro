// 卡密（兑换码）：额度 / 会员天数 / 存储空间。
//
// 这个文件是自包含的——不 import index.ts，自己带一份最小的 json/fail/readJson/
// requireUser/readConfigValue 副本。原因是 index.ts 里的这些工具没有导出，而
// 反向 import 又会形成循环依赖；卡密逻辑只有几十行依赖，复制一份比拆模块更省事，
// 也让这个文件可以单独被测试。
//
// 注意：线上实际部署的是 dist/index.js（比本文件所在的 src 功能更完整，见
// worker 目录下的说明）。这里的逻辑与 dist 中同名函数保持一致，改动请两边同步。

export interface RedeemEnv {
  DB: D1Database;
}

interface RedeemUser {
  id: string;
  email: string;
}

const REDEEM_SHOP_URL_KEY = 'redeem_shop_url';
const REDEEM_ENABLED_KEY = 'redeem_enabled';
const REDEEM_NOTE_KEY = 'redeem_note';

export const REDEEM_KINDS: Record<string, string> = {
  credits: '额度',
  days: '会员天数',
  storage: '存储空间',
};

const REDEEM_KIND_UNITS: Record<string, string> = {
  credits: '点',
  days: '天',
  storage: 'MB',
};

// 去掉 I/O/0/1 这些手抄容易看错的字符。
const REDEEM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REDEEM_MAX_BATCH = 500;
const REDEEM_DEFAULT_LEN = 12;
const REDEEM_MIN_LEN = 8;
const REDEEM_MAX_LEN = 32;

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

function fail(code: string, message: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: code, message, ...extra }, status);
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function bearerToken(request: Request): string | null {
  const match = /^Bearer\s+(.+)$/i.exec((request.headers.get('authorization') || '').trim());
  return match?.[1]?.trim() || null;
}

async function requireUser(env: RedeemEnv, request: Request): Promise<RedeemUser | Response> {
  const token = bearerToken(request);
  if (!token) return fail('invalid_token', 'Missing bearer token.', 401);
  const session = await env.DB.prepare('SELECT user_id, expires_at FROM harness_pro_sessions WHERE token = ?')
    .bind(token)
    .first<{ user_id: string; expires_at: number }>();
  if (!session || session.expires_at <= nowSeconds()) {
    return fail('invalid_token', 'Session expired, please sign in again.', 401);
  }
  const user = await env.DB.prepare('SELECT id, email FROM harness_pro_users WHERE id = ?')
    .bind(session.user_id)
    .first<RedeemUser>();
  if (!user) return fail('invalid_token', 'Account no longer exists.', 401);
  return user;
}

async function readConfigValue(env: RedeemEnv, key: string, fallback: string | null): Promise<string | null> {
  try {
    const row = await env.DB.prepare('SELECT value FROM harness_pro_config WHERE key = ?')
      .bind(key)
      .first<{ value: string }>();
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}

async function writeConfigValue(env: RedeemEnv, key: string, value: string): Promise<void> {
  await env.DB.prepare('INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)')
    .bind(key, value, nowSeconds())
    .run();
}

export function redeemNormalize(input: unknown): string {
  return String(input == null ? '' : input)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** 展示用分组：每 4 位一个连字符；存储永远是紧凑大写。 */
export function redeemPretty(code: string): string {
  const out: string[] = [];
  for (let i = 0; i < code.length; i += 4) out.push(code.slice(i, i + 4));
  return out.join('-');
}

function redeemRandom(len: number): string {
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let s = '';
  for (let i = 0; i < len; i++) s += REDEEM_ALPHABET[(buf[i] ?? 0) % REDEEM_ALPHABET.length];
  return s;
}

export function redeemKindLabel(kind: string): string {
  return REDEEM_KINDS[kind] || kind || '';
}

function redeemKindUnit(kind: string): string {
  return REDEEM_KIND_UNITS[kind] || '';
}

export async function redeemReadSettings(env: RedeemEnv) {
  const shopUrl = await readConfigValue(env, REDEEM_SHOP_URL_KEY, '');
  const enabledRaw = await readConfigValue(env, REDEEM_ENABLED_KEY, '1');
  const note = await readConfigValue(env, REDEEM_NOTE_KEY, '');
  return { enabled: String(enabledRaw) !== '0', shopUrl: String(shopUrl || ''), note: String(note || '') };
}

async function getCredits(env: RedeemEnv, userId: string): Promise<number> {
  const row = await env.DB.prepare('SELECT balance FROM harness_pro_credits WHERE user_id = ?')
    .bind(userId)
    .first<{ balance: number }>();
  return row?.balance ?? 0;
}

async function addCredits(env: RedeemEnv, userId: string, delta: number): Promise<number> {
  const now = nowSeconds();
  await env.DB.prepare(
    'INSERT INTO harness_pro_credits (user_id,balance,created_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET balance = balance + excluded.balance, updated_at = excluded.updated_at'
  )
    .bind(userId, delta, now, now)
    .run();
  return getCredits(env, userId);
}

async function getMembership(env: RedeemEnv, userId: string): Promise<number> {
  try {
    const row = await env.DB.prepare('SELECT until FROM harness_pro_membership WHERE user_id = ?')
      .bind(userId)
      .first<{ until: number }>();
    return row?.until ?? 0;
  } catch {
    return 0;
  }
}

/** 未过期就在原到期时间上顺延，已过期就从现在起算，避免连买两张反而更短。 */
async function addMembershipDays(env: RedeemEnv, userId: string, days: number): Promise<number> {
  const now = nowSeconds();
  const cur = await getMembership(env, userId);
  const base = cur > now ? cur : now;
  const until = base + Math.round(days) * 86400;
  await env.DB.prepare(
    'INSERT INTO harness_pro_membership (user_id,until,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET until = excluded.until, updated_at = excluded.updated_at'
  )
    .bind(userId, until, now)
    .run();
  return until;
}

async function addStorageQuotaMb(env: RedeemEnv, user: RedeemUser, mb: number): Promise<number> {
  const delta = Math.round(mb) * 1048576;
  await env.DB.prepare(
    'INSERT INTO harness_pro_storage_quota (user_id,quota_bytes,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET quota_bytes = quota_bytes + excluded.quota_bytes, updated_at = excluded.updated_at'
  )
    .bind(user.id, delta, nowSeconds())
    .run();
  const row = await env.DB.prepare('SELECT quota_bytes FROM harness_pro_storage_quota WHERE user_id = ?')
    .bind(user.id)
    .first<{ quota_bytes: number }>();
  return row?.quota_bytes ?? 0;
}

function redeemMembershipView(until: number) {
  const now = nowSeconds();
  const active = until > now;
  return { until, active, daysLeft: active ? Math.ceil((until - now) / 86400) : 0 };
}

/** GET /api/redeem —— App 兑换页打开时读一次：开关、购买链接、我的额度与会员。 */
export async function redeemInfo(env: RedeemEnv, request: Request): Promise<Response> {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const settings = await redeemReadSettings(env);
  const credits = await getCredits(env, user.id);
  const until = await getMembership(env, user.id);
  let history: unknown[] = [];
  try {
    const rows = await env.DB.prepare(
      'SELECT code,kind,amount,created_at FROM harness_pro_redeem_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    )
      .bind(user.id)
      .all<{ code: string; kind: string; amount: number; created_at: number }>();
    history = (rows.results || []).map((r) => ({
      code: redeemPretty(r.code),
      kind: r.kind,
      label: redeemKindLabel(r.kind),
      amount: r.amount,
      unit: redeemKindUnit(r.kind),
      at: r.created_at,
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
    history,
  });
}

/** POST /api/redeem { code } —— 核销。失败原因要具体，用户才知道是打错了还是被别人用了。 */
export async function redeemApply(env: RedeemEnv, request: Request): Promise<Response> {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const settings = await redeemReadSettings(env);
  if (!settings.enabled) return fail('redeem_disabled', '兑换功能当前未开放。', 503);
  const body = await readJson(request);
  const code = redeemNormalize(body?.code);
  if (code.length < REDEEM_MIN_LEN) return fail('invalid_code', '卡密格式不对，请检查后重试。', 422);
  const row = await env.DB.prepare(
    'SELECT code,kind,amount,expires_at,used_by,used_at,disabled FROM harness_pro_redeem_codes WHERE code = ?'
  )
    .bind(code)
    .first<{ code: string; kind: string; amount: number; expires_at: number | null; used_by: string | null; used_at: number | null; disabled: number }>();
  if (!row) return fail('code_not_found', '卡密不存在，请核对是否输错。', 404);
  if (row.disabled) return fail('code_disabled', '这张卡密已被停用，请联系客服。', 410);
  if (row.used_by) {
    if (row.used_by === user.id) return fail('code_used_by_me', '这张卡密你已经兑换过了。', 409);
    return fail('code_used', '这张卡密已被使用。', 409);
  }
  const now = nowSeconds();
  if (row.expires_at && row.expires_at <= now) return fail('code_expired', '这张卡密已过期。', 410);
  if (!REDEEM_KINDS[row.kind]) return fail('code_broken', '卡密类型无效，请联系客服。', 422);
  // 抢占：只有把 used_by 从 NULL 改成自己的那次才算成功。
  const claim = await env.DB.prepare(
    'UPDATE harness_pro_redeem_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL AND disabled = 0'
  )
    .bind(user.id, now, code)
    .run();
  if (!claim.meta.changes) return fail('code_used', '这张卡密已被使用。', 409);
  let credits = await getCredits(env, user.id);
  let until = await getMembership(env, user.id);
  let quotaBytes: number | null = null;
  try {
    if (row.kind === 'credits') {
      credits = await addCredits(env, user.id, Math.round(row.amount));
    } else if (row.kind === 'days') {
      until = await addMembershipDays(env, user.id, row.amount);
    } else {
      quotaBytes = await addStorageQuotaMb(env, user, row.amount);
    }
  } catch (e) {
    // 生效失败就把卡退回未使用，别让用户白丢一张卡。
    await env.DB.prepare('UPDATE harness_pro_redeem_codes SET used_by = NULL, used_at = NULL WHERE code = ? AND used_by = ?')
      .bind(code, user.id)
      .run()
      .catch(() => undefined);
    return fail('redeem_failed', '兑换失败，请稍后重试。', 500, { detail: String((e as Error)?.message || e) });
  }
  try {
    await env.DB.prepare(
      'INSERT INTO harness_pro_redeem_log (code,user_id,kind,amount,balance_after,created_at) VALUES (?,?,?,?,?,?)'
    )
      .bind(code, user.id, row.kind, Math.round(row.amount), credits, now)
      .run();
  } catch {
    /* 流水失败不影响兑换结果 */
  }
  return json({
    ok: true,
    kind: row.kind,
    label: redeemKindLabel(row.kind),
    amount: Math.round(row.amount),
    unit: redeemKindUnit(row.kind),
    credits,
    membership: redeemMembershipView(until),
    quotaBytes,
  });
}

// ---------- 后台：卡密管理 ----------

export async function adminRedeemList(env: RedeemEnv, url: URL): Promise<Response> {
  const status = String(url.searchParams.get('status') || 'all');
  const batch = String(url.searchParams.get('batch') || '').trim();
  const q = redeemNormalize(url.searchParams.get('q') || '');
  const limit = Math.min(2000, Math.max(1, Number(url.searchParams.get('limit')) || 500));
  let where = '1=1';
  const args: unknown[] = [];
  if (status === 'unused') where += ' AND used_by IS NULL AND disabled = 0';
  else if (status === 'used') where += ' AND used_by IS NOT NULL';
  else if (status === 'disabled') where += ' AND disabled = 1';
  if (batch) {
    where += ' AND batch = ?';
    args.push(batch);
  }
  if (q) {
    where += ' AND code LIKE ?';
    args.push(`%${q}%`);
  }
  const rows = await env.DB.prepare(
    `SELECT code,kind,amount,batch,note,created_at,expires_at,used_by,used_at,disabled FROM harness_pro_redeem_codes WHERE ${where} ORDER BY created_at DESC, code LIMIT ${limit}`
  )
    .bind(...args)
    .all<{ code: string; kind: string; amount: number; batch: string | null; note: string | null; created_at: number; expires_at: number | null; used_by: string | null; used_at: number | null; disabled: number }>();
  const stat = await env.DB.prepare(
    'SELECT COUNT(*) AS total, SUM(CASE WHEN used_by IS NOT NULL THEN 1 ELSE 0 END) AS used, SUM(CASE WHEN used_by IS NULL AND disabled = 0 THEN 1 ELSE 0 END) AS unused, SUM(CASE WHEN disabled = 1 THEN 1 ELSE 0 END) AS disabled FROM harness_pro_redeem_codes'
  ).first<{ total: number; used: number; unused: number; disabled: number }>();
  return json({
    codes: (rows.results || []).map((r) => ({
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
    })),
    stats: { total: stat?.total ?? 0, used: stat?.used ?? 0, unused: stat?.unused ?? 0, disabled: stat?.disabled ?? 0 },
    settings: await redeemReadSettings(env),
  });
}

export async function adminRedeemGenerate(env: RedeemEnv, request: Request): Promise<Response> {
  const body = (await readJson(request)) || {};
  const kind = String(body.kind || '').trim().toLowerCase();
  if (!REDEEM_KINDS[kind]) return fail('invalid_request', '卡密类型只能是 credits / days / storage。', 422);
  const amount = Math.round(Number(body.amount));
  if (!Number.isFinite(amount) || amount <= 0) return fail('invalid_request', '数量必须是正整数。', 422);
  const count = Math.round(Number(body.count) || 1);
  if (!Number.isFinite(count) || count < 1 || count > REDEEM_MAX_BATCH) {
    return fail('invalid_request', `单次生成数量需在 1–${REDEEM_MAX_BATCH} 之间。`, 422);
  }
  let len = Math.round(Number(body.length) || REDEEM_DEFAULT_LEN);
  if (!Number.isFinite(len) || len < REDEEM_MIN_LEN || len > REDEEM_MAX_LEN) {
    return fail('invalid_request', `卡密长度需在 ${REDEEM_MIN_LEN}–${REDEEM_MAX_LEN} 位之间。`, 422);
  }
  const prefix = redeemNormalize(body.prefix).slice(0, 8);
  if (len <= prefix.length) len = prefix.length + REDEEM_MIN_LEN;
  const note = String(body.note || '').slice(0, 200);
  let expiresAt: number | null = null;
  const days = Number(body.expiresInDays);
  if (Number.isFinite(days) && days > 0) expiresAt = nowSeconds() + Math.round(days) * 86400;
  const now = nowSeconds();
  const batch = String(body.batch || '').trim().slice(0, 40) || `B${now.toString(36).toUpperCase()}${redeemRandom(4)}`;
  const existing = new Set<string>();
  try {
    const rows = await env.DB.prepare('SELECT code FROM harness_pro_redeem_codes').all<{ code: string }>();
    for (const r of rows.results || []) existing.add(r.code);
  } catch {
    /* 拿不到已有卡密就靠随机性兜底，INSERT OR IGNORE 保证不重 */
  }
  const made: string[] = [];
  const stmts: D1PreparedStatement[] = [];
  let guard = 0;
  while (made.length < count && guard < count * 40) {
    guard++;
    const code = prefix + redeemRandom(len - prefix.length);
    if (existing.has(code)) continue;
    existing.add(code);
    made.push(code);
    stmts.push(
      env.DB.prepare(
        'INSERT OR IGNORE INTO harness_pro_redeem_codes (code,kind,amount,batch,note,created_at,expires_at,disabled) VALUES (?,?,?,?,?,?,?,0)'
      ).bind(code, kind, amount, batch, note, now, expiresAt)
    );
  }
  if (!made.length) return fail('generate_failed', '生成失败，请重试。', 500);
  await env.DB.batch(stmts);
  return json({
    ok: true,
    batch,
    kind,
    label: redeemKindLabel(kind),
    amount,
    unit: redeemKindUnit(kind),
    expiresAt,
    codes: made.map((c) => ({ code: c, pretty: redeemPretty(c) })),
    text: made.map((c) => redeemPretty(c)).join('\n'),
  });
}

export async function adminRedeemPatch(env: RedeemEnv, code: string, request: Request): Promise<Response> {
  const body = (await readJson(request)) || {};
  const norm = redeemNormalize(code);
  const row = await env.DB.prepare('SELECT code FROM harness_pro_redeem_codes WHERE code = ?')
    .bind(norm)
    .first<{ code: string }>();
  if (!row) return fail('not_found', '卡密不存在。', 404);
  if (body.disabled !== undefined) {
    // 老版本只认 boolean，传 0/1 会被静默吞掉：接口回 ok，但卡其实没停用。
    // 这里统一收口，非法值直接报错，避免「以为停用了其实还能兑换」。
    const d = body.disabled;
    let asBool: boolean | null = null;
    if (typeof d === 'boolean') asBool = d;
    else if (d === 1 || d === 0 || d === '1' || d === '0') asBool = String(d) === '1';
    if (asBool === null) return fail('invalid_disabled', 'disabled 只接受 true/false 或 1/0。', 422);
    await env.DB.prepare('UPDATE harness_pro_redeem_codes SET disabled = ? WHERE code = ?')
      .bind(asBool ? 1 : 0, norm)
      .run();
  }
  if (typeof body.note === 'string') {
    await env.DB.prepare('UPDATE harness_pro_redeem_codes SET note = ? WHERE code = ?')
      .bind(body.note.slice(0, 200), norm)
      .run();
  }
  return json({ ok: true, code: norm });
}

export async function adminRedeemDelete(env: RedeemEnv, code: string): Promise<Response> {
  const norm = redeemNormalize(code);
  const res = await env.DB.prepare('DELETE FROM harness_pro_redeem_codes WHERE code = ?').bind(norm).run();
  return json({ ok: true, deleted: res.meta.changes ?? 0 });
}

/** 导出 CSV：带 BOM，Excel 双击打开中文不乱码。 */
export async function adminRedeemExport(env: RedeemEnv, url: URL): Promise<Response> {
  const batch = String(url.searchParams.get('batch') || '').trim();
  const status = String(url.searchParams.get('status') || 'all');
  let where = '1=1';
  const args: unknown[] = [];
  if (batch) {
    where += ' AND batch = ?';
    args.push(batch);
  }
  if (status === 'unused') where += ' AND used_by IS NULL AND disabled = 0';
  else if (status === 'used') where += ' AND used_by IS NOT NULL';
  const rows = await env.DB.prepare(
    `SELECT code,kind,amount,batch,note,created_at,expires_at,used_by,used_at,disabled FROM harness_pro_redeem_codes WHERE ${where} ORDER BY created_at DESC, code`
  )
    .bind(...args)
    .all<{ code: string; kind: string; amount: number; batch: string | null; note: string | null; created_at: number; expires_at: number | null; used_by: string | null; used_at: number | null; disabled: number }>();
  const head = ['卡密', '类型', '数量', '单位', '批次', '备注', '生成时间', '过期时间', '状态', '使用者', '使用时间'];
  const tsfmt = (t: number | null) => (t ? new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 19) : '');
  const lines = [head.join(',')];
  for (const r of rows.results || []) {
    const st = r.used_by ? '已使用' : r.disabled ? '已停用' : '未使用';
    const cells = [
      redeemPretty(r.code),
      redeemKindLabel(r.kind),
      r.amount,
      redeemKindUnit(r.kind),
      r.batch || '',
      r.note || '',
      tsfmt(r.created_at),
      tsfmt(r.expires_at),
      st,
      r.used_by || '',
      tsfmt(r.used_at),
    ];
    lines.push(cells.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
  }
  return new Response('\uFEFF' + lines.join('\r\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="redeem-codes-${Date.now()}.csv"`,
      'cache-control': 'no-store',
    },
  });
}

/** 后台：购买链接、兑换开关、说明文案。 */
export async function adminRedeemSettings(env: RedeemEnv, request: Request): Promise<Response> {
  const body = (await readJson(request)) || {};
  if (typeof body.shopUrl === 'string') await writeConfigValue(env, REDEEM_SHOP_URL_KEY, body.shopUrl.trim().slice(0, 500));
  if (typeof body.note === 'string') await writeConfigValue(env, REDEEM_NOTE_KEY, body.note.slice(0, 500));
  if (body.enabled !== undefined) await writeConfigValue(env, REDEEM_ENABLED_KEY, body.enabled ? '1' : '0');
  return json({ ok: true, settings: await redeemReadSettings(env) });
}
