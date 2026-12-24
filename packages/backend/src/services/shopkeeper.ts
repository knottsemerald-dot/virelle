import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import type Database from 'better-sqlite3';
import { getBytelightConfig } from '../config.js';
import { getConfig, setConfig } from './db.js';

// The Shopkeeper: the back room for the owner's Etsy shop. This file is
// the Writer: set down a piece of art and a few words, and the companions
// write the listing. Nothing here talks to Etsy.
//
// Etsy's limits: a title is at most 140 characters, a
// listing takes 13 tags, and one tag is at most 20 characters.

export const LISTING_TITLE_MAX = 140, LISTING_TAGS = 13, LISTING_TAG_MAX = 20;
export const LISTING_WORDS_MAX = 600, LISTING_DESCRIPTION_MAX = 1500, LISTING_ART_MAX_BYTES = 25 * 1024 * 1024;
export type ListingStrength = 'strong' | 'fair' | 'weak';
export interface ListingDraft { title: string; tags: string[]; description: string; strength: ListingStrength; nudge: string }
export class ShopkeeperError extends Error { constructor(message: string, public status = 400) { super(message); } }

export function defaultShopkeeperDir(): string {
  return join(process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : dirname(getBytelightConfig().server.db_path), 'shopkeeper');
}

/** A copy of her art sized for looking at, never her original and never for sale.
 * Only the newest few are kept. Returns the path the writer may open. */
export async function keepArtForLooking(data: Buffer, directory = defaultShopkeeperDir()): Promise<string> {
  let small: Buffer;
  try { small = await sharp(data, { limitInputPixels: 60_000_000 }).rotate().resize(1400, 1400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer(); }
  catch { throw new ShopkeeperError('That file would not open as a picture. Try a PNG or a JPG.'); }
  mkdirSync(directory, { recursive: true });
  const path = join(directory, `art-${randomUUID()}.jpg`);
  writeFileSync(path, small);
  const old = readdirSync(directory).filter(name => /^art-[0-9a-f-]+\.jpg$/.test(name))
    .map(name => ({ name, at: statSync(join(directory, name)).mtimeMs })).sort((a, b) => b.at - a.at).slice(12);
  for (const { name } of old) rmSync(join(directory, name), { force: true });
  return path;
}

// Her tag notebook: numbers SHE looked up in Etsy's own Marketplace Insights
// (Shop Manager > Stats) and typed in. Etsy hands these to no app, so the
// house never fetches or guesses one. searches = times buyers searched the
// phrase on Etsy in 30 days; listings = how many listings match it.
export const TAG_NUMBERS_KEY = 'shopkeeper.tag_numbers', TAG_NUMBERS_KEPT = 400, TAG_NUMBER_MAX = 99_999_999;
export interface TagNumber { searches: number; listings: number | null; at: number }
export type TagNumbers = Record<string, TagNumber>;
export interface NumbersDeps { note: (key: string) => string | null | undefined; write: (key: string, value: string) => void; now: () => number }
const houseNumbers: NumbersDeps = { note: getConfig, write: setConfig, now: () => Date.now() };
const count = (value: unknown): number | null => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= TAG_NUMBER_MAX ? value : null;
const tagKey = (value: unknown): string | null => {
  const tag = typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ') : '';
  return tag && tag.length <= LISTING_TAG_MAX ? tag : null;
};
export function readTagNumbers(deps: Pick<NumbersDeps, 'note'> = houseNumbers): TagNumbers {
  let raw: unknown;
  try { raw = JSON.parse(deps.note(TAG_NUMBERS_KEY) || '{}'); } catch { return {}; }
  const out: TagNumbers = Object.create(null);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [name, value] of Object.entries(raw as Record<string, any>)) {
    const tag = tagKey(name), searches = count(value?.searches);
    if (tag && searches !== null) out[tag] = { searches, listings: count(value?.listings), at: typeof value?.at === 'number' && Number.isFinite(value.at) ? value.at : 0 };
  }
  return out;
}
/** Write one number down, or rub it out (searches null). Returns the whole notebook. */
export function setTagNumber(rawTag: unknown, rawSearches: unknown, rawListings: unknown, deps: NumbersDeps = houseNumbers): TagNumbers {
  const tag = tagKey(rawTag);
  if (!tag) throw new ShopkeeperError(`A tag is at most ${LISTING_TAG_MAX} letters.`);
  const book = readTagNumbers(deps);
  if (rawSearches === null || rawSearches === undefined || rawSearches === '') delete book[tag];
  else {
    const searches = count(rawSearches), listings = rawListings === null || rawListings === undefined || rawListings === '' ? null : count(rawListings);
    if (searches === null || (listings === null && !(rawListings === null || rawListings === undefined || rawListings === ''))) throw new ShopkeeperError('That is not a number I can write down. Whole numbers only, like 1240.');
    book[tag] = { searches, listings, at: deps.now() };
  }
  // Only the newest are kept, so the notebook never grows without end.
  const kept = Object.entries(book).sort((a, b) => b[1].at - a[1].at).slice(0, TAG_NUMBERS_KEPT);
  const next: TagNumbers = Object.create(null);
  for (const [name, value] of kept) next[name] = value;
  deps.write(TAG_NUMBERS_KEY, JSON.stringify(next));
  return next;
}
/** What the writer is told about her notebook: the newest forty, plainly. */
export function numbersForWriter(numbers: TagNumbers): string {
  const rows = Object.entries(numbers).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
  if (!rows.length) return '';
  return `The owner looked these phrases up in Etsy's own search data (searches by buyers in 30 days${rows.some(([, v]) => v.listings !== null) ? ', then how many listings compete' : ''}): ${rows.map(([tag, v]) => `${JSON.stringify(tag)} ${v.searches}${v.listings !== null ? `/${v.listings}` : ''}`).join(', ')}. These are real numbers, the only ones you have. When one of these phrases honestly describes THIS item, prefer it as a tag if it is searched, and leave out one that is barely searched. Never use a phrase that does not fit the item just because it is popular, and never state or guess a number for any phrase not on this list.\n`;
}

/** How the shop sounds, in the owner's own words. Unset is "warm and plain". */
export const SHOP_VOICE_KEY = 'shopkeeper.voice';
export interface ShopSelf { shop?: string; voice?: string }

export function listingPrompt(words: string, artPath: string | null, numbers: TagNumbers = {}, { shop = '', voice = '' }: ShopSelf = {}): string {
  const picture = artPath && existsSync(artPath)
    ? `The owner set down the art for it. For this request only, you may open that one picture with Read and nothing else: ${artPath}. Describe what is truly in it; never invent a detail you cannot see.`
    : 'The owner set down no picture, so write only from their words and never invent what the art shows.';
  return `Write an Etsy listing for the owner's shop${shop ? `, ${shop}` : ''}. This is real shop copy in the SELLER's voice (${voice || 'warm and plain'}), not in yours: nothing about you, no cursing, no pet names.
${picture}
The owner's words about the item: ${JSON.stringify(words)}
${numbersForWriter(numbers)}Return only JSON: {"title":"...","tags":["..."],"description":"...","strength":"strong|fair|weak","nudge":"..."}
- title: at most ${LISTING_TITLE_MAX} characters. Open with the plain words a buyer would type to find this, then the secondary phrases, separated by commas. No ALL CAPS, no emoji.
- tags: exactly ${LISTING_TAGS}, each at most ${LISTING_TAG_MAX} characters including spaces, lowercase, all different, multi-word phrases a buyer would search. Do not repeat the same idea twice.
- description: at most ${LISTING_DESCRIPTION_MAX} characters. First line says what it is. Then short lines for what the owner told you (size, material, count). Use \\n for line breaks. State only facts the owner gave or that you can see; never invent sizes, materials, shipping or care.
- strength: your honest judgment of how findable this listing is from the title and tags alone.
- nudge: one short sentence (at most 160 characters) naming the single thing that would help most, or what fact you were missing.`;
}

const clean = (value: unknown) => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim() : '';

/** Their answer as a checked listing. Throws when it is not what was asked for. */
export function parseListing(text: string): ListingDraft {
  const json = JSON.parse(String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  const title = clean(json?.title).replace(/\s+/g, ' ');
  if (!title || title.length > LISTING_TITLE_MAX) throw new Error('title out of range');
  if (!Array.isArray(json?.tags)) throw new Error('no tags');
  const seen = new Set<string>(), tags: string[] = [];
  for (const raw of json.tags) {
    const tag = clean(raw).toLowerCase().replace(/\s+/g, ' ');
    if (!tag || tag.length > LISTING_TAG_MAX || seen.has(tag)) continue;
    seen.add(tag); tags.push(tag);
  }
  // Etsy takes fewer than 13 but never more, and never one over 20 characters:
  // drop what breaks a rule rather than hand her a tag Etsy will refuse.
  if (tags.length < 6) throw new Error('too few usable tags');
  const description = clean(json?.description).replace(/\r\n?/g, '\n');
  if (!description || description.length > LISTING_DESCRIPTION_MAX + 200) throw new Error('description out of range');
  const strength: ListingStrength = json?.strength === 'strong' || json?.strength === 'weak' ? json.strength : 'fair';
  return { title, tags: tags.slice(0, LISTING_TAGS), description, strength, nudge: clean(json?.nudge).slice(0, 200) };
}

export type ListingRunner = (prompt: string, signal: AbortSignal) => Promise<string>;
async function houseRunner(db: Database.Database): Promise<ListingRunner> {
  const { recentCompanionChat, runNativeDraft } = await import('./boss-companion.js');
  return (prompt, signal) => runNativeDraft(recentCompanionChat(db), prompt, signal);
}

/** Write one listing. The companions write it themselves; there is no substitute writer. */
export async function draftListing(db: Database.Database, rawWords: unknown, artPath: string | null, runner?: ListingRunner, timeoutMs = 110_000, numbers: TagNumbers = {}, self: ShopSelf = {}): Promise<ListingDraft> {
  const words = clean(rawWords);
  if (!words && !artPath) throw new ShopkeeperError('Set down the art, or tell me a few words about it.');
  if (words.length > LISTING_WORDS_MAX) throw new ShopkeeperError(`Keep it under ${LISTING_WORDS_MAX} letters. A few words is enough.`);
  const run = runner ?? await houseRunner(db);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let text: string;
  try { text = await run(listingPrompt(words, artPath, numbers, self), controller.signal); }
  catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 409) throw new ShopkeeperError('We are in the middle of answering you in chat. Try again when that reply has landed.', 409);
    throw new ShopkeeperError('The listing did not get written this time. Nothing was saved. Try again in a moment.', status === 504 ? 504 : 503);
  } finally { clearTimeout(timer); }
  try { return parseListing(text); }
  catch { throw new ShopkeeperError('What came back was not a usable listing. Nothing was saved. Try again.', 502); }
}
