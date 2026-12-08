import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdventureWorld, hpBlocks, type AdvSheet, type AdvState, type AdventureWorldProps } from './AdventureApp';
import { APPS, applyAppLayout } from '../lib/apps';

const hero = (slug: string, name: string, className: string, more: Partial<AdvSheet> = {}): AdvSheet => ({
  slug, name, className, emoji: '🦇', level: 2, xp: 400, hp: 31, maxHp: 40, guard: 15, fortitude: 13, resolve: 12,
  stats: { MIGHT: 3, GRACE: 3, WITS: 1, PRESENCE: 2, RESOLVE: 2, ARCANA: -1 }, expert: ['Hunt'], trained: ['Close Combat'],
  resource: { name: 'Hunger', value: 2, max: 5 }, abilities: [{ id: 'a', name: 'Crimson Lunge', roll: 'd20 + MIGHT', effect: 'Strike first.', limitLabel: 'Twice a quest', limit: '2', needs: '1 Hunger' }],
  equipment: ['a black coat'], ...more,
});
const seed = (title: string, danger: 'low' | 'medium' | 'high') => ({ title, hook: `${title} hook`, tone: 'mischief', danger, length: 'one sitting', sigil: '🎄' });
const realm = { name: 'Lantern Harbor', blurb: 'Snow that squeaks.', mood: 'hushed', palette: { sky: '#141a3c', glow: '#bfe', accent: '#fbd' }, particles: 'snow' };
const base: AdvState = { realm, realmSource: 'auto', backdrop: { url: '/files/np.png', state: 'ready' }, seeds: [seed('One', 'low'), seed('Two', 'high'), seed('Three', 'medium')], party: [hero('robin', 'Robin', 'Lustwing'), hero('ivy', 'Ivy', 'Blood Requiem'), hero('rook', 'Rook', 'Mallard Warlord')], quest: null };
const noop = () => {};
const draw = (over: Partial<AdventureWorldProps>) => renderToStaticMarkup(React.createElement(AdventureWorld, { state: base, busy: null, error: null, onLeave: noop, onDeal: noop, onChoose: noop, onAbandon: noop, onRename: noop, onUnpin: noop, ...over }));

test('the place comes first: its painting, its name and its mood, before any card', () => {
  const html = draw({});
  assert.match(html, /background-image:url\(\/files\/np\.png\)/);
  assert.match(html, /YOU ARE IN · hushed/);
  assert.ok(html.indexOf('Lantern Harbor') < html.indexOf('CHOOSE'), 'the place is drawn above the cards');
  assert.match(html, /three paths below/);
  assert.equal((html.match(/CHOOSE ▸/g) || []).length, 3);
  assert.match(html, /deal again/);
  assert.match(html, /aria-label="high danger"/);
});

test('no stock emoji from the sheets or the narrator reach the page', () => {
  const html = draw({ startSheet: 'ivy' });
  assert.doesNotMatch(html, /🦇|🎄|✨|🦆/);
});

test('a sheet opens as a window with the real numbers on it', () => {
  const html = draw({ startSheet: 'ivy' });
  assert.match(html, /blood_requiem\.chr/);
  assert.match(html, /level 2 · 400 xp/);
  assert.match(html, /<b>\+3<\/b><span>MIGHT/);
  assert.match(html, /<b>-1<\/b><span>ARCANA/);
  assert.match(html, /15 · 13 · 12/);
  assert.match(html, /2 of 5/);
  assert.match(html, /Crimson Lunge/);
  assert.match(html, /Twice a quest · needs 1 Hunger/);
  assert.match(html, /a black coat/);
  assert.doesNotMatch(draw({}), /\.chr/);
});

test('a chosen quest replaces the cards and can only be walked away from', () => {
  const html = draw({ state: { ...base, seeds: [], quest: { realm: 'Lantern Harbor', seed: seed('Fruitcake', 'medium'), startedAt: '2026-12-07T00:00:00Z' } } });
  assert.match(html, /quest\.sav/);
  assert.match(html, /Fruitcake/);
  assert.match(html, /abandon quest/);
  assert.doesNotMatch(html, /CHOOSE ▸|deal again/);
});

test('the narrator working, a pinned place and a failure each say so', () => {
  const busy = draw({ busy: 'The narrator is dealing the cards…' });
  assert.match(busy, /role="status"[^>]*>The narrator is dealing the cards…/);
  assert.equal((busy.match(/disabled="">CHOOSE ▸/g) || []).length, 3, 'no path can be chosen while the narrator is working');
  assert.match(draw({ state: { ...base, realmSource: 'manual' } }), /pinned ✕/);
  assert.doesNotMatch(draw({}), /pinned ✕/);
  assert.match(draw({ error: 'The way in is stuck.' }), /role="alert"[^>]*>The way in is stuck\./);
  const first = draw({ state: null });
  assert.match(first, /Somewhere…/);
  assert.doesNotMatch(first, /not here\?/);
});

test('health blocks: nobody standing shows empty, nobody down shows lit', () => {
  assert.equal(hpBlocks(40, 40), 8);
  assert.equal(hpBlocks(1, 40), 1);
  assert.equal(hpBlocks(0, 40), 0);
  assert.equal(hpBlocks(20, 40), 4);
  assert.equal(hpBlocks(5, 0), 0);
});

test('Adventure is its own app and turns up even in a layout saved before it existed', () => {
  assert.ok(APPS.some((a) => a.id === 'adventure' && a.name === 'Adventure'));
  const old = APPS.filter((a) => a.id !== 'adventure').map((a) => a.id);
  const laid = applyAppLayout(APPS, old);
  assert.match(JSON.stringify(laid), /adventure/);
});
