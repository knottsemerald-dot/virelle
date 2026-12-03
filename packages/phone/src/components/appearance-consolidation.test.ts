import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('legacy appearance controls live inside clear homes', () => {
  const page = read('SettingsDashboard.tsx');
  for (const id of ['foundation', 'personal', 'branding', 'screens']) {
    assert.match(page, new RegExp(`<SettingsGroup id="${id}"`));
  }
  assert.equal((page.match(/>Roundness</g) || []).length, 0, 'duplicate standalone roundness is removed; Glass owns it');
});

test('appearance keeps one global save flow', () => {
  const page = read('SettingsDashboard.tsx');
  const customBuilder = page.slice(page.indexOf('Custom Theme Builder'), page.indexOf('Sticky Note Colors'));
  assert.doesNotMatch(customBuilder, />\s*Save\s*</);
});

test('saved looks includes one reusable asset closet', () => {
  const page = read('SettingsDashboard.tsx');
  assert.match(page, /<AssetCloset\b/);
  const closet = read('AssetCloset.tsx');
  assert.match(closet, /listThemeAssets/);
  assert.match(closet, /Images/);
  assert.match(closet, /Fonts/);
});
