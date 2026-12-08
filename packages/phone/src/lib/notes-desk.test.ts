import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOwnNote, keepNote, noteDateLabel, noteFileName } from './notes-desk';

test('note dates read like a person wrote them', () => {
  const now = new Date(2026, 11, 7, 0, 48).getTime();
  assert.equal(noteDateLabel(new Date(2026, 11, 7, 0, 5).getTime(), now), 'today · 12:05 am');
  assert.equal(noteDateLabel(new Date(2026, 11, 6, 21, 14).getTime(), now), 'yesterday');
  assert.equal(noteDateLabel(new Date(2026, 11, 4, 9, 0).getTime(), now), 'Dec 4');
  assert.equal(noteDateLabel(new Date(2025, 10, 30, 9, 0).getTime(), now), 'Nov 30, 2025');
  assert.equal(noteDateLabel(0, now), '');
  assert.equal(noteDateLabel(new Date(2026, 11, 7, 13, 30).getTime(), new Date(2026, 11, 7, 20, 0).getTime()), 'today · 1:30 pm');
});

test('note file names and the who-filter', () => {
  assert.equal(noteFileName(undefined, true), 'you.txt');
  assert.equal(noteFileName('Ivy', false), 'ivy.txt');
  assert.equal(noteFileName('Rook Bramble', false), 'rook_bramble.txt');
  assert.equal(keepNote('all', 'Ivy', false), true);
  assert.equal(keepNote('mine', 'Ivy', false), false);
  assert.equal(keepNote('mine', undefined, true), true);
  assert.equal(keepNote('ivy', 'Ivy', false), true);
  assert.equal(keepNote('Rook', 'Ivy', false), false);
  assert.equal(keepNote('Ivy', undefined, true), false);
});

test("a note signed by a companion's display name is theirs, whatever the contact card is called", () => {
  const names = ['Ivy Thorn', 'Rook Bramble', 'Ivy', 'Rook', 'companion-b'];
  assert.equal(isOwnNote('Rook', names), false);
  assert.equal(isOwnNote(' rook ', names), false);
  assert.equal(isOwnNote(null, names), true);
  assert.equal(isOwnNote(undefined, names), true);
  assert.equal(isOwnNote('Rook', ['Ivy Thorn', 'Rook Bramble']), true);
});
