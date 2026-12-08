import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deskSlug, meterBlocks } from './DeskBits';

test('a meter lights blocks for a percentage', () => {
  assert.equal(meterBlocks(0), 0);
  assert.equal(meterBlocks(3), 1);
  assert.equal(meterBlocks(62), 6);
  assert.equal(meterBlocks(100), 10);
  assert.equal(meterBlocks(140), 10);
  assert.equal(meterBlocks(50, 5), 3);
});

test('text becomes a short file name', () => {
  assert.equal(deskSlug('Night Watch: Settings held'), 'night_watch_settings_hel');
  assert.equal(deskSlug('  '), '');
});
