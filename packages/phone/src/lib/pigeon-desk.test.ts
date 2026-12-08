import { test } from 'node:test';
import assert from 'node:assert/strict';
import { birdFileName, tasteStamp } from './pigeon-desk';

test('birds and lofts are named like files', () => {
  assert.equal(birdFileName('Nuts', 'brd'), 'nuts.brd');
  assert.equal(birdFileName('The Rookery', 'png'), 'the_rookery.png');
  assert.equal(birdFileName('  ', 'brd'), 'bird.brd');
});

test("the postmark is the bird's verdict on the snack", () => {
  assert.equal(tasteStamp(null), null);
  assert.deepEqual(tasteStamp({ days: 1, verdict: 'loved' }), { lines: ['LOVED IT', '1 DAY'], tone: 'go' });
  assert.deepEqual(tasteStamp({ days: 2, verdict: 'fine' }), { lines: ['FINE', '2 DAYS'], tone: 'plain' });
  assert.deepEqual(tasteStamp({ days: 3, verdict: 'hated' }), { lines: ['OFFENDED', '3 DAYS'], tone: 'shut' });
});
