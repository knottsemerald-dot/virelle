import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { greetingFrom, postcardSender, postcardSky, postcardTilt, postmark, rackCount, unseenCount, type Postcard } from './postcards';

const card = (over: Partial<Postcard> = {}): Postcard => ({ id: '0b0f7c1e-6a51-4c7e-9d0a-1f2e3d4c5b6a', by: 'companion-a', place: 'The Lighthouse', message: 'hello', front: null, frontState: 'plain', sentAt: '2026-12-20T14:30:00.000Z', ...over });

test('a sender with nothing of their own gets the house stamp, an initial and an address', () => {
  assert.equal(postcardSender('companion-a', 'Ivy').initial, 'I');
  assert.equal(postcardSender('companion-a').address.length, 3);
  assert.deepEqual([postcardSender('someone-new', 'Wren').stamp, postcardSender('someone-new', 'Wren').initial], ['house', 'W']);
});

test('the postmark says where, when and who carried it', () => {
  const local = new Date('2026-12-20T14:30:00.000Z');
  const day = `${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][local.getMonth()]} ${local.getDate()}`;
  assert.deepEqual(postmark(card()), ['LIGHTHOUSE', day, 'VIRELLE POST']);
  assert.equal(postmark(card({ place: 'A Very Long Place Name Indeed' }))[0], 'A VERY LONG PLA.');
  assert.equal(postmark(card({ sentAt: 'nonsense' }))[1], 'UNDATED');
});

test('a card hangs crooked the same way every visit, and never straight', () => {
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', card().id]) {
    const tilt = postcardTilt(id);
    assert.equal(tilt, postcardTilt(id));
    assert.ok(tilt !== 0 && Math.abs(tilt) <= 3, `${id}: ${tilt}`);
    assert.ok(postcardSky(id) >= 0 && postcardSky(id) < 6);
  }
});

test('counts what is waiting and what is on the rack', () => {
  const cards = [card(), card({ id: 'x', seenAt: '2026-12-20T15:00:00.000Z' })];
  assert.equal(unseenCount(cards), 1);
  assert.equal(rackCount(null), 'fetching');
  assert.equal(rackCount([card()]), '1 card');
  assert.equal(rackCount(cards), '2 cards');
  assert.equal(greetingFrom('The Hot Spring'), 'Greetings from The Hot Spring');
});

test('the room is drawn from desk pieces, with no emoji', () => {
  const room = readFileSync(new URL('../components/PostcardsApp.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(room, /\p{Extended_Pictographic}/u);
  assert.match(room, /dk-dots/);
  assert.match(room, /DeskTaskbar/);
  assert.match(room, /aria-pressed|aria-label/);
  // Every card can be turned over, and the turn control is a real button.
  assert.match(room, /className="dk-pc-turn"/);
  // Nothing on the rack counts days or expects a card.
  assert.doesNotMatch(room, /streak|overdue|days since/i);
});

test('Home only shows the mail slot when a card is waiting', () => {
  const home = readFileSync(new URL('../components/VirelleHome.tsx', import.meta.url), 'utf8');
  assert.match(home, /mailWaiting > 0 &&/);
  assert.match(home, /go\('postcards'\)/);
});
