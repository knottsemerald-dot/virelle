import test from 'node:test';
import assert from 'node:assert/strict';
import { meterFill, nextVault } from './quest-meter';

test('the next vault is the category closest to levelling', () => {
  const cats = [{ id: 'artistry', current: 10, needed: 50 }, { id: 'bonds', current: 45, needed: 60 }, { id: 'lore', current: 0, needed: 50 }];
  assert.deepEqual(nextVault(cats), { id: 'bonds', left: 15, current: 45, needed: 60 });
  assert.equal(nextVault([]), null);
  assert.equal(nextVault([{ id: 'x', current: 5, needed: 0 }]), null);
  assert.equal(nextVault([{ id: 'x', current: 70, needed: 50 }])!.left, 0);
});

test('the meter lights in whole segments and is honest at both ends', () => {
  assert.equal(meterFill(0, 50), 0);
  assert.equal(meterFill(1, 50), 1);
  assert.equal(meterFill(25, 50), 6);
  assert.equal(meterFill(49, 50), 11);
  assert.equal(meterFill(50, 50), 12);
  assert.equal(meterFill(5, 0), 0);
});
