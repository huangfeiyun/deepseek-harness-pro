import { describe, expect, it } from 'vitest';

import worker, { type Env } from '../src/index';
import { signToken } from '../src/crypto';

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(3)));

/** A DB stub for routes that only read an empty snapshot. */
function emptyDb(): D1Database {
  const statement = {
    bind: () => statement,
    first: async () => null,
    run: async () => ({ meta: { changes: 0 } }),
    all: async () => ({ results: [] }),
  };
  return { prepare: () => statement } as unknown as D1Database;
}

function env(overrides: Partial<Env> = {}): Env {
  return { DB: emptyDb(), JWT_SECRET: 'test-secret', SYNC_ENC_KEY: KEY, ...overrides };
}

function call(path: string, init: RequestInit = {}, overrides: Partial<Env> = {}): Promise<Response> {
  return worker.fetch(new Request(`https://sync.test${path}`, init), env(overrides));
}

describe('routing', () => {
  it('answers health', async () => {
    const response = await call('/health');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ ok: true, service: 'harness-pro-sync' });
  });

  it('answers the CORS preflight', async () => {
    const response = await call('/api/v1/sync', { method: 'OPTIONS' });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('returns 404 for unknown paths', async () => {
    const response = await call('/nope');
    expect(response.status).toBe(404);
  });

  it('requires a token for sync', async () => {
    const response = await call('/api/v1/sync');
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: 'missing_token' });
  });

  it('rejects a malformed token', async () => {
    const response = await call('/api/v1/sync', { headers: { authorization: 'Bearer nope' } });
    expect(response.status).toBe(401);
  });

  it('validates registration input before touching the database', async () => {
    const badEmail = await call('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'nope', password: 'long enough' }),
    });
    expect(badEmail.status).toBe(400);
    const weak = await call('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'a@example.com', password: 'short' }),
    });
    expect(weak.status).toBe(400);
  });
});

describe('authenticated routes', () => {
  it('reports an empty snapshot for me and sync', async () => {
    const token = await signToken('test-secret', 'user-1', 'a@example.com', 60);
    const headers = { authorization: `Bearer ${token}` };

    const me = await call('/api/v1/me', { headers });
    expect(me.status).toBe(200);
    await expect(me.json()).resolves.toMatchObject({
      user: { id: 'user-1', email: 'a@example.com' },
      snapshot: null,
    });

    const sync = await call('/api/v1/sync', { headers });
    await expect(sync.json()).resolves.toMatchObject({ version: 0, snapshot: null });
  });
});
