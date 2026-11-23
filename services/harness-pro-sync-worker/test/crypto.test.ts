import { describe, expect, it } from 'vitest';

import {
  decryptJson,
  encryptJson,
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
} from '../src/crypto';

const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));

describe('password hashing', () => {
  it('accepts the right password and rejects the wrong one', async () => {
    const record = await hashPassword('correct horse battery staple');
    expect(record.iterations).toBe(210_000);
    await expect(verifyPassword('correct horse battery staple', record)).resolves.toBe(true);
    await expect(verifyPassword('wrong password', record)).resolves.toBe(false);
  });

  it('salts each hash', async () => {
    const a = await hashPassword('same password');
    const b = await hashPassword('same password');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
});

describe('session tokens', () => {
  it('round-trips the claims', async () => {
    const token = await signToken('secret', 'user-1', 'a@example.com', 60);
    const claims = await verifyToken('secret', token);
    expect(claims?.sub).toBe('user-1');
    expect(claims?.email).toBe('a@example.com');
  });

  it('rejects a token signed with another secret', async () => {
    const token = await signToken('secret', 'user-1', 'a@example.com', 60);
    await expect(verifyToken('other secret', token)).resolves.toBeNull();
  });

  it('rejects a tampered payload and an expired token', async () => {
    const token = await signToken('secret', 'user-1', 'a@example.com', 60);
    const [header, , signature] = token.split('.');
    const forged = btoa(JSON.stringify({ sub: 'user-2', email: 'b@example.com', iat: 0, exp: 9999999999 }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    await expect(verifyToken('secret', `${header}.${forged}.${signature}`)).resolves.toBeNull();

    const expired = await signToken('secret', 'user-1', 'a@example.com', -1);
    await expect(verifyToken('secret', expired)).resolves.toBeNull();
  });
});

describe('snapshot encryption', () => {
  it('round-trips a snapshot object', async () => {
    const snapshot = { version: 1, providers: [{ route: 'custom-gw' }], keys: { 'custom-gw': 'sk-test' } };
    const encrypted = await encryptJson(KEY, snapshot);
    await expect(decryptJson(KEY, encrypted)).resolves.toEqual(snapshot);
  });

  it('uses a fresh iv each time', async () => {
    const a = await encryptJson(KEY, { a: 1 });
    const b = await encryptJson(KEY, { a: 1 });
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });
});
