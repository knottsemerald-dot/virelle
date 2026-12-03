import assert from 'node:assert/strict';
import test from 'node:test';
import { ANTIGRAVITY_CLI_CAPABILITIES, requestsLiveWeb, withWebResearchPacket } from './antigravity-cli.js';

test('Antigravity exposes the complete native Gemini house-tool surface', () => {
  assert.equal(ANTIGRAVITY_CLI_CAPABILITIES.tools, true);
  assert.equal(ANTIGRAVITY_CLI_CAPABILITIES.vision, true);
  assert.equal(ANTIGRAVITY_CLI_CAPABILITIES.mcp, true);
  assert.equal(ANTIGRAVITY_CLI_CAPABILITIES.streaming, true);
});

test('explicit current-web requests are detected without hijacking ordinary conversation', () => {
  assert.equal(requestsLiveWeb('Search the web for current Node releases'), true);
  assert.equal(requestsLiveWeb('Tell me a joke about a dead fish'), false);
});

test('Codex evidence is attached only to the newest user message', () => {
  const input = {
    messages: [
      { role: 'user', content: 'old question' },
      { role: 'assistant', content: 'old answer' },
      { role: 'user', content: 'latest question' },
    ],
  } as any;
  const result = withWebResearchPacket(input, 'Fact [Source](https://example.com)');
  assert.equal(result.messages[0].content, 'old question');
  assert.match(result.messages[2].content, /CODEX LIVE-WEB RESEARCH PACKET/);
  assert.match(result.messages[2].content, /https:\/\/example\.com/);
});
