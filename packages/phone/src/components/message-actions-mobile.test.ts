import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./MessageBubble.tsx', import.meta.url), 'utf8');

test('phone message actions take up their own row instead of covering the bubble', () => {
  assert.match(source, /"hidden sm:flex sm:absolute transition-all/);
  assert.match(source, /showActions \? "flex sm:flex opacity-100/);
  assert.doesNotMatch(source, /"absolute transition-all flex items-center/);
  assert.doesNotMatch(source, /top-full mt-1 sm:/);
});
