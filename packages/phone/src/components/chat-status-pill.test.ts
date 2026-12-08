import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('statuses live on Home now, not in the chat header (her call, 2026-12-06)', () => {
  const home = read('./VirelleHome.tsx');
  const shell = read('../App.tsx');
  assert.match(home, /useStatuses\(\)/);
  assert.match(home, /<StatusSheet/);
  const meta = shell.slice(shell.indexOf('bytelight-chat-meta'), shell.indexOf('<RateLimitBanner'));
  assert.doesNotMatch(meta, /<StatusPill/);
  assert.match(meta, /<ModelPill/);
});

test('the model pill is short and sits on the right of the chat header', () => {
  const shell = read('../App.tsx');
  const model = read('./ModelPill.tsx');
  const meta = shell.slice(shell.indexOf('bytelight-chat-meta'), shell.indexOf('<RateLimitBanner'));
  assert.match(meta, /justify-end/);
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
