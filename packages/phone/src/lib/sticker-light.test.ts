import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { easeBase, tiltToLight, REST_LIGHT } from './sticker-light';

test('a still phone leaves the light at rest, and a tilt carries it, never off the edge', () => {
  assert.deepEqual(tiltToLight(0, 0), { x: REST_LIGHT.x, y: REST_LIGHT.y });
  assert.ok(tiltToLight(12, 0).x > REST_LIGHT.x);
  assert.ok(tiltToLight(0, -12).y < REST_LIGHT.y);
  assert.deepEqual(tiltToLight(400, -400), { x: 1, y: -1 });
});

test('the resting pose follows how she holds the phone, slowly', () => {
  const next = easeBase(0, 30);
  assert.ok(next > 0 && next < 1);
});

test('the engine is ours to light: the vendored copy still carries the tilt patch', () => {
  const read = (f: string) => readFileSync(new URL(`../vendor/stickers/${f}`, import.meta.url), 'utf8');
  assert.match(read('page.js'), /export function setTilt\(x, y, on = true\)/);
  assert.match(read('sticker.js'), /else if \(settings\.shine && tiltNow\(\)\.on\)/);
  assert.match(read('index.js'), /export \{ setTilt \} from "\.\/page\.js"/);
  assert.match(read('LICENSE'), /MIT License/);
});

test('stray specks round the art get no border of their own (despeckle patch)', async () => {
  // @ts-expect-error vendored plain JS
  const { despeckle } = await import('../vendor/stickers/art.js');
  const W = 40, H = 40;
  const a = new Uint8Array(W * H);
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) a[y * W + x] = 255; // the drawing
  a[2 * W + 2] = 255; // a lone opaque speck
  a[35 * W + 35] = 20; // a faint glow pixel
  despeckle(a, W, H);
  assert.equal(a[2 * W + 2], 0);
  assert.equal(a[35 * W + 35], 0);
  assert.equal(a[20 * W + 20], 255);
  const read = readFileSync(new URL('../vendor/stickers/art.js', import.meta.url), 'utf8');
  assert.match(read, /despeckle\(alpha, fieldWidth, fieldHeight\);\n\s*const cut = cutOf/);
});

test('stickers live inside whatever really scrolls under the middle of the screen', () => {
  const src = readFileSync(new URL('../components/StickerDesk.tsx', import.meta.url), 'utf8');
  assert.match(src, /document\.elementsFromPoint/);
  assert.match(src, /scrollOffset\(room, el\)/);
  assert.match(src, /requestAnimationFrame\(tick\)/);
  assert.match(src, /className="dk-stk-inpage"/);
});
