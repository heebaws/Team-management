import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STATIC_ADMIN_CREDENTIAL,
  hashWebPassword,
  validateStaticPassword,
  validateStaticUsername,
  verifyStaticAdminCredentials,
  verifyWebPassword,
} from './staticAdminAuth';

test('verifies default static admin credential via PBKDF2 without plaintext storage', async () => {
  assert.equal(DEFAULT_STATIC_ADMIN_CREDENTIAL.username, 'heebaws');
  assert.equal(
    await verifyStaticAdminCredentials('heebaws', '123456', DEFAULT_STATIC_ADMIN_CREDENTIAL),
    true
  );
  assert.equal(
    await verifyStaticAdminCredentials('Heebaws ', '123456', DEFAULT_STATIC_ADMIN_CREDENTIAL),
    true
  );
  assert.equal(
    await verifyStaticAdminCredentials('heebaws', 'wrongpass', DEFAULT_STATIC_ADMIN_CREDENTIAL),
    false
  );
  assert.equal(
    await verifyStaticAdminCredentials('other', '123456', DEFAULT_STATIC_ADMIN_CREDENTIAL),
    false
  );
});

test('hashes and verifies updated static admin password with random salt', async () => {
  const hash1 = await hashWebPassword('MyNewPass@99');
  const hash2 = await hashWebPassword('MyNewPass@99');
  assert.notEqual(hash1, hash2);
  assert.equal(await verifyWebPassword('MyNewPass@99', hash1), true);
  assert.equal(await verifyWebPassword('MyNewPass@98', hash1), false);
  assert.equal(await verifyWebPassword('MyNewPass@99', 'bad'), false);
});

test('validates static admin username and password bounds', () => {
  assert.equal(validateStaticUsername('heebaws'), 'heebaws');
  assert.equal(validateStaticUsername('a'), null);
  assert.equal(validateStaticPassword('123456'), '123456');
  assert.equal(validateStaticPassword('12345'), null);
});
