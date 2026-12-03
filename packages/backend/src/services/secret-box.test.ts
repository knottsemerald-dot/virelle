// Upstream cryptographic helper retained in isolation. Production continues to
// use credential-vault; secrets.test.ts and credential-vault.test.ts verify it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isSealedValue, openValue, sealValue } from './secret-box.js';
test('upstream envelope authenticates its key and row identity', () => {
  const key = Buffer.alloc(32, 3);
  const sealed = sealValue('synthetic-value', key, 'secret:test');
  assert.ok(isSealedValue(sealed));
  assert.ok(!sealed.includes('synthetic-value'));
  assert.equal(openValue(sealed, key, 'secret:test'), 'synthetic-value');
  assert.equal(openValue(sealed, Buffer.alloc(32, 4), 'secret:test'), null);
  assert.equal(openValue(sealed, key, 'secret:other'), null);
});
