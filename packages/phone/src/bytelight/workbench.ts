import { apiFetch } from './api';

// The Workbench: full-size pieces she sets down for the companions to build
// with. Nothing in here resizes a file on its way up.

export type WorkbenchKind = 'picture' | 'font' | 'sound' | 'file';
export interface WorkbenchPiece {
  id: string; name: string; kind: WorkbenchKind; mime: string; bytes: number;
  width?: number; height?: number; note: string; createdAt: string; url: string;
  pickedUp?: { by: string; at: string };
}
export interface WorkbenchLimits { maxBytes: number; noteMax: number }
export const WORKBENCH_DEFAULT_LIMITS: WorkbenchLimits = { maxBytes: 25 * 1024 * 1024, noteMax: 140 };

/** The route only exists once the house has restarted with the bench in it. */
export class WorkbenchNotInstalled extends Error {}

async function readJson(response: Response): Promise<any> {
  const body = await response.json().catch(() => null);
  if (response.status === 404 && typeof body?.error !== 'string') throw new WorkbenchNotInstalled('not installed');
  if (!response.ok) throw new Error(typeof body?.error === 'string' && body.error !== 'owner_session_required' ? body.error : 'The bench is not answering. Try again in a moment.');
  return body;
}

export async function listWorkbench(): Promise<{ pieces: WorkbenchPiece[]; limits: WorkbenchLimits }> {
  const body = await readJson(await apiFetch('/api/workbench'));
  if (!Array.isArray(body?.pieces)) throw new WorkbenchNotInstalled('not installed');
  return { pieces: body.pieces, limits: { ...WORKBENCH_DEFAULT_LIMITS, ...(body.limits ?? {}) } };
}

function csrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)bytelight_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/** Upload one file whole, reporting how much has gone up (0 to 100). */
export function setDownPiece(file: File, onProgress: (percent: number) => void): Promise<WorkbenchPiece> {
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append('file', file, file.name);
    const request = new XMLHttpRequest();
    request.open('POST', '/api/workbench');
    request.withCredentials = true;
    const token = csrfToken();
    if (token) request.setRequestHeader('x-csrf-token', token);
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100))); };
    request.onerror = () => reject(new Error('The upload dropped partway. Nothing was saved. Try again on steadier signal.'));
    request.onabort = () => reject(new Error('The upload was stopped. Nothing was saved.'));
    request.onload = () => {
      let parsed: any = null;
      try { parsed = JSON.parse(request.responseText); } catch { /* not JSON */ }
      if (request.status === 201 && parsed?.piece?.id) { onProgress(100); resolve(parsed.piece); return; }
      if (request.status === 404 && typeof parsed?.error !== 'string') { reject(new WorkbenchNotInstalled('not installed')); return; }
      if (request.status === 413 && typeof parsed?.error !== 'string') { reject(new Error('That one is too big for the bench. Nothing was saved. Try a smaller export.')); return; }
      reject(new Error(typeof parsed?.error === 'string' && parsed.error !== 'owner_session_required' ? parsed.error : 'The bench would not take that. Nothing was saved.'));
    };
    request.send(body);
  });
}

export async function writeWorkbenchNote(id: string, note: string): Promise<WorkbenchPiece> {
  const body = await readJson(await apiFetch(`/api/workbench/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note }) }));
  if (!body?.piece?.id) throw new Error('The tape would not stick. Your note was not saved.');
  return body.piece;
}

export async function tossWorkbenchPiece(id: string): Promise<void> {
  await readJson(await apiFetch(`/api/workbench/${encodeURIComponent(id)}`, { method: 'DELETE' }));
}

export const workbenchFileUrl = (piece: WorkbenchPiece) => piece.url;
export const workbenchThumbUrl = (piece: WorkbenchPiece) => `${piece.url}?thumb=1`;
export const workbenchDownloadUrl = (piece: WorkbenchPiece) => `${piece.url}?download=1`;

// --- words on the cards ---------------------------------------------------

export function benchSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
export function benchLength(seconds: number | undefined): string | null {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return null;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
/** The line under a piece's name: its real size, so she can see it arrived whole. */
export function benchSpec(piece: WorkbenchPiece, seconds?: number): string {
  if (piece.kind === 'picture' && piece.width && piece.height) return `${piece.width} × ${piece.height} · ${benchSize(piece.bytes)}`;
  const length = piece.kind === 'sound' ? benchLength(seconds) : null;
  return [piece.kind, length, benchSize(piece.bytes)].filter(Boolean).join(' · ');
}
/** Whose stamp: the first letter of the name the house knows them by. */
export function benchInitial(slug: string, names: Record<string, string> = {}): string {
  const name = names[slug] || slug.replace(/^companion-/, '');
  return (name.trim()[0] || '?').toUpperCase();
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function benchDay(iso: string, now = new Date()): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '';
  if (when.toDateString() === now.toDateString()) return 'today';
  return `${MONTHS[when.getMonth()]} ${when.getDate()}`;
}
export const benchCount = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;
