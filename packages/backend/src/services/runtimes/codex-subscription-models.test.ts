// The Adventure narrator runs on GPT-6.3 Astra, which
// pi-ai's static catalog doesn't know. The runtime borrows a known descriptor.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { subscriptionCodexModel, _resetForTests } from './codex.js';
import { NARRATOR_ENGINE } from '../adventure.js';

afterEach(() => _resetForTests());

test('GPT-6.3 Astra resolves to a ChatGPT-OAuth Responses descriptor', () => {
  const m = subscriptionCodexModel('gpt-6.3-astra');
  assert.ok(m, 'gpt-6.3-astra should resolve');
  assert.equal(m.id, 'gpt-6.3-astra');
  assert.equal(m.provider, 'openai-codex');
  assert.equal(m.api, 'openai-codex-responses');
  assert.equal(m.baseUrl, 'https://chatgpt.com/backend-api');
});

test('unknown ids still refuse instead of borrowing a descriptor', () => {
  assert.equal(subscriptionCodexModel('gpt-9-imaginary'), undefined);
});

test('the narrator runs on the newest Astra', () => {
  assert.deepEqual(NARRATOR_ENGINE, { provider: 'codex', model: 'gpt-6.3-astra' });
});
