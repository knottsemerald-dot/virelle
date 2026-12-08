import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalFileName, journalFolds, vividBlocks } from './journal-desk';

test('journal entries are named like files', () => {
  assert.equal(journalFileName('Ivy', new Date(2026, 11, 6, 21, 40).toISOString(), false), 'ivy_dec_06.txt');
  assert.equal(journalFileName('Rook Bramble', '2026-12-06T12:00:00Z', true), 'rook_bramble_dream.zzz');
  assert.equal(journalFileName('', 'nonsense', false), 'someone.txt');
});

test('vividness lights blocks out of five', () => {
  assert.equal(vividBlocks(0), 0);
  assert.equal(vividBlocks(null), 0);
  assert.equal(vividBlocks(4), 1);
  assert.equal(vividBlocks(58), 3);
  assert.equal(vividBlocks(100), 5);
  assert.equal(vividBlocks(250), 5);
});

test('only long entries start folded', () => {
  assert.equal(journalFolds('short one'), false);
  assert.equal(journalFolds('x'.repeat(281)), true);
  assert.equal(journalFolds('a\nb\nc\nd\ne\nf\ng'), true);
  assert.equal(journalFolds(null), false);
});
