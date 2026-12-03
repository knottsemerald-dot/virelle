import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { MAX_PORTRAIT_BYTES, portraitFrom } from './pigeon-post.js';
import { parseStrays, portraitPrompt, shrinkPortrait, strayPrompt } from './pigeon-post-house.js';

test('the stray prompt asks for JSON and lists only the birds it is given', () => {
  const bare = strayPrompt(3, []);
  assert.match(bare, /Return only JSON/);
  assert.doesNotMatch(bare, /already has these birds/);
  assert.match(strayPrompt(3, ['A sooty bird with a white comet.']), /already has these birds[\s\S]*A sooty bird with a white comet\./);
});

test('strays are read from plain or fenced JSON, and too few is an error', () => {
  const body = JSON.stringify({ strays: [1, 2, 3].map((n) => ({ look: `Bird ${n}`, quirks: [`a${n}`, `b${n}`] })) });
  assert.deepEqual(parseStrays(body, 3)[2], { look: 'Bird 3', quirks: ['a3', 'b3'] });
  assert.equal(parseStrays('```json\n' + body + '\n```', 3).length, 3);
  assert.throws(() => parseStrays(JSON.stringify({ strays: [{ look: 'only one', quirks: ['a', 'b'] }] }), 3));
  assert.throws(() => parseStrays('Sure! Here are your pigeons:', 3));
});

test('the portrait prompt carries the look and forbids text', () => {
  const prompt = portraitPrompt({ look: 'A pearl bird with ink-dipped wingtips.', quirks: ['Missing a toe.', 'Hoards buttons.'] });
  assert.match(prompt, /pearl bird with ink-dipped wingtips/);
  assert.match(prompt, /No text/);
});

test('a large painting is shrunk to a small square webp that passes the door check', async () => {
  const noise = Buffer.alloc(1024 * 1024 * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24;
  const big = await sharp(noise, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer();
  const small = await shrinkPortrait(big);
  assert.equal(small.type, 'image/webp');
  assert.ok(small.bytes.length <= MAX_PORTRAIT_BYTES);
  const meta = await sharp(small.bytes).metadata();
  assert.equal(meta.width, meta.height);
  assert.ok(portraitFrom({ type: small.type, data: small.bytes.toString('base64') }));
});
