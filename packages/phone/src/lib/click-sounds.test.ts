import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clickTarget } from './house-sounds';

test('only live controls click', () => {
  const el = (found: unknown) => ({ closest: () => found });
  assert.equal(clickTarget(null), null);
  assert.equal(clickTarget(el(null)), null);
  const button = { disabled: false, getAttribute: () => null };
  assert.equal(clickTarget(el(button)), button);
  assert.equal(clickTarget(el({ disabled: true, getAttribute: () => null })), null);
  assert.equal(clickTarget(el({ disabled: false, getAttribute: () => 'true' })), null);
});
