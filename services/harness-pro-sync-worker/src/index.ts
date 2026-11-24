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

const SERVICE = 'harness-pro-sync';
const SERVICE_VERSION = '2.0.0';
const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60;
const DEFAULT_MAX_SNAPSHOT_BYTES = 512 * 1024;
const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
const ADMIN_COOKIE = 'hps_admin';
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

async function adminLogin(env: Env, request: Request): Promise<Response> {
  const body = await readJson(request);
  const password = body?.password;
  const expected = env.ADMIN_PASSWORD;
  if (!expected) {
    return fail('admin_disabled', 'ADMIN_PASSWORD is not configured on the server.', 503);
  }
  if (typeof password !== 'string' || password !== expected) {
    return json({ error: 'invalid_credentials', message: '密码错误。' }, 401);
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

async function adminLogout(request: Request): Promise<Response> {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (token) {
    // Best effort; the caller does not need the env for a stateless clear.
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
    <p>请输入管理后台密码。会话有效 12 小时。</p>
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
    var password = $('adminPassword').value;
    if (!password) return;
    request('/admin/login', { method: 'POST', body: { password: password } }).then(function () {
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
  return new Response(ADMIN_PAGE, {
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
  if (path === '/admin/logout' && method === 'POST') return adminLogout(request);
  if (!path.startsWith('/admin/api/')) return fail('not_found', 'Not found.', 404);

  if (!(await requireAdmin(env, request))) return fail('unauthorized', '请先登录管理后台。', 401);

  if (path === '/admin/api/users' && method === 'GET') return adminUsers(env);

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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method;

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(env) });
    }

    let response: Response;
    if (path === '/admin' || path.startsWith('/admin/')) {
      response = await routeAdmin(env, request, path);
    } else if (path === '/' && method === 'GET') {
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
};
