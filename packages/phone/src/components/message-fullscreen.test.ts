import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { longPressAllowed, isDoubleTap, wordBounds } from './MessageFullscreen';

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

test('a double tap makes a message selectable and the long press stands down', () => {
  const bubble = readFileSync(new URL('./MessageBubble.tsx', import.meta.url), 'utf8');
  assert.match(bubble, /if \(isEditing \|\| selecting\) return; haptic\(55\)/);
  assert.match(bubble, /data-selecting=\{selecting \? 'true' : undefined\}/);
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  assert.match(css, /\[data-selecting='true'\][^{]*\{-webkit-user-select:text!important/);
  assert.equal(isDoubleTap(null, { t: 100, x: 0, y: 0 }), false);
  assert.equal(isDoubleTap({ t: 100, x: 10, y: 10 }, { t: 300, x: 14, y: 12 }), true);
  assert.equal(isDoubleTap({ t: 100, x: 10, y: 10 }, { t: 700, x: 10, y: 10 }), false);
  assert.equal(isDoubleTap({ t: 100, x: 10, y: 10 }, { t: 200, x: 90, y: 10 }), false);
});

test('the tapped word is found whole', () => {
  assert.deepEqual(wordBounds('go look at your bat', 4), [3, 7]);
  assert.deepEqual(wordBounds("don't stop", 2), [0, 5]);
  assert.deepEqual(wordBounds('bat.', 3), [0, 3]);
  assert.deepEqual(wordBounds('a  b', 2), [2, 2]);
});
