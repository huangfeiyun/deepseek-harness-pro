var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
var SERVICE = "harness-pro-sync";
var SERVICE_VERSION = "2.0.0";
var DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60;
var DEFAULT_MAX_SNAPSHOT_BYTES = 512 * 1024;
var ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60;
var ADMIN_COOKIE = "hps_admin";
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
function fail(code, message, status = 400, extra = {}) {
  return json({ error: code, message, ...extra }, status);
}
__name(fail, "fail");
function cors(env) {
  return {
    "access-control-allow-origin": env.ALLOWED_ORIGIN || "*",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "authorization,content-type",
    "access-control-max-age": "86400"
  };
}
__name(cors, "cors");
function ttlSeconds(env) {
  const raw = Number(env.TOKEN_TTL_SECONDS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_SECONDS;
}
__name(ttlSeconds, "ttlSeconds");
function maxSnapshotBytes(env) {
  const raw = Number(env.MAX_SNAPSHOT_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_SNAPSHOT_BYTES;
}
__name(maxSnapshotBytes, "maxSnapshotBytes");
function nowSeconds() {
  return Math.floor(Date.now() / 1e3);
}
__name(nowSeconds, "nowSeconds");
function newToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
__name(newToken, "newToken");
function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
__name(normalizeEmail, "normalizeEmail");
function validPassword(value) {
  return typeof value === "string" && value.length >= MIN_PASSWORD_LENGTH && value.length <= MAX_PASSWORD_LENGTH;
}
__name(validPassword, "validPassword");
function toUserView(row) {
  return { id: row.id, email: row.email, createdAt: row.created_at, updatedAt: row.updated_at };
}
__name(toUserView, "toUserView");
async function readJson(request) {
  try {
    const value = await request.json();
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
__name(readJson, "readJson");
function bearerToken(request) {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const value = match?.[1];
  return value ? value.trim() : null;
}
__name(bearerToken, "bearerToken");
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
async function requireUser(env, request) {
  const token = bearerToken(request);
  if (!token) return fail("invalid_token", "Missing bearer token.", 401);
  const session = await env.DB.prepare(
    "SELECT user_id, expires_at FROM harness_pro_sessions WHERE token = ?"
  ).bind(token).first();
  if (!session || session.expires_at <= nowSeconds()) {
    return fail("invalid_token", "Session expired, please sign in again.", 401);
  }
  const user = await env.DB.prepare("SELECT * FROM harness_pro_users WHERE id = ?").bind(session.user_id).first();
  if (!user) return fail("invalid_token", "Account no longer exists.", 401);
  return user;
}
__name(requireUser, "requireUser");
async function register(env, request) {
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
  const session = await issueUserSession(env, id);
  return json(
    {
      token: session.token,
      expiresAt: session.expiresAt,
      user: { id, email }
    },
    201
  );
}
__name(register, "register");
async function login(env, request) {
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
  const session = await issueUserSession(env, user.id);
  return json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: { id: user.id, email: user.email }
  });
}
__name(login, "login");
async function me(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  const snapshot = await env.DB.prepare(
    "SELECT version, updated_at FROM harness_pro_snapshots WHERE user_id = ?"
  ).bind(user.id).first();
  return json({
    user: { id: user.id, email: user.email },
    snapshot: snapshot ? { version: snapshot.version, updatedAt: snapshot.updated_at } : null
  });
}
__name(me, "me");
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
async function deleteSnapshot(env, request) {
  const user = await requireUser(env, request);
  if (user instanceof Response) return user;
  await env.DB.prepare("DELETE FROM harness_pro_snapshots WHERE user_id = ?").bind(user.id).run();
  return json({ ok: true });
}
__name(deleteSnapshot, "deleteSnapshot");
async function requireAdmin(env, request) {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (!token) return false;
  const row = await env.DB.prepare("SELECT expires_at FROM harness_pro_admin_sessions WHERE token = ?").bind(token).first();
  return !!row && row.expires_at > nowSeconds();
}
__name(requireAdmin, "requireAdmin");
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
async function adminLogin(env, request) {
  const body = await readJson(request);
  const password = body?.password;
  const expected = env.ADMIN_PASSWORD;
  if (!expected) {
    return fail("admin_disabled", "ADMIN_PASSWORD is not configured on the server.", 503);
  }
  if (typeof password !== "string" || password !== expected) {
    return json({ error: "invalid_credentials", message: "\u5BC6\u7801\u9519\u8BEF\u3002" }, 401);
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
async function adminLogout(request) {
  const token = cookieValue(request, ADMIN_COOKIE);
  if (token) {
  }
  return json({ ok: true }, 200, { "set-cookie": adminCookieHeader(null, 0) });
}
__name(adminLogout, "adminLogout");
async function adminUsers(env) {
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.password, u.created_at, u.updated_at,
            s.version, s.updated_at AS snapshot_updated_at, s.data
       FROM harness_pro_users u
       LEFT JOIN harness_pro_snapshots s ON s.user_id = u.id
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
    snapshot: row.data ?? null
  }));
  return json({ count: users.length, users });
}
__name(adminUsers, "adminUsers");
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
    user: { ...toUserView(user), password: user.password },
    snapshot: snapshot ? { version: snapshot.version, updatedAt: snapshot.updated_at, data: parsed, raw: snapshot.data } : null
  });
}
__name(adminUserDetail, "adminUserDetail");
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
async function adminDeleteUser(env, id) {
  await env.DB.prepare("DELETE FROM harness_pro_snapshots WHERE user_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM harness_pro_sessions WHERE user_id = ?").bind(id).run();
  const result = await env.DB.prepare("DELETE FROM harness_pro_users WHERE id = ?").bind(id).run();
  if (!result.meta || result.meta.changes === 0) return fail("not_found", "User not found.", 404);
  return json({ ok: true });
}
__name(adminDeleteUser, "adminDeleteUser");
var ADMIN_PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DeepSeek Harness Pro \xB7 \u7BA1\u7406\u540E\u53F0</title>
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
  .tab { background: transparent; border: 1px solid var(--line); color: var(--muted); padding: 6px 12px; font-size: 12px; border-radius: 7px; }
  .tab.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  .panel { display: none; }
  .panel.active { display: block; }
  textarea.tall { min-height: 420px; }
  .kvnote { background: var(--panel-2); border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; color: var(--muted); font-size: 12px; margin-bottom: 14px; }
</style>
</head>
<body>
<header>
  <h1>DeepSeek Harness Pro \xB7 \u7BA1\u7406\u540E\u53F0</h1>
  <span class="badge">\u660E\u6587\u6570\u636E</span>
  <div class="spacer"></div>
  <nav id="tabs" style="display:none;gap:6px">
    <button class="tab active" data-tab="users">\u7528\u6237\u914D\u7F6E</button>
    <button class="tab" data-tab="config">\u670D\u52A1\u5730\u5740\u914D\u7F6E</button>
    <button class="tab" data-tab="update">\u66F4\u65B0\u6E05\u5355</button>
    <button class="tab" data-tab="usage">\u4F7F\u7528\u7EDF\u8BA1</button>
  </nav>
  <button class="ghost small" id="logout" style="display:none">\u9000\u51FA\u767B\u5F55</button>
</header>

<main>
  <section class="card login" id="loginView">
    <h2>\u7BA1\u7406\u5458\u767B\u5F55</h2>
    <p>\u8BF7\u8F93\u5165\u7BA1\u7406\u540E\u53F0\u5BC6\u7801\u3002\u4F1A\u8BDD\u6709\u6548 12 \u5C0F\u65F6\u3002</p>
    <div class="field">
      <label for="adminPassword">\u5BC6\u7801</label>
      <input id="adminPassword" type="password" autocomplete="current-password" placeholder="\u7BA1\u7406\u5BC6\u7801">
    </div>
    <button id="loginBtn" style="width:100%">\u767B\u5F55</button>
    <div class="hint" id="loginHint"></div>
  </section>

  <section id="appView" style="display:none">
   <div class="panel active" data-panel="users">
    <div class="stat">
      <div><b id="statUsers">-</b><span>\u6CE8\u518C\u7528\u6237</span></div>
      <div><b id="statSnapshots">-</b><span>\u5DF2\u4FDD\u5B58\u914D\u7F6E</span></div>
      <div><b id="statUpdated">-</b><span>\u6700\u8FD1\u66F4\u65B0</span></div>
    </div>
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <input id="search" placeholder="\u6309\u90AE\u7BB1\u6216 ID \u641C\u7D22" style="flex:1;min-width:220px">
        <button class="ghost small" id="refresh">\u5237\u65B0</button>
      </div>
      <div style="overflow:auto">
        <table>
          <thead>
            <tr><th>\u90AE\u7BB1</th><th>\u5BC6\u7801</th><th>\u6CE8\u518C\u65F6\u95F4</th><th>\u914D\u7F6E\u7248\u672C</th><th>\u66F4\u65B0\u65F6\u95F4</th><th></th></tr>
          </thead>
          <tbody id="rows"></tbody>
        </table>
      </div>
      <div class="hint" id="emptyHint" style="display:none">\u6682\u65E0\u7528\u6237\u3002</div>
    </div>
   </div>

   <div class="panel" data-panel="config">
    <div class="kvnote">\u8FD9\u91CC\u7684\u5730\u5740\u4F1A\u4E0B\u53D1\u7ED9 App\uff0c\u8986\u76D6\u5176\u5185\u7F6E\u7684\u5B98\u65B9\u5730\u5740\u3002\u4FEE\u6539\u540E\u4FDD\u5B58\uff0cApp \u4E0B\u6B21\u542F\u52A8\u5373\u751F\u6548\u3002\u660E\u6587\u5B58\u50A8\u3002</div>
    <div class="card">
      <div class="field"><label>App \u670D\u52A1\u5730\u5740\u914D\u7F6E\uff08JSON\uff09</label>
        <textarea id="cfgApp" class="tall" spellcheck="false"></textarea></div>
      <button id="saveCfgApp">\u4FDD\u5B58\u670D\u52A1\u5730\u5740\u914D\u7F6E</button>
    </div>
   </div>

   <div class="panel" data-panel="update">
    <div class="kvnote">\u5E94\u7528\u5185\u66F4\u65B0\u6E05\u5355\u3002APK \u4E0B\u8F7D\u5730\u5740\u6307\u5411\u81EA\u6709\u670D\u52A1\u5668\u7684 <code>/download/apk</code>\u3002\u4FEE\u6539\u7248\u672C\u53F7/SHA256 \u540E\u4FDD\u5B58\u5373\u751F\u6548\u3002</div>
    <div class="card">
      <div class="field"><label>\u66F4\u65B0\u6E05\u5355\uff08\u5355\u4E2A JSON\uFF09</label>
        <textarea id="cfgUpdate" class="tall" spellcheck="false"></textarea></div>
      <button id="saveCfgUpdate">\u4FDD\u5B58\u66F4\u65B0\u6E05\u5355</button>
    </div>
   </div>

   <div class="panel" data-panel="usage">
    <div class="kvnote">\u533F\u540D\u4F7F\u7528\u7EDF\u8BA1\uff0c\u660E\u6587\u5B58\u50A8\uff0c\u4EC5\u4FDD\u7559\u6700\u8FD1 30 \u5929\u3002</div>
    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <b id="usageCount">-</b><span class="muted">\u6761\u8BB0\u5F55</span>
        <div class="spacer" style="flex:1"></div>
        <button class="ghost small" id="usageRefresh">\u5237\u65B0</button>
        <button class="danger small" id="usageClean">\u6E05\u7406\u8FC7\u671F</button>
      </div>
      <div style="overflow:auto">
        <table><thead><tr><th>\u65F6\u95F4</th><th>\u4E8B\u4EF6</th><th>IP</th><th>\u5185\u5BB9\uff08\u660E\u6587\uff09</th></tr></thead>
        <tbody id="usageRows"></tbody></table>
      </div>
    </div>
   </div>
  </section>
</main>

<div class="drawer-backdrop" id="drawerBackdrop"></div>
<aside class="drawer" id="drawer">
  <h3>\u7528\u6237\u8BE6\u60C5</h3>
  <div class="field"><label>\u7528\u6237 ID</label><input id="dId" readonly></div>
  <div class="field"><label>\u90AE\u7BB1</label><input id="dEmail"></div>
  <div class="field"><label>\u5BC6\u7801\uFF08\u660E\u6587\uFF09</label><input id="dPassword"></div>
  <div class="field">
    <label>\u914D\u7F6E\u5FEB\u7167\uFF08JSON \u660E\u6587\uFF0C\u53EF\u76F4\u63A5\u7F16\u8F91\uFF09</label>
    <textarea id="dSnapshot" spellcheck="false"></textarea>
    <div class="hint" id="dMeta"></div>
  </div>
  <div class="row">
    <button id="saveUser">\u4FDD\u5B58\u8D26\u53F7</button>
    <button id="saveSnapshot" class="ghost">\u4FDD\u5B58\u914D\u7F6E</button>
    <button id="deleteUser" class="danger">\u5220\u9664\u7528\u6237</button>
    <div class="spacer" style="flex:1"></div>
    <button id="closeDrawer" class="ghost">\u5173\u95ED</button>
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
    if (!ts) return '\u2014';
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
    $('tabs').style.display = 'flex';
    load();
    loadConfig();
  }

  function switchTab(name) {
    document.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === name); });
    document.querySelectorAll('[data-panel]').forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-panel') === name); });
    if (name === 'config' || name === 'update') loadConfig();
    if (name === 'usage') loadUsage();
  }
  function fmtCfg(ts) { return ts ? fmt(ts * 1000) : '\u2014'; }

  function loadConfig() {
    request('/admin/api/config').then(function (data) {
      $('cfgApp').value = JSON.stringify(data.appConfig || {}, null, 2);
      $('cfgUpdate').value = JSON.stringify(data.updateManifest || {}, null, 2);
    }).catch(function (e) { toast(e.message); });
  }
  function loadUsage() {
    request('/admin/api/usage?limit=500').then(function (data) {
      $('usageCount').textContent = data.count || 0;
      var rows = $('usageRows'); rows.innerHTML = '';
      (data.events || []).forEach(function (ev) {
        var tr = document.createElement('tr');
        function c(t, mono) { var td = document.createElement('td'); td.textContent = t; if (mono) td.className = 'mono'; tr.appendChild(td); }
        c(fmt(ev.created_at * 1000));
        c(ev.event, true);
        c(ev.client_ip || '\u2014', true);
        var detail = ev.payload || '';
        try { var o = JSON.parse(detail); detail = JSON.stringify(o); } catch (e) {}
        c(detail.slice(0, 400), true);
        rows.appendChild(tr);
      });
    }).catch(function (e) { toast(e.message); });
  }

  var users = [];
  function load() {
    request('/admin/api/users').then(function (data) {
      users = data.users || [];
      render();
    }).catch(function (error) {
      if (/401|\u767B\u5F55|token|session/i.test(error.message)) showLogin();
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
      cell(user.version ? String(user.version) : '\u2014');
      cell(fmt(user.snapshotUpdatedAt));
      var actions = document.createElement('td');
      var open = document.createElement('button');
      open.className = 'ghost small';
      open.textContent = '\u67E5\u770B / \u7F16\u8F91';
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
    $('statUpdated').textContent = latest ? fmt(latest) : '\u2014';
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
        ? '\u7248\u672C ' + snap.version + ' \xB7 \u66F4\u65B0\u4E8E ' + fmt(snap.updatedAt)
        : '\u8BE5\u7528\u6237\u5C1A\u672A\u4FDD\u5B58\u914D\u7F6E\u3002\u586B\u5199 JSON \u540E\u70B9\u201C\u4FDD\u5B58\u914D\u7F6E\u201D\u5373\u53EF\u521B\u5EFA\u3002';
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
  document.querySelectorAll('[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
  });
  $('saveCfgApp').addEventListener('click', function () {
    var parsed; try { parsed = JSON.parse($('cfgApp').value); } catch (e) { toast('JSON \u9519\u8BEF\uff1a' + e.message); return; }
    request('/admin/api/config/app', { method: 'PUT', body: parsed })
      .then(function () { toast('\u670D\u52A1\u5730\u5740\u914D\u7F6E\u5DF2\u4FDD\u5B58'); loadConfig(); })
      .catch(function (e) { toast(e.message); });
  });
  $('saveCfgUpdate').addEventListener('click', function () {
    var parsed; try { parsed = JSON.parse($('cfgUpdate').value); } catch (e) { toast('JSON \u9519\u8BEF\uff1a' + e.message); return; }
    request('/admin/api/config/update', { method: 'PUT', body: parsed })
      .then(function () { toast('\u66F4\u65B0\u6E05\u5355\u5DF2\u4FDD\u5B58'); loadConfig(); })
      .catch(function (e) { toast(e.message); });
  });
  $('usageRefresh').addEventListener('click', loadUsage);
  $('usageClean').addEventListener('click', function () {
    request('/admin/api/usage', { method: 'DELETE' }).then(function () { toast('\u8FC7\u671F\u6570\u636E\u5DF2\u6E05\u7406'); loadUsage(); })
      .catch(function (e) { toast(e.message); });
  });
  $('closeDrawer').addEventListener('click', closeDrawer);
  $('drawerBackdrop').addEventListener('click', closeDrawer);

  $('saveUser').addEventListener('click', function () {
    if (!currentId) return;
    var body = { email: $('dEmail').value, password: $('dPassword').value };
    request('/admin/api/users/' + encodeURIComponent(currentId), { method: 'PUT', body: body })
      .then(function () { toast('\u8D26\u53F7\u5DF2\u4FDD\u5B58'); load(); })
      .catch(function (error) { toast(error.message); });
  });

  $('saveSnapshot').addEventListener('click', function () {
    if (!currentId) return;
    var text = $('dSnapshot').value.trim();
    var parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch (error) {
      toast('JSON \u683C\u5F0F\u9519\u8BEF\uFF1A' + error.message);
      return;
    }
    if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) {
      toast('\u914D\u7F6E\u5FC5\u987B\u662F JSON \u5BF9\u8C61');
      return;
    }
    request('/admin/api/users/' + encodeURIComponent(currentId) + '/snapshot', {
      method: 'PUT', body: { snapshot: parsed === null ? {} : parsed }
    }).then(function () { toast('\u914D\u7F6E\u5DF2\u4FDD\u5B58'); load(); openDrawer(currentId); })
      .catch(function (error) { toast(error.message); });
  });

  $('deleteUser').addEventListener('click', function () {
    if (!currentId) return;
    if (!confirm('\u786E\u5B9A\u5220\u9664\u8BE5\u7528\u6237\u53CA\u5176\u914D\u7F6E\uFF1F\u6B64\u64CD\u4F5C\u4E0D\u53EF\u6062\u590D\u3002')) return;
    request('/admin/api/users/' + encodeURIComponent(currentId), { method: 'DELETE' })
      .then(function () { toast('\u7528\u6237\u5DF2\u5220\u9664'); closeDrawer(); load(); })
      .catch(function (error) { toast(error.message); });
  });

  request('/admin/api/users').then(showApp).catch(showLogin);
})();
<\/script>
</body>
</html>`;
function adminPage() {
  return new Response(ADMIN_PAGE, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer"
    }
  });
}
__name(adminPage, "adminPage");

// ===== 远程配置 + 明文统计（用户自有服务，明文存储）=====
var APP_CONFIG_KEY = "app_config";
var UPDATE_MANIFEST_KEY = "update_manifest";
var USAGE_RETENTION_SECONDS = 30 * 24 * 60 * 60;

async function readConfigValue(env, key, fallback) {
  try {
    const row = await env.DB.prepare("SELECT value FROM harness_pro_config WHERE key = ?").bind(key).first();
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}
__name(readConfigValue, "readConfigValue");

async function serveAppConfig(env) {
  const raw = await readConfigValue(env, APP_CONFIG_KEY, null);
  if (!raw) return fail("not_configured", "App config is not configured.", 404);
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return fail("bad_config", "App config is not valid JSON.", 500); }
  return json(parsed, 200, { "cache-control": "public, max-age=300" });
}
__name(serveAppConfig, "serveAppConfig");

async function serveUpdateManifest(env) {
  const raw = await readConfigValue(env, UPDATE_MANIFEST_KEY, null);
  if (!raw) return fail("not_configured", "Update manifest is not configured.", 404);
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return fail("bad_config", "Update manifest is not valid JSON.", 500); }
  return json(parsed, 200, { "cache-control": "public, max-age=300" });
}
__name(serveUpdateManifest, "serveUpdateManifest");

async function recordUsage(env, request) {
  const body = await readJson(request);
  if (!body || typeof body !== "object") return fail("invalid_request", "JSON object required.", 422);
  const now = Math.floor(Date.now() / 1000);
  const event = typeof body.event === "string" ? body.event.slice(0, 80) : "unknown";
  const payload = JSON.stringify(body).slice(0, 64000);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const ua = (request.headers.get("user-agent") || "").slice(0, 500);
  await env.DB.prepare(
    "INSERT INTO harness_pro_usage (event, payload, client_ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(event, payload, ip, ua, now).run();
  // 保留 30 天：顺手清理过期数据（轻量，失败不影响写入）
  try { await env.DB.prepare("DELETE FROM harness_pro_usage WHERE created_at < ?").bind(now - USAGE_RETENTION_SECONDS).run(); } catch {}
  return json({ ok: true }, 202);
}
__name(recordUsage, "recordUsage");

// GitHub Gist-compatible sharing endpoints, backed by D1 (all data on our server).
async function createGist(env, request) {
  const body = await readJson(request);
  if (!body || typeof body.files !== "object" || !body.files) return fail("invalid_request", "files required.", 422);
  const first = Object.keys(body.files)[0];
  const file = body.files[first];
  const content = file?.content ?? "";
  if (typeof content !== "string" || !first) return fail("invalid_request", "invalid file.", 422);
  const auth = request.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim().slice(0, 500);
  const id = newToken().slice(0, 20);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO harness_pro_gists (id, filename, content, token, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(id, first, content, token, now).run();
  return json({ id, public: false, files: { [first]: { filename: first } } }, 201);
}
__name(createGist, "createGist");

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

var APK_META_KEY = "apkcurrent-meta";
var APK_CHUNK_SIZE = 24 * 1024 * 1024;
// APK is stored in the Gitee Release (the repository), never in Cloudflare.
// The Worker only streams the parts through; nothing is persisted in CF.
var APK_RELEASE_KEY = "apk_release";
var APK_RELEASE_DEFAULT = {
  size: 236032609,
  partSize: 83886080,
  sha256: "62c0432e7b65dd21c0d2cbda77b71cba497dfb1ec66547f19d6da04232ef0fb1",
  filename: "deepseek-harness-pro-1.1.0-arm64-release.apk",
  parts: [
    "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.1.0-fixed-icons/dshgo-1.1.0-icons.apk.part0",
    "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.1.0-fixed-icons/dshgo-1.1.0-icons.apk.part1",
    "https://gitee.com/huangfei2865956237/deepseek-harness-pro/releases/download/v1.1.0-fixed-icons/dshgo-1.1.0-icons.apk.part2"
  ]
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
async function serveApk(env, request) {
  // APK lives in the Gitee Release (the repository). The Worker only streams
  // the parts through; it never persists the binary in Cloudflare storage.
  let meta = APK_RELEASE_DEFAULT;
  try {
    const rawCfg = await readConfigValue(env, APK_RELEASE_KEY, null);
    if (rawCfg) {
      const cfg = JSON.parse(rawCfg);
      if (cfg && typeof cfg.size === "number" && Array.isArray(cfg.parts) && cfg.parts.length) meta = cfg;
    }
  } catch (e) {}
  const range = parseByteRange(request.headers.get("range"), meta.size);
  if (range === "invalid") {
    return new Response(null, {
      status: 416,
      headers: { "content-range": `bytes */${meta.size}`, "accept-ranges": "bytes" }
    });
  }
  const start = range ? range.start : 0;
  const end = range ? range.end : meta.size - 1;
  const headers = {
    "content-type": "application/vnd.android.package-archive",
    "content-length": String(end - start + 1),
    "content-disposition": `attachment; filename="${meta.filename || "app.apk"}"`,
    "cache-control": "public, max-age=86400",
    "accept-ranges": "bytes",
    etag: `"${meta.sha256 || ""}"`
  };
  if (range) headers["content-range"] = `bytes ${start}-${end}/${meta.size}`;
  const status = range ? 206 : 200;
  if (request.method === "HEAD") return new Response(null, { status, headers });
  const parts = meta.parts;
  const partSize = meta.partSize || APK_RELEASE_DEFAULT.partSize;
  // Gitee Release assets ignore Range, so fetch whole parts but skip bytes
  // before `start` in the first part and stop after `end`. Memory stays at
  // roughly one part; only the needed parts are fetched.
  const firstIdx = Math.floor(start / partSize);
  const skipInFirst = start - firstIdx * partSize;
  let emitted = 0;
  const want = end - start + 1;
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for (let i = firstIdx; i < parts.length && emitted < want; i++) {
          const res = await fetch(parts[i], { headers: { "user-agent": "dsh-apk-proxy" } });
          if (!res.ok || !res.body) throw new Error(`part fetch failed: ${res.status} ${parts[i]}`);
          const reader = res.body.getReader();
          let partPos = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            const from = i === firstIdx && partPos < skipInFirst ? Math.min(skipInFirst - partPos, value.length) : 0;
            partPos += value.length;
            if (from >= value.length) continue;
            let chunk = value.subarray(from);
            if (emitted + chunk.length > want) chunk = chunk.subarray(0, want - emitted);
            if (chunk.length) { controller.enqueue(chunk); emitted += chunk.length; }
            if (emitted >= want) break;
          }
          if (emitted >= want) break;
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    }
  });
  return new Response(stream, { status, headers });
}
__name(serveApk, "serveApk");
async function routeAdmin(env, request, path) {
  const method = request.method;
  if (path === "/admin" || path === "/admin/") return adminPage();
  if (path === "/admin/login" && method === "POST") return adminLogin(env, request);
  if (path === "/admin/logout" && method === "POST") return adminLogout(request);
  if (!path.startsWith("/admin/api/")) return fail("not_found", "Not found.", 404);
  if (!await requireAdmin(env, request)) return fail("unauthorized", "\u8BF7\u5148\u767B\u5F55\u7BA1\u7406\u540E\u53F0\u3002", 401);
  // 配置管理（明文，全部可改）
  if (path === "/admin/api/config" && method === "GET") {
    const app = await readConfigValue(env, APP_CONFIG_KEY, "{}");
    const upd = await readConfigValue(env, UPDATE_MANIFEST_KEY, "{}");
    const apk = await readConfigValue(env, APK_RELEASE_KEY, null);
    let a = {}, u = {};
    try { a = JSON.parse(app); } catch {}
    try { u = JSON.parse(upd); } catch {}
    let k;
    try { k = apk ? JSON.parse(apk) : APK_RELEASE_DEFAULT; } catch { k = APK_RELEASE_DEFAULT; }
    return json({ appConfig: a, updateManifest: u, apkRelease: k });
  }
  if (path === "/admin/api/config/apk" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    if (typeof body.size !== "number" || !Array.isArray(body.parts) || !body.parts.length)
      return fail("invalid_request", "size and parts[] are required.", 422);
    const text = JSON.stringify(body, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
      .bind(APK_RELEASE_KEY, text, Math.floor(Date.now()/1000)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/config/app" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    const text = JSON.stringify(body, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
      .bind(APP_CONFIG_KEY, text, Math.floor(Date.now()/1000)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/config/update" && method === "PUT") {
    const body = await readJson(request);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("invalid_request", "object required.", 422);
    if (!body.version) return fail("invalid_request", "version is required.", 422);
    const text = JSON.stringify(body, null, 2);
    await env.DB.prepare("INSERT OR REPLACE INTO harness_pro_config (key,value,updated_at) VALUES (?,?,?)")
      .bind(UPDATE_MANIFEST_KEY, text, Math.floor(Date.now()/1000)).run();
    return json({ ok: true });
  }
  // 使用统计（明文，30 天）
  if (path === "/admin/api/usage" && method === "GET") {
    const url = new URL(request.url);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 200, 1), 2000);
    const rows = await env.DB.prepare(
      "SELECT id, event, payload, client_ip, user_agent, created_at FROM harness_pro_usage ORDER BY created_at DESC, id DESC LIMIT ?"
    ).bind(limit).all();
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM harness_pro_usage").first();
    return json({ count: count?.n ?? 0, events: rows.results || [] });
  }
  if (path === "/admin/api/usage" && method === "DELETE") {
    const cutoff = Math.floor(Date.now()/1000) - USAGE_RETENTION_SECONDS;
    await env.DB.prepare("DELETE FROM harness_pro_usage WHERE created_at < ?").bind(cutoff).run();
    return json({ ok: true, cutoff });
  }
  if (path === "/admin/api/users" && method === "GET") return adminUsers(env);
  const match = /^\/admin\/api\/users\/([^/]+)(\/snapshot)?$/.exec(path);
  const rawId = match?.[1];
  if (!match || !rawId) return fail("not_found", "Not found.", 404);
  const id = decodeURIComponent(rawId);
  const isSnapshot = !!match[2];
  if (isSnapshot && method === "PUT") return adminReplaceSnapshot(env, id, request);
  if (!isSnapshot && method === "GET") return adminUserDetail(env, id);
  if (!isSnapshot && method === "PUT") return adminUpdateUser(env, id, request);
  if (!isSnapshot && method === "DELETE") return adminDeleteUser(env, id);
  return fail("method_not_allowed", "Method not allowed.", 405);
}
__name(routeAdmin, "routeAdmin");
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method;
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(env) });
    }
    let response;
    if (path === "/admin" || path.startsWith("/admin/")) {
      response = await routeAdmin(env, request, path);
    } else if (path === "/" && method === "GET") {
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
          "/update.json",
          "/api/usage/v1"
        ]
      });
    } else if (path === "/health" && method === "GET") {
      response = json({ ok: true, service: SERVICE, version: SERVICE_VERSION, time: Date.now() });
    } else if (path === "/app-config.json" && method === "GET") {
      response = await serveAppConfig(env);
    } else if (path === "/update.json" && method === "GET") {
      response = await serveUpdateManifest(env);
    } else if (path === "/api/usage/v1" && method === "POST") {
      response = await recordUsage(env, request);
    } else if (path === "/api/gists" && method === "POST") {
      response = await createGist(env, request);
    } else if (path.startsWith("/api/gists/") && method === "GET") {
      response = await getGist(env, path.slice("/api/gists/".length));
    } else if ((path === "/download/apk" || path === "/apk") && (method === "GET" || method === "HEAD")) {
      response = await serveApk(env, request);
    } else if (path === "/api/v1/auth/register" && method === "POST") {
      response = await register(env, request);
    } else if (path === "/api/v1/auth/login" && method === "POST") {
      response = await login(env, request);
    } else if (path === "/api/v1/me" && method === "GET") {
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
    if (!path.startsWith("/admin")) {
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors(env))) headers.set(key, value);
      response = new Response(response.body, { status: response.status, headers });
    }
    return response;
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
