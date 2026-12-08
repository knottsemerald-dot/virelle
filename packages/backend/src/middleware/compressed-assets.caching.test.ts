import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assetCaching } from './compressed-assets.js';

test('content-hashed build files are cached for a year and never re-checked', () => {
  assert.deepEqual(assetCaching('/index-Dgdt_wZi.js'), { maxAge: '1y', immutable: true });
  assert.deepEqual(assetCaching('/PigeonPostApp-B1YkoMSU.js'), { maxAge: '1y', immutable: true });
  assert.deepEqual(assetCaching('/index-KlsYdOYu.css'), { maxAge: '1y', immutable: true });
});

test('a file without a content hash is still re-checked every load', () => {
  assert.deepEqual(assetCaching('/app.js'), { maxAge: 0 });
  assert.deepEqual(assetCaching('/theme.css'), { maxAge: 0 });
});
