import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  signAuthToken,
  validatePassword,
  validateUsername,
  verifyAuthToken,
  verifyPasswordHash,
  verifyPlaintextConstantTime,
} from './authCrypto';

test('hashes and verifies passwords with per-salt scrypt', () => {
  const hash1 = hashPassword('Heebaws@2026');
  const hash2 = hashPassword('Heebaws@2026');
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPasswordHash('Heebaws@2026', hash1), true);
  assert.equal(verifyPasswordHash('WrongPass123', hash1), false);
  assert.equal(verifyPasswordHash('Heebaws@2026', 'malformed'), false);
});

test('verifies env passcodes in constant time', () => {
  assert.equal(verifyPlaintextConstantTime('secret-pass', 'secret-pass'), true);
  assert.equal(verifyPlaintextConstantTime('secret-pas', 'secret-pass'), false);
  assert.equal(verifyPlaintextConstantTime('', 'secret-pass'), false);
});

test('signs and verifies admin bearer tokens with expiry check', () => {
  const secret = 'test-signing-secret-key';
  const token = signAuthToken('admin', secret, 60_000);
  const verified = verifyAuthToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.sub, 'admin');
  assert.equal(verified.role, 'admin');

  assert.equal(verifyAuthToken(`${token}tamper`, secret), null);
  assert.equal(verifyAuthToken(token, 'wrong-secret'), null);

  const expired = signAuthToken('admin', secret, -1000);
  assert.equal(verifyAuthToken(expired, secret), null);
});

test('validates username and password bounds safely', () => {
  assert.equal(validateUsername('admin'), 'admin');
  assert.equal(validateUsername('  HB_01.user  '), 'HB_01.user');
  assert.equal(validateUsername('a'), null);
  assert.equal(validateUsername('bad user!'), null);
  assert.equal(validateUsername({ $ne: '' }), null);

  assert.equal(validatePassword('123456'), '123456');
  assert.equal(validatePassword('12345'), null);
  assert.equal(validatePassword({ $gt: '' }), null);
});

import { resolveActiveAdminAuth } from './authCrypto';

test('resolves active admin auth across bootstrap, env, and changedByAdmin overrides', () => {
  const bootstrap = {
    username: 'heebaws',
    passwordHash: hashPassword('123456'),
    claimedAt: '2026-12-11T00:00:00.000Z',
  };

  // Without env or saved file (shared link / new device), falls back to bootstrap heebaws
  const fromBootstrap = resolveActiveAdminAuth({
    envConfig: null,
    claimed: null,
    bootstrap,
  });
  assert.equal(fromBootstrap.mode, 'claimed');
  assert.equal(fromBootstrap.username, 'heebaws');
  if (fromBootstrap.mode === 'claimed') {
    assert.equal(verifyPasswordHash('123456', fromBootstrap.passwordHash), true);
    assert.equal(verifyPasswordHash('wrong', fromBootstrap.passwordHash), false);
  }

  // Env config overrides bootstrap
  const fromEnv = resolveActiveAdminAuth({
    envConfig: { username: 'heebaws', password: 'env-password' },
    claimed: null,
    bootstrap,
  });
  assert.equal(fromEnv.mode, 'env');

  // Admin password change overrides env config
  const fromAdminChange = resolveActiveAdminAuth({
    envConfig: { username: 'heebaws', password: 'env-password' },
    claimed: {
      username: 'heebaws',
      passwordHash: hashPassword('new-pass-99'),
      claimedAt: '2026-12-11T00:00:00.000Z',
      updatedAt: '2026-12-11T01:00:00.000Z',
      changedByAdmin: true,
    },
    bootstrap,
  });
  assert.equal(fromAdminChange.mode, 'claimed');
  if (fromAdminChange.mode === 'claimed') {
    assert.equal(verifyPasswordHash('new-pass-99', fromAdminChange.passwordHash), true);
  }
});

