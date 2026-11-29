import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'gemini-completion-'));
process.env.GEMINI_CLI_HOME = join(root, 'home');
process.env.GEMINI_CLI_WORK = join(root, 'work');
process.env.BYTELIGHT_SOURCE_ROOT = root;
process.env.GEMINI_CLI_BIN = join(root, 'mock-agy');
const { GeminiCliRuntime } = await import('./gemini-cli.js');
test.after(() => rmSync(root, { recursive: true, force: true }));

async function run(rows: unknown[], exit = 0, stderr = '', aborted = false) {
  writeFileSync(process.env.GEMINI_CLI_BIN!, '#!/usr/bin/env node\n'
    + rows.map(row => 'console.log(' + JSON.stringify(JSON.stringify(row)) + ');').join('\n')
    + '\nprocess.stderr.write(' + JSON.stringify(stderr) + ');process.exitCode=' + exit + ';', { mode: 0o700 });
  const events = [];
  for await (const event of new GeminiCliRuntime().runTurn({
    abortSignal: aborted ? AbortSignal.abort() : undefined,
    isAutonomous: false, modelRef: { provider: 'gemini-cli', model: 'fixture' },
    systemPrompt: { kind: 'text', value: 'fixture' }, messages: [], audience: { kind: 'guest' },
  } as any)) events.push(event);
  return events;
}
const delta = (text: string) => ({ event: 'step_update', step_update: { step_type: 'agent_response', state: 'ACTIVE', text_delta: text } });
const text = (events: any[]) => events.filter(e => e.type === 'text_delta').map(e => e.text).join('');

test('tool-only print timeout visibly warns, never retries or reports clean success', async () => {
  const events = await run([{ event: 'step_update', step_update: { step_type: 'tool', state: 'DONE', tool_info: { output: 'fixture' } } }], 1, 'print timeout after 10m0s');
  assert.match(text(events), /time limit/i);
  assert.match(text(events), /receipts.*before.*retry/i);
  assert.ok(events.some(e => e.type === 'error' && !e.recoverable));
  assert.ok(!events.some(e => e.type === 'done' && e.finishReason === 'stop'));
});
test('final-result-only reply is delivered with thought routing intact', async () => {
  const events = await run([{ event: 'result', result: { response: '[BYTELIGHT_THOUGHT]\nA reflection.\n[BYTELIGHT_ANSWER]\nFinished.' } }]);
  assert.equal(text(events), 'Finished.');
  assert.ok(events.some(e => e.type === 'thinking_delta' && e.text === 'A reflection.'));
});
test('streamed answer is not duplicated by result snapshot', async () => {
  const events = await run([delta('[BYTELIGHT_ANSWER]\nFinished.'), { event: 'result', result: { response: 'Finished.' } }]);
  assert.equal(text(events), 'Finished.');
});
test('short pending reply survives unexpected EOF followed by visible failure', async () => {
  const events = await run([delta('Hi.')], 1);
  assert.match(text(events), /^Hi\./);
  assert.match(text(events), /interrupted/i);
});
test('unterminated thought is never turned into spoken answer', async () => {
  const events = await run([delta('[BYTELIGHT_THOUGHT]\nPrivate reflection')], 1);
  assert.doesNotMatch(text(events), /Private reflection|BYTELIGHT/);
  assert.match(text(events), /interrupted/i);
});
test('empty successful provider result is an explicit failure', async () => {
  const events = await run([{ event: 'result', result: { response: '' } }]);
  assert.match(text(events), /without a spoken reply/i);
  assert.ok(events.some(e => e.type === 'error' && !e.recoverable));
});
test('partial visible response still gets a timeout notice', async () => {
  const events = await run([delta('[BYTELIGHT_ANSWER]\nChecking.')], 1, 'print timeout');
  assert.match(text(events), /^Checking\./);
  assert.match(text(events), /time limit/i);
});

test('explicit stop remains an abort without a failure notice', async () => {
  const events = await run([], 1, '', true);
  assert.equal(text(events), '');
  assert.ok(events.some(e => e.type === 'done' && e.finishReason === 'aborted'));
  assert.ok(!events.some(e => e.type === 'error'));
});
test('successful but incomplete reflection does not leak into speech', async () => {
  const events = await run([{ event: 'result', result: { response: '[BYTELIGHT_THOUGHT]Reflection only' } }]);
  assert.doesNotMatch(text(events), /Reflection only/);
  assert.match(text(events), /without a spoken reply/);
});
test('raw provider errors are not copied into the conversation', async () => {
  const events = await run([], 1, 'private-provider-debug-fixture');
  assert.doesNotMatch(text(events), /private-provider-debug-fixture/);
  assert.match(text(events), /interrupted/);
});
