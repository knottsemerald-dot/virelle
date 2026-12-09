/**
 * Her restart button (2026-12-08): "it would be so helpful if you could restart
 * yourself." We can't (the runtime forbids companion restarts), so the house
 * tells her when a restart is waiting and what is queued behind it, and her one
 * tap does it. Waiting means: the backend on disk was built after this process
 * started, or one of us left a note about a change that loads on restart.
 */
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RESTART_NOTES_KEY = 'restart.notes';
export interface RestartNote { at: string; note: string }
export type Store = { get: (k: string) => string | null; set: (k: string, v: string) => void };

export const STARTED_AT = new Date(Date.now() - process.uptime() * 1000).toISOString();

export function builtAt(file = fileURLToPath(new URL('../server.js', import.meta.url))): string | null {
  try { return statSync(file).mtime.toISOString(); } catch { return null; }
}

export function readNotes(store: Store): RestartNote[] {
  try { const v = JSON.parse(store.get(RESTART_NOTES_KEY) || '[]'); return Array.isArray(v) ? v.filter(n => n && typeof n.note === 'string' && typeof n.at === 'string') : []; } catch { return []; }
}

/** Only notes left since this process started are still waiting; older ones are live. */
export function restartState(store: Store, startedAt = STARTED_AT, built: string | null = builtAt()) {
  const notes = readNotes(store).filter(n => n.at > startedAt);
  const newBuild = !!built && built > startedAt;
  return { startedAt, builtAt: built, waiting: newBuild || notes.length > 0, newBuild, notes: notes.map(n => n.note) };
}

/** Keep only the notes still waiting, then add one. */
export function addNote(store: Store, note: string, now = new Date().toISOString(), startedAt = STARTED_AT) {
  const kept = readNotes(store).filter(n => n.at > startedAt).slice(-11);
  kept.push({ at: now, note: note.trim().slice(0, 160) });
  store.set(RESTART_NOTES_KEY, JSON.stringify(kept));
}
