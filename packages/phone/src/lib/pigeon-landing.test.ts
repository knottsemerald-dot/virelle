import test from 'node:test';
import assert from 'node:assert/strict';
import { landingNews } from './pigeon-landing';

test('the very first bird this phone ever sees still gets its coo', () => {
  assert.deepEqual(landingNews(null, 1_000), { play: true, remember: true });
});

test('an empty loft is not news, and is not remembered as one', () => {
  assert.deepEqual(landingNews(null, 0), { play: false, remember: false });
});

test('a later landing is news once, then quiet', () => {
  assert.deepEqual(landingNews('1000', 2_000), { play: true, remember: true });
  assert.deepEqual(landingNews('2000', 2_000), { play: false, remember: false });
  assert.deepEqual(landingNews('3000', 2_000), { play: false, remember: false });
});

test('a damaged note is treated as nothing seen yet', () => {
  assert.deepEqual(landingNews('banana', 500), { play: true, remember: true });
});
