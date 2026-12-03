import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('preview pieces navigate directly to their matching controls', () => {
  const preview = read('AppearancePreview.tsx');
  assert.match(preview, /onNavigate/);
  for (const target of ['fonts', 'surfaces', 'bubbles', 'small-details']) {
    assert.match(preview, new RegExp(`onNavigate\\?\\.\\('${target}'\\)`));
  }
  const group = read('SettingsGroup.tsx');
  assert.match(group, /bytelight-open-settings-group/);
});

test('settings groups can show which areas have personal changes', () => {
  const group = read('SettingsGroup.tsx');
  assert.match(group, /customized\?: boolean/);
  assert.match(group, />Customized</);
  const dashboard = read('SettingsDashboard.tsx');
  assert.match(dashboard, /customized=\{/);
});
