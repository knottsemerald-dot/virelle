import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanHands, cleanHouse, guestPickPrompt, guestPlayPrompt, guestSystem, parseGuestCard, parseGuestPick, parsePick, parsePlay, parseReact, pickPrompt, playPrompt, reactPrompt, type Names } from './dirty-laundry.js';

const n: Names = { you: 'Robin', a: 'Ivy', b: 'Rook', guest: 'Captain Marrow' };
const h = cleanHouse({ tone: 'silly', guestName: 'Captain Marrow', guestPersona: 'a retired pirate' });
const hands = { a: ['Mystery soup.', 'Toast.'], b: ['The bees.', 'A tiny hat.'] };

test('play prompt shows each hand and asks for both voices in one JSON', () => {
  const p = playPrompt('Tonight: ____.', hands, n, h);
  assert.match(p, /Ivy's hand:\n1\. Mystery soup\./); assert.match(p, /Rook's hand:\n1\. The bees\./);
  assert.match(p, /"a":\{"card"/); assert.match(p, /"b":\{"card"/); assert.match(p, /in the owner's words: silly/);
});

test('a played card must come from that hand (exact or near match)', () => {
  const ok = parsePlay({ a: { card: 'mystery soup', line: '**hi**' }, b: { card: 'A tiny hat.', line: '' } }, hands);
  assert.deepEqual(ok, { a: { card: 'Mystery soup.', line: 'hi' }, b: { card: 'A tiny hat.', line: '' } });
  assert.throws(() => parsePlay({ a: { card: 'Toast.' }, b: { card: 'Mystery soup.' } }, hands), /Companion B played a card/);
});

test('only whoever is playing is asked, and the guest\'s cards never reach the companions', () => {
  const c = cleanHands({ b: ['The bees.'], guest: ['Naps.'] });
  assert.deepEqual(Object.keys(c).sort(), ['b', 'guest']);
  assert.doesNotMatch(playPrompt('x ____', { b: c.b! }, n, h), /Ivy's hand|Naps/);
  assert.throws(() => cleanHands({}), /Nobody is playing/);
});

test('the picker returns a 1-based card number, checked against the table', () => {
  assert.match(pickPrompt('b', 'x ____', ['a', 'b'], n, h), /Rook is the picker/);
  assert.deepEqual(parsePick({ pick: 2, talk: [{ who: 'b', text: 'Card two.' }, { who: 'guest', text: 'me too' }] }, ['a', 'b']), { index: 1, says: [{ who: 'b', text: 'Card two.' }] });
  assert.throws(() => parsePick({ pick: 3 }, ['a', 'b']), /not on the table/);
});

test('the guest is whoever the owner wrote, and picks blind', () => {
  assert.match(guestSystem(n, h), /You are Captain Marrow/); assert.match(guestSystem(n, h), /a retired pirate/);
  assert.match(guestSystem(n, cleanHouse(null)), /cheerful stranger/);
  assert.match(guestPlayPrompt('x ____', ['a']), /must NOT reveal/);
  assert.doesNotMatch(guestPickPrompt('x ____', ['a', 'b']), /Ivy|Rook|Robin|played by/);
  assert.deepEqual(parseGuestCard({ card: 'toast', line: 'Yarr.' }, ['Toast.']), { card: 'Toast.', line: 'Yarr.' });
  assert.throws(() => parseGuestCard({ card: 'x' }, ['Toast.']), /wasn't in hand/);
  assert.deepEqual(parseGuestPick({ pick: 1 }, ['a']), { index: 0, line: '' });
});

test('only after the pick do the companions hear whose card was whose', () => {
  const r = reactPrompt('x ____', ['a', 'b', 'c'], ['you', 'a', 'b'], 0, 'Yarr.', n, h);
  assert.match(r, /played by Robin/); assert.match(r, /answers Captain Marrow directly/);
  assert.deepEqual(parseReact({ talk: [{ who: 'a', text: 'mine' }] }, ['you', 'b', 'guest']), []);
});
