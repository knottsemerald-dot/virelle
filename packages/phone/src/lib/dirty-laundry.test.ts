import test from 'node:test';
import assert from 'node:assert/strict';
import { companionsPlaying, crown, DECK_MIN, DEFAULT_DECK, fillBlank, HAND, housePlaying, layCards, load, loadDeck, newGame, parseDeck, startRound, TARGET } from './dirty-laundry';

let seed = 7; const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const raw = { prompts: DEFAULT_DECK.prompts.join('\n'), answers: DEFAULT_DECK.answers.join('\n'), tone: '', guestName: '', guestPersona: '' };

test('the starter deck passes its own rules and has no repeats', () => {
  const d = parseDeck(raw);
  assert.equal(d.prompts.length, DEFAULT_DECK.prompts.length); assert.equal(d.answers.length, DEFAULT_DECK.answers.length);
  assert.equal(d.guestName, 'The Guest');
});

test('your own deck: one card per line, one blank per prompt, enough cards to deal', () => {
  assert.throws(() => parseDeck({ ...raw, prompts: 'no blank here' }), /exactly one blank/);
  assert.throws(() => parseDeck({ ...raw, prompts: '____ and ____' }), /exactly one blank/);
  assert.throws(() => parseDeck({ ...raw, prompts: 'just ____' }), new RegExp(`at least ${DECK_MIN.prompts}`));
  assert.throws(() => parseDeck({ ...raw, answers: 'one\none\ntwo' }), /You have 2/);
  const mine = parseDeck({ ...raw, prompts: raw.prompts + '\nThe parrot said ____.', guestName: 'Captain Marrow' });
  assert.ok(loadDeck(JSON.stringify(mine)).prompts.includes('The parrot said ____.'));
  assert.equal(loadDeck(JSON.stringify(mine)).guestName, 'Captain Marrow');
  assert.equal(loadDeck('nope'), DEFAULT_DECK); assert.equal(loadDeck(null), DEFAULT_DECK);
});

test('a new game deals seven different cards to all four seats', () => {
  const g = newGame(rng);
  for (const s of ['you', 'a', 'b', 'guest'] as const) assert.equal(g.hands[s].length, HAND);
  assert.equal(new Set(Object.values(g.hands).flat()).size, HAND * 4);
});

test('everyone but the picker plays, and the guest plays unless it picks', () => {
  assert.deepEqual(companionsPlaying('you'), ['a', 'b']);
  assert.deepEqual(companionsPlaying('a'), ['b']);
  assert.deepEqual(housePlaying('you'), ['a', 'b', 'guest']);
  assert.deepEqual(housePlaying('a'), ['b', 'guest']);
  assert.deepEqual(housePlaying('guest'), ['a', 'b']);
});

test('a round: cards leave hands, the winner scores, hands refill, the picker moves on', () => {
  let g = startRound({ ...newGame(rng), pickerAt: 0 }, rng);
  assert.equal(g.round!.picker, 'you'); assert.equal(g.round!.phase, 'asking');
  const a = g.hands.a[0], b = g.hands.b[2];
  g = layCards(g, [{ who: 'a', card: a, line: 'mine' }, { who: 'b', card: b, line: 'no, mine' }], rng);
  assert.equal(g.round!.phase, 'flip'); assert.ok(!g.hands.a.includes(a));
  g = crown(g, g.round!.plays.findIndex((p) => p.who === 'a'), [], rng);
  assert.equal(g.scores.a, 1); assert.equal(g.pickerAt, 1); assert.equal(g.hands.a.length, HAND);
});

test('first to seven is the champion', () => {
  let g = startRound({ ...newGame(rng), pickerAt: 1, scores: { you: TARGET - 1, a: 0, b: 0, guest: 0 } }, rng);
  g = layCards(g, [{ who: 'you', card: g.hands.you[0], line: '' }, { who: 'b', card: g.hands.b[0], line: '' }], rng);
  g = crown(g, g.round!.plays.findIndex((p) => p.who === 'you'), [{ who: 'a', text: 'fine' }], rng);
  assert.equal(g.champion, 'you'); assert.equal(g.round!.says.length, 1);
});

test('the piles refill from the deck the game was dealt from, not the starter one', () => {
  const deck = { prompts: ['Mine: ____.'], answers: Array.from({ length: 40 }, (_, i) => `card ${i}`) };
  let g = newGame(rng, deck); g.prompts = [];
  g = startRound(g, rng); assert.equal(g.round!.prompt, 'Mine: ____.');
  assert.ok(Object.values(g.hands).flat().every((c) => c.startsWith('card ')));
});

test('the blank fills with the card, and a saved game survives a reload', () => {
  assert.equal(fillBlank('Tonight: ____ on the rocks.', 'Mystery soup.'), 'Tonight: Mystery soup on the rocks.');
  const g = newGame(rng); assert.deepEqual(load(JSON.stringify(g)), g); assert.equal(load('{"v":2}'), null); assert.equal(load('nope'), null);
});
