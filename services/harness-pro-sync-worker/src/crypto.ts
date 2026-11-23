// Password hashing, session tokens and snapshot encryption for harness-pro-sync.
// Everything here uses WebCrypto only, so it runs unchanged in the Worker and
// in Vitest (Node 24).

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export const PASSWORD_ITERATIONS = 210_000;

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  return base64ToBytes(padded);
}

export function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function randomId(): string {
  return crypto.randomUUID();
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

async function derivePassword(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export interface PasswordRecord {
  hash: string;
  salt: string;
  iterations: number;
}

export async function hashPassword(password: string): Promise<PasswordRecord> {
  const salt = randomBytes(16);
  const hash = await derivePassword(password, salt, PASSWORD_ITERATIONS);
  return { hash: bytesToBase64(hash), salt: bytesToBase64(salt), iterations: PASSWORD_ITERATIONS };
}

export async function verifyPassword(password: string, record: PasswordRecord): Promise<boolean> {
  const salt = base64ToBytes(record.salt);
  const expected = base64ToBytes(record.hash);
  const actual = await derivePassword(password, salt, record.iterations);
  return timingSafeEqual(expected, actual);
}

export interface TokenClaims {
  /** User id. */
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', textEncoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), textEncoder.encode(data));
  return new Uint8Array(signature);
}

export async function signToken(secret: string, subject: string, email: string, ttlSeconds: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(textEncoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = bytesToBase64Url(
    textEncoder.encode(JSON.stringify({ sub: subject, email, iat: now, exp: now + ttlSeconds })),
  );
  const signature = bytesToBase64Url(await hmac(secret, `${header}.${payload}`));
  return `${header}.${payload}.${signature}`;
}

/** The claims of a valid, unexpired token; null for anything else. */
export async function verifyToken(secret: string, token: string): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts as [string, string, string];
  const expected = await hmac(secret, `${header}.${payload}`);
  if (!timingSafeEqual(expected, base64UrlToBytes(signature))) return null;
  try {
    const claims = JSON.parse(textDecoder.decode(base64UrlToBytes(payload))) as Partial<TokenClaims>;
    if (typeof claims.sub !== 'string' || typeof claims.email !== 'string') return null;
    if (typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return { sub: claims.sub, email: claims.email, iat: claims.iat ?? 0, exp: claims.exp };
  } catch {
    return null;
  }
}

export interface EncryptedValue {
  ciphertext: string;
  iv: string;
}

async function importSyncKey(base64Key: string): Promise<CryptoKey> {
  const raw = base64ToBytes(base64Key);
  if (raw.length !== 32) throw new Error('SYNC_ENC_KEY must be 32 bytes, base64 encoded');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptJson(base64Key: string, value: unknown): Promise<EncryptedValue> {
  const iv = randomBytes(12);
  const plaintext = textEncoder.encode(JSON.stringify(value));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await importSyncKey(base64Key), plaintext);
  return { ciphertext: bytesToBase64(new Uint8Array(encrypted)), iv: bytesToBase64(iv) };
}

export async function decryptJson(base64Key: string, value: EncryptedValue): Promise<unknown> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(value.iv) },
    await importSyncKey(base64Key),
    base64ToBytes(value.ciphertext),
  );
  return JSON.parse(textDecoder.decode(plaintext));
}
