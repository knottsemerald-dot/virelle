// The house "reverted" to the old UI on some opens (her report, 2026-12-10):
// components read the Desktop look off <html class="dk-on"> while rendering, and
// the class only arrived in an effect after the first render. It must be on the
// page before React draws anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the Desktop look is on the page before the first render', () => {
  const src = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8');
  const dress = src.indexOf("document.documentElement.classList.add('dk-on')");
  const render = src.indexOf('createRoot(');
  assert.ok(dress >= 0, 'main.tsx adds dk-on');
  assert.ok(dress < render, 'and does it before createRoot renders');
});
