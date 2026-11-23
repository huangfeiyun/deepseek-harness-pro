// harness-pro-sync: platform accounts and encrypted AI configuration sync for
// DeepSeek Harness Pro. Wire contract (app/lib/state/sync_api.dart):
//
//   GET    /health
//   POST   /api/v1/auth/register  {email, password}   -> {token, user, expiresAt}
//   POST   /api/v1/auth/login     {email, password}   -> {token, user, expiresAt}
//   GET    /api/v1/me             Bearer              -> {user, snapshot}
//   GET    /api/v1/sync           Bearer              -> {version, snapshot, updatedAt}
//   PUT    /api/v1/sync           Bearer {baseVersion, snapshot}
//                                                      -> {version, updatedAt}
//   DELETE /api/v1/sync           Bearer              -> {ok:true}
//
// The snapshot is stored encrypted (AES-256-GCM); the account's API keys never
// sit in the database in clear text.

import {
  decryptJson,
  encryptJson,
  hashPassword,
  randomId,
  signToken,
  verifyPassword,
  verifyToken,
} from './crypto';

export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  SYNC_ENC_KEY: string;
  TOKEN_TTL_SECONDS?: string;
  MAX_SNAPSHOT_BYTES?: string;
  ALLOWED_ORIGIN?: string;
}

const SERVICE = 'harness-pro-sync';
const SERVICE_VERSION = '1.0.0';
const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60;
const DEFAULT_MAX_SNAPSHOT_BYTES = 512 * 1024;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  salt: string;
  iterations: number;
  created_at: number;
  updated_at: number;
}

interface SnapshotRow {
  user_id: string;
  version: number;
  ciphertext: string;
  iv: string;
  updated_at: number;
}

function corsHeaders(env: Env): Record<string, string> {
  return {
    'access-control-allow-origin': env.ALLOWED_ORIGIN || '*',
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-max-age': '86400',
  };
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

function error(code: string, message: string, status: number, extra: Record<string, unknown> = {}): Response {
  return json({ error: code, message, ...extra }, status);
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null;
}

function validPassword(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length >= MIN_PASSWORD_LENGTH && value.length <= MAX_PASSWORD_LENGTH
  );
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = JSON.parse(await request.text());
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function bearerToken(request: Request): string | null {
  const value = request.headers.get('authorization');
  if (!value) return null;
  const match = /^Bearer\s+(.+)$/i.exec(value.trim());
  return match?.[1] ?? null;
}

/** The signed-in user's claims, or a 401 response. */
async function requireUser(request: Request, env: Env): Promise<{ sub: string; email: string } | Response> {
  const token = bearerToken(request);
  if (!token) return error('missing_token', 'Sign in first.', 401);
  const claims = await verifyToken(env.JWT_SECRET, token);
  if (!claims) return error('invalid_token', 'The session has expired. Sign in again.', 401);
  return { sub: claims.sub, email: claims.email };
}

async function issueToken(env: Env, user: UserRow): Promise<{ token: string; expiresAt: number }> {
  const ttl = Number(env.TOKEN_TTL_SECONDS) > 0 ? Number(env.TOKEN_TTL_SECONDS) : DEFAULT_TTL_SECONDS;
  const token = await signToken(env.JWT_SECRET, user.id, user.email, ttl);
  return { token, expiresAt: Math.floor(Date.now() / 1000) + ttl };
}

async function register(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  if (!email) return error('invalid_email', 'Enter a valid email address.', 400);
  if (!validPassword(body?.password)) {
    return error('weak_password', `The password must be ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} characters.`, 400);
  }
  const existing = await env.DB.prepare('SELECT id FROM harness_users WHERE email = ?').bind(email).first<{ id: string }>();
  if (existing) return error('email_taken', 'This email is already registered.', 409);

  const record = await hashPassword(body.password);
  const now = Date.now();
  const user: UserRow = {
    id: randomId(),
    email,
    password_hash: record.hash,
    salt: record.salt,
    iterations: record.iterations,
    created_at: now,
    updated_at: now,
  };
  try {
    await env.DB.prepare(
      'INSERT INTO harness_users (id, email, password_hash, salt, iterations, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(user.id, user.email, user.password_hash, user.salt, user.iterations, user.created_at, user.updated_at)
      .run();
  } catch (cause) {
    if (String(cause).includes('UNIQUE')) return error('email_taken', 'This email is already registered.', 409);
    throw cause;
  }
  const { token, expiresAt } = await issueToken(env, user);
  return json({ token, user: { id: user.id, email: user.email }, expiresAt }, 201);
}

async function login(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = normalizeEmail(body?.email);
  if (!email || typeof body?.password !== 'string' || body.password.length > MAX_PASSWORD_LENGTH) {
    return error('invalid_credentials', 'Wrong email or password.', 401);
  }
  const user = await env.DB.prepare('SELECT * FROM harness_users WHERE email = ?')
    .bind(email)
    .first<UserRow>();
  if (!user) return error('invalid_credentials', 'Wrong email or password.', 401);
  const ok = await verifyPassword(body.password, {
    hash: user.password_hash,
    salt: user.salt,
    iterations: user.iterations,
  });
  if (!ok) return error('invalid_credentials', 'Wrong email or password.', 401);
  const { token, expiresAt } = await issueToken(env, user);
  return json({ token, user: { id: user.id, email: user.email }, expiresAt });
}

async function snapshotRow(env: Env, userId: string): Promise<SnapshotRow | null> {
  return env.DB.prepare('SELECT * FROM harness_snapshots WHERE user_id = ?').bind(userId).first<SnapshotRow>();
}

async function me(request: Request, env: Env, auth: { sub: string; email: string }): Promise<Response> {
  const row = await snapshotRow(env, auth.sub);
  return json({
    user: { id: auth.sub, email: auth.email },
    snapshot: row ? { version: row.version, updatedAt: row.updated_at } : null,
  });
}

async function getSync(env: Env, auth: { sub: string; email: string }): Promise<Response> {
  const row = await snapshotRow(env, auth.sub);
  if (!row) return json({ version: 0, snapshot: null, updatedAt: null });
  let snapshot: unknown;
  try {
    snapshot = await decryptJson(env.SYNC_ENC_KEY, { ciphertext: row.ciphertext, iv: row.iv });
  } catch (cause) {
    console.error('snapshot decrypt failed', cause);
    return error('snapshot_unreadable', 'The stored configuration could not be read.', 500);
  }
  return json({ version: row.version, snapshot, updatedAt: row.updated_at });
}

async function putSync(request: Request, env: Env, auth: { sub: string; email: string }): Promise<Response> {
  const body = await readJson(request);
  if (!body) return error('invalid_body', 'Send a JSON object.', 400);
  const baseVersion = body.baseVersion;
  if (!Number.isInteger(baseVersion) || (baseVersion as number) < 0) {
    return error('invalid_version', 'baseVersion must be a non-negative integer.', 400);
  }
  const snapshot = body.snapshot;
  if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return error('invalid_snapshot', 'snapshot must be a JSON object.', 400);
  }
  const maxBytes =
    Number(env.MAX_SNAPSHOT_BYTES) > 0 ? Number(env.MAX_SNAPSHOT_BYTES) : DEFAULT_MAX_SNAPSHOT_BYTES;
  const size = new TextEncoder().encode(JSON.stringify(snapshot)).length;
  if (size > maxBytes) return error('snapshot_too_large', `The configuration exceeds ${maxBytes} bytes.`, 413);

  const encrypted = await encryptJson(env.SYNC_ENC_KEY, snapshot);
  const version = (baseVersion as number) + 1;
  const updatedAt = Date.now();
  // One conditional upsert: the row only changes when it is still at
  // baseVersion, so two devices cannot silently overwrite each other.
  const result = await env.DB.prepare(
    `INSERT INTO harness_snapshots (user_id, version, ciphertext, iv, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       version = excluded.version,
       ciphertext = excluded.ciphertext,
       iv = excluded.iv,
       updated_at = excluded.updated_at
     WHERE harness_snapshots.version = ?`,
  )
    .bind(auth.sub, version, encrypted.ciphertext, encrypted.iv, updatedAt, baseVersion)
    .run();
  if (result.meta.changes !== 1) {
    const current = await snapshotRow(env, auth.sub);
    return error('conflict', 'The configuration changed elsewhere. Pull it first, then push again.', 409, {
      version: current?.version ?? 0,
      updatedAt: current?.updated_at ?? null,
    });
  }
  return json({ version, updatedAt });
}

async function deleteSync(env: Env, auth: { sub: string; email: string }): Promise<Response> {
  await env.DB.prepare('DELETE FROM harness_snapshots WHERE user_id = ?').bind(auth.sub).run();
  return json({ ok: true });
}

async function route(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (path === '/' && method === 'GET') {
    return json({ service: SERVICE, version: SERVICE_VERSION });
  }
  if (path === '/health' && method === 'GET') {
    return json({ ok: true, service: SERVICE, version: SERVICE_VERSION, time: new Date().toISOString() });
  }
  if (path === '/api/v1/auth/register' && method === 'POST') return register(request, env);
  if (path === '/api/v1/auth/login' && method === 'POST') return login(request, env);

  if (path === '/api/v1/me' && method === 'GET') {
    const auth = await requireUser(request, env);
    return auth instanceof Response ? auth : me(request, env, auth);
  }
  if (path === '/api/v1/sync' && method === 'GET') {
    const auth = await requireUser(request, env);
    return auth instanceof Response ? auth : getSync(env, auth);
  }
  if (path === '/api/v1/sync' && method === 'PUT') {
    const auth = await requireUser(request, env);
    return auth instanceof Response ? auth : putSync(request, env, auth);
  }
  if (path === '/api/v1/sync' && method === 'DELETE') {
    const auth = await requireUser(request, env);
    return auth instanceof Response ? auth : deleteSync(env, auth);
  }
  return error('not_found', 'No such endpoint.', 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(env);
    if (request.method.toUpperCase() === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const response = await route(request, env, new URL(request.url));
      for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
      return response;
    } catch (cause) {
      console.error('request failed', cause);
      return json({ error: 'internal', message: 'Internal error.' }, 500, cors);
    }
  },
} satisfies ExportedHandler<Env>;
