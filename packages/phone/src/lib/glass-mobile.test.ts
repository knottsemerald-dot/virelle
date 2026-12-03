import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('touch textures avoid fixed backgrounds while retaining fill and tile sizes',()=>{
 const css=readFileSync(new URL('../index.css',import.meta.url),'utf8');
 const mobile=css.slice(css.indexOf('@media (hover: none), (pointer: coarse)'));
 assert.match(mobile,/html\.bl-tex \{ --bl-tex-attach: scroll !important; \}/);
 assert.match(mobile,/background-attachment: scroll, scroll, scroll !important/);
 assert.doesNotMatch(mobile.split('/* ═══ TYPE')[0],/--bl-tex-size:/);
});
