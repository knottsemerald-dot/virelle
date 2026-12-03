import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const drawer = fs.readFileSync(new URL('../components/ThreadSwitcher.tsx', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

test('the phone root anchors to every viewport edge instead of trusting iOS dvh', () => {
  assert.match(app, /bytelight-root fixed inset-0 flex flex-col/);
  assert.doesNotMatch(app, /bytelight-root fixed[^"']*h-\[100dvh\]/);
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
