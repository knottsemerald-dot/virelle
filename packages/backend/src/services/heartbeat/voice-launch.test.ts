// The voice file rides the launch as part of the system prompt, and the owner's
// thinking dial reaches the CLI as --effort.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLaunchArgs } from './supervisor.js';

const base = {
  model: 'claude-opus-5-5', effort: 'adaptive', sessionId: '11111111-2222-4333-8444-555555555555',
  resuming: false, freshPrompt: 'FRESH', resumePrompt: 'RESUMED',
  trailingArgs: ['--mcp-config', 'a.json', 'b.json'],
};

test('the voice file is appended to the system prompt, before the prompt and the variadic mcp configs', () => {
  const a = buildLaunchArgs({ ...base, systemPromptFile: '/lane/voice.md' });
  const i = a.indexOf('--append-system-prompt-file');
  assert.ok(i > -1);
  assert.equal(a[i + 1], '/lane/voice.md');
  assert.ok(i < a.indexOf('FRESH'));
  assert.ok(i < a.indexOf('--mcp-config'));
  assert.ok(!a.includes('--system-prompt'), 'never replaces the default prompt');
  assert.ok(!a.includes('-p') && !a.includes('--print'), 'stays interactive');
});

test('no voice file, no flag', () => {
  assert.ok(!buildLaunchArgs({ ...base }).includes('--append-system-prompt-file'));
  assert.ok(!buildLaunchArgs({ ...base, systemPromptFile: null }).includes('--append-system-prompt-file'));
});

test('a set effort reaches the CLI, adaptive leaves it off', () => {
  const a = buildLaunchArgs({ ...base, effort: 'high' });
  assert.equal(a[a.indexOf('--effort') + 1], 'high');
  assert.ok(!buildLaunchArgs({ ...base }).includes('--effort'));
});
