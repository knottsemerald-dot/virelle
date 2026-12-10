import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToHsv, hsvToHex, harmonyOf, wheelSpot, wheelPick } from './color-wheel';

test('hex and hue/saturation/brightness round-trip', () => {
  for (const hex of ['#ef7fb3', '#a9b8f5', '#3b2a55', '#000000', '#ffffff', '#ff0000']) assert.equal(hsvToHex(hexToHsv(hex)).toLowerCase(), hex);
  assert.deepEqual(hexToHsv('#ff0000'), { h: 0, s: 100, v: 100 });
});

test('harmonies turn her color around the wheel', () => {
  const pink = hexToHsv('#ef7fb3');
  assert.equal(harmonyOf(pink, 'complementary')[0].h, (pink.h + 180) % 360);
  assert.deepEqual(harmonyOf(pink, 'triadic').map((c) => c.h), [(pink.h + 120) % 360, (pink.h + 240) % 360]);
  assert.equal(harmonyOf(pink, 'square').length, 3);
  for (const c of harmonyOf(pink, 'split')) { assert.equal(c.s, pink.s); assert.equal(c.v, pink.v); }
});

test('red sits at the top of the wheel, and picking there gives red back', () => {
  const spot = wheelSpot({ h: 0, s: 100, v: 100 });
  assert.ok(Math.abs(spot.left - 50) < 0.001 && Math.abs(spot.top) < 0.001);
  assert.deepEqual(wheelPick(0, -100, 100, 100), { h: 0, s: 100, v: 100 });
  assert.equal(wheelPick(100, 0, 100, 80).h, 90);
});
