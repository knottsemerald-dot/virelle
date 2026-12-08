import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installLogTimestamps, logStamp } from './log-timestamps.js';

function fakeConsole() {
  const lines: unknown[][] = [];
  const push = (...a: unknown[]) => { lines.push(a); };
  return { lines, target: { log: push, info: push, warn: push, error: push, debug: push } };
}

test('logStamp is ISO to the second in UTC', () => {
  assert.equal(logStamp(new Date('2026-12-04T20:15:09.123Z')), '[2026-12-04T20:15:09Z]');
});

test('every line gets a stamp and keeps its format arguments', () => {
  const { lines, target } = fakeConsole();
  installLogTimestamps(target, () => new Date('2026-12-04T20:15:09Z'));
  target.log('[Agent] turn %s done', 'abc');
  target.error(new Error('boom'));
  assert.deepEqual(lines[0], ['[2026-12-04T20:15:09Z] [Agent] turn %s done', 'abc']);
  assert.equal(lines[1][0], '[2026-12-04T20:15:09Z]');
  assert.ok(lines[1][1] instanceof Error);
});

test('installing twice does not double-stamp', () => {
  const { lines, target } = fakeConsole();
  const clock = () => new Date('2026-12-04T20:15:09Z');
  installLogTimestamps(target, clock);
  installLogTimestamps(target, clock);
  target.warn('once');
  assert.deepEqual(lines[0], ['[2026-12-04T20:15:09Z] once']);
});
