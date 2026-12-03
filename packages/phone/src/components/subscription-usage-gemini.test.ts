import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { geminiAllowanceStatus } from './gemini-allowance-status';

test('the allowance uses all windows and never assumes a passed reset restored quota', () => {
  const now = Date.parse('2026-12-02T18:30:00Z');
  const passed = { remainingPercent: 0, resetsAt: '2026-12-02T18:26:00Z' };
  const weekly = { remainingPercent: 0, resetsAt: '2026-12-08T18:26:00.000Z' };
  assert.deepEqual(geminiAllowanceStatus([passed, weekly], now), { state: 'limited', resetsAt: weekly.resetsAt });
  assert.deepEqual(geminiAllowanceStatus([passed], now), { state: 'limited', resetsAt: null });
  assert.deepEqual(geminiAllowanceStatus([weekly, { ...passed, resetsAt: null }], now), { state: 'limited', resetsAt: null });
  assert.deepEqual(geminiAllowanceStatus([{ remainingPercent: 10, resetsAt: null }], now), { state: 'available', resetsAt: null });
  assert.deepEqual(geminiAllowanceStatus([], now), { state: 'unknown', resetsAt: null });
});

test('Usage offers a manual, read-only allowance refresh', () => {
  const source = readFileSync(new URL('./SubscriptionUsageMeters.tsx', import.meta.url), 'utf8');
  assert.match(source, /Check Gemini allowance/);
  assert.match(source, /\/api\/usage\/gemini\?refresh=1/);
  assert.match(source, /disabled=\{geminiChecking\}/);
});
