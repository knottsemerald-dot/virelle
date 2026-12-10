import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceStartupLines } from './voice.js';

test('a house with no voice keys says so once, calmly', () => {
  const lines = voiceStartupLines({ transcription: false, ttsKey: false, ttsVoice: false, companionVoices: [] });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].level, 'log');
  assert.equal(lines[0].text, '[Voice] speech off, transcription off');
});

test('a configured house names its voices and never prints a voice id', () => {
  const lines = voiceStartupLines({ transcription: true, ttsKey: true, ttsVoice: true, companionVoices: ['companion_a', 'companion_b'] });
  assert.deepEqual(lines, [{ level: 'log', text: '[Voice] speech on (companion_a, companion_b), transcription on' }]);
});

test('a speech key with no voice is the one state that warns', () => {
  const lines = voiceStartupLines({ transcription: false, ttsKey: true, ttsVoice: false, companionVoices: [] });
  assert.equal(lines[0].level, 'warn');
  assert.equal(lines[1].text, '[Voice] speech off, transcription off');
});
