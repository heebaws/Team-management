export interface StaticAdminCredential {
  username: string;
  passwordHash: string;
}

const STATIC_ADMIN_STORAGE_KEY = 'heebaws_static_admin_v1';
const PBKDF2_ITERATIONS = 100_000;

// Salted PBKDF2-SHA256 digest used only when hosted statically without a Node /api backend
export const DEFAULT_STATIC_ADMIN_CREDENTIAL: StaticAdminCredential = {
  username: 'heebaws',
  passwordHash:
    'a92861d26dbc4c44ef6b55276070d5c2:c531f1a08d9872cfe713dab1a1eec7f93f5093071c05d046c4afcff99e93ce70',
};

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function validateStaticUsername(username: unknown): string | null {
  if (typeof username !== 'string') return null;
  const trimmed = username.trim();
  if (trimmed.length < 2 || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9._@-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function validateStaticPassword(password: unknown): string | null {
  if (typeof password !== 'string') return null;
  if (password.length < 6 || password.length > 128) return null;
  return password;
}

async function derivePbkdf2(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBuffer = new Uint8Array(salt).buffer;
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

export async function hashWebPassword(password: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2(password, salt);
  return `${bytesToHex(salt)}:${bytesToHex(derived)}`;
}

export async function verifyWebPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const salt = hexToBytes(parts[0]);
  const expected = hexToBytes(parts[1]);
  if (!salt || !expected || salt.length === 0 || expected.length !== 32) {
    return false;
  }
  try {
    const derived = await derivePbkdf2(password, salt);
    return constantTimeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function loadStaticAdminCredential(): StaticAdminCredential {
  try {
    const raw = localStorage.getItem(STATIC_ADMIN_STORAGE_KEY);
    if (!raw) return DEFAULT_STATIC_ADMIN_CREDENTIAL;
    const parsed = JSON.parse(raw) as Partial<StaticAdminCredential>;
    if (
      typeof parsed.username === 'string' &&
      parsed.username.trim().length >= 2 &&
      typeof parsed.passwordHash === 'string' &&
      parsed.passwordHash.includes(':')
    ) {
      return {
        username: parsed.username.trim(),
        passwordHash: parsed.passwordHash,
      };
    }
  } catch {
    // fallback to default
  }
  return DEFAULT_STATIC_ADMIN_CREDENTIAL;
}

export function saveStaticAdminCredential(credential: StaticAdminCredential): void {
  try {
    localStorage.setItem(STATIC_ADMIN_STORAGE_KEY, JSON.stringify(credential));
  } catch {
    // ignore storage quota errors
  }
}

export async function verifyStaticAdminCredentials(
  username: string,
  password: string,
  credential: StaticAdminCredential = loadStaticAdminCredential()
): Promise<boolean> {
  const clean = username.trim();
  if (!clean || !password) return false;
  if (clean.toLowerCase() !== credential.username.toLowerCase()) return false;
  return verifyWebPassword(password, credential.passwordHash);
}
