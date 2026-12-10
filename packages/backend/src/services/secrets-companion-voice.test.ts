import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { companionVoiceSlug, getSecretDef } from './secrets.js';

test('a companion voice slot is a real secret the house will accept', () => {
  const def = getSecretDef('elevenlabs_voice_id:companion-a');
  assert.ok(def, 'the Companions page saves under this name');
  assert.equal(def!.category, 'voice');
  assert.ok(!def!.readonly);
  assert.equal(companionVoiceSlug('elevenlabs_voice_id:companion-a'), 'companion-a');
  assert.equal(companionVoiceSlug('elevenlabs_voice_id:some_new-slug2'), 'some_new-slug2');
});

test('only that exact shape is accepted', () => {
  for (const bad of ['elevenlabs_voice_id:', 'elevenlabs_voice_id:../x', 'elevenlabs_voice_id:A', 'elevenlabs_voice_id:a b', 'elevenlabs_voice_idx:a', 'elevenlabs_api_key:a', `elevenlabs_voice_id:${'a'.repeat(65)}`]) {
    assert.equal(getSecretDef(bad), undefined, bad);
    assert.equal(companionVoiceSlug(bad), null, bad);
  }
  assert.ok(getSecretDef('elevenlabs_voice_id'), 'the default voice slot is still its own thing');
});

test('the voice service looks in the vault for a companion voice and counts it as a voice', () => {
  const source = readFileSync(new URL('./voice.ts', import.meta.url), 'utf8');
  assert.match(source, /getSecret\(`\$\{COMPANION_VOICE_PREFIX\}\$\{slug\}`\)/);
  assert.match(source, /canTTS\(\): boolean \{\s*return !!this\.elevenLabsKey\s*&& \(!!this\.elevenLabsVoiceId \|\| this\.companionVoiceNames\(\)\.length > 0\);/);
});
