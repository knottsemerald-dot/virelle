import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { Server } from 'node:http';
import { mkdtempSync, rmSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createEtsyCallbackRoutes, createShopkeeperRoutes } from './shopkeeper-routes.js';
import { parseListing, listingPrompt, readTagNumbers, setTagNumber, TAG_NUMBERS_KEY, type NumbersDeps } from '../services/shopkeeper.js';

const admittedOwner = () => ({ audience: 'owner' as const, thread: 'isolated-test', session: 'isolated-test' });
const directory = mkdtempSync(join(tmpdir(), 'shopkeeper-routes-'));
const tags13 = Array.from({ length: 13 }, (_v, i) => `moth sticker ${i}`);
const good = { title: 'Moth Sticker Sheet, Holographic Vinyl Stickers', tags: tags13, description: 'Six moths.\nWaterproof vinyl.', strength: 'strong', nudge: 'Add the sheet size.' };
let answer = JSON.stringify(good), seen = '';
let server: Server, base: string, closed: Server, closedBase: string;
let linked = false, begun = '', heardIt = false;
const picturesHung: { id: unknown; bytes: number; place?: string }[] = [];
const shotsAsked: { scene: string; kind: string; note: unknown; bytes: number }[] = [];
let boothState: object | null = { state: 'developing' };
const titlesAsked: unknown[] = [];
const draftsSent: Record<string, unknown>[] = []; let gate: Promise<void> = Promise.resolve();
const door = {
  begin: (uri: string) => { begun = uri; return 'https://www.etsy.com/oauth/connect?state=abc'; },
  finish: async (state: string, code: string) => { if (state !== 'abc' || code !== 'good') throw new (await import('../services/etsy.js')).EtsyError('That Etsy sign-in ran out. Start it again from the shop.', 400); linked = true; return { shopId: 7, shopName: 'House<b>Of</b>Virelle' }; },
  orders: async () => [{ receiptId: 77, buyer: 'Sooner', paidAt: 1, shipBy: 2, items: [{ title: 'Moth Sticker', quantity: 2, digital: false }], total: 9, currency: 'USD' }],
  fresh: () => heardIt ? [] : [77], heard: () => { heardIt = true; },
  shelf: async () => [{ listingId: 900, title: 'Moth Sticker', kind: 'physical' as const, price: 4.5, currency: 'USD', quantity: 20 }],
  saveDraft: async (input: object) => { await gate; draftsSent.push({ ...input }); return { listingId: 4242, editUrl: 'https://www.etsy.com/your/shops/me/listing-editor/edit/4242', kind: 'physical' as const, likeTitle: 'Moth Sticker' }; },
  addPicture: async (id: unknown, data: Buffer, place?: string) => { picturesHung.push({ id, bytes: data.length, place }); return { listingId: Number(id), imageId: 5 }; },
  readings: async () => [
    { listingId: 900, title: 'Moth Sticker Sheet: Holographic Waterproof Vinyl', description: 'Six moths on one sheet. '.repeat(20), tags: tags13, kind: 'physical' as const, photos: 6, photosNoAlt: 0, videos: 1, views: 4, favorites: 1, thumb: null },
    { listingId: 901, title: 'Moon', description: 'A moon.', tags: ['moon'], kind: 'download' as const, photos: 1, photosNoAlt: 1, videos: 0, views: 80, favorites: 0, thumb: 'https://i.etsystatic.com/a.jpg' },
  ],
  suggestedTitle: async (id: unknown) => { titlesAsked.push(id); return id === '901' ? 'Full Moon Clipart' : null; },
  disconnect: () => { linked = false; }, connected: () => linked, shop: () => linked ? { shopId: 7, shopName: 'HouseOfVirelle' } : null, halvesMatch: () => false,
};
const shelfOfConfig = new Map<string, string>(); let clock = 1000;
const bookDeps: NumbersDeps = { note: key => shelfOfConfig.get(key), write: (key, value) => { shelfOfConfig.set(key, value); }, now: () => clock++ };
const numbers = { read: () => readTagNumbers(bookDeps), set: (tag: unknown, searches: unknown, listings: unknown) => setTagNumber(tag, searches, listings, bookDeps) };
before(async () => {
  const app = express(); app.use(express.json());
  app.use('/api', createEtsyCallbackRoutes(door));
  app.use('/api', createShopkeeperRoutes({ ownerForRequest: admittedOwner, db: () => ({}) as never, directory, hasKey: name => name === 'etsy_keystring', etsy: door, numbers, perMinute: 40,
    booth: {
      start: async (art, ask) => { shotsAsked.push({ scene: ask.scene, kind: ask.kind, note: ask.note, bytes: art.length }); return { id: 'job_7', scene: ask.scene, kind: ask.kind, seed: 1 }; },
      progress: async id => (id === 'job_7' ? boothState as never : null), owns: async filename => filename === 'mock.jpg', galleryDir: async () => directory,
    },
    runner: async prompt => { seen = prompt; return answer; } }));
  server = await new Promise<Server>(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  const shut = express();
  shut.use('/api', createShopkeeperRoutes({ ownerForRequest: () => { throw new Error('no'); }, db: () => ({}) as never, directory }));
  closed = await new Promise<Server>(resolve => { const s = shut.listen(0, '127.0.0.1', () => resolve(s)); });
  closedBase = `http://127.0.0.1:${(closed.address() as { port: number }).port}/api`;
});
after(async () => { for (const s of [server, closed]) await new Promise<void>(resolve => s.close(() => resolve())); rmSync(directory, { recursive: true, force: true }); });
const write = (words: string, art?: Uint8Array) => {
  const body = new FormData(); body.append('words', words);
  if (art) body.append('art', new Blob([art as BlobPart], { type: 'image/png' }), 'art.png');
  return fetch(`${base}/shopkeeper/listing`, { method: 'POST', body });
};

describe('the Shopkeeper', () => {
  it('is for the owner only', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper`)).status, 403);
  });
  it('says which key halves are held without saying what they are', async () => {
    const body = await (await fetch(`${base}/shopkeeper`)).json();
    assert.deepEqual(body.etsy, { keystring: true, sharedSecret: false, sameInBoth: false, connected: false, shopName: null, callback: `${base}/auth/etsy/callback` });
    assert.equal(body.limits.tags, 13);
  });
  it('hands out the Etsy allow page only to the owner, with the callback Etsy must know', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/connect`, { method: 'POST' })).status, 403);
    const body = await (await fetch(`${base}/shopkeeper/etsy/connect`, { method: 'POST' })).json();
    assert.match(body.url, /^https:\/\/www\.etsy\.com\/oauth\/connect/);
    assert.equal(body.callback, `${base}/auth/etsy/callback`); assert.equal(begun, body.callback);
  });
  it('connects on a good return from Etsy, refuses a bad one, and never echoes markup', async () => {
    const bad = await fetch(`${base}/auth/etsy/callback?state=nope&code=good`);
    assert.equal(bad.status, 400); assert.equal(linked, false);
    assert.equal((await fetch(`${base}/auth/etsy/callback?error=access_denied`)).status, 400);
    const ok = await fetch(`${base}/auth/etsy/callback?state=abc&code=good`);
    assert.equal(ok.status, 200);
    const html = await ok.text();
    assert.match(html, /HousebOf\/bVirelle/); assert.doesNotMatch(html, /House<b>/);
    const state = await (await fetch(`${base}/shopkeeper`)).json();
    assert.equal(state.etsy.connected, true); assert.equal(state.etsy.shopName, 'HouseOfVirelle');
    assert.equal((await fetch(`${base}/shopkeeper/etsy/disconnect`, { method: 'POST' })).status, 200);
    assert.equal((await (await fetch(`${base}/shopkeeper`)).json()).etsy.connected, false);
  });
  it('hands the counter its tickets and the bell\'s new ones to the owner only, until she has looked', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/orders`)).status, 403);
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/orders/heard`, { method: 'POST' })).status, 403);
    const counter = await (await fetch(`${base}/shopkeeper/etsy/orders`)).json();
    assert.equal(counter.orders[0].receiptId, 77); assert.deepEqual(counter.fresh, [77]);
    assert.equal((await fetch(`${base}/shopkeeper/etsy/orders/heard`, { method: 'POST' })).status, 200);
    assert.deepEqual((await (await fetch(`${base}/shopkeeper/etsy/orders`)).json()).fresh, []);
    assert.equal((await (await fetch(`${base}/shopkeeper`)).json()).counter, true);
  });
  it('reads her shelf and saves one draft, for the owner only, and a double tap is one draft', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/shelf`)).status, 403);
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/draft`, { method: 'POST' })).status, 403);
    assert.equal((await (await fetch(`${base}/shopkeeper/etsy/shelf`)).json()).shelf[0].listingId, 900);
    const send = () => fetch(`${base}/shopkeeper/etsy/draft`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Bat', description: 'One bat.', tags: ['bat'], price: '4.50', quantity: 3, likeListingId: 900, state: 'active' }) });
    let open!: () => void; gate = new Promise<void>(resolve => { open = resolve; });
    const first = send(); await new Promise(resolve => setTimeout(resolve, 60));
    const second = await send();
    assert.equal(second.status, 409);
    open();
    const done = await first;
    assert.equal(done.status, 200); assert.equal((await done.json()).saved.listingId, 4242);
    assert.equal(draftsSent.length, 1);
    assert.deepEqual(Object.keys(draftsSent[0]).sort(), ['description', 'likeListingId', 'price', 'quantity', 'tags', 'title'], 'only the six things it asks for go on, never a state');
  });
  it('hangs a picture on a draft for the owner only, and wants a picture', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/draft/4242/picture`, { method: 'POST' })).status, 403);
    const none = await fetch(`${base}/shopkeeper/etsy/draft/4242/picture`, { method: 'POST', body: new FormData() });
    assert.equal(none.status, 400); assert.equal(picturesHung.length, 0);
    const body = new FormData();
    body.append('art', new Blob([new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 3, background: '#c08' } }).png().toBuffer())], { type: 'image/png' }), 'bat.png');
    const res = await fetch(`${base}/shopkeeper/etsy/draft/4242/picture`, { method: 'POST', body });
    assert.equal(res.status, 200); assert.deepEqual((await res.json()).picture, { listingId: 4242, imageId: 5 });
    assert.equal(picturesHung.length, 1); assert.equal(picturesHung[0].id, '4242'); assert.ok(picturesHung[0].bytes > 0);
    assert.equal(picturesHung[0].place, 'first', 'her art itself goes first');
    const mock = new FormData(); mock.append('place', 'last');
    mock.append('art', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), 'mockup.jpg');
    assert.equal((await fetch(`${base}/shopkeeper/etsy/draft/4242/picture`, { method: 'POST', body: mock })).status, 200);
    assert.equal(picturesHung[1].place, 'last', 'a booth mockup goes after');
  });
  it('takes a booth picture for the owner only: a ticket now, the picture when it is ready, and nothing sent to Etsy', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/booth/shot`, { method: 'POST' })).status, 403);
    assert.equal((await fetch(`${closedBase}/shopkeeper/booth/shot/job_7`)).status, 403);
    assert.equal((await fetch(`${closedBase}/shopkeeper/booth/picture/mock.jpg`)).status, 403);
    const state = await (await fetch(`${base}/shopkeeper`)).json();
    assert.deepEqual(state.booth, { scenes: ['paper', 'laptop', 'mat', 'linen', 'surprise'], kinds: ['sticker', 'holo', 'print', 'bookmark'], note: 200 });
    const ask = (scene?: string, kind?: string, art = true, note?: string) => {
      const body = new FormData();
      if (scene) body.append('scene', scene); if (kind) body.append('kind', kind); if (note) body.append('note', note);
      if (art) body.append('art', new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' }), 'art.png');
      return fetch(`${base}/shopkeeper/booth/shot`, { method: 'POST', body });
    };
    const none = await ask('paper', 'sticker', false);
    assert.equal(none.status, 400); assert.match((await none.json()).error, /Set your art down/);
    assert.equal((await ask('desk', 'sticker')).status, 400); assert.equal((await ask('paper', 'mug')).status, 400); assert.equal((await ask()).status, 400);
    assert.equal(shotsAsked.length, 0, 'nothing is asked of the picture maker for a bad ask');
    const before = { drafts: draftsSent.length, hung: picturesHung.length };
    const res = await ask('laptop', 'holo', true, 'extra sparkly');
    assert.equal(res.status, 202); assert.deepEqual(await res.json(), { job: { id: 'job_7', scene: 'laptop', kind: 'holo' } });
    assert.deepEqual(shotsAsked, [{ scene: 'laptop', kind: 'holo', note: 'extra sparkly', bytes: 4 }]);
    assert.equal((await ask('surprise')).status, 202); assert.equal(shotsAsked[1].kind, 'sticker', 'a sticker when she names no kind');
    assert.deepEqual(await (await fetch(`${base}/shopkeeper/booth/shot/job_7`)).json(), { progress: { state: 'developing' } });
    boothState = { state: 'ready', filename: 'mock.jpg' };
    assert.deepEqual(await (await fetch(`${base}/shopkeeper/booth/shot/job_7`)).json(), { progress: { state: 'ready', filename: 'mock.jpg' } });
    assert.equal((await fetch(`${base}/shopkeeper/booth/shot/job_other`)).status, 404);
    writeFileSync(join(directory, 'mock.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xd9])); writeFileSync(join(directory, 'private.jpg'), Buffer.from([1]));
    const picture = await fetch(`${base}/shopkeeper/booth/picture/mock.jpg`);
    assert.equal(picture.status, 200); assert.deepEqual([...new Uint8Array(await picture.arrayBuffer())], [0xff, 0xd8, 0xff, 0xd9]);
    for (const bad of ['private.jpg', '..%2Fmock.jpg', 'missing.jpg', '.env']) assert.equal((await fetch(`${base}/shopkeeper/booth/picture/${bad}`)).status, 404, bad);
    assert.deepEqual({ drafts: draftsSent.length, hung: picturesHung.length }, before, 'the booth sends nothing to Etsy');
  });
  it('grades the whole shelf worst first for the owner only, and asks Etsy for a title idea', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/shelf-check`)).status, 403);
    assert.equal((await fetch(`${closedBase}/shopkeeper/etsy/listing/901/suggested-title`)).status, 403);
    const res = await fetch(`${base}/shopkeeper/etsy/shelf-check`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.listings.map((l: any) => [l.listingId, l.grade]), [[901, 'weak'], [900, 'strong']]);
    assert.match(body.listings[0].fix, /^It has 1 of 13 tags/); assert.ok(body.listings[0].also.length >= 3);
    assert.equal(body.listings[0].thumb, 'https://i.etsystatic.com/a.jpg');
    assert.ok(body.listings.every((l: any) => !('description' in l)), 'her whole descriptions stay in the house');
    assert.equal(typeof body.checkedAt, 'number');
    assert.deepEqual(await (await fetch(`${base}/shopkeeper/etsy/listing/901/suggested-title`)).json(), { suggested: 'Full Moon Clipart' });
    assert.deepEqual(await (await fetch(`${base}/shopkeeper/etsy/listing/900/suggested-title`)).json(), { suggested: null });
    assert.deepEqual(titlesAsked, ['901', '900']);
    assert.equal((await (await fetch(`${base}/shopkeeper`)).json()).shelfCheck, true);
  });
  it('writes a listing from her words', async () => {
    answer = JSON.stringify(good);
    const response = await write('moth sticker sheet, six stickers');
    assert.equal(response.status, 200);
    const { listing } = await response.json();
    assert.equal(listing.title, good.title); assert.equal(listing.tags.length, 13); assert.equal(listing.strength, 'strong');
    assert.match(seen, /moth sticker sheet, six stickers/); assert.match(seen, /set down no picture/);
  });
  it('keeps a looking copy of her art and tells the writer where it is', async () => {
    const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#f7b6d2' } }).png().toBuffer();
    assert.equal((await write('', png)).status, 200);
    const kept = readdirSync(directory).filter(name => name.startsWith('art-'));
    assert.equal(kept.length, 1);
    assert.ok(seen.includes(join(directory, kept[0])));
    const meta = await sharp(join(directory, kept[0])).metadata();
    assert.equal(meta.width, 1400);
  });
  it('asks for something when she gives nothing, and refuses a file that is not a picture', async () => {
    assert.equal((await write('')).status, 400);
    assert.equal((await write('a thing', new TextEncoder().encode('not a picture'))).status, 400);
  });
  it('says so plainly when the answer is not a listing', async () => {
    answer = 'sure thing!';
    const response = await write('a thing');
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /Nothing was saved/);
  });
  it('drops tags Etsy would refuse instead of passing them on', () => {
    const listing = parseListing(JSON.stringify({ ...good, tags: [...tags13.slice(0, 10), 'this tag is far too long for etsy', 'MOTH STICKER 0', 'fine tag', 'another fine tag', 'one more', 'and a 14th'] }));
    assert.ok(listing.tags.every(tag => tag.length <= 20));
    assert.equal(new Set(listing.tags).size, listing.tags.length);
    assert.equal(listing.tags.length, 13);
    assert.throws(() => parseListing(JSON.stringify({ ...good, title: 'x'.repeat(141) })));
    assert.throws(() => parseListing(JSON.stringify({ ...good, tags: ['one', 'two'] })));
  });
  it('keeps the numbers she looked up, for the owner only, and hands them to the writer', async () => {
    assert.equal((await fetch(`${closedBase}/shopkeeper/numbers`)).status, 403);
    assert.equal((await fetch(`${closedBase}/shopkeeper/numbers`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tag: 'moth stickers', searches: 5 }) })).status, 403);
    const put = (body: object) => fetch(`${base}/shopkeeper/numbers`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.deepEqual((await (await fetch(`${base}/shopkeeper/numbers`)).json()).numbers, {});
    const first = await put({ tag: '  Moth   STICKERS ', searches: 1240, listings: 9000 });
    assert.equal(first.status, 200);
    assert.deepEqual((await first.json()).numbers['moth stickers'], { searches: 1240, listings: 9000, at: 1000 });
    await put({ tag: 'bug decal', searches: 12 });
    // Not numbers, and a tag Etsy would refuse: nothing is written down.
    for (const bad of [{ tag: 'moth stickers', searches: 'lots' }, { tag: 'moth stickers', searches: -1 }, { tag: 'moth stickers', searches: 1.5 }, { tag: 'moth stickers', searches: 5, listings: 'many' }, { tag: 'x'.repeat(21), searches: 5 }, { searches: 5 }])
      assert.equal((await put(bad)).status, 400, JSON.stringify(bad));
    assert.equal(numbers.read()['moth stickers'].searches, 1240);
    answer = JSON.stringify(good);
    const wrote = await write('six moths, holographic vinyl');
    assert.equal(wrote.status, 200, await wrote.text());
    assert.match(seen, /"moth stickers" 1240\/9000/); assert.match(seen, /"bug decal" 12/); assert.match(seen, /never state or guess a number/);
    // Rubbing one out.
    const gone = await (await put({ tag: 'bug decal', searches: null })).json();
    assert.deepEqual(Object.keys(gone.numbers), ['moth stickers']);
    assert.equal((await (await fetch(`${base}/shopkeeper`)).json()).numbers, true);
  });
  it('reads a spoiled notebook as empty and keeps only the newest numbers', () => {
    const store = new Map<string, string>([[TAG_NUMBERS_KEY, 'not json']]); let t = 1;
    const deps: NumbersDeps = { note: key => store.get(key), write: (key, value) => { store.set(key, value); }, now: () => t++ };
    assert.deepEqual(readTagNumbers(deps), {});
    store.set(TAG_NUMBERS_KEY, JSON.stringify({ 'good tag': { searches: 4, at: 1 }, 'bad': { searches: 'x' }, ['y'.repeat(30)]: { searches: 2 }, __proto__x: 5 }));
    assert.deepEqual(Object.keys(readTagNumbers(deps)), ['good tag']);
    for (let i = 0; i < 405; i++) setTagNumber(`tag ${i}`, i, null, deps);
    const book = readTagNumbers(deps);
    assert.equal(Object.keys(book).length, 400); assert.ok(book['tag 404']); assert.equal(book['tag 0'], undefined); assert.equal(book['good tag'], undefined);
    assert.doesNotMatch(listingPrompt('a mug', null), /looked these phrases up/);
  });
  it('tells the writer to keep her shop voice clean and invent nothing', () => {
    const prompt = listingPrompt('a mug', null);
    assert.match(prompt, /no cursing/); assert.match(prompt, /never invent/);
  });
});
