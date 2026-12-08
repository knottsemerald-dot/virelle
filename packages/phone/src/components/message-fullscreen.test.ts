import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { longPressAllowed } from './MessageFullscreen';

test('a long press opens the message full screen, and pictures keep their own press', () => {
  const bubble = readFileSync(new URL('./MessageBubble.tsx', import.meta.url), 'utf8');
  assert.match(bubble, /\{\.\.\.longPress\.handlers\}/);
  assert.match(bubble, /if \(longPress\.consumeFired\(\)\) return;/);
  assert.match(bubble, /<MessageFullscreen source=\{fullSource\}/);
  const inside = (hit: boolean) => ({ closest: () => (hit ? {} : null) }) as unknown as Element;
  assert.equal(longPressAllowed(inside(false)), true);
  assert.equal(longPressAllowed(inside(true)), false);
  assert.equal(longPressAllowed(null), true);
});
