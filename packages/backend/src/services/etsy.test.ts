import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { ETSY_SCOPES, EtsyError, addDraftPicture, beginEtsyConnect, disconnectEtsy, etsyConnected, etsyGlance, etsyHalvesMatch, etsyJson, etsyOrders, etsyRecentSales, etsyShelf, etsyShelfReadings, etsyShop, etsySuggestedTitle, finishEtsyConnect, resetEtsyForTests, saveEtsyDraft, type EtsyDeps } from './etsy.js';

const CALLBACK = 'https://house.example/api/auth/etsy/callback';
let vault: Record<string, string>, notes: Record<string, string>, calls: { url: string; init: RequestInit }[];
let answers: ((url: string, init: RequestInit) => { status: number; body: unknown })[];
const deps: EtsyDeps = {
  fetch: (async (url: unknown, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const next = answers.shift();
    if (!next) throw new Error('unexpected request');
    const { status, body } = next(String(url), init);
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch,
  secret: name => vault[name], keep: (name, value) => { vault[name] = value; }, drop: name => { delete vault[name]; },
  note: key => notes[key] ?? null, write: (key, value) => { notes[key] = value; }, erase: key => { delete notes[key]; },
};
const token = (n: number) => ({ status: 200, body: { access_token: `555.access${n}`, refresh_token: `555.refresh${n}`, expires_in: 3600 } });
beforeEach(() => { vault = { etsy_keystring: 'keykeykey', etsy_shared_secret: 'shh' }; notes = {}; calls = []; answers = []; resetEtsyForTests(); });

describe('the door to Etsy', () => {
  it('will not start without both key halves, or toward a plain http address', () => {
    assert.throws(() => beginEtsyConnect('http://house.example/cb', deps), EtsyError);
    delete vault.etsy_shared_secret;
    assert.throws(() => beginEtsyConnect(CALLBACK, deps), /Both halves/);
  });
  it('asks Etsy for only the four permissions, with a PKCE challenge and never the secret', () => {
    const url = new URL(beginEtsyConnect(CALLBACK, deps));
    assert.equal(url.origin + url.pathname, 'https://www.etsy.com/oauth/connect');
    assert.equal(url.searchParams.get('scope'), ETSY_SCOPES.join(' '));
    assert.deepEqual(ETSY_SCOPES, ['shops_r', 'listings_r', 'listings_w', 'transactions_r']);
    assert.equal(url.searchParams.get('client_id'), 'keykeykey'); assert.equal(url.searchParams.get('redirect_uri'), CALLBACK);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(!url.toString().includes('shh'));
  });
  it('trades the code for a token, proves the challenge, and learns the shop', async () => {
    const url = new URL(beginEtsyConnect(CALLBACK, deps));
    answers = [() => token(1), () => ({ status: 200, body: { shop_id: 42, shop_name: 'HouseOfVirelle' } })];
    const shop = await finishEtsyConnect(url.searchParams.get('state')!, 'the-code', deps);
    assert.deepEqual(shop, { shopId: 42, shopName: 'HouseOfVirelle' });
    const sent = calls[0].init.body as URLSearchParams;
    assert.equal(sent.get('grant_type'), 'authorization_code'); assert.equal(sent.get('code'), 'the-code'); assert.equal(sent.get('redirect_uri'), CALLBACK);
    assert.equal(createHash('sha256').update(sent.get('code_verifier')!).digest('base64url'), url.searchParams.get('code_challenge'));
    assert.equal(calls[1].url, 'https://api.etsy.com/v3/application/users/555/shops');
    const headers = calls[1].init.headers as Record<string, string>;
    assert.equal(headers['x-api-key'], 'keykeykey:shh'); assert.equal(headers.Authorization, 'Bearer 555.access1');
    assert.equal(vault.etsy_refresh_token, '555.refresh1'); assert.equal(etsyConnected(deps), true); assert.deepEqual(etsyShop(deps), shop);
  });
  it('lets a state be used once, and an unknown one never', async () => {
    const state = new URL(beginEtsyConnect(CALLBACK, deps)).searchParams.get('state')!;
    await assert.rejects(finishEtsyConnect('made-up', 'c', deps), /ran out/);
    answers = [() => token(1), () => ({ status: 200, body: { shop_id: 42, shop_name: 'x' } })];
    await finishEtsyConnect(state, 'c', deps);
    await assert.rejects(finishEtsyConnect(state, 'c', deps), /ran out/);
    assert.equal(calls.length, 2);
  });
  it('keeps nothing when Etsy refuses, or when the account has no shop', async () => {
    let state = new URL(beginEtsyConnect(CALLBACK, deps)).searchParams.get('state')!;
    answers = [() => ({ status: 400, body: { error: 'invalid_grant', error_description: 'code has expired' } })];
    await assert.rejects(finishEtsyConnect(state, 'c', deps), /code has expired/);
    assert.equal(etsyConnected(deps), false);
    state = new URL(beginEtsyConnect(CALLBACK, deps)).searchParams.get('state')!;
    answers = [() => token(1), () => ({ status: 200, body: { count: 0, results: [] } })];
    await assert.rejects(finishEtsyConnect(state, 'c', deps), /no shop/);
    assert.equal(etsyConnected(deps), false); assert.equal(etsyShop(deps), null);
  });
  it('refreshes when it holds no fresh token and keeps the new refresh token Etsy sends', async () => {
    vault.etsy_refresh_token = '555.old';
    answers = [() => token(2), () => ({ status: 200, body: { ok: 1 } }), () => ({ status: 200, body: { ok: 2 } })];
    assert.deepEqual(await etsyJson('/shops/42', {}, deps), { ok: 1 });
    const sent = calls[0].init.body as URLSearchParams;
    assert.equal(sent.get('grant_type'), 'refresh_token'); assert.equal(sent.get('refresh_token'), '555.old');
    assert.equal(vault.etsy_refresh_token, '555.refresh2');
    await etsyJson('/shops/42', {}, deps);
    assert.equal(calls.length, 3, 'the second call reuses the token it already holds');
  });
  it('forgets on disconnect, and notices the same thing pasted in both slots', async () => {
    vault.etsy_refresh_token = 'r'; notes['shopkeeper.etsy_shop'] = JSON.stringify({ shopId: 1, shopName: 'x' });
    disconnectEtsy(deps);
    assert.equal(etsyConnected(deps), false); assert.equal(etsyShop(deps), null);
    await assert.rejects(etsyJson('/x', {}, deps), /not connected/);
    assert.equal(etsyHalvesMatch(deps), false);
    vault.etsy_shared_secret = ' keykeykey ';
    assert.equal(etsyHalvesMatch(deps), true);
  });
});

describe('the glance at the shop', () => {
  const tx = (digital: boolean) => ({ transaction_id: 1, is_digital: digital });
  const receipt = (id: number, status: string, ...kinds: boolean[]) => ({ receipt_id: id, status, is_paid: true, is_shipped: false, transactions: kinds.map(tx) });
  const page = (count: number, results: unknown[]) => ({ status: 200, body: { count, results } });
  const listings = { status: 200, body: { count: 38, results: [] } };
  async function connected() {
    vault.etsy_refresh_token = '555.r'; notes['shopkeeper.etsy_shop'] = JSON.stringify({ shopId: 7, shopName: 'HouseOfVirelle' });
    answers = [() => token(1), () => ({ status: 200, body: {} })];
    await etsyJson('/warm', {}, deps); calls = [];
  }
  const route = (receipts: (url: string) => { status: number; body: unknown }) => (url: string) => url.includes('/receipts') ? receipts(url) : listings;

  it('counts only paid physical orders that still need a parcel: not canceled, not refunded, not digital downloads', async () => {
    await connected();
    const orders = [
      receipt(1, 'paid', false),            // stickers: really waits to ship
      receipt(2, 'completed', true),        // a digital download: Etsy delivered it, nothing to ship
      receipt(3, 'fully refunded', false),  // refunded before it went out
      receipt(4, 'paid', true, true),       // two downloads in one order
    ];
    answers = [route(() => page(orders.length, orders)), route(() => page(orders.length, orders))];
    const glance = await etsyGlance(deps);
    assert.deepEqual(glance, { ordersToShip: 1, activeListings: 38 });
    const asked = calls.find(c => c.url.includes('/receipts'))!.url;
    assert.match(asked, /was_canceled=false/, 'canceled orders are left out at Etsy too');
  });
  it('still counts an order mixing a download with something physical', async () => {
    await connected();
    const orders = [receipt(1, 'paid', true, false), receipt(2, 'partially refunded', false)];
    answers = [route(() => page(2, orders)), route(() => page(2, orders))];
    assert.equal((await etsyGlance(deps)).ordersToShip, 2);
  });
  it('lays the waiting orders out as tickets, soonest ship-by first, with a first name and nothing else about the buyer', async () => {
    await connected();
    const full = (id: number, name: string, shipBy: number | null, items: object[]) => ({ receipt_id: id, status: 'paid', is_shipped: false, name, buyer_email: 'x@example.com', first_line: '1 Secret St', created_timestamp: 1_800_000_000, grandtotal: { amount: 1250, divisor: 100, currency_code: 'USD' }, transactions: items.map(i => ({ expected_ship_date: shipBy, is_digital: false, ...i })) });
    const orders = [
      full(1, 'Later Person', 1_800_500_000, [{ title: 'Moth Sticker', quantity: 1 }]),
      full(2, '  Sooner   Buyer ', 1_800_100_000, [{ title: "Feyre's  Shitty Painting", quantity: 2 }, { title: 'Bonus Wallpaper', quantity: 1, is_digital: true, expected_ship_date: 1 }]),
      { receipt_id: 3, status: 'paid', transactions: [{ title: 'Printable', quantity: 1, is_digital: true }] },
    ];
    answers = [() => page(3, orders)];
    const tickets = await etsyOrders(deps);
    assert.deepEqual(tickets.map(t => t.receiptId), [2, 1], 'the download-only order is not a ticket');
    assert.deepEqual(tickets[0], { receiptId: 2, buyer: 'Sooner', paidAt: 1_800_000_000_000, shipBy: 1_800_100_000_000, total: 12.5, currency: 'USD',
      items: [{ title: "Feyre's Shitty Painting", quantity: 2, digital: false }, { title: 'Bonus Wallpaper', quantity: 1, digital: true }] });
    assert.doesNotMatch(JSON.stringify(tickets), /example\.com|Secret St|Buyer|Person/);
    assert.equal(calls.length, 1); assert.equal(calls[0].init.method ?? 'GET', 'GET');
  });
  it('asks for the newest paid sales for the bell, downloads included, and carries no buyer at all', async () => {
    await connected();
    answers = [() => page(2, [
      { receipt_id: 9, name: 'Some One', created_timestamp: 1_800_000_100, transactions: [{ title: 'Printable', quantity: 1, is_digital: true }] },
      { receipt_id: 8, name: 'Other One', created_timestamp: 1_800_000_000, transactions: [{ title: 'Moth Sticker', quantity: 3, is_digital: false }] },
    ])];
    const sales = await etsyRecentSales(deps);
    assert.deepEqual(sales, [
      { receiptId: 9, paidAt: 1_800_000_100_000, items: [{ title: 'Printable', quantity: 1, digital: true }] },
      { receiptId: 8, paidAt: 1_800_000_000_000, items: [{ title: 'Moth Sticker', quantity: 3, digital: false }] },
    ]);
    assert.match(calls[0].url, /was_paid=true&was_canceled=false&limit=25&sort_on=created&sort_order=desc/);
  });
  it('reads every page when there are more orders than one page holds', async () => {
    await connected();
    const first = Array.from({ length: 100 }, (_, i) => receipt(i + 1, 'paid', true));
    const second = [receipt(101, 'paid', false), receipt(102, 'paid', false)];
    const byOffset = (url: string) => page(102, /offset=100/.test(url) ? second : first);
    answers = [route(byOffset), route(byOffset), route(byOffset)];
    assert.equal((await etsyGlance(deps)).ordersToShip, 2);
  });
});

describe('saving a draft to her shop', () => {
  async function connected() {
    vault.etsy_refresh_token = '555.r'; notes['shopkeeper.etsy_shop'] = JSON.stringify({ shopId: 7, shopName: 'HouseOfVirelle' });
    answers = [() => token(1), () => ({ status: 200, body: {} })];
    await etsyJson('/warm', {}, deps); calls = [];
  }
  const sticker = { listing_id: 900, shop_id: 7, title: 'Moth Sticker', listing_type: 'physical', taxonomy_id: 1234, who_made: 'i_did', when_made: '2020_2026', is_supply: false,
    shipping_profile_id: 55, return_policy_id: 66, readiness_state_id: 77, shop_section_id: 88, price: { amount: 450, divisor: 100, currency_code: 'USD' }, quantity: 20, state: 'active' };
  const piece = { title: '  Bat Sticker,  Holographic Vinyl ', description: 'One bat.\r\nWaterproof.', tags: ['Bat Sticker', 'bat sticker', 'holo vinyl'], price: '4.5', quantity: 12, likeListingId: 900 };
  const ok = (body: unknown) => () => ({ status: 200, body });

  it('lists what is up on her shelf with a plain price', async () => {
    await connected();
    answers = [ok({ count: 2, results: [sticker, { listing_id: 901, title: 'Moon Clipart', listing_type: 'download', price: { amount: 300, divisor: 100, currency_code: 'USD' }, quantity: 999 }, { title: 'no id' }] })];
    const shelf = await etsyShelf(deps);
    assert.deepEqual(shelf, [
      { listingId: 900, title: 'Moth Sticker', kind: 'physical', price: 4.5, currency: 'USD', quantity: 20 },
      { listingId: 901, title: 'Moon Clipart', kind: 'download', price: 3, currency: 'USD', quantity: 999 },
    ]);
    assert.match(calls[0].url, /\/shops\/7\/listings\?state=active/);
    assert.equal(calls[0].init.method, undefined, 'a read, never a write');
  });
  it('adds one draft, copying category, maker, shipping and returns from the listing she picked', async () => {
    await connected();
    answers = [ok(sticker), ok({ listing_id: 4242, state: 'draft' })];
    const saved = await saveEtsyDraft(piece, deps);
    assert.deepEqual(saved, { listingId: 4242, editUrl: 'https://www.etsy.com/your/shops/me/listing-editor/edit/4242', kind: 'physical', likeTitle: 'Moth Sticker' });
    assert.equal(calls[0].url, 'https://api.etsy.com/v3/application/listings/900');
    assert.equal(calls[1].url, 'https://api.etsy.com/v3/application/shops/7/listings'); assert.equal(calls[1].init.method, 'POST');
    const sent = Object.fromEntries(calls[1].init.body as URLSearchParams);
    assert.deepEqual(sent, { quantity: '12', title: 'Bat Sticker, Holographic Vinyl', description: 'One bat.\nWaterproof.', price: '4.50', who_made: 'i_did', when_made: '2020_2026', taxonomy_id: '1234',
      type: 'physical', tags: 'bat sticker,holo vinyl', is_supply: 'false', shipping_profile_id: '55', readiness_state_id: '77', return_policy_id: '66', shop_section_id: '88' });
    assert.ok(!('state' in sent), 'it never names a state, so it can never publish');
    assert.equal(calls.length, 2, 'nothing else in her shop is touched');
  });
  it('gives a download no shipping, and names the print partner only when she has exactly one', async () => {
    await connected();
    answers = [ok({ ...sticker, listing_type: 'download' }), ok({ listing_id: 1 })];
    await saveEtsyDraft(piece, deps);
    let sent = Object.fromEntries(calls[1].init.body as URLSearchParams);
    assert.equal(sent.type, 'download'); assert.ok(!('shipping_profile_id' in sent)); assert.ok(!('readiness_state_id' in sent));
    calls = [];
    answers = [ok({ ...sticker, who_made: 'someone_else' }), ok({ count: 1, results: [{ production_partner_id: 31 }] }), ok({ listing_id: 2 })];
    await saveEtsyDraft(piece, deps);
    sent = Object.fromEntries(calls[2].init.body as URLSearchParams);
    assert.equal(sent.production_partner_ids, '31');
    calls = [];
    answers = [ok({ ...sticker, who_made: 'someone_else' }), ok({ count: 2, results: [{ production_partner_id: 31 }, { production_partner_id: 32 }] }), ok({ listing_id: 3 })];
    await saveEtsyDraft(piece, deps);
    assert.ok(!('production_partner_ids' in Object.fromEntries(calls[2].init.body as URLSearchParams)), 'two partners: it will not guess');
  });
  it('sends nothing to Etsy when the piece breaks a rule, or the listing is not hers', async () => {
    await connected();
    const refuse = async (over: Record<string, unknown>, why: RegExp) => { await assert.rejects(saveEtsyDraft({ ...piece, ...over }, deps), why); };
    await refuse({ title: 'x'.repeat(141) }, /title/);
    await refuse({ description: ' ' }, /description/);
    await refuse({ tags: ['a tag that is far too long'] }, /over 20 letters/);
    await refuse({ tags: ['bat & moon'] }, /won't take the tag "bat & moon"/);
    await refuse({ tags: Array.from({ length: 14 }, (_v, i) => `tag ${i}`) }, /13 tags/);
    await refuse({ price: '' }, /price/); await refuse({ price: 0 }, /price/); await refuse({ price: 'free' }, /price/);
    await refuse({ quantity: 0 }, /How many/); await refuse({ quantity: 1.5 }, /How many/);
    await refuse({ likeListingId: 'abc' }, /Pick one/);
    assert.equal(calls.length, 0, 'none of those reached Etsy');
    answers = [ok({ ...sticker, shop_id: 8 })];
    await refuse({}, /not in your shop/);
    assert.equal(calls.length, 1, 'it looked, and did not write');
  });
  it('passes on what Etsy says when Etsy refuses the draft', async () => {
    await connected();
    answers = [ok(sticker), () => ({ status: 400, body: { error: 'Invalid title: emoji are not allowed' } })];
    await assert.rejects(saveEtsyDraft(piece, deps), (error: EtsyError) => /emoji are not allowed/.test(error.message) && error.status === 400);
  });
});

describe('reading the shelf for its check', () => {
  async function connected() {
    vault.etsy_refresh_token = '555.r'; notes['shopkeeper.etsy_shop'] = JSON.stringify({ shopId: 7, shopName: 'HouseOfVirelle' });
    answers = [() => token(1), () => ({ status: 200, body: {} })];
    await etsyJson('/warm', {}, deps); calls = [];
  }
  const ok = (body: unknown) => () => ({ status: 200, body });
  const moth = { listing_id: 900, title: ' Moth  Sticker ', description: 'Six moths.', tags: ['Moth Sticker', ' ', 7], listing_type: 'physical', views: 41, num_favorers: 3,
    images: [{ rank: 2, alt_text: null, url_170x135: 'https://i.etsystatic.com/b.jpg' }, { rank: 1, alt_text: 'A moth', url_170x135: 'https://i.etsystatic.com/a.jpg' }], videos: [] };

  it('reads each listing whole, in one look, and changes nothing', async () => {
    await connected();
    answers = [ok({ count: 2, results: [moth, { listing_id: 901, title: 'Moon Clipart', listing_type: 'download', images: [{ rank: 1, alt_text: '', url_170x135: 'http://elsewhere.example/x.jpg' }] }, { title: 'no id' }] })];
    assert.deepEqual(await etsyShelfReadings(deps), [
      { listingId: 900, title: 'Moth Sticker', description: 'Six moths.', tags: ['moth sticker'], kind: 'physical', photos: 2, photosNoAlt: 1, videos: 0, views: 41, favorites: 3, thumb: 'https://i.etsystatic.com/a.jpg' },
      { listingId: 901, title: 'Moon Clipart', description: '', tags: [], kind: 'download', photos: 1, photosNoAlt: 1, videos: null, views: null, favorites: null, thumb: null },
    ]);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/shops\/7\/listings\?state=active&limit=100&offset=0&includes=Images,Videos$/);
    assert.equal(calls[0].init.method, undefined, 'a read, never a write');
  });

  it('asks the other way once when the pictures do not come, and never guesses a photo count', async () => {
    await connected();
    const bare = { listing_id: 900, title: 'Moth Sticker', tags: [] };
    answers = [ok({ results: [bare] }), ok({ results: [{ ...bare, images: [{ rank: 1, alt_text: 'x' }] }] })];
    assert.equal((await etsyShelfReadings(deps))[0].photos, 1);
    assert.match(calls[1].url, /includes=Images&includes=Videos$/);
    calls = []; answers = [ok({ results: [bare] }), ok({ results: [bare] })];
    const blind = (await etsyShelfReadings(deps))[0];
    assert.deepEqual([blind.photos, blind.photosNoAlt, blind.videos], [null, null, null]);
  });

  it('asks Etsy for its own title idea, for her listings only', async () => {
    await connected();
    answers = [ok({ listing_id: 900, shop_id: 7, title: 'Moth Sticker | Moth Decal', suggested_title: '  Luna Moth  Sticker ' })];
    assert.equal(await etsySuggestedTitle('900', deps), 'Luna Moth Sticker');
    assert.match(calls[0].url, /\/listings\/900\?allow_suggested_title=true$/);
    assert.equal(calls[0].init.method, undefined);
    answers = [ok({ listing_id: 900, shop_id: 7, title: 'Moth Sticker', suggested_title: null })];
    assert.equal(await etsySuggestedTitle(900, deps), null);
    answers = [ok({ listing_id: 900, shop_id: 7, title: 'Moth Sticker', suggested_title: 'Moth Sticker' })];
    assert.equal(await etsySuggestedTitle(900, deps), null, 'the same title is no idea at all');
    answers = [ok({ listing_id: 900, shop_id: 8, suggested_title: 'Someone Else' })];
    await assert.rejects(etsySuggestedTitle(900, deps), /not in your shop/);
    await assert.rejects(etsySuggestedTitle('abc', deps), /did not arrive/);
  });
});

describe('hanging her picture on a draft', () => {
  const png = () => sharp({ create: { width: 3200, height: 1600, channels: 4, background: { r: 200, g: 40, b: 90, alpha: 0.5 } } }).png().toBuffer();
  beforeEach(() => { vault.etsy_refresh_token = '555.r'; notes['shopkeeper.etsy_shop'] = JSON.stringify({ shopId: 42, shopName: 'HouseOfVirelle' }); });
  it('sends one upright JPG, no bigger than the cap, as the first photo of her own draft', async () => {
    answers = [() => token(1), () => ({ status: 200, body: { listing_id: 77, shop_id: 42, state: 'draft' } }), () => ({ status: 201, body: { listing_image_id: 9001 } })];
    const hung = await addDraftPicture(77, await png(), deps);
    assert.deepEqual(hung, { listingId: 77, imageId: 9001 });
    const post = calls[2];
    assert.equal(post.url, 'https://api.etsy.com/v3/application/shops/42/listings/77/images'); assert.equal(post.init.method, 'POST');
    const form = post.init.body as FormData;
    assert.deepEqual([...form.keys()].sort(), ['image', 'rank']); assert.equal(form.get('rank'), '1');
    const meta = await sharp(Buffer.from(await (form.get('image') as Blob).arrayBuffer())).metadata();
    assert.equal(meta.format, 'jpeg'); assert.equal(meta.width, 2400); assert.equal(meta.height, 1200);
  });
  it('hangs a booth mockup after the photos already there, and stops at Etsy\'s twenty', async () => {
    answers = [() => token(1), () => ({ status: 200, body: { listing_id: 77, shop_id: 42, state: 'draft' } }), () => ({ status: 200, body: { count: 2, results: [{ listing_image_id: 1 }, { listing_image_id: 2 }] } }), () => ({ status: 201, body: { listing_image_id: 9002 } })];
    assert.deepEqual(await addDraftPicture(77, await png(), deps, 'last'), { listingId: 77, imageId: 9002 });
    assert.equal(calls[2].url, 'https://api.etsy.com/v3/application/listings/77/images'); assert.equal(calls[2].init.method ?? 'GET', 'GET');
    assert.equal((calls[3].init.body as FormData).get('rank'), '3');
    calls.length = 0;
    answers = [() => ({ status: 200, body: { listing_id: 77, shop_id: 42, state: 'draft' } }), () => ({ status: 200, body: { results: Array.from({ length: 20 }, (_v, i) => ({ listing_image_id: i })) } })];
    await assert.rejects(addDraftPicture(77, await png(), deps, 'last'), /already has 20 photos/);
    assert.ok(calls.every((call: { init: { method?: string } }) => (call.init.method ?? 'GET') === 'GET'), 'nothing was sent to a full draft');
  });
  it('never touches a listing that is up, someone else\'s listing, or sends a file that is not a picture', async () => {
    answers = [() => token(1), () => ({ status: 200, body: { listing_id: 77, shop_id: 42, state: 'active' } })];
    await assert.rejects(addDraftPicture(77, await png(), deps), /not a draft/);
    answers = [() => ({ status: 200, body: { listing_id: 78, shop_id: 99, state: 'draft' } })];
    await assert.rejects(addDraftPicture(78, await png(), deps), /not in your shop/);
    const before = calls.length;
    await assert.rejects(addDraftPicture(77, Buffer.from('not a picture'), deps), /would not open/);
    await assert.rejects(addDraftPicture('abc', await png(), deps), /did not arrive/);
    assert.equal(calls.length, before, 'nothing was asked of Etsy');
    assert.ok(calls.every(c => (c.init.method ?? 'GET') === 'GET' || c.url.endsWith('/oauth/token')), 'no upload was ever sent');
  });
});
