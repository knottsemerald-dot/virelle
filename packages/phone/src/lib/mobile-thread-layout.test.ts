import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const drawer = fs.readFileSync(new URL('../components/ThreadSwitcher.tsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

// 2026-12-09: this used to pin `fixed inset-0` and forbid 100dvh. On her installed
// iPhone app inset-0 stopped short and left a bare strip at the bottom; the dvh
// root fixed it and she confirmed it by eye. If the strip or a keyboard gap ever
// comes back, this is the line to revisit (see root-edges-contract.test.ts).
test('the phone root starts at the top and is as tall as the visible screen', () => {
  assert.match(app, /bytelight-root fixed inset-x-0 top-0 h-\[100dvh\] flex flex-col/);
  assert.doesNotMatch(app, /bytelight-root fixed inset-0/);
});

test('the phone thread drawer owns the full visible viewport', () => {
  assert.match(drawer, /bytelight-thread-drawer fixed inset-y-0[^"']*h-\[100dvh\]/);
  assert.match(css, /\.bytelight-thread-drawer\s*\{[^}]*height:\s*100dvh;[^}]*max-height:\s*100dvh;/s);
});

test('the proven pre-upstream message shell stays intact', () => {
  assert.match(app, /bytelight-wallpaper-text flex-1 overflow-y-auto/);
  assert.match(app, /max-w-4xl mx-auto min-h-full flex flex-col/);
  assert.match(app, /flex-1 flex flex-col justify-end/);
});

test('mobile messages allocate exactly one bounded row between chrome and composer', () => {
  assert.match(app, /bytelight-messages-shell absolute inset-0/);
  assert.match(app, /bytelight-reading-row min-h-0/);
  assert.match(app, /bytelight-compaction-row min-h-0/);
  assert.match(css, /\.bytelight-messages-shell\s*\{[^}]*display:\s*grid;[^}]*grid-template-rows:\s*auto auto auto minmax\(0, 1fr\) auto;[^}]*overflow:\s*hidden;/s);
});

test('chat bottom targets the marker and clamps the phantom iOS tail', () => {
  assert.match(app, /data-message-end/);
  assert.match(app, /marker\.scrollIntoView\(\{ block: 'end'/);
  assert.match(app, /container\.scrollTop = Math\.max\(0, container\.scrollTop - overshoot\)/);
  assert.doesNotMatch(app, /settleAtRealEnd/);
  assert.match(css, /\.bytelight-wallpaper-text\s*\{[^}]*overscroll-behavior-y:\s*none;/s);
});
