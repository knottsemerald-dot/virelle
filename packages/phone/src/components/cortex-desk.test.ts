import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CortexDesk, CORTEX_TABS, cortexPlain, cortexTint, cortexWhen, type CortexDeskProps } from './CortexDesk';

const noop = () => {};
const paged = <T,>(visible: T[], pageCount = 1) => ({ page: 1, pageCount, setPage: noop, visible });
const base: CortexDeskProps = {
  embedded: true, onClose: noop, tab: 'dashboard', onTab: noop, online: true, loaded: true, kept: 1284, talks: 96,
  concepts: ['desk stars', 'tape'], principles: [{ name: 'draw it first', description: 'Show the picture first.' }],
  drawers: [{ domain: 'garden', count: 48 }, { domain: 'books', count: 1 }], onRefresh: noop, onConcept: noop,
  query: '', onQuery: noop, drawer: '', onDrawer: noop, onFind: noop, onStartOver: noop, onOpenDrawer: noop,
  searching: false, loading: false, filtered: false, total: 2,
  cards: paged([{ id: 'a1', content: 'short card', domain: 'garden', created_at: '2026-12-02 10:00:00' }, { id: 'b2', content: 'x'.repeat(260), created_at: '2026-12-03 10:00:00', similarity: 0.82 }]),
  expanded: new Set(), onExpand: noop, editingId: null, editText: '', onEditText: noop, onEdit: noop, onEditCancel: noop, onEditSave: noop, onThrowOut: noop,
  receipts: paged([{ id: 7, actor: 'house', action: 'rounds.walked', detail: 'all drawers checked', created_at: '2026-12-09T12:00:00Z' }]), receiptTotal: 1,
  walking: false, onWalk: noop, tools: [{ name: 'recall_memories', description: 'Search what we kept.' }, { name: 'brain_stats' }],
  wiring: React.createElement('p', null, 'WIRING-SLOT'),
};
const draw = (over: Partial<CortexDeskProps> = {}) => renderToStaticMarkup(React.createElement(CortexDesk, { ...base, ...over }));

test('the catalog keeps the four rooms it had, under their new names', () => {
  assert.deepEqual(CORTEX_TABS.map((t) => t.id), ['dashboard', 'vault', 'ledger', 'cortex']);
  const html = draw();
  for (const t of CORTEX_TABS) assert.match(html, new RegExp(`>${t.label}<`));
  assert.match(html, /cortex\.exe/); assert.match(html, /dk-dots/);
});

test('front desk: lamp, both dials, flags and pinned rules', () => {
  const html = draw();
  assert.match(html, /the catalog is awake/); assert.match(html, />1,284</); assert.match(html, />96</);
  assert.match(html, />desk stars</); assert.match(html, /draw it first/);
  const asleep = draw({ online: false, loaded: false });
  assert.match(asleep, /isn&#x27;t answering/); assert.doesNotMatch(asleep, /dk-ctg-dial"/);
});

test('drawers: call slip, cabinet, cards with edit and throw out, long ones fold', () => {
  const html = draw({ tab: 'vault' });
  assert.match(html, /CALL SLIP/); assert.match(html, />FIND IT</); assert.doesNotMatch(html, />start over</);
  assert.match(html, />garden</); assert.match(html, /48 cards/); assert.match(html, /1 card</);
  assert.match(html, /short card/); assert.match(html, /read on/); assert.match(html, /82% close/);
  assert.match(html, /aria-label="Edit this card"/); assert.match(html, /aria-label="Throw this card out"/);
  assert.match(html, /general/, 'a card with no drawer says general');
  const open = draw({ tab: 'vault', filtered: true, drawer: 'garden' });
  assert.match(open, /data-open/); assert.match(open, />close drawer</); assert.match(open, />start over</);
  const editing = draw({ tab: 'vault', editingId: 'a1', editText: 'new words' });
  assert.match(editing, /<textarea/); assert.match(editing, />SAVE CARD</); assert.match(editing, />never mind</);
  assert.match(draw({ tab: 'vault', cards: paged([]), total: 0 }), /drawers are empty/);
  assert.match(draw({ tab: 'vault', trouble: 'The card didn’t save.' }), /uh_oh\.txt/);
});

test('receipts: the bell walks the rounds and the tape lists who touched what', () => {
  const html = draw({ tab: 'ledger' });
  assert.match(html, /walk the<br\/>rounds/); assert.match(html, /MEMORY RECEIPTS/);
  assert.match(html, />house</); assert.match(html, />rounds walked</); assert.match(html, /all drawers checked/);
  assert.match(draw({ tab: 'ledger', walking: true }), /walking…/);
  assert.match(draw({ tab: 'ledger', receipts: paged([]) }), /No receipts yet/);
});

test('wiring: every tool is a key, and the address window is only on this tab', () => {
  const html = draw({ tab: 'cortex' });
  assert.match(html, />recall memories</); assert.match(html, />brain stats</); assert.match(html, /2 things we can do/);
  assert.match(html, /wiring\.cfg/); assert.match(html, /WIRING-SLOT/);
  assert.doesNotMatch(draw(), /wiring\.cfg/);
});

test('small helpers', () => {
  assert.equal(cortexPlain('remember_thought'), 'remember thought');
  assert.equal(cortexTint('ivy'), cortexTint('ivy')); assert.ok(cortexTint('rook') < 4);
  assert.equal(cortexWhen(''), ''); assert.equal(cortexWhen('nonsense'), '');
  assert.ok(cortexWhen('2026-12-02 10:00:00').length > 0);
});

test('the room is wired to the real handlers and names nothing that already existed', () => {
  const app = readFileSync(new URL('./CortexApp.tsx', import.meta.url), 'utf8');
  assert.match(app, /if \(deskOn\(\)\) \{\s*return \(\s*<CortexDesk/);
  for (const h of ['handleSearch', 'handleDomainClick', 'handleSaveEdit', 'handleDelete(id, true)', 'runRounds', 'fetchStats', 'toggleExpand']) assert.ok(app.includes(h), h);
  assert.ok(app.indexOf('<CortexDesk') < app.indexOf('<AppShell'), 'the old room is still there underneath');
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  const before = css.slice(0, css.indexOf('Cortex: the card catalog'));
  assert.doesNotMatch(before, /\.dk-ctg/, 'no .dk-ctg name was already in use');
  const desk = readFileSync(new URL('./CortexDesk.tsx', import.meta.url), 'utf8') + readFileSync(new URL('./CortexUrl.tsx', import.meta.url), 'utf8');
  const used = new Set([...desk.matchAll(/dk-ctg-[a-z]+/g)].map((m) => m[0]));
  used.delete('dk-ctg-room'); // a marker on the shell, nothing to style
  for (const c of used) assert.ok(css.includes(`.${c}`), `${c} has a style`);
});
