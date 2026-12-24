import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlacements, MAX_PLACED } from './sticker-placements.js';
import { buildStickerCatalogBlock } from './hooks.js';
import { stickerKeptFromChat } from './stickers.js';

const good = { id: 'abcd1234', url: '/stickers/pack-1/a-b.png', room: 'home', x: 0.4, y: 300, size: 96, tilt: -8, finish: 'holo', pattern: 'dots', puffy: false, gold: false };

test('a good placement comes back unchanged', () => {
  assert.deepEqual(cleanPlacements([good]), [good]);
});

test('numbers are clamped and an unknown finish becomes plain', () => {
  const [p] = cleanPlacements([{ ...good, x: 9, y: -50, size: 9999, tilt: 720, finish: 'lava' }]);
  assert.equal(p.x, 1); assert.equal(p.y, 0); assert.equal(p.size, 260); assert.equal(p.tilt, 180); assert.equal(p.finish, 'plain');
});

test('an older placement gets the new fields, and the old puffy finish becomes gloss, domed', () => {
  const { pattern: _p, puffy: _d, gold: _g, ...old } = good;
  assert.deepEqual(cleanPlacements([old]), [{ ...good, pattern: 'smooth' }]);
  const [p] = cleanPlacements([{ ...old, finish: 'puffy' }]);
  assert.equal(p.finish, 'gloss'); assert.equal(p.puffy, true);
  const [c] = cleanPlacements([{ ...good, finish: 'chrome', gold: true, pattern: 'zigzag' }]);
  assert.equal(c.finish, 'chrome'); assert.equal(c.gold, true); assert.equal(c.pattern, 'smooth');
});

test('a picture from outside the sticker folder is refused', () => {
  for (const url of ['https://evil.example/x.png', '/stickers/../config.json', '/api/files/1', '/stickers/p/..%2f', 'javascript:alert(1)']) {
    assert.deepEqual(cleanPlacements([{ ...good, url }]), [], url);
  }
});

test('junk, duplicates and bad rooms are dropped', () => {
  assert.deepEqual(cleanPlacements('nope'), []);
  assert.equal(cleanPlacements([null, 3, {}, good, good, { ...good, id: 'zzzz9999', room: 'a b<script>' }]).length, 1);
});

test('the oldest fall off past the limit', () => {
  const many = Array.from({ length: MAX_PLACED + 5 }, (_, i) => ({ ...good, id: `id-${String(i).padStart(4, '0')}` }));
  const out = cleanPlacements(many);
  assert.equal(out.length, MAX_PLACED);
  assert.equal(out[0].id, 'id-0005');
});

test('a "just you" sticker stays out of the chat catalog while its packmates stay in', () => {
  assert.equal(stickerKeptFromChat({ user_only: 0, just_you: 1 }), true);
  assert.equal(stickerKeptFromChat({ user_only: 1, just_you: 0 }), true);
  assert.equal(stickerKeptFromChat({ user_only: 0, just_you: 0 }), false);
  assert.equal(stickerKeptFromChat({ user_only: 0 }), false, 'a house that has not restarted yet has no column');
  const block = buildStickerCatalogBlock([
    { name: 'frog', pack_name: 'Mine', user_only: stickerKeptFromChat({ user_only: 0, just_you: 1 }) },
    { name: 'moth', pack_name: 'Mine', user_only: stickerKeptFromChat({ user_only: 0, just_you: 0 }) },
  ])!;
  assert.match(block, /:mine_moth:/i);
  assert.doesNotMatch(block, /frog/);
});
