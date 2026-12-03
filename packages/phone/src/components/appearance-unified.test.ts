import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(name:string)=>readFileSync(new URL(name,import.meta.url),'utf8');
test('appearance uses a single settings draft and integrated detail groups',()=>{
 const page=read('SettingsDashboard.tsx');
 assert.doesNotMatch(page,/<AppearanceStudio\b/);
 for(const category of ['surfaces','bubbles','type','wallpaper','motion','details']) assert.ok(page.includes(`category="${category}"`));
 assert.doesNotMatch(page,/TYPOGRAPHY_PRESETS\.map/);
});
test('detail controls update parent theme without a second apply or preview state',()=>{
 const details=read('AppearanceDetails.tsx');
 assert.match(details,/onThemeChange\(\{ appearance:/);
 assert.doesNotMatch(details,/onApplyTheme|onPreviewChange|Apply look|setHistory/);
});
