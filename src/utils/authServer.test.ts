import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ADMIN_EMAIL,
  JarvisAuthStore,
  hashPasswordScrypt,
  verifyPasswordScrypt,
} from './authServer';

test('hashPasswordScrypt and verifyPasswordScrypt validate matching and non-matching passwords', () => {
  const record = hashPasswordScrypt('StrongPass!2026');
  assert.ok(record.salt.length >= 32);
  assert.ok(record.hash.length >= 64);
  assert.equal(verifyPasswordScrypt('StrongPass!2026', record), true);
  assert.equal(verifyPasswordScrypt('WrongPass!2026', record), false);
});

test('JarvisAuthStore locks one-time claim setup after first registration and enforces credentials', () => {
  const store = new JarvisAuthStore({
    getEnvEmail: () => undefined,
    getEnvPassword: () => undefined,
  });

  assert.equal(store.getStatus().configured, false);
  assert.equal(store.getStatus().adminEmail, DEFAULT_ADMIN_EMAIL);

  const wrongEmailClaim = store.claimFirstRunCredentials(
    'other@example.com',
    'ValidPass123',
  );
  assert.equal(wrongEmailClaim.ok, false);

  const claim = store.claimFirstRunCredentials(
    DEFAULT_ADMIN_EMAIL,
    'ValidPass123',
  );
  assert.equal(claim.ok, true);
  assert.equal(store.getStatus().configured, true);
  assert.equal(store.getStatus().source, 'claimed');

  // Second claim attempt must be rejected atomically
  const secondClaim = store.claimFirstRunCredentials(
    DEFAULT_ADMIN_EMAIL,
    'AnotherPass456',
  );
  assert.equal(secondClaim.ok, false);
  if (!secondClaim.ok) {
    assert.equal(secondClaim.status, 409);
  }

  // Wrong password fails
  const badLogin = store.authenticate(DEFAULT_ADMIN_EMAIL, 'WrongPass');
  assert.equal(badLogin.ok, false);

  // Correct credentials succeed and issue valid Bearer token
  const goodLogin = store.authenticate(DEFAULT_ADMIN_EMAIL, 'ValidPass123');
  assert.equal(goodLogin.ok, true);
  if (goodLogin.ok) {
    const verified = store.verifyBearerToken(`Bearer ${goodLogin.session.token}`);
    assert.ok(verified);
    assert.equal(verified?.email, DEFAULT_ADMIN_EMAIL);

    store.revokeBearerToken(`Bearer ${goodLogin.session.token}`);
    assert.equal(
      store.verifyBearerToken(`Bearer ${goodLogin.session.token}`),
      null,
    );
  }
});

test('process.env password always overrides claimed fallback hash', () => {
  let envPass: string | undefined = undefined;
  const store = new JarvisAuthStore({
    getEnvEmail: () => DEFAULT_ADMIN_EMAIL,
    getEnvPassword: () => envPass,
  });

  const claim = store.claimFirstRunCredentials(
    DEFAULT_ADMIN_EMAIL,
    'ClaimedPass99',
  );
  assert.equal(claim.ok, true);

  // Now configure env secret override
  envPass = 'EnvSecretOverride99';
  assert.equal(store.getStatus().source, 'env');
  assert.equal(store.authenticate(DEFAULT_ADMIN_EMAIL, 'ClaimedPass99').ok, false);
  assert.equal(
    store.authenticate(DEFAULT_ADMIN_EMAIL, 'EnvSecretOverride99').ok,
    true,
  );
});
