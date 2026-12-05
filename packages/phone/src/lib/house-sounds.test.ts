import test from 'node:test';
import assert from 'node:assert/strict';
import { throughSilentSwitch } from './house-sounds';

test('house sounds ask the phone for playback, so the ringer switch does not mute them', () => {
  const nav = { audioSession: { type: 'auto' } };
  assert.equal(throughSilentSwitch(nav), true);
  assert.equal(nav.audioSession.type, 'playback');
});

test('a phone without that setting is left alone, and nothing throws', () => {
  assert.equal(throughSilentSwitch({}), false);
  assert.equal(throughSilentSwitch(undefined), false);
  const locked = { audioSession: Object.freeze({ type: 'auto' }) };
  assert.equal(throughSilentSwitch(locked), false);
});
