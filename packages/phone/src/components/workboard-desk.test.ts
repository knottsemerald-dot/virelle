import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WorkbenchDesk, type WorkbenchDeskProps } from './WorkbenchDesk';
import { WorkboardBody, WorkboardPops, type WorkboardDeskProps } from './WorkboardDesk';
import { boardCount, boardDay, draftIdeas, pinnedBy, stripNotes, type WorkboardNote } from '../bytelight/workboard';

const noop = () => {};
const note = (over: Partial<WorkboardNote>): WorkboardNote => ({ id: 'n', text: 'idea', detail: '', where: 'someday', by: 'owner', createdAt: '2026-12-12T17:00:00Z', ...over });
const door = note({ id: 'n1', text: 'front door', detail: 'Knock to come in.', where: 'bench', scribble: { by: 'companion-a', text: 'hung. Snow on Weather day.', at: '2026-12-12T18:00:00Z' } });
const app = note({ id: 'n2', text: 'a real iPhone app', where: 'next', createdAt: '2026-12-12T17:05:00Z' });
const dice = note({ id: 'n3', text: 'dice tray', where: 'next', by: 'companion-a', createdAt: '2026-12-12T17:01:00Z' });
const ham = note({ id: 'n4', text: 'ham hook', by: 'companion-b' });
const bench = note({ id: 'n5', text: 'the Workbench', where: 'built', builtAt: '2026-12-12T19:00:00Z' });
const cat = note({ id: 'n6', text: 'a cat on the Home page', detail: 'asleep on the window', where: 'built', builtAt: '2026-12-11T08:00:00Z' });
const now = new Date('2026-12-12T20:00:00Z');
const board: WorkboardDeskProps = {
  notes: [door, app, dice, ham, bench, cat], limits: { textMax: 140, detailMax: 280, maxAtOnce: 20 }, quiet: null,
  names: { 'companion-a': 'Ivy', 'companion-b': 'Rook' }, ownerName: 'Robin',
  draft: '', pinning: false, onDraft: noop, onPin: noop, busy: false, trouble: null, onClearTrouble: noop,
  moving: null, onMove: noop, onMoveTo: noop, building: null, onBuild: noop, onBuildConfirm: noop,
  unpinning: null, onUnpin: noop, onUnpinConfirm: noop,
  editing: null, editText: '', editDetail: '', onEdit: noop, onEditText: noop, onEditDetail: noop, onEditSave: noop, now,
};
const room: WorkbenchDeskProps = {
  onClose: noop, pieces: [], limits: { maxBytes: 25 * 1024 * 1024, noteMax: 140 }, quiet: null, names: board.names, lengths: {}, onLength: noop,
  landing: null, trouble: null, onClearTrouble: noop, onPick: noop, viewing: null, onView: noop,
  taping: null, tapeDraft: '', tapeBusy: false, onTape: noop, onTapeDraft: noop, onTapeSave: noop,
  tossing: null, tossBusy: false, onToss: noop, onTossConfirm: noop, onSave: noop, now,
};
const body = (over: Partial<WorkboardDeskProps> = {}) => renderToStaticMarkup(React.createElement(WorkboardBody, { ...board, ...over }));
const pops = (over: Partial<WorkboardDeskProps> = {}) => renderToStaticMarkup(React.createElement(WorkboardPops, { ...board, ...over }));
const drawRoom = (over: Partial<WorkbenchDeskProps> = {}) => renderToStaticMarkup(React.createElement(WorkbenchDesk, { ...room, ...over }));

test('the room has two tabs, and the bench is the one showing unless she turns', () => {
  const benchSide = drawRoom({ board });
  assert.match(benchSide, /data-tab="bench" data-on=""/);
  assert.doesNotMatch(benchSide, /data-tab="board" data-on=""/);
  assert.match(benchSide, /set a piece down/);
  assert.doesNotMatch(benchSide, /dk-board-cork/);
  const boardSide = drawRoom({ tab: 'board', board });
  assert.match(boardSide, /data-tab="board" data-on=""/);
  assert.match(boardSide, /dk-board-cork/);
  assert.doesNotMatch(boardSide, /set a piece down/);
  assert.match(boardSide, />4 ideas</, 'the bar counts ideas on the cork, not the shelf');
});

test('the cork has three strips in order, each note in its own strip', () => {
  const html = body();
  const at = (words: string) => { const i = html.indexOf(words); assert.ok(i >= 0, words); return i; };
  assert.ok(at('on the bench now') < at('front door'));
  assert.ok(at('front door') < at('next up'));
  assert.ok(at('next up') < at('dice tray'), 'older note first within a strip');
  assert.ok(at('dice tray') < at('a real iPhone app'));
  assert.ok(at('a real iPhone app') < at('someday pile'));
  assert.ok(at('someday pile') < at('ham hook'));
  assert.match(html, /no rush, no guilt/);
});

test('each note shows who pinned it, our scribble, and its four tools', () => {
  const html = body();
  assert.match(html, /aria-label="Pinned by Robin">R</);
  assert.match(html, /aria-label="Pinned by Ivy">I</);
  assert.match(html, /aria-label="Pinned by Rook">R</);
  assert.match(html, /<b>I:<\/b> hung\. Snow on Weather day\./);
  for (const label of ['Rewrite ham hook', 'Move ham hook', 'Call ham hook built', 'Take down ham hook']) assert.match(html, new RegExp(`aria-label="${label}"`));
});

test('built ideas sit on the trophy shelf, newest first, with their day', () => {
  const html = body();
  assert.ok(html.indexOf('the Workbench') < html.indexOf('a cat on the Home page'));
  assert.match(html, /built<br\/>today/);
  assert.match(html, /built<br\/>dec 11/);
  assert.match(html, /<s>a cat on the Home page<\/s> · asleep on the window/);
  assert.match(html, /aria-label="Take the Workbench back off the shelf"/);
  assert.doesNotMatch(body({ notes: [door] }), /trophy shelf/, 'no empty shelf');
});

test('nothing on the board can be late: no dates on open ideas, no tallies', () => {
  const html = body({ notes: [door, app, dice, ham] });
  assert.doesNotMatch(html, /overdue|due |late|streak|\d+\s*(?:days?|%)/i);
  assert.doesNotMatch(html, /dec \d|today/, 'an open idea carries no date at all');
});

test('the slip: one idea, several ideas, and the states around it', () => {
  assert.match(body(), /an idea, any size, any state…/);
  assert.match(body(), /<button type="submit" class="dk-board-pinbtn" disabled="">pin it</);
  assert.match(body({ draft: 'one' }), /<button type="submit" class="dk-board-pinbtn">pin it</);
  assert.match(body({ draft: 'one\n- two\n\nthree' }), />pin 3</);
  assert.match(body({ draft: 'one', pinning: true }), /disabled="">pinning…</);
  assert.equal(draftIdeas('  \n- \n'), 0);
  assert.equal(draftIdeas('a\r\nb'), 2);
});

test('empty, loading and not-yet-restarted each say so plainly', () => {
  assert.match(body({ notes: [] }), /Nothing pinned yet\. Got an idea\? Any size\./);
  assert.doesNotMatch(body({ notes: [] }), /someday pile/);
  assert.match(body({ notes: null }), /looking over the board…/);
  const quiet = body({ quiet: "The board is built, but the house hasn't restarted since." });
  assert.match(quiet, /hasn&#x27;t restarted/);
  assert.doesNotMatch(quiet, /dk-board-slip/);
});

test('the little windows: move, built, unpin, rewrite, trouble', () => {
  assert.equal(pops(), '');
  const move = pops({ moving: app });
  assert.match(move, /move\.txt/); assert.match(move, /Move <b>a real iPhone app<\/b> to…/);
  assert.match(move, /data-strip="next" disabled="">next up \(it is here\)/);
  assert.match(move, /data-strip="someday">someday pile</);
  assert.match(move, /data-strip="bench">on the bench now</);
  const built = pops({ building: door });
  assert.match(built, /built\.txt/); assert.match(built, /take it back down any time/); assert.match(built, /it&#x27;s built/);
  const unpin = pops({ unpinning: ham });
  assert.match(unpin, /unpin\.txt/); assert.match(unpin, /Take down <b>ham hook<\/b>\? The idea is gone for good\./);
  const edit = pops({ editing: door, editText: 'front door', editDetail: 'Knock to come in.' });
  assert.match(edit, /note\.txt/); assert.match(edit, /value="front door"/); assert.match(edit, /maxLength="140"/); assert.match(edit, />Knock to come in\.<\/textarea>/);
  assert.match(pops({ editing: door, editText: '  ' }), /type="submit" class="dk-bench-btn" data-go="" disabled=""/);
  assert.match(pops({ trouble: 'The pin would not hold.' }), /uh_oh\.txt/);
});

test('words: counts, days, initials, sorting', () => {
  assert.equal(boardCount([]), '0 ideas'); assert.equal(boardCount([door]), '1 idea'); assert.equal(boardCount([door, bench]), '1 idea');
  assert.equal(boardDay('2026-12-12T19:00:00Z', now), 'today'); assert.equal(boardDay('2026-12-01T19:00:00Z', now), 'dec 1'); assert.equal(boardDay(undefined, now), '');
  assert.deepEqual(pinnedBy('owner', {}, ''), { initial: 'Y', name: 'You' });
  assert.equal(pinnedBy('companion-b', {}, 'x').initial, 'B');
  assert.deepEqual(stripNotes([app, dice, door], 'next').map((n) => n.id), ['n3', 'n2']);
});

test('the styles exist for every piece the board draws, with her palette and no fixed sage', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  for (const cls of ['dk-board-tabs', 'dk-board-tab', 'dk-board-slip', 'dk-board-pin', 'dk-board-pinbtn', 'dk-board-cork', 'dk-board-band', 'dk-board-notes', 'dk-board-card', 'dk-board-by', 'dk-board-idea', 'dk-board-scrib', 'dk-board-shelf', 'dk-board-built', 'dk-board-ck', 'dk-board-choose', 'dk-board-more']) {
    assert.ok(css.includes(`.${cls}`), cls);
  }
  for (const tool of ['move', 'done']) assert.ok(css.includes(`.dk-bench-tool[data-tool='${tool}']`), tool);
  const shapes = ['move', 'done', 'pencil', 'toss'].map((tool) => css.match(new RegExp(`\\.dk-bench-tool\\[data-tool='${tool}'\\]\\{[^}]*border-radius:([^;}]+)`))?.[1]);
  assert.equal(new Set(shapes).size, 4, 'each tool is its own shape');
});
