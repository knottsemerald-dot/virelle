import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');

// Installed iOS can resolve fixed bottom:0 against a layout viewport shorter
// than the screen, leaving a strip of page color under the app. She reported
// that strip on 2026-12-09 while the root was `fixed inset-0`, so the root is
// pinned to the top and sized with 100dvh. Never 100svh: it held the
// keyboard-up height for a couple of seconds after the keyboard closed.
// Awaiting her confirmation on the device; if the strip survives, the cause
// is elsewhere and this can go back to `fixed inset-0`.
test('the app root fills the dynamic viewport without using a stale static viewport', () => {
  const root = app.match(/"bytelight-root [^"]*"/)?.[0] ?? '';
  assert.match(root, /\bfixed inset-x-0 top-0 h-\[100dvh\]/);
  assert.doesNotMatch(root, /100svh|h-\[100vh\]/);
});

test('the root does not double-charge the bottom safe area', () => {
  const opening = app.slice(app.indexOf('<div\n      className={cn('), app.indexOf('{customThemeStyles'));
  assert.doesNotMatch(opening, /paddingBottom:\s*['"]var\(--sab\)/);
});
