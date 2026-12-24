import { apiFetch } from './api';

// The Shopkeeper: her Etsy back room. Tonight it holds the Writer.

export type ListingStrength = 'strong' | 'fair' | 'weak';
export interface ListingDraft { title: string; tags: string[]; description: string; strength: ListingStrength; nudge: string }
export interface ShopLimits { title: number; tags: number; tag: number; words: number; artBytes: number }
export const SHOP_DEFAULT_LIMITS: ShopLimits = { title: 140, tags: 13, tag: 20, words: 600, artBytes: 25 * 1024 * 1024 };
export interface ShopEtsy { keystring: boolean; sharedSecret: boolean; sameInBoth: boolean; connected: boolean; shopName: string | null; callback: string }
export const SHOP_NO_ETSY: ShopEtsy = { keystring: false, sharedSecret: false, sameInBoth: false, connected: false, shopName: null, callback: '' };
export interface ShopState { limits: ShopLimits; etsy: ShopEtsy }
/** Where she stands with Etsy, as one word the room can draw from. */
export type ShopDoor = 'no-keys' | 'same-keys' | 'ready' | 'connected';
export function shopDoor(etsy: ShopEtsy): ShopDoor {
  if (!etsy.keystring || !etsy.sharedSecret) return 'no-keys';
  if (etsy.connected) return 'connected';
  return etsy.sameInBoth ? 'same-keys' : 'ready';
}

/** The route only exists once the house has restarted with the shop in it. */
export class ShopNotInstalled extends Error {}

async function readJson(response: Response): Promise<any> {
  const body = await response.json().catch(() => null);
  if (response.status === 404 && typeof body?.error !== 'string') throw new ShopNotInstalled('not installed');
  if (!response.ok) throw new Error(typeof body?.error === 'string' && body.error !== 'owner_session_required' ? body.error : 'The shop is not answering. Try again in a moment.');
  return body;
}

export async function readShop(): Promise<ShopState> {
  const body = await readJson(await apiFetch('/api/shopkeeper'));
  if (!body?.limits) throw new ShopNotInstalled('not installed');
  const e = body.etsy ?? {};
  return { limits: { ...SHOP_DEFAULT_LIMITS, ...body.limits }, etsy: {
    keystring: !!e.keystring, sharedSecret: !!e.sharedSecret, sameInBoth: !!e.sameInBoth, connected: !!e.connected,
    shopName: typeof e.shopName === 'string' ? e.shopName : null, callback: typeof e.callback === 'string' ? e.callback : '',
  } };
}

/** Ask the house for Etsy's own "allow" page. Nothing is connected until she taps allow there. */
export async function etsyAllowPage(): Promise<string> {
  const body = await readJson(await apiFetch('/api/shopkeeper/etsy/connect', { method: 'POST' }));
  if (typeof body?.url !== 'string' || !body.url.startsWith('https://www.etsy.com/')) throw new Error('The house did not hand back Etsy\'s page. Try again.');
  return body.url;
}
/** Two numbers from her real shop. null means Etsy would not say. */
export interface ShopGlance { ordersToShip: number | null; activeListings: number | null }
export async function readGlance(): Promise<ShopGlance> {
  const body = await readJson(await apiFetch('/api/shopkeeper/etsy/glance'));
  const n = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
  return { ordersToShip: n(body?.ordersToShip), activeListings: n(body?.activeListings) };
}
/** The glance as one plain line for the window. */
export function glanceLine(g: ShopGlance): string {
  const orders = g.ordersToShip === null ? null : g.ordersToShip === 0 ? 'no orders waiting to ship' : `${g.ordersToShip} order${g.ordersToShip === 1 ? '' : 's'} waiting to ship`;
  const listings = g.activeListings === null ? null : `${g.activeListings} listing${g.activeListings === 1 ? '' : 's'} up`;
  return [orders, listings].filter(Boolean).join(' · ') || 'Etsy would not say just now';
}
/** Forget the token in this house. Her shop and her app on Etsy are untouched. */
export async function etsyDisconnect(): Promise<void> { await readJson(await apiFetch('/api/shopkeeper/etsy/disconnect', { method: 'POST' })); }

/** Ask for one listing. The art is optional; so are the words, but not both. */
export async function writeListing(words: string, art: File | null): Promise<ListingDraft> {
  const body = new FormData();
  body.append('words', words);
  if (art) body.append('art', art, art.name);
  const answer = await readJson(await apiFetch('/api/shopkeeper/listing', { method: 'POST', body }));
  if (!answer?.listing?.title) throw new Error('The listing did not come back whole. Try again.');
  return answer.listing as ListingDraft;
}

/** One tag as Etsy will take it, or null when it would be refused. */
export function shopTag(raw: string, limit = SHOP_DEFAULT_LIMITS.tag): string | null {
  const tag = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return tag && tag.length <= limit ? tag : null;
}
/** "96 of 140 letters" */
export function shopCount(length: number, limit: number): string { return `${length} of ${limit} letters`; }
/** Where the findability needle points, in degrees from straight up. */
export function shopNeedle(strength: ListingStrength): number { return strength === 'strong' ? 55 : strength === 'weak' ? -55 : 0; }
export function shopStrengthWord(strength: ListingStrength): string { return strength === 'strong' ? 'Strong.' : strength === 'weak' ? 'Hard to find.' : 'Fair.'; }

/** One of her listings that is up, for the "list it like" chooser. */
export interface ShelfItem { listingId: number; title: string; kind: 'physical' | 'download' | 'both'; price: number | null; currency: string | null; quantity: number | null }
export async function readShelf(): Promise<ShelfItem[]> {
  const body = await readJson(await apiFetch('/api/shopkeeper/etsy/shelf'));
  if (!Array.isArray(body?.shelf)) throw new Error('Etsy did not hand over your listings. Try again in a moment.');
  return (body.shelf as any[]).filter(l => Number.isSafeInteger(l?.listingId) && typeof l?.title === 'string').map(l => ({
    listingId: l.listingId, title: l.title, kind: l.kind === 'download' || l.kind === 'both' ? l.kind : 'physical',
    price: typeof l.price === 'number' ? l.price : null, currency: typeof l.currency === 'string' ? l.currency : null, quantity: Number.isSafeInteger(l.quantity) ? l.quantity : null,
  }));
}
/** A typed price as a number Etsy will take, or null. "4.5" and "$4.50" are both fine. */
export function shopPrice(raw: string): number | null {
  const text = raw.trim().replace(/^\$/, '').replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(text)) return null;
  const price = Number(text);
  return price >= 0.2 && price <= 50000 ? price : null;
}
export function shopQuantity(raw: string): number | null {
  if (!/^\d{1,3}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= 1 ? n : null;
}
/** What a chosen listing is, in her words. */
export function shelfKindWord(kind: ShelfItem['kind']): string { return kind === 'download' ? 'It is a digital download.' : kind === 'both' ? 'It ships and comes with a download.' : 'It ships in the mail.'; }
/** One line for the chooser: a short title and its price. */
export function shelfLine(item: ShelfItem): string {
  const title = item.title.length > 46 ? `${item.title.slice(0, 45).trimEnd()}…` : item.title;
  return item.price === null ? title : `${title} · ${item.price.toFixed(2)}`;
}
export interface SavedDraft { listingId: number; editUrl: string; kind: ShelfItem['kind']; likeTitle: string }
/** Add ONE draft to her shop. It is not public and nothing else is touched. */
export async function saveDraftToEtsy(draft: ListingDraft, price: number, quantity: number, likeListingId: number): Promise<SavedDraft> {
  const body = await readJson(await apiFetch('/api/shopkeeper/etsy/draft', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: draft.title, description: draft.description, tags: draft.tags, price, quantity, likeListingId }) }));
  const saved = body?.saved;
  if (!Number.isSafeInteger(saved?.listingId)) throw new Error('Etsy did not confirm the draft. Look in your Etsy drafts before trying again.');
  const editUrl = typeof saved.editUrl === 'string' && saved.editUrl.startsWith('https://www.etsy.com/') ? saved.editUrl : 'https://www.etsy.com/your/shops/me/tools/listings/state:draft';
  return { listingId: saved.listingId, editUrl, kind: saved.kind === 'download' || saved.kind === 'both' ? saved.kind : 'physical', likeTitle: typeof saved.likeTitle === 'string' ? saved.likeTitle : '' };
}

/** Hang her picture on the draft just made, as its first photo. The draft stays a draft. */
export async function hangDraftPicture(listingId: number, art: File, place: 'first' | 'last' = 'first'): Promise<void> {
  const body = new FormData();
  // A booth mockup goes after the photos already on the draft. Fields go before the file, so the house reads them first.
  if (place === 'last') body.append('place', 'last');
  body.append('art', art, art.name);
  const answer = await readJson(await apiFetch(`/api/shopkeeper/etsy/draft/${listingId}/picture`, { method: 'POST', body }));
  if (!Number.isSafeInteger(answer?.picture?.listingId)) throw new Error('Etsy did not confirm the picture. Look at the draft before trying again.');
}
/** Where the picture stands, for the line under the stamp. */
export type DraftPicture = 'none' | 'hanging' | 'on' | 'failed';
export function draftPictureLine(picture: DraftPicture, kind: ShelfItem['kind'], why: string | null = null): string {
  const file = kind === 'physical' ? '' : ' and its download file';
  if (picture === 'on') return `It's in your Etsy drafts with your picture on it as the first photo, and nobody can see it. Add more photos${file} on Etsy, and you publish it.`;
  if (picture === 'hanging') return "The draft is in your Etsy drafts. Hanging your picture on it now…";
  if (picture === 'failed') return `The draft is in your Etsy drafts, but the picture did not go on${why ? `: ${why}` : '.'} Add it on Etsy${file ? `, with${file.replace(' and', '')}` : ''}, and you publish it.`;
  return `It's in your Etsy drafts and nobody can see it. It still needs its pictures${file}, and you publish it.`;
}

/** One thing somebody bought. */
export interface ShopOrderItem { title: string; quantity: number; digital: boolean }
/** One paid order waiting on her. The buyer is a first name, nothing more. */
export interface ShopOrder { receiptId: number; buyer: string | null; paidAt: number | null; shipBy: number | null; items: ShopOrderItem[]; total: number | null; currency: string | null }
/** The counter: her waiting orders, and which sales the bell rang for since she last looked. */
export interface ShopCounter { orders: ShopOrder[]; fresh: number[] }
export async function readCounter(): Promise<ShopCounter> {
  const body = await readJson(await apiFetch('/api/shopkeeper/etsy/orders'));
  if (!Array.isArray(body?.orders)) throw new Error('Etsy did not hand over your orders. Try again in a moment.');
  const when = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const orders = (body.orders as any[]).filter(o => Number.isSafeInteger(o?.receiptId)).map((o): ShopOrder => ({
    receiptId: o.receiptId, buyer: typeof o.buyer === 'string' && o.buyer.trim() ? o.buyer.trim() : null, paidAt: when(o.paidAt), shipBy: when(o.shipBy),
    items: (Array.isArray(o.items) ? o.items : []).filter((i: any) => typeof i?.title === 'string').map((i: any) => ({ title: i.title, quantity: Number.isSafeInteger(i.quantity) && i.quantity > 0 ? i.quantity : 1, digital: i.digital === true })),
    total: typeof o.total === 'number' ? o.total : null, currency: typeof o.currency === 'string' ? o.currency : null,
  }));
  return { orders, fresh: Array.isArray(body.fresh) ? (body.fresh as unknown[]).filter((n): n is number => Number.isSafeInteger(n)) : [] };
}
/** She has looked at the counter. Changes nothing on Etsy. */
export async function counterHeard(): Promise<void> { await readJson(await apiFetch('/api/shopkeeper/etsy/orders/heard', { method: 'POST' })); }

const DAY = 24 * 60 * 60 * 1000;
const dayOf = (ms: number) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
/** The ship-by tag on a ticket, counted in whole days on her own clock. */
export function shipByTag(shipBy: number | null, now: number): { word: string; urgency: 'late' | 'today' | 'soon' | 'fine' | 'none' } {
  if (shipBy === null) return { word: 'no ship-by date', urgency: 'none' };
  const days = Math.round((dayOf(shipBy) - dayOf(now)) / DAY);
  if (days < 0) return { word: `late · was due ${shortDate(shipBy)}`, urgency: 'late' };
  if (days === 0) return { word: 'ship today', urgency: 'today' };
  if (days === 1) return { word: 'ship by tomorrow', urgency: 'soon' };
  return { word: `ship by ${shortDate(shipBy)}`, urgency: days <= 2 ? 'soon' : 'fine' };
}
/** The small line at the bottom of a ticket: who, when, how much. */
export function orderFootLine(order: ShopOrder): string {
  const paid = order.paidAt === null ? null : `paid ${new Date(order.paidAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  const total = order.total === null ? null : `${order.total.toFixed(2)}${order.currency ? ` ${order.currency}` : ''}`;
  return [order.buyer ? `for ${order.buyer}` : null, paid, total].filter(Boolean).join(' · ');
}
/** Etsy's own page for one order, where she buys the label and marks it shipped. */
export function orderUrl(receiptId: number): string { return `https://www.etsy.com/your/orders/sold?order_id=${receiptId}`; }
/** What the counter says above the tickets. */
export function counterLine(counter: ShopCounter): string {
  const n = counter.orders.length;
  if (n === 0) return 'Nothing waiting on you. The counter is clear.';
  return `${n} order${n === 1 ? '' : 's'} waiting on you${counter.fresh.length ? `, ${counter.fresh.length === 1 ? 'one of them new' : `${counter.fresh.length} new`}` : ''}.`;
}

// Her tag notebook: what SHE looked up in Etsy's Marketplace Insights (Shop
// Manager > Stats) and typed in. searches = times buyers searched the phrase
// on Etsy in 30 days; listings = how many listings match it. Etsy hands these
// to no app, so the house never fetches or guesses one.
export interface TagNumber { searches: number; listings: number | null; at: number }
export type TagNumbers = Record<string, TagNumber>;
function checkedNumbers(raw: unknown): TagNumbers {
  const out: TagNumbers = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const whole = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
  for (const [tag, v] of Object.entries(raw as Record<string, any>)) {
    const searches = whole(v?.searches);
    if (searches !== null) out[tag] = { searches, listings: whole(v?.listings), at: typeof v?.at === 'number' ? v.at : 0 };
  }
  return out;
}
export async function readNumbers(): Promise<TagNumbers> { return checkedNumbers((await readJson(await apiFetch('/api/shopkeeper/numbers')))?.numbers); }
/** Write one tag's numbers down, or rub them out (searches null). */
export async function saveNumber(tag: string, searches: number | null, listings: number | null): Promise<TagNumbers> {
  return checkedNumbers((await readJson(await apiFetch('/api/shopkeeper/numbers', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tag, searches, listings }) })))?.numbers);
}
/** A typed count as a whole number. "1,240", "1240" and "1.2k" are all fine.
 * Empty is null (nothing typed); anything else that is not a count is undefined. */
export function shopSearches(raw: string): number | null | undefined {
  const text = raw.trim().toLowerCase().replace(/[,\s]/g, '');
  if (!text) return null;
  const m = /^(\d{1,8})(?:\.(\d{1,2}))?([km])?$/.exec(text);
  if (!m || (m[2] && !m[3])) return undefined;
  const n = Math.round(Number(`${m[1]}.${m[2] ?? '0'}`) * (m[3] === 'k' ? 1_000 : m[3] === 'm' ? 1_000_000 : 1));
  return n <= 99_999_999 ? n : undefined;
}
/** Where the lines fall is the house's rule of thumb; the counts are Etsy's. */
export type TagHeat = 'quiet' | 'some' | 'busy';
export function tagHeat(searches: number): TagHeat { return searches < 100 ? 'quiet' : searches < 1000 ? 'some' : 'busy'; }
export function tagHeatWord(n: TagNumber): string {
  const heat = tagHeat(n.searches), word = n.searches === 0 ? 'nobody searched it' : heat === 'quiet' ? 'barely searched' : heat === 'some' ? 'searched' : 'searched a lot';
  if (n.listings === null || n.searches === 0) return word;
  const per = n.listings / n.searches;
  return `${word} · ${per < 1 ? 'more searches than listings' : `${Math.round(per).toLocaleString('en-US')} listing${Math.round(per) === 1 ? '' : 's'} per search`}`;
}
/** How many looked-up tags it takes before the dial runs on her numbers. */
export const NUMBERS_DIAL_AT = 3;
export interface NumbersDial { strength: ListingStrength; word: string; nudge: string }
/** The dial read from her own numbers, or null while too few tags are looked up. */
export function numbersDial(tags: string[], numbers: TagNumbers): NumbersDial | null {
  const known = tags.filter(tag => numbers[tag]);
  if (known.length < NUMBERS_DIAL_AT) return null;
  const searched = known.filter(tag => numbers[tag].searches >= 100).length, share = searched / known.length;
  const strength: ListingStrength = share >= 0.7 ? 'strong' : share < 0.4 ? 'weak' : 'fair';
  const worst = known.filter(tag => numbers[tag].searches < 100).sort((a, b) => numbers[a].searches - numbers[b].searches)[0];
  const blank = tags.length - known.length;
  const nudge = worst !== undefined
    ? `"${worst}" got ${numbers[worst].searches === 0 ? 'no searches' : `${numbers[worst].searches} search${numbers[worst].searches === 1 ? '' : 'es'}`} in 30 days. Swap it for a phrase people type.`
    : blank > 0 ? `${blank} tag${blank === 1 ? ' still has' : 's still have'} no number.` : 'Every tag has a real number behind it.';
  return { strength, word: `${searched} of the ${known.length} tags you looked up get searched.`, nudge };
}

// The shelf check: every listing she has up, graded in the house against
// Etsy's own written advice, worst first, with the one fix that helps most.
export type ShelfGradeWord = 'strong' | 'fair' | 'weak';
export interface ShelfSlip {
  listingId: number; title: string; kind: ShelfItem['kind']; score: number; grade: ShelfGradeWord;
  fix: string | null; also: string[]; tags: number; photos: number | null; views: number | null; favorites: number | null; thumb: string | null; editUrl: string;
}
export async function readShelfCheck(): Promise<ShelfSlip[]> {
  const body = await readJson(await apiFetch('/api/shopkeeper/etsy/shelf-check'));
  if (!Array.isArray(body?.listings)) throw new Error('Etsy did not hand over your listings. Try again in a moment.');
  const n = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
  return (body.listings as any[]).filter(l => Number.isSafeInteger(l?.listingId) && typeof l?.title === 'string' && typeof l?.score === 'number').map((l): ShelfSlip => ({
    listingId: l.listingId, title: l.title, kind: l.kind === 'download' || l.kind === 'both' ? l.kind : 'physical',
    score: Math.max(0, Math.min(100, Math.round(l.score))), grade: l.grade === 'strong' || l.grade === 'weak' ? l.grade : 'fair',
    fix: typeof l.fix === 'string' && l.fix.trim() ? l.fix : null, also: (Array.isArray(l.also) ? l.also : []).filter((line: unknown): line is string => typeof line === 'string' && !!line.trim()),
    tags: n(l.tags) ?? 0, photos: n(l.photos), views: n(l.views), favorites: n(l.favorites),
    thumb: typeof l.thumb === 'string' && l.thumb.startsWith('https://i.etsystatic.com/') ? l.thumb : null,
    editUrl: typeof l.editUrl === 'string' && l.editUrl.startsWith('https://www.etsy.com/') ? l.editUrl : `https://www.etsy.com/your/shops/me/listing-editor/edit/${l.listingId}`,
  }));
}
/** Etsy's own idea for one listing's title, or null when it has none. Reads only. */
export async function askEtsyTitle(listingId: number): Promise<string | null> {
  const body = await readJson(await apiFetch(`/api/shopkeeper/etsy/listing/${listingId}/suggested-title`));
  return typeof body?.suggested === 'string' && body.suggested.trim() ? body.suggested.trim() : null;
}
/** What the shelf check says above the slips. */
export function shelfCheckLine(slips: ShelfSlip[]): string {
  if (!slips.length) return 'You have no listings up to check.';
  const count = (grade: ShelfGradeWord) => slips.filter(s => s.grade === grade).length;
  const weak = count('weak'), fair = count('fair'), strong = count('strong');
  const parts = [weak ? `${weak} need${weak === 1 ? 's' : ''} work` : null, fair ? `${fair} ${fair === 1 ? 'is' : 'are'} fair` : null, strong ? `${strong} ${strong === 1 ? 'is' : 'are'} strong` : null].filter(Boolean);
  return `${slips.length} listing${slips.length === 1 ? '' : 's'} checked. ${parts.join(', ')}.${slips.length > 1 ? ' Worst first.' : ''}`;
}
/** The small facts line on a slip. Only what Etsy actually said. */
export function slipFacts(slip: ShelfSlip): string {
  return [
    `${slip.tags} of 13 tags`,
    slip.photos === null ? null : `${slip.photos} photo${slip.photos === 1 ? '' : 's'}`,
    slip.views === null ? null : `seen ${slip.views.toLocaleString('en-US')} time${slip.views === 1 ? '' : 's'}`,
    slip.favorites === null ? null : `${slip.favorites.toLocaleString('en-US')} favorite${slip.favorites === 1 ? '' : 's'}`,
  ].filter(Boolean).join(' · ');
}
/** Where Etsy's title idea stands for one slip. */
export type TitleIdea = { state: 'asking' } | { state: 'got'; text: string } | { state: 'none' } | { state: 'failed'; why: string };

// The mockup booth. Her art goes to the house's picture maker as the
// reference, and comes back as a realistic product photo in her family: Y2K,
// pastel, iridescent, simple shiny things. Every picture is dealt fresh, so no
// two are alike. It takes a minute or two. The picture
// maker redraws her art into the photo, so she checks each one against her file.
export const BOOTH_SCENES = ['paper', 'laptop', 'mat', 'linen', 'surprise'] as const;
export type BoothScene = typeof BOOTH_SCENES[number];
export const BOOTH_SCENE_WORDS: Record<BoothScene, string> = { paper: 'plain paper', laptop: 'on a laptop', mat: 'desk mat', linen: 'linen cloth', surprise: 'surprise me' };
export const BOOTH_KINDS = ['sticker', 'holo', 'print', 'bookmark'] as const;
export type BoothKind = typeof BOOTH_KINDS[number];
export const BOOTH_KIND_WORDS: Record<BoothKind, string> = { sticker: 'sticker', holo: 'holo sticker', print: 'art print', bookmark: 'bookmark' };
export const BOOTH_STRIP_MAX = 8, BOOTH_NOTE_MAX = 200;
export interface BoothShot { id: number; scene: BoothScene; kind: BoothKind; file: File; url: string }
/** Where a shot stands with the draft it was hung on. */
export type BoothHang = 'hanging' | 'on' | 'failed';
/** Where a picture being taken stands: in line behind another, or being made. */
export type BoothWait = 'waiting' | 'developing';
export const BOOTH_ASK_EVERY_MS = 4000, BOOTH_GIVE_UP_MS = 9 * 60_000;

/** Ask for one mockup. Answers with its ticket right away. */
export async function startBoothShot(art: File, scene: BoothScene, kind: BoothKind, note: string): Promise<string> {
  const body = new FormData();
  body.append('scene', scene); body.append('kind', kind);
  if (note.trim()) body.append('note', note.trim().slice(0, BOOTH_NOTE_MAX));
  body.append('art', art, art.name);
  const answer = await readJson(await apiFetch('/api/shopkeeper/booth/shot', { method: 'POST', body }));
  if (typeof answer?.job?.id !== 'string') throw new Error('The picture did not get started. Try again.');
  return answer.job.id;
}
export type BoothProgress = { state: BoothWait } | { state: 'ready'; filename: string } | { state: 'failed'; why: string };
export async function askBoothShot(ticket: string): Promise<BoothProgress> {
  const p = (await readJson(await apiFetch(`/api/shopkeeper/booth/shot/${encodeURIComponent(ticket)}`)))?.progress;
  if (p?.state === 'ready' && typeof p.filename === 'string') return { state: 'ready', filename: p.filename };
  if (p?.state === 'failed') return { state: 'failed', why: typeof p.why === 'string' && p.why ? p.why : 'The picture maker could not make this one. Take it again.' };
  return { state: p?.state === 'waiting' ? 'waiting' : 'developing' };
}
export async function fetchBoothPicture(filename: string, name: string): Promise<File> {
  const response = await apiFetch(`/api/shopkeeper/booth/picture/${encodeURIComponent(filename)}`);
  if (!response.ok) { await readJson(response); throw new Error('The picture was made, but would not come over. It is in your Studio gallery.'); }
  const blob = await response.blob();
  if (!blob.size || !blob.type.startsWith('image/')) throw new Error('The picture was made, but did not come over whole. It is in your Studio gallery.');
  return new File([blob], name.replace(/\.jpg$/, blob.type === 'image/png' ? '.png' : blob.type === 'image/webp' ? '.webp' : '.jpg'), { type: blob.type });
}
/**
 * Take one picture, start to finish: ask, wait, fetch. `onWait` hears where it
 * stands. A dropped connection while waiting is shrugged off a few times,
 * since the picture is still being made on the house's side.
 */
export async function takeBoothShot(art: File, scene: BoothScene, kind: BoothKind, note: string, onWait?: (wait: BoothWait) => void, deps: { ask?: typeof askBoothShot; start?: typeof startBoothShot; picture?: typeof fetchBoothPicture; sleep?: (ms: number) => Promise<void>; now?: () => number } = {}): Promise<File> {
  const ask = deps.ask ?? askBoothShot, sleep = deps.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))), now = deps.now ?? (() => Date.now());
  const ticket = await (deps.start ?? startBoothShot)(art, scene, kind, note), began = now();
  let stumbles = 0;
  for (;;) {
    await sleep(BOOTH_ASK_EVERY_MS);
    let progress: BoothProgress;
    try { progress = await ask(ticket); stumbles = 0; }
    catch (error) { if (error instanceof ShopNotInstalled || ++stumbles >= 6) throw error; continue; }
    if (progress.state === 'ready') return (deps.picture ?? fetchBoothPicture)(progress.filename, boothFileName(art.name, scene));
    if (progress.state === 'failed') throw new Error(progress.why);
    onWait?.(progress.state);
    if (now() - began > BOOTH_GIVE_UP_MS) throw new Error('This one is taking too long, so I stopped waiting. If it finishes, it will be in your Studio gallery.');
  }
}
/** "luna moth.png" on the wall becomes "luna-moth-wall.jpg". */
export function boothFileName(artName: string, scene: BoothScene): string {
  const stem = artName.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'mockup';
  return `${stem}-${scene}.jpg`;
}
export type BoothSaved = 'shared' | 'downloaded' | 'cancelled' | 'failed';
/** Hand a shot to the phone: the share sheet (Save Image) where there is one, a download where there is not. */
export async function saveBoothShot(file: File): Promise<BoothSaved> {
  try {
    const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] }) && nav.share) { await nav.share({ files: [file] }); return 'shared'; }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return 'downloaded';
  } catch (error) { return /cancel|abort/i.test(error instanceof Error ? `${error.name} ${error.message}` : String(error)) ? 'cancelled' : 'failed'; }
}
/** The line under an opened shot about the draft: can it hang, is it hanging, did it. */
export function boothHangLine(hang: BoothHang | undefined, hasDraft: boolean): string {
  if (hang === 'hanging') return 'handing it to Etsy…';
  if (hang === 'on') return 'It is on the draft, after the photos already there.';
  if (hang === 'failed') return 'It did not go on the draft. The draft itself is fine. Try the stamp again.';
  return hasDraft ? 'It can go on the draft you just saved, after the photos already there.' : 'Save a draft under the writer sign and a stamp shows up here to hang this on it.';
}
