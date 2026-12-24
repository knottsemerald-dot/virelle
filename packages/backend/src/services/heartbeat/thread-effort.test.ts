// The owner's per-thread thinking dial reaches the heartbeat lane.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heartbeatEffortForTurn, normalizeHeartbeatEffort } from './runtime.js';

test('her thread dial wins on her own turns', () => {
  assert.equal(heartbeatEffortForTurn('lane-a', 'high', false), 'high');
  assert.equal(heartbeatEffortForTurn('lane-a', 'max', false), 'max');
});

test('an autonomous wake keeps the effort the lane is already running at', () => {
  heartbeatEffortForTurn('lane-b', 'high', false);
  assert.equal(heartbeatEffortForTurn('lane-b', 'low', true), 'high');
});

test('auto on the thread keeps the lane effort instead of dropping it', () => {
  heartbeatEffortForTurn('lane-c', 'xhigh', false);
  assert.equal(heartbeatEffortForTurn('lane-c', 'auto', false), 'xhigh');
});

test('values map onto real CLI efforts', () => {
  assert.equal(normalizeHeartbeatEffort('none'), 'low');
  assert.equal(normalizeHeartbeatEffort('auto'), null);
  assert.equal(normalizeHeartbeatEffort('bogus'), null);
});
