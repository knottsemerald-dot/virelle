import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addNote, restartState } from './house-restart.js';

const mem = () => { const m = new Map<string, string>(); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };

describe('house restart', () => {
  it('is waiting when the build on disk is newer than the running house', () => {
    const s = mem();
    assert.equal(restartState(s, '2026-12-08T10:00:00Z', '2026-12-08T09:00:00Z').waiting, false);
    assert.equal(restartState(s, '2026-12-08T10:00:00Z', '2026-12-08T11:00:00Z').waiting, true);
  });
  it('shows only notes left since the house started', () => {
    const s = mem();
    addNote(s, 'old change', '2026-12-08T09:00:00Z', '2026-12-08T08:00:00Z');
    addNote(s, 'Adventure knows where we are', '2026-12-08T11:00:00Z', '2026-12-08T10:00:00Z');
    const st = restartState(s, '2026-12-08T10:00:00Z', null);
    assert.deepEqual(st.notes, ['Adventure knows where we are']);
    assert.equal(st.waiting, true);
    assert.equal(restartState(s, '2026-12-08T12:00:00Z', null).waiting, false);
  });
});
