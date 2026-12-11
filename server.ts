import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  hashPassword,
  signAuthToken,
  validatePassword,
  validateUsername,
  verifyAuthToken,
  verifyPasswordHash,
  verifyPlaintextConstantTime,
  type AdminTokenPayload,
} from './src/utils/authCrypto.ts';

interface StoredAdminCredential {
  username: string;
  passwordHash: string;
  claimedAt: string;
  updatedAt: string;
  changedByAdmin?: boolean;
}

interface AuthenticatedRequest extends Request {
  admin?: AdminTokenPayload;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || randomBytes(32).toString('hex');
const AUTH_DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTH_FILE_PATH = path.join(AUTH_DATA_DIR, 'admin-auth.json');

function getEnvAdminConfig(): { username: string; password: string } | null {
  const password = process.env.ADMIN_PASSWORD?.trim();
  if (!password) return null;
  const username = validateUsername(process.env.ADMIN_USERNAME || 'admin') || 'admin';
  return { username, password };
}

function readClaimedAdmin(): StoredAdminCredential | null {
  try {
    if (!fs.existsSync(AUTH_FILE_PATH)) return null;
    const raw = fs.readFileSync(AUTH_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredential>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.passwordHash === 'string' &&
      parsed.passwordHash.includes(':')
    ) {
      return {
        username: parsed.username,
        passwordHash: parsed.passwordHash,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        changedByAdmin: Boolean(parsed.changedByAdmin),
      };
    }
  } catch {
    return null;
  }
  return null;
}

function getActiveAdminAuth():
  | { mode: 'env'; username: string; password: string }
  | { mode: 'claimed'; username: string; passwordHash: string; claimedAt: string }
  | null {
  const claimed = readClaimedAdmin();
  if (claimed?.changedByAdmin) {
    return {
      mode: 'claimed',
      username: claimed.username,
      passwordHash: claimed.passwordHash,
      claimedAt: claimed.claimedAt,
    };
  }
  const envCfg = getEnvAdminConfig();
  if (envCfg) {
    return { mode: 'env', username: envCfg.username, password: envCfg.password };
  }
  if (claimed) {
    return {
      mode: 'claimed',
      username: claimed.username,
      passwordHash: claimed.passwordHash,
      claimedAt: claimed.claimedAt,
    };
  }
  return null;
}

function writeClaimedAdmin(record: StoredAdminCredential): void {
  fs.mkdirSync(AUTH_DATA_DIR, { recursive: true });
  fs.writeFileSync(AUTH_FILE_PATH, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function requireAdminBearer(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyAuthToken(token, SESSION_SECRET);
  if (!payload) {
    res.status(401).json({ ok: false, error: 'Session expired or invalid.' });
    return;
  }
  req.admin = payload;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/auth/status', (_req, res) => {
    const active = getActiveAdminAuth();
    res.json({
      adminConfigured: Boolean(active),
      adminUsername: active?.username ?? 'admin',
      envConfigured: active?.mode === 'env',
      canChangePassword: Boolean(active),
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    if (getEnvAdminConfig()) {
      res.status(409).json({ ok: false, error: 'Admin password is already configured via environment secrets.' });
      return;
    }
    if (readClaimedAdmin()) {
      res.status(409).json({ ok: false, error: 'Admin account has already been set up. Please sign in.' });
      return;
    }

    const username = validateUsername(req.body?.username);
    const password = validatePassword(req.body?.password);
    if (!username) {
      res.status(400).json({ ok: false, error: 'Username must be 2-64 characters (letters, numbers, ., _, @, -).' });
      return;
    }
    if (!password) {
      res.status(400).json({ ok: false, error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const record: StoredAdminCredential = {
      username,
      passwordHash: hashPassword(password),
      claimedAt: now,
      updatedAt: now,
    };

    try {
      fs.mkdirSync(AUTH_DATA_DIR, { recursive: true });
      fs.writeFileSync(AUTH_FILE_PATH, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
        flag: 'wx',
      });
    } catch {
      res.status(409).json({ ok: false, error: 'Admin account has already been set up. Please sign in.' });
      return;
    }

    const token = signAuthToken(username, SESSION_SECRET);
    res.status(201).json({
      ok: true,
      role: 'admin',
      username,
      token,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawUsername = req.body?.username;
    const rawPassword = req.body?.password;
    if (typeof rawUsername !== 'string' || typeof rawPassword !== 'string') {
      res.status(400).json({ ok: false, error: 'Username and password are required.' });
      return;
    }

    const username = rawUsername.trim();
    if (!username || !rawPassword) {
      res.status(400).json({ ok: false, error: 'Username and password are required.' });
      return;
    }

    const active = getActiveAdminAuth();
    if (!active) {
      res.status(401).json({ ok: false, error: 'Invalid username or password.' });
      return;
    }

    const userOk = username.toLowerCase() === active.username.toLowerCase();
    const passOk =
      active.mode === 'env'
        ? verifyPlaintextConstantTime(rawPassword, active.password)
        : verifyPasswordHash(rawPassword, active.passwordHash);

    if (!userOk || !passOk) {
      res.status(401).json({ ok: false, error: 'Invalid username or password.' });
      return;
    }

    const token = signAuthToken(active.username, SESSION_SECRET);
    res.json({ ok: true, role: 'admin', username: active.username, token });
  });

  app.get('/api/auth/me', requireAdminBearer, (req: AuthenticatedRequest, res) => {
    res.json({
      ok: true,
      role: 'admin',
      username: req.admin!.sub,
    });
  });

  app.post('/api/auth/change-password', requireAdminBearer, (req: AuthenticatedRequest, res) => {
    const active = getActiveAdminAuth();
    if (!active) {
      res.status(404).json({ ok: false, error: 'No admin account configured yet.' });
      return;
    }

    const currentPassword = req.body?.currentPassword;
    const newPassword = validatePassword(req.body?.newPassword);
    const nextUsername = req.body?.username
      ? validateUsername(req.body.username)
      : active.username;

    const currentOk =
      typeof currentPassword === 'string' &&
      (active.mode === 'env'
        ? verifyPlaintextConstantTime(currentPassword, active.password)
        : verifyPasswordHash(currentPassword, active.passwordHash));

    if (!currentOk) {
      res.status(401).json({ ok: false, error: 'Current password is incorrect.' });
      return;
    }
    if (!nextUsername) {
      res.status(400).json({ ok: false, error: 'Username must be 2-64 valid characters.' });
      return;
    }
    if (!newPassword) {
      res.status(400).json({ ok: false, error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const updated: StoredAdminCredential = {
      username: nextUsername,
      passwordHash: hashPassword(newPassword),
      claimedAt: active.mode === 'claimed' ? active.claimedAt : now,
      updatedAt: now,
      changedByAdmin: true,
    };
    writeClaimedAdmin(updated);

    const token = signAuthToken(nextUsername, SESSION_SECRET);
    res.json({ ok: true, username: nextUsername, token });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Heebaws server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
