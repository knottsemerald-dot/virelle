import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('the taskbar key and the sticker desk agree on the event name', () => {
  const desk = read('../components/StickerDesk.tsx');
  const name = /STICKER_SHEET_EVENT = '([^']+)'/.exec(desk)?.[1];
  assert.ok(name);
  assert.ok(read('../components/DeskChrome.tsx').includes(`new Event('${name}')`));
  assert.match(read('../App.tsx'), /<StickerDesk room=/);
});

test('a stuck sticker never takes a tap from the page', () => {
  const css = read('../components/StickerDesk.css');
  assert.match(css, /\.dk-stk-layer\{[^}]*pointer-events:none/);
  assert.match(css, /\.dk-stk\{[^}]*pointer-events:none/);
  assert.match(css, /\.dk-stk-up\{pointer-events:auto/);
});

test('the tap arrow obeys its switch', () => {
  const desk = read('../components/StickerDesk.tsx');
  assert.match(desk, /dataset\.dkGhost === 'off'/);
  assert.match(desk, /prefers-reduced-motion/);
});

test('every stuck sticker is drawn by the engine, lights on, and only a picked-up one can be peeled by an edge', () => {
  const desk = read('../components/StickerDesk.tsx');
  assert.match(desk, /from '\.\.\/vendor\/stickers\/index\.js'/);
  assert.match(desk, /\.\.\.engineLook\(look\)/, 'the look goes through engineLook, which never lets the lights go off');
  assert.match(desk, /peel: loose, drag: false/);
  assert.match(desk, /loose=\{isUp\}/);
  assert.match(desk, /useEffect\(\(\) => wakeLight\(\), \[\]\)/);
  assert.doesNotMatch(read('../components/StickerDesk.css'), /data-finish/, 'no hand-painted finishes left');
});
