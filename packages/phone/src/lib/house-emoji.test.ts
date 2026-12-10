import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { HOUSE_EMOJI_RANGE, HOUSE_EMOJI_URL, probeVerdict, houseEmojiWanted, houseEmojiState, faceKey, facesNeedingTwin } from './house-emoji';

const inRange = (cp: number) => HOUSE_EMOJI_RANGE.split(', ').some((part) => {
  const [a, b] = part.replace('U+', '').split('-').map((h) => parseInt(h, 16));
  return cp >= a && cp <= (b ?? a);
});
const px = (r: number, g: number, b: number, a: number, n = 400) => { const d: number[] = []; for (let i = 0; i < n; i++) d.push(r, g, b, a); return d; };

test('the house set takes emoji and leaves the interface marks alone', () => {
  for (const ch of ['🦇', '🦆', '🧡', '✨', '🔥', '😂', '🦴', '🌙', '⭐', '❤']) assert.ok(inRange(ch.codePointAt(0)!), ch);
  for (const ch of ['✓', '✕', '✦', '◂', '▸', '▾', '▴', '↻', '·', '!', 'A', '7', '#']) assert.ok(!inRange(ch.codePointAt(0)!), ch);
  for (const joiner of [0x200d, 0xfe0f]) assert.ok(inRange(joiner));
});

test('the font is trusted only when it changed the drawing and drew in color', () => {
  const blank = px(0, 0, 0, 0);
  assert.equal(probeVerdict(px(240, 90, 30, 255), px(250, 140, 20, 255)), true, 'a different, colored drawing');
  assert.equal(probeVerdict(px(240, 90, 30, 255), px(240, 90, 30, 255)), false, 'same drawing: the phone used its own');
  assert.equal(probeVerdict(px(0, 0, 0, 255), px(250, 140, 20, 255)), false, 'a flat black silhouette');
  assert.equal(probeVerdict(blank, px(250, 140, 20, 255)), false, 'nothing drawn at all');
});

test('it is always wanted, even over an old stored off, and waits quietly with no page', () => {
  assert.equal(houseEmojiWanted(), true);
  const store = new Map<string, string>([['virelle.house-emoji', 'off']]);
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
  try {
    assert.equal(houseEmojiWanted(), true, 'the old switch no longer wins');
    assert.equal(store.has('virelle.house-emoji'), false, 'and its off is cleared');
  } finally { delete (globalThis as any).localStorage; }
  assert.equal(houseEmojiState(), 'waiting');
});

test('bold and italic faces of the same font are dressed separately', () => {
  const regular = { family: '"Geist"', weight: '400', style: 'normal', stretch: 'normal' };
  assert.equal(faceKey(regular), 'Geist|400|normal|normal');
  assert.notEqual(faceKey(regular), faceKey({ ...regular, weight: '700' }));
  assert.equal(faceKey(regular), faceKey({ ...regular, family: 'Geist' }));
});

test('the font and its license ship with the house', () => {
  const font = new URL(`../../public${HOUSE_EMOJI_URL}`, import.meta.url);
  assert.ok(existsSync(font));
  assert.ok(statSync(font).size > 500_000);
  assert.match(readFileSync(new URL('../../public/fonts/CC-BY-SA-OpenMoji.txt', import.meta.url), 'utf8'), /Attribution-ShareAlike 4\.0/);
});

test('a font of hers added after its emoji twin gets a fresh twin (her screenshots, 2026-12-10)', () => {
  const f = (family: string, twin = false) => ({ family, weight: '400', style: 'normal', stretch: 'normal', twin });
  type T = ReturnType<typeof f>; const isTwin = (x: T) => x.twin;
  assert.deepEqual(facesNeedingTwin([f('Hearts'), f('Hearts', true)], isTwin), [], 'twin is newest: nothing to do');
  assert.deepEqual(facesNeedingTwin([f('Hearts')], isTwin), ['Hearts|400|normal|normal'], 'no twin yet');
  assert.deepEqual(facesNeedingTwin([f('Hearts'), f('Hearts', true), f('Hearts')], isTwin), ['Hearts|400|normal|normal'], 'her face re-added after the twin');
});
