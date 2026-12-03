import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('GlassCard.tsx', import.meta.url), 'utf8');

test('glass border uses the reusable image library', () => {
  assert.match(source, /<ThemeAssetPicker/);
  assert.match(source, /label="Glass border overlay"/);
  assert.match(source, /borderTextureAssetId/);
  assert.match(source, /listThemeAssets/);
});

test('glass texture uses the same reusable image library', () => {
  assert.match(source, /label="Glass texture"/);
  assert.match(source, /textureAssetId/);
  assert.match(source, /value=\{g\.textureAssetId\}/);
  for (const blend of ['multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'color-dodge', 'color-burn', 'difference', 'luminosity']) {
    assert.match(source, new RegExp(`['"]${blend}['"]`));
  }
});

test('glass border offers native line styles', () => {
  for (const style of ['solid', 'dashed', 'dotted', 'double']) assert.match(source, new RegExp(`['\"]${style}['\"]`));
});
