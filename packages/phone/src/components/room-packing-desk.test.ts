import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// RoomPacking fetches its list in an effect, so a server render only ever shows
// "opening". These checks read the source for the promises the drawing made.
const source = readFileSync(new URL('./RoomPacking.tsx', import.meta.url), 'utf8');
const drawer = readFileSync(new URL('./ThreadSwitcher.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
const desk = source.slice(source.indexOf('if (deskLookOn())'), source.indexOf('<div className="px-2.5 pb-2 pt-1">'));

test('the Desktop look draws a suitcase, tags and a staying-home shelf', () => {
  for (const piece of ['dk-suit-case', 'dk-suit-lid', 'suitcase.cfg', 'dk-suit-tag', 'dk-suit-shelf', 'staying home', 'uh_oh.txt']) assert.ok(desk.includes(piece), piece);
  assert.match(desk, /home\.length > 0 && <div className="dk-suit-shelf"/, 'the shelf only shows when something stays home');
});

test('one button per tag flips it, using the same save as before', () => {
  assert.match(desk, /void set\(h\.label, !h\.packing\)/);
  assert.match(desk, /leave<br \/>home/); assert.match(desk, /pack<br \/>it/);
  assert.match(desk, /disabled=\{busy === h\.label\}/);
  assert.equal((source.match(/apiFetch\(/g) ?? []).length, 2, 'no new requests');
});

test('the same words as the old page are still said', () => {
  for (const words of ['Opening the suitcase…', 'Packing everything the house sends.', 'staying home.', "Who we are, the time and the room's own rules always come."]) assert.ok(desk.includes(words), words);
});

test('the old list is still there, and the drawer hands the room over bare', () => {
  assert.match(source, /Staying home/);
  assert.match(drawer, /<div className="dk-suit-wrap"><RoomPacking/);
  assert.match(css, /\.dk-suit-case\{/);
});
