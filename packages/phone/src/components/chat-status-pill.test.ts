import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('her status lives in the chat header beside the model picker and opens her status sheet', () => {
  assert.ok(existsSync(new URL('./StatusPill.tsx', import.meta.url)), 'StatusPill exists');
  const pill = read('./StatusPill.tsx');
  const shell = read('../App.tsx');
  assert.match(pill, /useStatuses\(\)/);
  assert.match(pill, /<StatusSheet/);
  assert.match(pill, /createPortal/);
  const meta = shell.slice(shell.indexOf('bytelight-chat-meta'));
  assert.ok(meta.indexOf('<StatusPill') > -1, 'StatusPill is in the chat meta row');
  assert.ok(meta.indexOf('<StatusPill') < meta.indexOf('<ModelPill'), 'status sits before the model picker');
});

test('the chat status strip rotates her status with the companions and the model pill is short and on the right', () => {
  const pill = read('./StatusPill.tsx');
  const shell = read('../App.tsx');
  const model = read('./ModelPill.tsx');
  assert.match(pill, /statusSlides\(/);
  assert.match(pill, /STATUS_SLIDE_MS/);
  assert.match(shell, /<StatusPill[^>]*companions=/);
  const meta = shell.slice(shell.indexOf('bytelight-chat-meta'), shell.indexOf('<RateLimitBanner'));
  assert.match(meta, /justify-between|flex-1/);
  // The header label is just the model: no "Thread ·" prefix, no effort.
  assert.match(model, /headerLabel/);
  assert.doesNotMatch(model.slice(model.indexOf('const headerLabel'), model.indexOf('const headerLabel') + 300), /Thread · |effortLabel/);
});

test('a long status scrolls inside the bar instead of widening the page', () => {
  const pill = read('./StatusPill.tsx');
  assert.match(pill, /import \{ Marquee \} from '\.\/Marquee'/);
  assert.match(pill, /w-0 min-w-0 flex-1[^']*overflow-hidden/);
  assert.doesNotMatch(pill, /className="shrink-0 font-semibold"/, 'no unshrinkable name span pushing the row wider');
  assert.match(read('./HomeWidgets.tsx'), /import \{ Marquee \} from '\.\/Marquee'/);
});
