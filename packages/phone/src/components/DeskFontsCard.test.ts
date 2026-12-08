import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

test('the control panel no longer lists you or app identity, and fonts opens the simple drawer', () => {
  const page = read('SettingsDashboard.tsx');
  const groups = page.slice(page.indexOf('const DESK_GROUPS'), page.indexOf('const DESK_FILES'));
  assert.doesNotMatch(groups, /"personal"|"branding"/);
  assert.match(groups, /id: "fonts", label: "fonts", file: "fonts\.cfg"/);
  assert.match(page, /<SettingsGroup id="personal" hidden=\{Boolean\(deskOn\)\}/);
  assert.match(page, /<SettingsGroup id="branding" hidden=\{Boolean\(deskOn\)\}/);
  assert.match(page, /deskOn \? <DeskFontsCard/);
  assert.doesNotMatch(read('DeskPreview.tsx'), /'personal'/);
});

test('the simple fonts drawer keeps every font reachable: built in, on this device, and the saved library', () => {
  const card = read('DeskFontsCard.tsx');
  assert.match(card, /BUILTIN_FONTS/);
  assert.match(card, /useUserFonts\(\)/);
  assert.match(card, /listThemeAssets\(\)/);
  assert.match(card, /uploadThemeAsset\(file, 'font'\)/);
});

test('saved looks and the taskbar are drawn as desk drawers, and the old insides stay out of the control panel', () => {
  const page = read('SettingsDashboard.tsx');
  assert.match(page, /<ClosetCard .*desk=\{!!deskOn\}/);
  assert.match(page, /\{!deskOn && <AssetCloset/);
  assert.match(page, /deskOn && <DeskTaskbarCard/);
  assert.match(page, /id: "screens", label: "taskbar", file: "taskbar\.cfg"/);
  const closet = read('ClosetCard.tsx');
  const deskCloset = closet.slice(closet.indexOf('if (desk) {'), closet.indexOf('>Closet</h3>'));
  for (const piece of ['>rename<', '>update<', '>share<', '>delete<', '"wear"', 'DeskSwitch']) assert.ok(deskCloset.includes(piece), piece);
  assert.match(read('DeskTaskbarCard.tsx'), /togglePin\(current, app\.id\)/);
  assert.match(read('DeskFontsCard.tsx'), /deleteThemeAsset\(asset\.id\)/);
});
