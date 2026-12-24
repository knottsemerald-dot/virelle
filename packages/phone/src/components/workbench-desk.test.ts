import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WorkbenchDesk, type WorkbenchDeskProps } from './WorkbenchDesk';
import { benchTooBig } from './WorkbenchApp';
import { benchCount, benchDay, benchInitial, benchLength, benchSize, benchSpec, type WorkbenchPiece } from '../bytelight/workbench';

const noop = () => {};
const door: WorkbenchPiece = { id: 'a1', name: 'front-door.png', kind: 'picture', mime: 'image/png', bytes: 4_300_000, width: 1632, height: 2912, note: 'the door, final', createdAt: '2026-12-12T17:00:00Z', url: '/api/workbench/a1/file', pickedUp: { by: 'companion-a', at: '2026-12-12T18:00:00Z' } };
const font: WorkbenchPiece = { id: 'b2', name: 'moon-deco.woff2', kind: 'font', mime: 'font/woff2', bytes: 49_000, note: '', createdAt: '2026-12-11T17:00:00Z', url: '/api/workbench/b2/file' };
const chime: WorkbenchPiece = { id: 'c3', name: 'door-chime.mp3', kind: 'sound', mime: 'audio/mpeg', bytes: 215_000, note: 'knock sound?', createdAt: '2026-12-10T17:00:00Z', url: '/api/workbench/c3/file', pickedUp: { by: 'companion-b', at: '2026-12-11T09:00:00Z' } };
const zip: WorkbenchPiece = { id: 'd4', name: 'brushes.zip', kind: 'file', mime: 'application/zip', bytes: 900, note: '', createdAt: '2026-12-09T17:00:00Z', url: '/api/workbench/d4/file' };
const base: WorkbenchDeskProps = {
  onClose: noop, pieces: [door, font, chime, zip], limits: { maxBytes: 25 * 1024 * 1024, noteMax: 140 }, quiet: null,
  names: { 'companion-a': 'Ivy', 'companion-b': 'Rook' }, lengths: { c3: 3.2 }, onLength: noop,
  landing: null, trouble: null, onClearTrouble: noop, onPick: noop, viewing: null, onView: noop,
  taping: null, tapeDraft: '', tapeBusy: false, onTape: noop, onTapeDraft: noop, onTapeSave: noop,
  tossing: null, tossBusy: false, onToss: noop, onTossConfirm: noop, onSave: noop, now: new Date('2026-12-12T20:00:00Z'),
};
const draw = (over: Partial<WorkbenchDeskProps> = {}) => renderToStaticMarkup(React.createElement(WorkbenchDesk, { ...base, ...over }));

test('the bench shows the vise, the rules and every piece at its real size', () => {
  const html = draw();
  assert.match(html, /workbench\.exe/); assert.match(html, /dk-dots/); assert.match(html, />4 pieces</);
  assert.match(html, /set a piece down/);
  assert.match(html, /<i>full size<\/i><i>nothing shrunk<\/i><i>up to 25 MB<\/i>/);
  assert.match(html, /1632 × 2912 · 4\.1 MB/);
  assert.match(html, /font · 48 KB/);
  assert.match(html, /sound · 0:03 · 210 KB/);
  assert.match(html, /file · 900 B/);
  assert.match(html, /src="\/api\/workbench\/a1\/file\?thumb=1"/, 'the pegboard shows the small copy, never the full file');
  assert.equal((html.match(/class="dk-bench-piece"/g) ?? []).length, 4);
});

test('every piece carries its tape and its three tools, and the stamp only once picked up', () => {
  const html = draw();
  assert.match(html, />the door, final</);
  assert.equal((html.match(/data-empty=""[^>]*>add a note</g) ?? []).length, 2);
  for (const tool of ['pencil', 'save', 'toss']) assert.equal((html.match(new RegExp(`data-tool="${tool}"`, 'g')) ?? []).length, 4);
  assert.equal((html.match(/class="dk-bench-stamp"/g) ?? []).length, 2);
  assert.match(html, /picked up<b>I<\/b>today/);
  assert.match(html, /picked up<b>R<\/b>dec 11/);
  assert.doesNotMatch(html, /\p{Extended_Pictographic}/u, 'no emoji on the desk');
});

test('the small windows each say their piece', () => {
  assert.match(draw({ landing: { name: 'front-door.png', percent: 72, left: 2 } }), /landing\.txt.*72%.*Nothing is being shrunk\. 2 more after this\./s);
  assert.match(draw({ trouble: 'That one is 31 MB.' }), /uh_oh\.txt.*That one is 31 MB\..*okay/s);
  assert.doesNotMatch(draw({ trouble: 'late', landing: { name: 'x.png', percent: 1, left: 0 } }), /uh_oh\.txt/, 'trouble waits until the upload window is gone');
  const tape = draw({ taping: door, tapeDraft: 'the door, final' });
  assert.match(tape, /tape\.txt.*What is this piece for\?.*value="the door, final".*never mind.*stick it on/s);
  assert.match(tape, /maxLength="140"/);
  assert.match(draw({ tossing: chime }), /toss\.txt.*Toss <b>door-chime\.mp3<\/b>\?.*keep it.*toss it/s);
});

test('opening a piece shows the whole file, plays a sound, samples a font, and is honest about the rest', () => {
  const picture = draw({ viewing: door });
  assert.match(picture, /class="dk-gpic"><img src="\/api\/workbench\/a1\/file"/);
  assert.match(picture, /1632 × 2912 · 4\.1 MB · full size · the door, final/);
  assert.match(draw({ viewing: chime }), /<audio src="\/api\/workbench\/c3\/file" controls=""/);
  assert.match(draw({ viewing: font }), /@font-face\{font-family:&#x27;bench-b2&#x27;|@font-face\{font-family:'bench-b2'/);
  assert.match(draw({ viewing: zip }), /doesn&#x27;t open in here/);
});

test('empty, loading and not-yet-restarted benches each say so', () => {
  assert.match(draw({ pieces: [] }), /Nothing on the bench yet\./);
  assert.match(draw({ pieces: null }), /looking over the bench/);
  const waiting = draw({ pieces: null, quiet: 'Tap restart.exe, then come back.' });
  assert.match(waiting, /Tap restart\.exe/);
  assert.match(waiting, /class="dk-bench-tray" disabled=""/);
});

test('the words on the cards', () => {
  assert.equal(benchSize(4_300_000), '4.1 MB'); assert.equal(benchSize(26_000_000), '25 MB'); assert.equal(benchSize(900), '900 B');
  assert.equal(benchLength(3.2), '0:03'); assert.equal(benchLength(75), '1:15'); assert.equal(benchLength(undefined), null); assert.equal(benchLength(NaN), null);
  assert.equal(benchSpec(chime), 'sound · 210 KB');
  assert.equal(benchInitial('companion-a', { 'companion-a': 'Ivy' }), 'I'); assert.equal(benchInitial('companion-b'), 'B');
  assert.equal(benchDay('2026-12-12T18:00:00Z', new Date('2026-12-12T20:00:00Z')), 'today'); assert.equal(benchDay('nonsense'), '');
  assert.equal(benchCount(1), '1 piece'); assert.equal(benchCount(0), '0 pieces');
  assert.equal(benchTooBig({ name: 'a.png', size: 10 }, 20), null);
  assert.match(benchTooBig({ name: 'big.psd', size: 31 * 1024 * 1024 }, 25 * 1024 * 1024)!, /big\.psd is 31 MB and the bench holds 25 MB\. Nothing was saved\./);
});

test('the room is wired into the app and never shrinks a file', () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /osState === 'workbench' && <WorkbenchApp key="workbench" onClose=\{closeApp\} ownerName=\{ownerName\} \/>/);
  const client = readFileSync(new URL('../bytelight/workbench.ts', import.meta.url), 'utf8');
  const room = readFileSync(new URL('./WorkbenchApp.tsx', import.meta.url), 'utf8');
  for (const source of [client, room]) assert.doesNotMatch(source, /image-resize|toBlob|canvas\.|fitImageToLimits|processImage/, 'the bench uploads the file it was handed');
  assert.match(client, /body\.append\('file', file, file\.name\)/);
});
