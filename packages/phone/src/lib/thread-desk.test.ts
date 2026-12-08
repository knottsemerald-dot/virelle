import test from 'node:test';
import assert from 'node:assert/strict';
import { previewSpeaker, threadInitial, threadWhen } from './thread-desk';

const now = new Date(2026, 11, 8, 9, 30);
test('when: time today, yest, weekday, then a date', () => {
  assert.equal(threadWhen(new Date(2026, 11, 8, 9, 8).toISOString(), now), '9:08 am');
  assert.equal(threadWhen(new Date(2026, 11, 7, 22, 0).toISOString(), now), 'yest');
  assert.equal(threadWhen(new Date(2026, 11, 5, 12, 0).toISOString(), now), 'sat');
  assert.equal(threadWhen(new Date(2026, 10, 27, 12, 0).toISOString(), now), 'Nov 27');
  assert.equal(threadWhen(null, now), '');
});

test('a companion mark becomes their face; other emoji are dropped', () => {
  const cs = [{ id: 'a', display_name: 'A', avatar_url: null, color: null, emoji: '🦇' }];
  assert.deepEqual(previewSpeaker('🦇 Look at the paper', cs), { face: cs[0], text: 'Look at the paper' });
  assert.deepEqual(previewSpeaker('🔵 Tyson: hi', cs), { face: null, text: 'Tyson: hi' });
  assert.deepEqual(previewSpeaker('plain words', cs), { face: null, text: 'plain words' });
});

test('the tile letter skips punctuation', () => {
  assert.equal(threadInitial('"swuts"'), 'S');
  assert.equal(threadInitial('...'), '·');
});
