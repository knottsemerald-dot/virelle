// People appear on the Users list on their own, without
// changing who is answered: a person lands at Limited, a bot at Blocked.
import assert from 'node:assert/strict';
import test from 'node:test';
import { autoRuleFor, effectiveTrustLevel, isStandardRoom, ruleBlocks } from './rules.js';

const now = '2026-11-27T22:00:00.000Z';

test('a new person lands at Limited, which is what no rule already meant', () => {
  const rule = autoRuleFor({ id: '1', name: 'Mira', bot: false }, { ownerUserId: '9', existing: undefined, now });
  assert.ok(rule);
  assert.equal(rule.trustLevel, 'limited');
  assert.equal(effectiveTrustLevel(rule), effectiveTrustLevel(undefined));
  assert.equal(rule.auto, true);
  assert.equal(rule.seenAt, now);
  assert.equal(rule.name, 'Mira');
});

test('a new bot lands at Blocked, so it is still turned away', () => {
  const rule = autoRuleFor({ id: '2', name: 'Ren', bot: true }, { ownerUserId: '9', existing: undefined, now });
  assert.ok(rule);
  assert.equal(rule.trustLevel, 'blocked');
  assert.equal(ruleBlocks(rule), true);
});

test("someone the owner already set is never touched, and the owner is never listed", () => {
  const existing = { id: '3', name: 'Wren', trustLevel: 'full' as const };
  assert.equal(autoRuleFor({ id: '3', name: 'Wren', bot: false }, { ownerUserId: '9', existing, now }), null);
  assert.equal(autoRuleFor({ id: '9', name: 'Owner', bot: false }, { ownerUserId: '9', existing: undefined, now }), null);
});

test('a missing display name falls back to the id', () => {
  const rule = autoRuleFor({ id: '4', name: '', bot: false }, { ownerUserId: '9', existing: undefined, now });
  assert.equal(rule?.name, '4');
});

test('in a Standard room a new person starts at Standard, and a new bot is still Blocked', () => {
  const opts = { ownerUserId: '9', existing: undefined, now, standardRoom: true };
  assert.equal(autoRuleFor({ id: '5', name: 'Bea', bot: false }, opts)?.trustLevel, 'standard');
  assert.equal(autoRuleFor({ id: '6', name: 'Botto', bot: true }, opts)?.trustLevel, 'blocked');
});

test('a Standard room raises only people the house listed at Limited itself', () => {
  const auto = { id: '5', name: 'Bea', trustLevel: 'limited' as const, auto: true, seenAt: now };
  const speak = (existing: Parameters<typeof autoRuleFor>[1]['existing'], standardRoom: boolean) =>
    autoRuleFor({ id: '5', name: 'Bea', bot: false }, { ownerUserId: '9', existing, now, standardRoom });
  assert.equal(speak(auto, true)?.trustLevel, 'standard');
  assert.equal(speak(auto, false), null);
  assert.equal(speak({ ...auto, auto: undefined }, true), null, 'the owner chose Limited');
  assert.equal(speak({ ...auto, trustLevel: 'blocked' }, true), null);
  assert.equal(speak({ ...auto, trustLevel: 'full' }, true), null);
});

test('the Standard room list matches the room or its parent, and bad config means none', () => {
  assert.equal(isStandardRoom(['1', null], '["1"]'), true);
  assert.equal(isStandardRoom(['7', '1'], '["1"]'), true);
  assert.equal(isStandardRoom(['7', null], '["1"]'), false);
  assert.equal(isStandardRoom(['1'], null), false);
  assert.equal(isStandardRoom(['1'], 'nope'), false);
});
