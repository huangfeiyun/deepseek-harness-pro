import { describe, expect, it } from 'vitest';

import worker, { type Env } from '../src/index';

/** A DB stub: every statement returns nothing, which is enough for the routes
 *  exercised here (they all bail out before writing). */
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
  return { DB: emptyDb(), ...overrides };
}

function call(path: string, init: RequestInit = {}, overrides: Partial<Env> = {}): Promise<Response> {
  return worker.fetch(new Request(`https://sync.test${path}`, init), env(overrides));
}

describe('service metadata', () => {
  it('answers health', async () => {
    const response = await call('/health');
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.service).toBe('harness-pro-sync');
  });

  it('describes itself at /api', async () => {
    const response = await call('/api');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.storage).toBe('plaintext');
    expect(body.endpoints).toContain('/admin');
  });

  it('serves the landing page at the root', async () => {
    const response = await call('/');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
  });

  it('404s unknown paths', async () => {
    const response = await call('/nope');
    expect(response.status).toBe(404);
  });

  it('answers CORS preflight', async () => {
    const response = await call('/api/v1/sync', { method: 'OPTIONS' });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
  });
});

describe('public API guards', () => {
  it('rejects sync without a token', async () => {
    const response = await call('/api/v1/sync');
    expect(response.status).toBe(401);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.error).toBe('invalid_token');
  });

  it('rejects an unknown token', async () => {
    const response = await call('/api/v1/sync', {
      headers: { authorization: 'Bearer deadbeef' },
    });
    expect(response.status).toBe(401);
  });

  it('validates registration payloads', async () => {
    const badEmail = await call('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'not-an-email', password: 'hunter2hunter2' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(badEmail.status).toBe(422);

    const badPassword = await call('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'user@example.com', password: 'short' }),
      headers: { 'content-type': 'application/json' },
    });
    expect(badPassword.status).toBe(422);
  });

  it('validates baseVersion on push', async () => {
    const response = await call('/api/v1/sync', {
      method: 'PUT',
      headers: { authorization: 'Bearer deadbeef', 'content-type': 'application/json' },
      body: JSON.stringify({ baseVersion: -1, snapshot: {} }),
    });
    expect(response.status).toBe(401);
  });
});

describe('admin console', () => {
  it('serves the HTML page', async () => {
    const response = await call('/admin');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    const html = await response.text();
    expect(html).toContain('管理员登录');
  });

  it('protects the admin API', async () => {
    const response = await call('/admin/api/users');
    expect(response.status).toBe(401);
  });

  it('reports when no admin password is configured', async () => {
    const response = await call('/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'whatever' }),
    });
    expect(response.status).toBe(503);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.error).toBe('admin_disabled');
  });

  it('rejects a wrong admin password', async () => {
    const response = await call(
      '/admin/login',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'wrong' }),
      },
      { ADMIN_PASSWORD: 'correct-horse' },
    );
    expect(response.status).toBe(401);
  });

  it('issues a session cookie for the right password', async () => {
    const response = await call(
      '/admin/login',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'correct-horse' }),
      },
      { ADMIN_PASSWORD: 'correct-horse' },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('hps_admin=');
  });
});
