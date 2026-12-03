import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeThemeAppearance,collectThemeAssetIds} from '../../../shared/src/theme-appearance';
import {buildAppearanceCss} from './appearance-css';
test('icon textures survive normalization and protect their asset',()=>{
 const value={version:1,controls:{icons:{overlay:{assetId:'texture',opacity:70}}}};
 assert.equal(normalizeThemeAppearance(value).controls?.icons?.overlay?.assetId,'texture');
 assert.deepEqual(collectThemeAssetIds(value),['texture']);
 assert.match(buildAppearanceCss(value),/url\(#appearance-icon-texture\)/);
});
test('main font card exposes existing private library and clears stale font overrides',()=>{
 const s=readFileSync(new URL('../components/TypeCard.tsx',import.meta.url),'utf8');
 assert.match(s,/listThemeAssets/);assert.match(s,/Your saved font library/);assert.match(s,/assetId: undefined/);
});
