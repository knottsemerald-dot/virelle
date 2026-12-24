import { apiFetch } from './api';
import type { Postcard } from '../lib/postcards';

/** The route only exists once the house has restarted with the rack in it. */
export class PostcardsNotInstalled extends Error {}

async function readJson(response: Response): Promise<any> {
  const body = await response.json().catch(() => null);
  if (response.status === 404 && typeof body?.error !== 'string') throw new PostcardsNotInstalled('not installed');
  if (!response.ok) throw new Error(typeof body?.error === 'string' && body.error !== 'owner_session_required' ? body.error : 'The rack is not answering. Try again in a moment.');
  return body;
}
export async function listPostcards(): Promise<Postcard[]> {
  const body = await readJson(await apiFetch('/api/postcards'));
  if (!Array.isArray(body?.cards)) throw new PostcardsNotInstalled('not installed');
  return body.cards;
}
/** The rack was opened: nothing is waiting in the slot any more. */
export async function markPostcardsSeen(): Promise<void> {
  await readJson(await apiFetch('/api/postcards/seen', { method: 'POST' }));
}
