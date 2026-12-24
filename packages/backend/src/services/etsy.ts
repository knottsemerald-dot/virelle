import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import sharp from 'sharp';
import { deleteConfig, getConfig, setConfig } from './db.js';
import { deleteSecret, getSecret, setSecret } from './secrets.js';

// The door between the Shopkeeper and her Etsy shop. Her seller app's two key
// halves live in the vault; this asks Etsy, once, to let the house into her
// own shop, and keeps the token Etsy hands back in the vault too.
//
// Etsy's way: authorization code with PKCE at
// etsy.com/oauth/connect, tokens from api.etsy.com/v3/public/oauth/token,
// one-hour access tokens, a refresh token that is replaced on every refresh,
// and every API request carries `x-api-key: keystring:shared_secret`.

const AUTHORIZE_URL = 'https://www.etsy.com/oauth/connect';
const TOKEN_URL = 'https://api.etsy.com/v3/public/oauth/token';
const API_URL = 'https://api.etsy.com/v3/application';
// Only what she told Etsy the tool is for: read her shop, read and draft
// listings, read orders. Nothing that deletes, nothing about her buyers' money.
export const ETSY_SCOPES = ['shops_r', 'listings_r', 'listings_w', 'transactions_r'];
const SHOP_KEY = 'shopkeeper.etsy_shop';

export class EtsyError extends Error { constructor(message: string, public readonly status = 500) { super(message); } }
export interface EtsyDeps {
  fetch: typeof fetch;
  secret: (name: string) => string | undefined; keep: (name: string, value: string) => void; drop: (name: string) => void;
  note: (key: string) => string | null; write: (key: string, value: string) => void; erase: (key: string) => void;
}
const house: EtsyDeps = {
  fetch: (...args) => fetch(...args),
  secret: getSecret, keep: setSecret, drop: deleteSecret,
  note: getConfig, write: setConfig, erase: deleteConfig,
};

type Pending = { redirectUri: string; verifier: string; expiresAt: number };
const pending = new Map<string, Pending>();
let access: { token: string; expiresAt: number } | null = null;
const base64url = (bytes: Buffer) => bytes.toString('base64url');

function keys(deps: EtsyDeps): { keystring: string; sharedSecret: string } {
  const keystring = deps.secret('etsy_keystring')?.trim(), sharedSecret = deps.secret('etsy_shared_secret')?.trim();
  if (!keystring || !sharedSecret) throw new EtsyError('Both halves of the Etsy key go in Settings first.', 409);
  return { keystring, sharedSecret };
}

/** True when the same thing was pasted into both slots. Says nothing about what it is. */
export function etsyHalvesMatch(deps: EtsyDeps = house): boolean {
  const a = deps.secret('etsy_keystring')?.trim(), b = deps.secret('etsy_shared_secret')?.trim();
  if (!a || !b) return false;
  const left = createHash('sha256').update(a).digest(), right = createHash('sha256').update(b).digest();
  return timingSafeEqual(left, right);
}

export interface EtsyShop { shopId: number; shopName: string }
export function etsyShop(deps: EtsyDeps = house): EtsyShop | null {
  try {
    const shop = JSON.parse(deps.note(SHOP_KEY) || 'null');
    return Number.isSafeInteger(shop?.shopId) && typeof shop?.shopName === 'string' ? { shopId: shop.shopId, shopName: shop.shopName } : null;
  } catch { return null; }
}
export function etsyConnected(deps: EtsyDeps = house): boolean { return Boolean(deps.secret('etsy_refresh_token')); }

/** The page on Etsy where she taps allow. The state is good once, for ten minutes. */
export function beginEtsyConnect(redirectUri: string, deps: EtsyDeps = house): string {
  const { keystring } = keys(deps);
  if (!/^https:\/\//.test(redirectUri)) throw new EtsyError('Etsy only sends people back to an https address.', 409);
  for (const [key, value] of pending) if (value.expiresAt < Date.now()) pending.delete(key);
  const state = base64url(randomBytes(24)), verifier = base64url(randomBytes(48));
  pending.set(state, { redirectUri, verifier, expiresAt: Date.now() + 10 * 60_000 });
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: 'code', redirect_uri: redirectUri, scope: ETSY_SCOPES.join(' '), client_id: keystring, state,
    code_challenge: base64url(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

async function tokenRequest(body: URLSearchParams, deps: EtsyDeps): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  let res: Response;
  try { res = await deps.fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(20_000) }); }
  catch { throw new EtsyError('Etsy did not answer. Try again in a moment.', 502); }
  const data = await res.json().catch(() => ({})) as any;
  if (!res.ok || typeof data?.access_token !== 'string' || typeof data?.refresh_token !== 'string') {
    const why = typeof data?.error_description === 'string' ? data.error_description : typeof data?.error === 'string' ? data.error : `status ${res.status}`;
    throw new EtsyError(`Etsy said no: ${String(why).slice(0, 200)}`, res.status === 400 || res.status === 401 ? 409 : 502);
  }
  return { access_token: data.access_token, refresh_token: data.refresh_token, expires_in: Number(data.expires_in) || 3600 };
}

function remember(tokens: { access_token: string; refresh_token: string; expires_in: number }, deps: EtsyDeps): void {
  deps.keep('etsy_refresh_token', tokens.refresh_token);
  access = { token: tokens.access_token, expiresAt: Date.now() + tokens.expires_in * 1000 };
}

/** Etsy sent her back with a code: trade it for the token and learn which shop it is. */
export async function finishEtsyConnect(state: string, code: string, deps: EtsyDeps = house): Promise<EtsyShop> {
  const login = pending.get(state);
  pending.delete(state);
  if (!login || login.expiresAt < Date.now()) throw new EtsyError('That Etsy sign-in ran out. Start it again from the shop.', 400);
  const { keystring } = keys(deps);
  const tokens = await tokenRequest(new URLSearchParams({ grant_type: 'authorization_code', client_id: keystring, redirect_uri: login.redirectUri, code, code_verifier: login.verifier }), deps);
  remember(tokens, deps);
  try {
    // An Etsy access token opens with the user's number, then a dot.
    const userId = tokens.access_token.split('.')[0];
    if (!/^\d+$/.test(userId)) throw new EtsyError('Etsy handed back a token I could not read.', 502);
    const shop = await etsyJson(`/users/${userId}/shops`, {}, deps);
    const found = Number.isSafeInteger(shop?.shop_id) ? shop : Array.isArray(shop?.results) ? shop.results[0] : null;
    if (!Number.isSafeInteger(found?.shop_id)) throw new EtsyError('Etsy let me in, but that account has no shop on it.', 409);
    const mine = { shopId: found.shop_id as number, shopName: String(found.shop_name || 'your shop').slice(0, 80) };
    deps.write(SHOP_KEY, JSON.stringify(mine));
    return mine;
  } catch (error) { disconnectEtsy(deps); throw error; }
}

/** Forget the token here. Her shop and the app on Etsy are not touched. */
export function disconnectEtsy(deps: EtsyDeps = house): void { deps.drop('etsy_refresh_token'); deps.erase(SHOP_KEY); access = null; }

async function accessToken(deps: EtsyDeps): Promise<string> {
  if (access && access.expiresAt > Date.now() + 60_000) return access.token;
  const refresh = deps.secret('etsy_refresh_token');
  if (!refresh) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const { keystring } = keys(deps);
  remember(await tokenRequest(new URLSearchParams({ grant_type: 'refresh_token', client_id: keystring, refresh_token: refresh }), deps), deps);
  return access!.token;
}

/** One signed request to her shop on Etsy. */
export async function etsyJson(path: string, init: RequestInit = {}, deps: EtsyDeps = house): Promise<any> {
  const { keystring, sharedSecret } = keys(deps), token = await accessToken(deps);
  let res: Response;
  try {
    res = await deps.fetch(`${API_URL}${path}`, { ...init, headers: { 'x-api-key': `${keystring}:${sharedSecret}`, Authorization: `Bearer ${token}`, ...init.headers }, signal: init.signal ?? AbortSignal.timeout(25_000) });
  } catch { throw new EtsyError('Etsy did not answer. Try again in a moment.', 502); }
  const data = await res.json().catch(() => ({})) as any;
  if (!res.ok) {
    const why = typeof data?.error === 'string' ? data.error : typeof data?.error_description === 'string' ? data.error_description : `status ${res.status}`;
    throw new EtsyError(`Etsy said no: ${String(why).slice(0, 300)}`, res.status === 401 || res.status === 403 ? 409 : res.status === 400 ? 400 : 502);
  }
  return data;
}

/** Statuses that mean no parcel is owed, even when Etsy still calls the receipt unshipped. */
const NOTHING_TO_SHIP = new Set(['canceled', 'fully refunded', 'completed']);
const RECEIPT_PAGE = 100, RECEIPT_PAGES = 5;

/**
 * Orders that really wait on her to post something. Etsy's own "paid and not
 * shipped" count also holds canceled and refunded orders and digital downloads,
 * which never get a shipment, so it read 3 when one parcel was owed.
 * Here: non-canceled at Etsy, then only receipts with at least one physical item
 * whose status still owes a parcel. Reads up to five pages of 100; null if Etsy fails.
 */
async function waitingReceipts(shopId: number, deps: EtsyDeps): Promise<any[]> {
  const waiting: any[] = [];
  for (let pageNo = 0; pageNo < RECEIPT_PAGES; pageNo++) {
    const offset = pageNo * RECEIPT_PAGE;
    const data = await etsyJson(`/shops/${shopId}/receipts?was_paid=true&was_shipped=false&was_canceled=false&limit=${RECEIPT_PAGE}&offset=${offset}`, {}, deps);
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    for (const r of results) {
      const status = String(r?.status ?? '').toLowerCase();
      if (NOTHING_TO_SHIP.has(status) || r?.is_shipped === true) continue;
      const items: any[] = Array.isArray(r?.transactions) ? r.transactions : [];
      if (items.length && items.every(t => t?.is_digital === true)) continue;
      waiting.push(r);
    }
    const total = Number.isSafeInteger(data?.count) ? data.count : 0;
    if (results.length < RECEIPT_PAGE || offset + results.length >= total) break;
  }
  return waiting;
}
async function ordersWaitingToShip(shopId: number, deps: EtsyDeps): Promise<number | null> {
  try { return (await waitingReceipts(shopId, deps)).length; } catch { return null; }
}

/** One thing somebody bought, as a ticket line. */
export interface EtsyOrderItem { title: string; quantity: number; digital: boolean }
/** One paid order still waiting on her. The buyer is a first name and nothing more: no address, no email, no message. */
export interface EtsyOrder { receiptId: number; buyer: string | null; paidAt: number | null; shipBy: number | null; items: EtsyOrderItem[]; total: number | null; currency: string | null }
const stamp = (seconds: unknown): number | null => typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : null;
const itemsOf = (receipt: any): EtsyOrderItem[] => (Array.isArray(receipt?.transactions) ? receipt.transactions : [])
  .filter((t: any) => typeof t?.title === 'string' && t.title.trim())
  .map((t: any) => ({ title: t.title.replace(/\s+/g, ' ').trim().slice(0, 140), quantity: Number.isSafeInteger(t?.quantity) && t.quantity > 0 ? t.quantity : 1, digital: t?.is_digital === true }));
const firstName = (name: unknown): string | null => {
  const first = typeof name === 'string' ? name.trim().split(/\s+/)[0] ?? '' : '';
  return first ? first.slice(0, 30) : null;
};

/** The orders on her counter: paid, not shipped, with something to put in the mail. Soonest ship-by first. Reads only. */
export async function etsyOrders(deps: EtsyDeps = house): Promise<EtsyOrder[]> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const orders: EtsyOrder[] = [];
  for (const r of await waitingReceipts(shop.shopId, deps)) {
    if (!Number.isSafeInteger(r?.receipt_id)) continue;
    const dates = (Array.isArray(r?.transactions) ? r.transactions : []).filter((t: any) => t?.is_digital !== true).map((t: any) => stamp(t?.expected_ship_date)).filter((d: number | null): d is number => d !== null);
    orders.push({
      receiptId: r.receipt_id, buyer: firstName(r?.name), paidAt: stamp(r?.created_timestamp ?? r?.create_timestamp),
      shipBy: dates.length ? Math.min(...dates) : null, items: itemsOf(r), total: money(r?.grandtotal), currency: typeof r?.grandtotal?.currency_code === 'string' ? r.grandtotal.currency_code : null,
    });
  }
  return orders.sort((a, b) => (a.shipBy ?? Infinity) - (b.shipBy ?? Infinity) || (a.paidAt ?? 0) - (b.paidAt ?? 0));
}

/** A sale as the bell needs it: which one, when, and what was bought. No buyer at all. */
export interface EtsySale { receiptId: number; paidAt: number | null; items: EtsyOrderItem[] }
/** Her newest paid orders, downloads included, for the bell to ring on. Reads only. */
export async function etsyRecentSales(deps: EtsyDeps = house): Promise<EtsySale[]> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const data = await etsyJson(`/shops/${shop.shopId}/receipts?was_paid=true&was_canceled=false&limit=25&sort_on=created&sort_order=desc`, {}, deps);
  return (Array.isArray(data?.results) ? data.results : []).filter((r: any) => Number.isSafeInteger(r?.receipt_id))
    .map((r: any) => ({ receiptId: r.receipt_id, paidAt: stamp(r?.created_timestamp ?? r?.create_timestamp), items: itemsOf(r) }));
}

/** A look, nothing more: how many paid orders still wait to ship, and how many listings are up. */
export interface EtsyGlance { ordersToShip: number | null; activeListings: number | null }
export async function etsyGlance(deps: EtsyDeps = house): Promise<EtsyGlance> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const count = async (path: string): Promise<number | null> => {
    try { const n = (await etsyJson(path, {}, deps))?.count; return Number.isSafeInteger(n) && n >= 0 ? n : null; } catch { return null; }
  };
  const [ordersToShip, activeListings] = await Promise.all([
    ordersWaitingToShip(shop.shopId, deps),
    count(`/shops/${shop.shopId}/listings?state=active&limit=1`),
  ]);
  if (ordersToShip === null && activeListings === null) throw new EtsyError('Etsy did not hand over the numbers. Try again in a moment.', 502);
  return { ordersToShip, activeListings };
}

/** One of her listings, as the Shopkeeper's "list it like" chooser needs it. */
export interface EtsyShelfItem { listingId: number; title: string; kind: 'physical' | 'download' | 'both'; price: number | null; currency: string | null; quantity: number | null }
const kindOf = (value: unknown): EtsyShelfItem['kind'] => value === 'download' || value === 'both' ? value : 'physical';
const money = (price: any): number | null => {
  const amount = Number(price?.amount), divisor = Number(price?.divisor);
  return Number.isFinite(amount) && Number.isFinite(divisor) && divisor > 0 && amount > 0 ? Math.round(amount / divisor * 100) / 100 : null;
};

/** Her listings that are up now, newest first, for choosing one to list a new piece like. Reads only. */
export async function etsyShelf(deps: EtsyDeps = house): Promise<EtsyShelfItem[]> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const shelf: EtsyShelfItem[] = [];
  for (let pageNo = 0; pageNo < 3; pageNo++) {
    const data = await etsyJson(`/shops/${shop.shopId}/listings?state=active&limit=100&offset=${pageNo * 100}&sort_on=created&sort_order=desc`, {}, deps);
    const results: any[] = Array.isArray(data?.results) ? data.results : [];
    for (const l of results) {
      if (!Number.isSafeInteger(l?.listing_id) || typeof l?.title !== 'string') continue;
      shelf.push({ listingId: l.listing_id, title: l.title.slice(0, 140), kind: kindOf(l.listing_type), price: money(l.price), currency: typeof l?.price?.currency_code === 'string' ? l.price.currency_code : null, quantity: Number.isSafeInteger(l?.quantity) ? l.quantity : null });
    }
    if (results.length < 100) break;
  }
  return shelf;
}

/** One listing as the shelf check reads it. null means Etsy did not say. */
export interface EtsyShelfReading {
  listingId: number; title: string; description: string; tags: string[]; kind: EtsyShelfItem['kind'];
  photos: number | null; photosNoAlt: number | null; videos: number | null;
  views: number | null; favorites: number | null; thumb: string | null;
}
const wholeOrNull = (n: unknown): number | null => (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null);
const etsyPicture = (url: unknown): string | null => (typeof url === 'string' && /^https:\/\/i\.etsystatic\.com\//.test(url) ? url : null);

/**
 * Everything she has up, read whole for the shelf check: title, tags,
 * description, how many photos and whether they are described, video, views
 * and favorites. Reads only; nothing on Etsy changes. Etsy's manual does not
 * say how it wants two "includes" spelled, so if the first page comes back
 * without pictures it is asked once more the other way; if they still do not
 * come, the photo checks are skipped instead of guessed.
 */
export async function etsyShelfReadings(deps: EtsyDeps = house): Promise<EtsyShelfReading[]> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const out: EtsyShelfReading[] = [];
  let includes = 'includes=Images,Videos';
  for (let pageNo = 0; pageNo < 3; pageNo++) {
    const path = () => `/shops/${shop.shopId}/listings?state=active&limit=100&offset=${pageNo * 100}&${includes}`;
    let data = await etsyJson(path(), {}, deps);
    let results: any[] = Array.isArray(data?.results) ? data.results : [];
    if (pageNo === 0 && results.length && !results.some(l => Array.isArray(l?.images))) {
      includes = 'includes=Images&includes=Videos';
      try { const again = await etsyJson(path(), {}, deps); if (Array.isArray(again?.results) && again.results.length) { data = again; results = again.results; } } catch { /* keep the first answer */ }
    }
    for (const l of results) {
      if (!Number.isSafeInteger(l?.listing_id) || typeof l?.title !== 'string') continue;
      const images: any[] | null = Array.isArray(l?.images) ? l.images : null;
      const first = images?.slice().sort((a, b) => (Number(a?.rank) || 99) - (Number(b?.rank) || 99))[0];
      out.push({
        listingId: l.listing_id, title: l.title.replace(/\s+/g, ' ').trim().slice(0, 140), description: typeof l?.description === 'string' ? l.description.slice(0, DRAFT_DESCRIPTION_MAX) : '',
        tags: (Array.isArray(l?.tags) ? l.tags : []).filter((t: unknown): t is string => typeof t === 'string' && !!t.trim()).map((t: string) => t.trim().toLowerCase().slice(0, 40)).slice(0, 20),
        kind: kindOf(l.listing_type),
        photos: images ? images.length : null, photosNoAlt: images ? images.filter(i => typeof i?.alt_text !== 'string' || !i.alt_text.trim()).length : null,
        videos: Array.isArray(l?.videos) ? l.videos.length : null,
        views: wholeOrNull(l?.views), favorites: wholeOrNull(l?.num_favorers), thumb: etsyPicture(first?.url_170x135),
      });
    }
    if (results.length < 100) break;
  }
  return out;
}

/** The title Etsy itself would suggest for one of her listings, when it has one. Reads only. */
export async function etsySuggestedTitle(listingId: unknown, deps: EtsyDeps = house): Promise<string | null> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const id = Number(listingId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new EtsyError('Which listing that is did not arrive.', 400);
  const listing = await etsyJson(`/listings/${id}?allow_suggested_title=true`, {}, deps);
  if (listing?.shop_id !== shop.shopId) throw new EtsyError('That listing is not in your shop.', 409);
  const title = typeof listing?.suggested_title === 'string' ? listing.suggested_title.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
  return title && title !== String(listing?.title ?? '').replace(/\s+/g, ' ').trim() ? title : null;
}

export const DRAFT_TITLE_MAX = 140, DRAFT_TAGS = 13, DRAFT_TAG_MAX = 20, DRAFT_PRICE_MAX = 50_000, DRAFT_QUANTITY_MAX = 999, DRAFT_DESCRIPTION_MAX = 12_000;
// Etsy's own rule for a tag: letters, numbers, spaces, hyphen, apostrophe, and the three marks.
const TAG_NOT_ALLOWED = /[^\p{L}\p{Nd}\p{Zs}\-'™©®]/u;
export interface EtsyDraftInput { title: unknown; description: unknown; tags: unknown; price: unknown; quantity: unknown; likeListingId: unknown }
export interface EtsyDraftSaved { listingId: number; editUrl: string; kind: EtsyShelfItem['kind']; likeTitle: string }

/**
 * Put one new DRAFT in her shop. This is the only thing in the house that
 * writes to Etsy, and it can only add a draft: it never sends a state, never
 * publishes, never edits or removes a listing. Category, who made it, when,
 * shipping and returns are copied from a listing she already has and picks
 * herself, so nothing about those is guessed.
 */
export async function saveEtsyDraft(input: EtsyDraftInput, deps: EtsyDeps = house): Promise<EtsyDraftSaved> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
  if (!title || title.length > DRAFT_TITLE_MAX) throw new EtsyError(`The title has to be 1 to ${DRAFT_TITLE_MAX} letters.`, 400);
  const description = typeof input.description === 'string' ? input.description.replace(/\r\n?/g, '\n').trim() : '';
  if (!description || description.length > DRAFT_DESCRIPTION_MAX) throw new EtsyError('The description is empty or far too long.', 400);
  if (!Array.isArray(input.tags)) throw new EtsyError('The tags did not arrive.', 400);
  const tags: string[] = [];
  for (const raw of input.tags) {
    const tag = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().toLowerCase() : '';
    if (!tag || tags.includes(tag)) continue;
    if (tag.length > DRAFT_TAG_MAX) throw new EtsyError(`The tag "${tag.slice(0, 40)}" is over ${DRAFT_TAG_MAX} letters. Pull it off or shorten it.`, 400);
    if (TAG_NOT_ALLOWED.test(tag)) throw new EtsyError(`Etsy won't take the tag "${tag}": tags are letters, numbers, spaces, hyphens and apostrophes only. Pull it off or fix it.`, 400);
    tags.push(tag);
  }
  if (tags.length > DRAFT_TAGS) throw new EtsyError(`Etsy takes ${DRAFT_TAGS} tags at most.`, 400);
  const price = typeof input.price === 'number' ? input.price : Number(String(input.price ?? '').trim());
  if (!Number.isFinite(price) || price < 0.2 || price > DRAFT_PRICE_MAX) throw new EtsyError('Give it a price, like 4.50.', 400);
  const quantity = Number(input.quantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > DRAFT_QUANTITY_MAX) throw new EtsyError(`How many you have has to be 1 to ${DRAFT_QUANTITY_MAX}.`, 400);
  const likeId = Number(input.likeListingId);
  if (!Number.isSafeInteger(likeId) || likeId <= 0) throw new EtsyError('Pick one of your listings to list it like.', 400);

  const like = await etsyJson(`/listings/${likeId}`, {}, deps);
  if (like?.shop_id !== shop.shopId) throw new EtsyError('That listing is not in your shop.', 409);
  if (!Number.isSafeInteger(like?.taxonomy_id) || typeof like?.who_made !== 'string' || typeof like?.when_made !== 'string') {
    throw new EtsyError('That listing is missing its category or who made it on Etsy, so I cannot copy from it. Pick another.', 409);
  }
  const kind = kindOf(like.listing_type);
  const form = new URLSearchParams({
    quantity: String(quantity), title, description, price: price.toFixed(2),
    who_made: like.who_made, when_made: like.when_made, taxonomy_id: String(like.taxonomy_id), type: kind,
  });
  if (tags.length) form.set('tags', tags.join(','));
  if (typeof like.is_supply === 'boolean') form.set('is_supply', String(like.is_supply));
  const copyId = (name: string) => { if (Number.isSafeInteger(like?.[name]) && like[name] > 0) form.set(name, String(like[name])); };
  if (kind !== 'download') { copyId('shipping_profile_id'); copyId('readiness_state_id'); }
  copyId('return_policy_id'); copyId('shop_section_id');
  if (kind !== 'download' && !form.has('readiness_state_id')) { copyId('processing_min'); copyId('processing_max'); }
  // Made by a print partner: Etsy wants the partner named. A listing does not
  // say which partner it uses, so this is only filled in when she has exactly one.
  if (like.who_made !== 'i_did') {
    try {
      const partners = await etsyJson(`/shops/${shop.shopId}/production-partners`, {}, deps);
      const ids: number[] = (Array.isArray(partners?.results) ? partners.results : []).map((p: any) => p?.production_partner_id).filter((id: unknown) => Number.isSafeInteger(id));
      if (ids.length === 1) form.set('production_partner_ids', String(ids[0]));
    } catch { /* Etsy will say so itself if it needs one */ }
  }
  const made = await etsyJson(`/shops/${shop.shopId}/listings`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form }, deps);
  if (!Number.isSafeInteger(made?.listing_id)) throw new EtsyError('Etsy answered, but did not say which draft it made. Look in your Etsy drafts before trying again.', 502);
  return { listingId: made.listing_id, editUrl: `https://www.etsy.com/your/shops/me/listing-editor/edit/${made.listing_id}`, kind, likeTitle: String(like.title ?? '').slice(0, 140) };
}

export const DRAFT_PICTURE_EDGE = 2400;
/**
 * Hang her picture on a draft as its first photo. Only ever a draft in her own
 * shop: a listing that is up, or anyone else's, is refused before anything is
 * sent. The art itself is not redrawn: it is turned upright, shrunk to fit
 * ${DRAFT_PICTURE_EDGE}px if it is bigger, set on white where it was see-through, and saved as a JPG.
 */
export const LISTING_PHOTOS_MAX = 20;
/** `place` 'last' (a mockup from the booth) goes after the photos already on the draft; 'first' is the art itself. */
export async function addDraftPicture(listingId: unknown, data: Buffer, deps: EtsyDeps = house, place: 'first' | 'last' = 'first'): Promise<{ listingId: number; imageId: number | null }> {
  const shop = etsyShop(deps);
  if (!shop) throw new EtsyError('The shop is not connected to Etsy yet.', 409);
  const id = Number(listingId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new EtsyError('Which draft the picture goes on did not arrive.', 400);
  let jpg: Buffer;
  try {
    jpg = await sharp(data, { limitInputPixels: 120_000_000 }).rotate().resize(DRAFT_PICTURE_EDGE, DRAFT_PICTURE_EDGE, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer();
  } catch { throw new EtsyError('That file would not open as a picture. Try a PNG or a JPG.', 400); }
  const listing = await etsyJson(`/listings/${id}`, {}, deps);
  if (listing?.shop_id !== shop.shopId) throw new EtsyError('That listing is not in your shop.', 409);
  if (listing?.state !== 'draft') throw new EtsyError('Pictures only go onto drafts from here. That listing is not a draft.', 409);
  const form = new FormData();
  form.set('image', new Blob([new Uint8Array(jpg)], { type: 'image/jpeg' }), 'art.jpg');
  let rank = 1;
  if (place === 'last') {
    const hung = await etsyJson(`/listings/${id}/images`, {}, deps);
    const count = Array.isArray(hung?.results) ? hung.results.length : 0;
    if (count >= LISTING_PHOTOS_MAX) throw new EtsyError(`That draft already has ${LISTING_PHOTOS_MAX} photos, and Etsy takes no more.`, 409);
    rank = count + 1;
  }
  form.set('rank', String(rank));
  const made = await etsyJson(`/shops/${shop.shopId}/listings/${id}/images`, { method: 'POST', body: form, signal: AbortSignal.timeout(90_000) }, deps);
  return { listingId: id, imageId: Number.isSafeInteger(made?.listing_image_id) ? made.listing_image_id : null };
}

/** For tests: forget pending sign-ins and the token held in memory. */
export function resetEtsyForTests(): void { pending.clear(); access = null; }
