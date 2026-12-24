import { apiFetch } from './api';

// The Workboard: the plans side of the Workbench. Ideas pinned in three strips
// plus a shelf of what got built. No due dates, no counters, no streaks (her
// rule): nothing in here ever says an idea is late.

export type WorkboardWhere = 'someday' | 'next' | 'bench' | 'built';
export interface WorkboardNote {
  id: string; text: string; detail: string; where: WorkboardWhere;
  /** 'owner', or the slug of the companion who pinned it. */
  by: string; createdAt: string; builtAt?: string;
  scribble?: { by: string; text: string; at: string };
}
export interface WorkboardLimits { textMax: number; detailMax: number; maxAtOnce: number }
export const WORKBOARD_DEFAULT_LIMITS: WorkboardLimits = { textMax: 140, detailMax: 280, maxAtOnce: 20 };

/** The route only exists once the house has restarted with the board in it. */
export class WorkboardNotInstalled extends Error {}

async function readJson(response: Response): Promise<any> {
  const body = await response.json().catch(() => null);
  if (response.status === 404 && typeof body?.error !== 'string') throw new WorkboardNotInstalled('not installed');
  if (!response.ok) throw new Error(typeof body?.error === 'string' && body.error !== 'owner_session_required' ? body.error : 'The board is not answering. Try again in a moment.');
  return body;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export async function listWorkboard(): Promise<{ notes: WorkboardNote[]; limits: WorkboardLimits }> {
  const body = await readJson(await apiFetch('/api/workboard'));
  if (!Array.isArray(body?.notes)) throw new WorkboardNotInstalled('not installed');
  return { notes: body.notes, limits: { ...WORKBOARD_DEFAULT_LIMITS, ...(body.limits ?? {}) } };
}
export async function pinIdeas(text: string): Promise<WorkboardNote[]> {
  const body = await readJson(await apiFetch('/api/workboard', json('POST', { text })));
  if (!Array.isArray(body?.notes)) throw new Error('The pin would not hold. Your idea was not saved.');
  return body.notes;
}
export async function changeNote(id: string, patch: { text?: string; detail?: string; where?: WorkboardWhere }): Promise<WorkboardNote> {
  const body = await readJson(await apiFetch(`/api/workboard/${encodeURIComponent(id)}`, json('PATCH', patch)));
  if (!body?.note?.id) throw new Error('The board would not take that. Nothing was changed.');
  return body.note;
}
export async function unpinNote(id: string): Promise<void> {
  await readJson(await apiFetch(`/api/workboard/${encodeURIComponent(id)}`, { method: 'DELETE' }));
}

// --- words and sorting ------------------------------------------------------

export const BOARD_STRIPS: { where: Exclude<WorkboardWhere, 'built'>; title: string; aside: string }[] = [
  { where: 'bench', title: 'on the bench now', aside: 'being built' },
  { where: 'next', title: 'next up', aside: 'soon, in no order' },
  { where: 'someday', title: 'someday pile', aside: 'no rush, no guilt' },
];
export const stripTitle = (where: WorkboardWhere): string => where === 'built' ? 'the trophy shelf' : BOARD_STRIPS.find((s) => s.where === where)!.title;

/** Ideas still on the cork. The shelf does not count: nothing here is a tally of work owed. */
export function boardCount(notes: WorkboardNote[]): string {
  const n = notes.filter((note) => note.where !== 'built').length;
  return `${n} ${n === 1 ? 'idea' : 'ideas'}`;
}
/** A strip's notes, oldest first, so a note stays where she last saw it. */
export function stripNotes(notes: WorkboardNote[], where: WorkboardWhere): WorkboardNote[] {
  const mine = notes.filter((note) => note.where === where);
  if (where === 'built') return mine.sort((a, b) => String(b.builtAt ?? b.createdAt).localeCompare(String(a.builtAt ?? a.createdAt)));
  return mine.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
/** The little circle in a note's corner: who pinned it. */
export function pinnedBy(by: string, names: Record<string, string>, ownerName: string): { initial: string; name: string } {
  const name = by === 'owner' ? (ownerName.trim() || 'You') : (names[by] || by.replace(/^companion-/, ''));
  return { initial: (name.trim()[0] || '?').toUpperCase(), name };
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function boardDay(iso: string | undefined, now = new Date()): string {
  const when = new Date(iso ?? '');
  if (Number.isNaN(when.getTime())) return '';
  if (when.toDateString() === now.toDateString()) return 'today';
  return `${MONTHS[when.getMonth()]} ${when.getDate()}`;
}
/** How many notes a draft will become, so the button can say so. */
export function draftIdeas(draft: string): number {
  return draft.split(/\r?\n/).filter((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).length;
}
