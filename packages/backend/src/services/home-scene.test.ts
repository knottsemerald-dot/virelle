import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { laMonth, readScene, refreshScene, sceneState } from './home-scene.js';

function db() {
  const d = new Database(':memory:');
  d.exec(`CREATE TABLE threads (id TEXT, name TEXT, type TEXT, archived_at TEXT, last_activity_at TEXT, created_at TEXT);
    CREATE TABLE messages (thread_id TEXT, role TEXT, created_at TEXT, content TEXT, deleted_at TEXT);`);
  return d;
}
function mem() { const m = new Map<string, string>(); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); } }; }
const named = JSON.stringify({ world: 'The Winter Court', line: 'Snow falls upward past the windows.', scene: 'a frozen palace' });

describe('home scene', () => {
  it('months are counted in Los Angeles', () => {
    assert.equal(laMonth(new Date('2026-12-01T05:00:00Z')), '2026-11');
    assert.equal(laMonth(new Date('2026-12-01T09:00:00Z')), '2026-12');
  });
  it('paints once a month and keeps the painting until the next month', async () => {
    const store = mem(); let paints = 0;
    const dec = new Date('2026-12-06T20:00:00Z');
    assert.equal(sceneState(store, dec).due, true);
    const s = await refreshScene(db(), store, async () => named, async () => { paints++; return '/a.png'; }, false, dec);
    assert.equal(s?.world, 'The Winter Court'); assert.equal(s?.url, '/a.png'); assert.equal(s?.state, 'ready');
    assert.equal(sceneState(store, dec).due, false);
    await refreshScene(db(), store, async () => named, async () => { paints++; return '/b.png'; }, false, dec);
    assert.equal(paints, 1);
    assert.equal(sceneState(store, new Date('2027-01-02T20:00:00Z')).due, true);
  });
  it('a failed painting keeps last month\'s picture up', async () => {
    const store = mem();
    await refreshScene(db(), store, async () => named, async () => '/old.png', false, new Date('2026-11-10T20:00:00Z'));
    await refreshScene(db(), store, async () => named, async () => { throw new Error('no ink'); }, false, new Date('2026-12-06T20:00:00Z'));
    const s = readScene(store);
    assert.equal(s?.url, '/old.png'); assert.equal(s?.state, 'failed');
  });
});
