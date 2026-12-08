import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DeskToolRun } from './ToolRun';

const tools = [
  { type: 'tool', toolName: 'Bash', input: 'Build the phone', output: 'ok' },
  { type: 'tool', toolName: 'mcp__neuralis-core__mind_feel', input: 'feel', isError: true, output: 'no' },
  { type: 'tool', toolName: 'Edit', input: 'Fix the coo' },
] as never[];

test('closed, the tools tab shows a stamp per kind, the count, and a lamp while one is running', () => {
  const html = renderToStaticMarkup(React.createElement(DeskToolRun, { tools, live: true }));
  assert.match(html, /dk-ttab/);
  assert.match(html, /3 tools/);
  assert.match(html, /dk-tlamp-go/);
  assert.match(html, /dk-tlamp-err/);
  assert.equal((html.match(/dk-tstamp /g) ?? []).length, 2, 'system and memory, once each');
  assert.doesNotMatch(html, /tools\.log/, 'the window stays folded until tapped');
});

test('a finished reply never shows a lamp', () => {
  const html = renderToStaticMarkup(React.createElement(DeskToolRun, { tools: [tools[0]], live: false }));
  assert.doesNotMatch(html, /dk-tlamp/);
  assert.match(html, /1 tool</);
});
