import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BURST_COLORS, isFailBurst } from '../vendor/inkburst/burst';

test('hearts fly from the chat send button', () => {
  const src = readFileSync(new URL('../components/ChatInput.tsx', import.meta.url), 'utf8');
  assert.match(src, /inkBurst\(e\.currentTarget, 'hearts'/);
});

test('the bursts not used yet are still in the drawer', () => {
  for (const s of ['stars', 'confetti', 'sparkle', 'hearts'] as const) assert.ok(BURST_COLORS[s].length > 0);
  assert.equal(isFailBurst('poof'), true);
  assert.equal(isFailBurst('hearts'), false);
});
