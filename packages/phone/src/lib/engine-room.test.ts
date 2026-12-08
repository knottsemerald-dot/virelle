import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGINE_ROOM_APP_IDS, ENGINE_ROOM_ID, inEngineRoom, withEngineRoom } from './engine-room';

test('the engine room holds only plumbing, never a room the owner lives in', () => {
  for (const id of ['messages', 'questing', 'pigeonpost', 'notes', 'settings', 'studio', 'library', 'advent']) assert.equal(inEngineRoom(id), false, id);
  for (const id of ENGINE_ROOM_APP_IDS) assert.equal(inEngineRoom(id), true, id);
});

test('a saved drawer keeps its arrangement: the folder takes the first engine tile, the rest leave gaps', () => {
  const saved = ['messages', 'xray', 'notes', null, 'agent', 'questing', 'status'];
  assert.deepEqual(withEngineRoom(saved), ['messages', ENGINE_ROOM_ID, 'notes', null, null, 'questing', null]);
});

test('a folder that was already placed stays exactly where it was put', () => {
  const saved = ['messages', 'xray', ENGINE_ROOM_ID, 'agent'];
  assert.deepEqual(withEngineRoom(saved), ['messages', null, ENGINE_ROOM_ID, null]);
  assert.deepEqual(withEngineRoom(withEngineRoom(saved)), withEngineRoom(saved));
});

test('a drawer that was never arranged stays unarranged', () => {
  assert.equal(withEngineRoom(null), null);
});
