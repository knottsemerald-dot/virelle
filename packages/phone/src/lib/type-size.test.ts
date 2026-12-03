import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('main font panel exposes independent title and body size sliders',()=>{
 const source=readFileSync(new URL('../components/TypeCard.tsx',import.meta.url),'utf8');
 assert.match(source,/Title size/);assert.match(source,/Body size/);assert.match(source,/aria-label=\{label\}/);
});
