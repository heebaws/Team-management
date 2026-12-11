import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export interface AdminTokenPayload {
  sub: string;
  role: 'admin';
  iat: number;
  exp: number;
}

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

export function validateUsername(username: unknown): string | null {
  if (typeof username !== 'string') return null;
  const trimmed = username.trim();
  if (trimmed.length < 2 || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9._@-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function validatePassword(password: unknown): string | null {
  if (typeof password !== 'string') return null;
  if (password.length < 6 || password.length > 128) return null;
  return password;
}

export function hashPassword(password: string, saltHex?: string): string {
  const salt = saltHex ?? randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `${salt}:${derived.toString('hex')}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex || expectedHex.length !== KEY_LEN * 2) return false;
  try {
    const derived = scryptSync(password, salt, KEY_LEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    });
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function verifyPlaintextConstantTime(input: string, expected: string): boolean {
  const a = createHash('sha256').update(input).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function fromBase64Url(input: string): string {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signAuthToken(
  username: string,
  secret: string,
  ttlMs = 1000 * 60 * 60 * 12
): string {
  const now = Date.now();
  const payload: AdminTokenPayload = {
    sub: username,
    role: 'admin',
    iat: now,
    exp: now + ttlMs,
  };
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const data = `${headerB64}.${payloadB64}`;
  const sig = toBase64Url(createHmac('sha256', secret).update(data).digest());
  return `${data}.${sig}`;
}

export function verifyAuthToken(token: string, secret: string): AdminTokenPayload | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  const data = `${headerB64}.${payloadB64}`;
  const expectedSig = toBase64Url(createHmac('sha256', secret).update(data).digest());
  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(payloadB64)) as Partial<AdminTokenPayload>;
    if (
      typeof payload.sub !== 'string' ||
      payload.role !== 'admin' ||
      typeof payload.exp !== 'number' ||
      Date.now() > payload.exp
    ) {
      return null;
    }
    return payload as AdminTokenPayload;
  } catch {
    return null;
  }
}

export interface StoredAdminCredential {
  username: string;
  passwordHash: string;
  claimedAt: string;
  updatedAt: string;
  changedByAdmin?: boolean;
}

export type ActiveAdminAuth =
  | { mode: 'env'; username: string; password: string }
  | { mode: 'claimed'; username: string; passwordHash: string; claimedAt: string };

export function resolveActiveAdminAuth(options: {
  envConfig: { username: string; password: string } | null;
  claimed: StoredAdminCredential | null;
  bootstrap: { username: string; passwordHash: string; claimedAt: string };
}): ActiveAdminAuth {
  const { envConfig, claimed, bootstrap } = options;
  if (claimed?.changedByAdmin) {
    return {
      mode: 'claimed',
      username: claimed.username,
      passwordHash: claimed.passwordHash,
      claimedAt: claimed.claimedAt,
    };
  }
  if (envConfig) {
    return { mode: 'env', username: envConfig.username, password: envConfig.password };
  }
  if (claimed) {
    return {
      mode: 'claimed',
      username: claimed.username,
      passwordHash: claimed.passwordHash,
      claimedAt: claimed.claimedAt,
    };
  }
  return {
    mode: 'claimed',
    username: bootstrap.username,
    passwordHash: bootstrap.passwordHash,
    claimedAt: bootstrap.claimedAt,
  };
}

