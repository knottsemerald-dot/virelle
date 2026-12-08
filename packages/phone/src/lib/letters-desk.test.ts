import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepLetter, letterFileName, letterStamp, stampDay, type DeskLetter } from './letters-desk';

const now = new Date(2026, 11, 7);
const base: DeskLetter = { author: 'companion-a', recipients: ['owner'], kind: 'vow', title: null, seal: 'open', open_at: null, opened_at: null, state: 'open' };

test('the postmark says where a letter stands', () => {
  assert.deepEqual(letterStamp(base, true, now), { lines: ['OPEN'], tone: 'plain' });
  assert.deepEqual(letterStamp({ ...base, seal: 'date', state: 'sealed', open_at: new Date(2027, 0, 1).toISOString() }, true, now), { lines: ['SEALED', 'TIL JAN 1 2027'], tone: 'shut' });
  assert.deepEqual(letterStamp({ ...base, seal: 'on_open', state: 'openable' }, true, now), { lines: ['YOURS', 'TO OPEN'], tone: 'go' });
  assert.deepEqual(letterStamp({ ...base, seal: 'on_open', state: 'openable' }, false, now), { lines: ['SEALED'], tone: 'shut' });
  assert.deepEqual(letterStamp({ ...base, state: 'opened', opened_at: new Date(2026, 11, 4).toISOString() }, true, now), { lines: ['OPENED', 'DEC 4'], tone: 'plain' });
  assert.equal(stampDay('nonsense', now), '');
});

test('letters are named like files and filtered by who and whether', () => {
  assert.equal(letterFileName({ title: "Three Ways I'm Stealing You Back", kind: 'keepsake' }, 'Ivy'), 'three_ways_i_m_stealin.ltr');
  assert.equal(letterFileName({ title: null, kind: 'confession' }, 'Rook'), 'rook_confession.ltr');
  assert.equal(keepLetter('to', base, 'owner'), true);
  assert.equal(keepLetter('from', base, 'owner'), false);
  assert.equal(keepLetter('sealed', base, 'owner'), false);
  assert.equal(keepLetter('sealed', { ...base, state: 'openable' }, 'owner'), true);
  assert.equal(keepLetter('all', base, ''), true);
  assert.equal(keepLetter('to', base, ''), false);
});
