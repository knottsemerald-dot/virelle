import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TarotDesk, type TarotDeskProps } from './TarotDesk';
import { allSpreads, type TarotMeanings, type TarotPull } from '../lib/tarot';

const noop = () => {};
const meanings: TarotMeanings = {
  author: 'Juniper', columns: { 3: 'Pleasure' },
  cards: {
    'major-17': { source: 'book', book: 'Third Row', gist: 'Rest in the light.', questions: ['How do we rest?', 'What grows here?'] },
    'cups-06': { source: 'book', book: 'Cups', gist: 'Joy comes back.', questions: ['What came back?'] },
    'wands-13': { source: 'companion', book: '', gist: 'Warmth that knows itself.', questions: ['Where do we take up space?'] },
  },
};
const kept: TarotPull = { id: 'p1', at: '2026-12-16T20:00:00Z', spreadId: 'three', spreadName: 'three cards', question: 'the shop this winter', note: 'the queen is me', cards: [{ card: 'major-17', reversed: false, place: '' }, { card: 'wands-13', reversed: true, place: '' }] };
const base: TarotDeskProps = {
  onClose: noop, tab: 'table', onTab: noop, quiet: null, ready: true, meanings, painted: { cards: [], back: false }, reversals: false,
  limits: { questionMax: 200, noteMax: 500, nameMax: 40, placeMax: 40, maxPlaces: 10 }, readerName: 'Aster',
  question: '', onQuestion: noop, spreads: allSpreads([{ id: 'own-1', name: 'New moon', places: ['what is leaving', 'what is arriving'] }]), spreadId: 'three', onSpread: noop,
  riffling: false, onRiffle: noop, cutMark: 0, onCut: noop, onPull: noop, laid: null, selected: null, onFlip: noop,
  sentTo: null, sendsTo: '"Tarot"', canSend: true, kept: false, busy: false, onRead: noop, onKeep: noop, onClear: noop, trouble: null, onClearTrouble: noop,
  maker: null, makerBusy: false, onMaker: noop, onMakerSave: noop, onRemoveSpread: noop,
  pulls: [kept], noting: null, noteDraft: '', onNote: noop, onNoteDraft: noop, onNoteSave: noop, tearing: null, onTear: noop, onTearConfirm: noop,
  viewing: null, onView: noop, onReversals: noop,
};
const draw = (over: Partial<TarotDeskProps> = {}) => renderToStaticMarkup(React.createElement(TarotDesk, { ...base, ...over }));

test('the table shows the slip, every spread, the deck, the ribbon and the pull tag', () => {
  const html = draw();
  assert.match(html, /tarot\.exe/); assert.match(html, /dk-dots/);
  for (const flap of ['table', 'journal', 'deck box']) assert.match(html, new RegExp(`role="tab"[^>]*>${flap}<`));
  assert.match(html, /what are you asking\?/);
  for (const name of ['one card', 'three cards', 'sit with it', 'New moon', 'new spread']) assert.match(html, new RegExp(name));
  assert.match(html, /aria-checked="true"[^>]*data-on=""[^>]*>.*?three cards/);
  assert.match(html, /Hold to shuffle the deck/); assert.match(html, /hold the deck/);
  assert.match(html, />cut the deck</); assert.match(html, />pull three</);
  assert.match(draw({ spreadId: 'own-1' }), />pull two</);
  assert.match(draw({ spreadId: 'sit' }), /One card, then one more for each question about it\./);
});

test('a card that is face down gives nothing away in the page', () => {
  const html = draw({ laid: [{ card: 'major-17', reversed: false, place: '', up: false }, { card: 'cups-06', reversed: false, place: '', up: false }], selected: null });
  assert.doesNotMatch(html, /Star|major-17|Six of Cups|cups-06/);
  assert.match(html, /Card 1, face down\. Turn it over/);
  assert.match(html, /The cards are face down\. Tap one to turn it over\./);
  assert.match(html, /Turn them all over first\./);
  // No seal works until every card is up, except clearing the table.
  assert.match(html, /data-seal="read" disabled=""/); assert.match(html, /data-seal="keep" disabled=""/);
  assert.doesNotMatch(html, /data-seal="clear" disabled/);
});

test('a turned card shows its picture and its own window, stamped with whose reading it is', () => {
  const laid = [{ card: 'major-17', reversed: false, place: '', up: true }, { card: 'wands-13', reversed: true, place: 'what is arriving', up: true }];
  const star = draw({ laid, selected: 0, question: 'the shop' });
  assert.match(star, /src="\/tarot\/classic\/major-17\.webp"/); assert.match(star, /the-star\.card/);
  assert.match(star, /from Juniper&#x27;s book/); assert.match(star, /<i>Third Row<\/i><i>column 3 · Pleasure<\/i> sits with The Empress and Wheel of Fortune/);
  assert.match(star, /Rest in the light\./); assert.match(star, /Juniper&#x27;s questions/); assert.match(star, /<li>How do we rest\?<\/li>/);
  assert.match(star, /what is arriving/);
  assert.doesNotMatch(star, /data-seal="read" disabled/); assert.match(star, /hands this pull to Aster in &quot;Tarot&quot;\./);
  const queen = draw({ laid, selected: 1 });
  assert.match(queen, /queen-of-wands\.card/); assert.match(queen, /Aster&#x27;s reading · not from your books yet/);
  assert.match(queen, /data-turn="">reversed</); assert.match(queen, /data-reversed=""[^>]*src="\/tarot\/classic\/wands-13\.webp"/);
  assert.match(queen, /questions to sit with/);
  const after = draw({ laid, selected: 0, sentTo: '"Tarot"', kept: true });
  assert.match(after, /sent to<br\/>chat/); assert.match(after, />kept</); assert.match(after, /It is waiting in &quot;Tarot&quot;/);
  assert.match(draw({ laid, selected: 0, canSend: false }), /Open a chat once and the first seal wakes up\./);
});

test('her own painting replaces the classic card wherever that card is drawn, and her back goes on the deck', () => {
  const html = draw({ painted: { cards: ['major-17'], back: true }, laid: [{ card: 'major-17', reversed: false, place: '', up: true }], selected: 0 });
  assert.match(html, /src="\/api\/tarot\/art\/major-17"/); assert.doesNotMatch(html, /classic\/major-17/);
  assert.match(html, /data-own=""[^>]*style="background-image:url\(\/api\/tarot\/art\/back\)"/);
});

test('the spread maker asks for a name and what each card is for', () => {
  const html = draw({ maker: { name: 'New moon', places: ['what is leaving', ''] } });
  assert.match(html, /new-spread\.card/); assert.match(html, /value="New moon"/); assert.match(html, /value="what is leaving"/);
  assert.match(html, />one more card</); assert.match(html, />one fewer</); assert.match(html, />keep this spread</);
  assert.match(draw({ maker: { name: ' ', places: [''] } }), /one fewer<\/button>|disabled=""[^>]*>one fewer/);
  assert.match(draw({ maker: { name: '', places: [''] } }), /dk-tarot-tag" disabled="">keep this spread/);
});

test('the journal lists what she kept, with her note, and counts nothing by the day', () => {
  const html = draw({ tab: 'journal', pulls: [kept, { ...kept, id: 'p2', note: '', question: '' }] });
  assert.match(html, /· three cards/); assert.match(html, /the shop this winter/); assert.match(html, /\(no question\)/);
  assert.match(html, /your note: the queen is me/); assert.match(html, /tap to write a note/);
  assert.match(html, /Queen of Wands \(rev\.\)/);
  assert.match(html, /keeps-showing-up\.txt/); assert.match(html, /<b>2<\/b> The Star/);
  assert.doesNotMatch(html, /streak|days in a row|overdue|late/i);
  assert.match(draw({ tab: 'journal', pulls: [] }), /No pulls kept yet\./);
  assert.match(draw({ tab: 'journal', tearing: 'p1' }), /Tear this page out for good\?/);
  assert.match(draw({ tab: 'journal', noting: 'p1', noteDraft: 'hm' }), /<textarea[^>]*>hm<\/textarea>/);
});

test('the deck box shows all 78 places, the shelf, her spreads and the reversals switch', () => {
  const html = draw({ tab: 'box', painted: { cards: ['major-17', 'cups-06'], back: false } });
  assert.match(html, /2 of 78 painted by you/);
  assert.equal((html.match(/, classic art"|, painted by you"/g) ?? []).length, 78);
  assert.equal((html.match(/, painted by you"/g) ?? []).length, 2);
  assert.match(html, /dk-tarot-spine">Third Row</); assert.match(html, /data-gap="">Wands</); assert.match(html, /data-gap="">Courts</);
  assert.match(html, /2 of 78 cards are read from Juniper&#x27;s books\./);
  assert.match(html, /my-spreads\.drawer/); assert.match(html, /<b>New moon<\/b>what is leaving · what is arriving/);
  assert.match(html, /role="switch" aria-checked="false"/); assert.match(html, /Reversals: off\./);
  assert.match(draw({ tab: 'box', reversals: true }), /role="switch" aria-checked="true"[^>]*data-on=""/);
  assert.match(draw({ tab: 'box', viewing: 'wands-13' }), /role="dialog" aria-label="Queen of Wands"/);
});

test('when the table cannot be reached the room says so and draws no deck', () => {
  const html = draw({ quiet: 'Tap restart.exe, then come back.' });
  assert.match(html, /Tap restart\.exe, then come back\./); assert.doesNotMatch(html, /Hold to shuffle/);
  assert.match(draw({ ready: false }), /laying the cloth/);
});

test('the room is drawn from her palette, with no emoji, no hard white and no capsule buttons', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  const tarot = css.slice(css.indexOf('/* ── tarot.exe'));
  assert.ok(tarot.length > 2000);
  assert.doesNotMatch(tarot, /#fff[^)]/); assert.doesNotMatch(tarot, /border-radius:\s*(?:999|9999)px/);
  const source = readFileSync(new URL('./TarotDesk.tsx', import.meta.url), 'utf8') + readFileSync(new URL('./TarotApp.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\p{Extended_Pictographic}/u);
  // Whose books and whose reading are data, never written into the room.
});
