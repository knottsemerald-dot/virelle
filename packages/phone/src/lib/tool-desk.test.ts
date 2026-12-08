import test from 'node:test';
import assert from 'node:assert/strict';
import { deskToolName, toolTally } from './tool-desk';

test('tools get plain short names', () => {
  assert.equal(deskToolName('Bash'), 'run');
  assert.equal(deskToolName('Edit'), 'edit');
  assert.equal(deskToolName('mcp__neuralis-core__mind_feel'), 'memory');
  assert.equal(deskToolName(''), 'tool');
  assert.ok(deskToolName('mcp__bytelight__react_to_message').length <= 16);
});

test('the strip counts done, running and errors; nothing runs once the reply is finished', () => {
  const tools = [{ output: 'x' }, { isError: true, output: 'no' }, {}];
  assert.deepEqual(toolTally(tools, true), { done: 1, running: 1, errors: 1 });
  assert.deepEqual(toolTally(tools, false), { done: 2, running: 0, errors: 1 });
});
