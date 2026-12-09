import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FinishedCard, PlayTable, RollCard } from './AdventurePlay';

const me = { slug: 'player', name: 'Robin', className: 'Lustwing', emoji: '', level: 2, xp: 400, hp: 30, maxHp: 30, guard: 14, fortitude: 10, resolve: 11,
  stats: { MIGHT: 0, GRACE: 3, WITS: 2, PRESENCE: 2, RESOLVE: 1, ARCANA: 3 }, expert: [], trained: [], abilities: [
    { id: 'kiss', name: 'Lustdust Kiss', roll: 'd20 + ARCANA', effect: 'Dust', limit: 'at-will', limitLabel: 'At will' },
    { id: 'all', name: 'All at Once', roll: 'No roll', effect: 'All', limit: 'encounter', limitLabel: 'Once per fight' },
  ], equipment: [], resource: { name: 'Dusted links', value: 1, max: 3 } } as any;
const log = [
  { id: '1', seq: 1, who: 'narrator', kind: 'narrator', text: 'There is a gap. It is sticky.', data: { call: { stat: 'GRACE', training: 'trained', against: 'DC', dc: 14, purpose: 'slip through' } }, at: '2026-12-08T19:00:00Z' },
  { id: '2', seq: 2, who: 'companion-a', kind: 'companion', text: 'Tiny and brave.', data: null, at: '2026-12-08T19:00:30Z' },
];
const draw = (play: any, busy: string | null = null) => renderToStaticMarkup(React.createElement(PlayTable, { play, me, names: { 'companion-a': 'Ivy', 'companion-b': 'Rook' }, busy, onMove() {}, onRoll() {} }));

test('the log draws the narrator, our strips and the roll call; the box waits for the roll', () => {
  const html = draw({ log, call: log[0].data.call, spent: [], turns: 2 });
  assert.match(html, /adventure\.log/);
  assert.match(html, /There is a gap/);
  assert.match(html, /ivy\.txt/);
  assert.match(html, /Roll GRACE \(trained\) vs DC 14 to slip through/);
  assert.match(html, /ROLL ▸/);
  assert.match(html, /<textarea[^>]*disabled=""/, 'no new move until the roll is made');
});

test('with no roll waiting, the move box is open', () => {
  const html = draw({ log, call: null, spent: [], turns: 2 });
  assert.doesNotMatch(html, /ROLL ▸/);
  assert.doesNotMatch(html, /<textarea[^>]*disabled=""/);
});

test('a roll card shows the sum, the target and the stamp', () => {
  const html = renderToStaticMarkup(React.createElement(RollCard, { r: { d20: 17, bonus: 5, total: 22, dc: 14, against: 'DC', stat: 'GRACE', training: 'trained', outcome: 'strong', purpose: 'slip through' } }));
  assert.match(html, /17 \+ 5 GRACE \(trained\) = 22/);
  assert.match(html, /vs DC 14/);
  assert.match(html, /STRONG/);
});

test('the ending shows the XP, the keepsake and the way to new paths', () => {
  const html = renderToStaticMarkup(React.createElement(FinishedCard, { f: { questId: 'q', seed: { title: 'Vanilla' }, summary: 'It ended.', xp: 120, keepsake: 'Sugar key' }, onNext() {} }));
  assert.match(html, /quest_complete\.sav/); assert.match(html, /\+120 XP each/); assert.match(html, /Sugar key/); assert.match(html, /NEW PATHS/);
});
