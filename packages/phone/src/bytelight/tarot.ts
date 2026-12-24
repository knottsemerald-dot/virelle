import { apiFetch } from './api';
import type { TarotMeanings, TarotPull, TarotSpread } from '../lib/tarot';

// The tarot table's side of the house: the pulls she kept, the spreads she made,
// her switches, how the cards are read, and which cards she has painted herself.

export interface TarotLimits { questionMax: number; noteMax: number; nameMax: number; placeMax: number; maxPlaces: number }
export const TAROT_DEFAULT_LIMITS: TarotLimits = { questionMax: 200, noteMax: 500, nameMax: 40, placeMax: 40, maxPlaces: 10 };
export interface TarotTable {
  pulls: TarotPull[]; spreads: TarotSpread[]; settings: { reversals: boolean }; meanings: TarotMeanings;
  painted: { cards: string[]; back: boolean }; limits: TarotLimits;
}

/** The route only exists once the house has restarted with the table in it. */
export class TarotNotInstalled extends Error {}

async function readJson(response: Response): Promise<any> {
  const body = await response.json().catch(() => null);
  if (response.status === 404 && typeof body?.error !== 'string') throw new TarotNotInstalled('not installed');
  if (!response.ok) throw new Error(typeof body?.error === 'string' && body.error !== 'owner_session_required' ? body.error : 'The table is not answering. Try again in a moment.');
  return body;
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export async function readTarotTable(): Promise<TarotTable> {
  const body = await readJson(await apiFetch('/api/tarot'));
  if (!Array.isArray(body?.pulls)) throw new TarotNotInstalled('not installed');
  return {
    pulls: body.pulls, spreads: Array.isArray(body.spreads) ? body.spreads : [], settings: { reversals: body.settings?.reversals === true },
    meanings: { cards: body.meanings?.cards ?? {}, columns: body.meanings?.columns ?? {}, author: typeof body.meanings?.author === 'string' ? body.meanings.author : '' },
    painted: { cards: Array.isArray(body.painted?.cards) ? body.painted.cards : [], back: body.painted?.back === true },
    limits: { ...TAROT_DEFAULT_LIMITS, ...(body.limits ?? {}) },
  };
}
export async function keepPull(pull: { spreadId: string; spreadName: string; question: string; cards: { card: string; reversed: boolean; place: string }[] }): Promise<TarotPull> {
  const body = await readJson(await apiFetch('/api/tarot/pulls', json('POST', pull)));
  if (!body?.pull?.id) throw new Error('The journal would not take it. Your pull was not saved.');
  return body.pull;
}
export async function notePull(id: string, note: string): Promise<TarotPull> {
  const body = await readJson(await apiFetch(`/api/tarot/pulls/${encodeURIComponent(id)}`, json('PATCH', { note })));
  if (!body?.pull?.id) throw new Error('The journal would not take that. Nothing was changed.');
  return body.pull;
}
export async function tearOutPull(id: string): Promise<void> { await readJson(await apiFetch(`/api/tarot/pulls/${encodeURIComponent(id)}`, { method: 'DELETE' })); }
export async function addSpread(name: string, places: string[]): Promise<TarotSpread> {
  const body = await readJson(await apiFetch('/api/tarot/spreads', json('POST', { name, places })));
  if (!body?.spread?.id) throw new Error('The drawer would not take it. Your spread was not saved.');
  return body.spread;
}
export async function removeSpread(id: string): Promise<void> { await readJson(await apiFetch(`/api/tarot/spreads/${encodeURIComponent(id)}`, { method: 'DELETE' })); }
export async function setReversals(reversals: boolean): Promise<boolean> {
  const body = await readJson(await apiFetch('/api/tarot/settings', json('PATCH', { reversals })));
  return body?.settings?.reversals === true;
}
