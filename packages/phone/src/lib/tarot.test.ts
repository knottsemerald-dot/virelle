import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUILT_IN_SPREADS, TAROT_DECK, allSpreads, bookShelf, cardLine, classicArt, cutDeck, fairRandom, layCards, majorPlace, pullMessage, pullWord, readingThread,
  readingStamp, showingUp, shuffleDeck, tarotCard, type TarotMeanings, type TarotPull,
} from './tarot';

const meanings: TarotMeanings = {
  author: 'Juniper', columns: { 3: 'Pleasure' },
  cards: {
    'major-17': { source: 'book', book: 'Third Row', gist: 'rest', questions: ['a?', 'b?', 'c?', 'd?'] },
    'cups-06': { source: 'book', book: 'Cups', gist: 'joy', questions: ['e?', 'f?', 'g?'] },
    'wands-13': { source: 'companion', book: '', gist: 'warmth', questions: ['h?'] },
  },
};

test('the deck is 78 different cards, and every one has its classic picture on disk', () => {
  assert.equal(TAROT_DECK.length, 78);
  assert.equal(new Set(TAROT_DECK.map(c => c.id)).size, 78);
  assert.equal(TAROT_DECK.filter(c => c.suit === 'major').length, 22);
  for (const suit of ['cups', 'swords', 'wands', 'pentacles']) assert.equal(TAROT_DECK.filter(c => c.suit === suit).length, 14, suit);
  assert.equal(tarotCard('major-00')?.name, 'The Fool'); assert.equal(tarotCard('major-21')?.numeral, 'XXI');
  assert.equal(tarotCard('wands-13')?.name, 'Queen of Wands'); assert.equal(tarotCard('pentacles-01')?.name, 'Ace of Pentacles');
  for (const card of TAROT_DECK) assert.ok(existsSync(join(process.cwd(), 'public', classicArt(card.id))), `${card.id} has no picture`);
});

test('the Majors sit in three rows of seven beside the Fool', () => {
  assert.equal(majorPlace(tarotCard('major-00')!), null);
  assert.equal(majorPlace(tarotCard('cups-03')!), null);
  assert.deepEqual(majorPlace(tarotCard('major-17')!), { line: 'Third Row', column: 3, mates: ['The Empress', 'Wheel of Fortune'] });
  assert.deepEqual(majorPlace(tarotCard('major-08')!), { line: 'Second Row', column: 1, mates: ['The Magician', 'The Devil'] });
  assert.deepEqual(majorPlace(tarotCard('major-07')!), { line: 'First Row', column: 7, mates: ['Temperance', 'The World'] });
});

test('a shuffle keeps all 78 cards, uses fair chance, and only turns cards over when reversals are on', () => {
  const calls: number[] = [];
  const first = shuffleDeck(false, (below) => { calls.push(below); return 0; });
  assert.equal(first.length, 78); assert.equal(new Set(first.map(c => c.card)).size, 78);
  assert.ok(first.every(c => !c.reversed));
  assert.deepEqual(calls.slice(0, 3), [78, 77, 76]); assert.equal(calls.length, 77);
  const turned = shuffleDeck(true, (below) => (below === 2 ? 1 : 0));
  assert.ok(turned.every(c => c.reversed));
  // The real dice: in range, and two shuffles do not come out the same.
  for (let i = 0; i < 200; i++) { const n = fairRandom(78); assert.ok(Number.isInteger(n) && n >= 0 && n < 78); }
  assert.notDeepEqual(shuffleDeck(false).map(c => c.card), shuffleDeck(false).map(c => c.card));
});

test('a cut moves the bottom to the top and loses nothing', () => {
  const deck = shuffleDeck(false, () => 0);
  const cut = cutDeck(deck, () => 0);
  assert.equal(cut.length, 78); assert.deepEqual(cut[0], deck[19]); assert.deepEqual(cut[77], deck[18]);
  assert.deepEqual([...cut].map(c => c.card).sort(), [...deck].map(c => c.card).sort());
});

test('cards are laid from the top, face down, and "sit with it" pulls one more for each question', () => {
  const deck = [{ card: 'major-17', reversed: false }, { card: 'cups-06', reversed: true }, { card: 'wands-13', reversed: false }, { card: 'major-01', reversed: false }, { card: 'major-02', reversed: false }, { card: 'major-03', reversed: false }];
  const [one, three, sit] = BUILT_IN_SPREADS;
  assert.deepEqual(layCards(deck, one, meanings), [{ card: 'major-17', reversed: false, place: '', up: false }]);
  assert.deepEqual(layCards(deck, three, meanings).map(c => c.card), ['major-17', 'cups-06', 'wands-13']);
  assert.equal(layCards(deck, three, meanings)[1].reversed, true);
  const sat = layCards(deck, sit, meanings);
  assert.equal(sat.length, 5); assert.deepEqual(sat.map(c => c.place), ['', 'a?', 'b?', 'c?', 'd?']);
  // A card with no words yet still gets three quiet companions.
  assert.equal(layCards(deck.slice(3), sit, meanings).length, 3);
  const own = { id: 'x', name: 'New moon', places: ['leaving', 'arriving'] };
  assert.deepEqual(layCards(deck, own, meanings).map(c => c.place), ['leaving', 'arriving']);
  assert.deepEqual(allSpreads([own]).map(s => [s.id, !!s.own]), [['one', false], ['three', false], ['sit', false], ['x', true]]);
  assert.equal(pullWord(one), 'pull one'); assert.equal(pullWord(three), 'pull three'); assert.equal(pullWord(sit), 'pull'); assert.equal(pullWord(own), 'pull two');
});

test('a card says plainly whose reading it carries', () => {
  assert.deepEqual(readingStamp(meanings.cards['major-17'], 'Juniper', 'Aster'), { text: "from Juniper's book", own: false });
  assert.deepEqual(readingStamp(meanings.cards['major-17'], '', 'Aster'), { text: 'from your book', own: false });
  assert.deepEqual(readingStamp(meanings.cards['wands-13'], 'Juniper', 'Aster'), { text: "Aster's reading · not from your books yet", own: true });
  assert.equal(readingStamp(undefined, 'Juniper', 'Aster').own, true);
});

test('a pull is handed to chat in plain words', () => {
  assert.equal(cardLine({ card: 'major-17', reversed: false }, meanings), 'The Star (Third Row, column 3 Pleasure)');
  assert.equal(cardLine({ card: 'cups-06', reversed: true }, meanings), 'Six of Cups, reversed');
  const text = pullMessage('three cards', ' the shop ', [{ card: 'major-17', reversed: false, place: '' }, { card: 'cups-06', reversed: false, place: 'what is arriving' }, { card: 'wands-13', reversed: true, place: '' }], meanings);
  assert.equal(text, ['Tarot pull · three cards', 'My question: the shop', '1. The Star (Third Row, column 3 Pleasure)', '2. Six of Cups · for: what is arriving', '3. Queen of Wands, reversed · no workbook for this one yet', 'Read it with me?'].join('\n'));
  assert.match(pullMessage('one card', '', [{ card: 'cups-06', reversed: false, place: '' }], meanings), /No question, just a pull\./);
});

test('a reading goes to her Tarot chat, and only falls back to the open one', () => {
  const t = (id: string, name: string, type = 'named', last_activity_at = '2026-12-01') => ({ id, name, type, last_activity_at });
  const house = [t('b', 'BUILDING', 'named', '2026-12-16'), t('old', 'Tarot', 'named', '2026-11-01'), t('new', ' tarot ', 'named', '2026-12-13'), t('l', 'Tarot', 'treehouse', '2026-12-17')];
  assert.equal(readingThread(house, 'b')?.id, 'new');
  assert.equal(readingThread([t('b', 'BUILDING'), t('c', 'Tarot notes')], 'b')?.id, 'b');
  assert.equal(readingThread([t('l', 'Lounge', 'treehouse'), t('x', 'Home', 'named', '2026-12-02'), t('y', 'RP', 'named', '2026-12-05')], 'l')?.id, 'y');
  assert.equal(readingThread([], null), null);
});

test('"keeps showing up" counts cards and columns and never days', () => {
  const pull = (cards: string[]): TarotPull => ({ id: 'p', at: '2026-12-16T20:00:00Z', spreadId: 'three', spreadName: 'three cards', question: '', note: '', cards: cards.map(card => ({ card, reversed: false, place: '' })) });
  const seen = showingUp([pull(['major-17', 'cups-06']), pull(['major-17', 'major-03']), pull(['major-10', 'wands-13'])], meanings);
  assert.deepEqual(seen, [{ label: 'column 3 · Pleasure', count: 4 }, { label: 'The Star', count: 2 }]);
  assert.deepEqual(showingUp([pull(['cups-06'])], meanings), []);
});

test('the shelf works out which books are in and which are still to come', () => {
  assert.deepEqual(bookShelf(meanings), { have: ['Third Row', 'Cups'], missing: ['Swords', 'Wands', 'Pentacles', 'Courts'], fromBooks: 2 });
  assert.deepEqual(bookShelf({ author: '', columns: {}, cards: {} }), { have: [], missing: ['Majors', 'Cups', 'Swords', 'Wands', 'Pentacles', 'Courts'], fromBooks: 0 });
});
