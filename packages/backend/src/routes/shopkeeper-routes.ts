import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import type Database from 'better-sqlite3';
import { basename, join } from 'node:path';
import { existsSync } from 'node:fs';
import { webRestOwner } from '../middleware/owner.js';
import { getConfig, getDb } from '../services/db.js';
import { getSecret } from '../services/secrets.js';
import { EtsyError, addDraftPicture, beginEtsyConnect, disconnectEtsy, etsyConnected, etsyHalvesMatch, etsyGlance, etsyOrders, etsyShelf, etsyShelfReadings, etsyShop, etsySuggestedTitle, finishEtsyConnect, saveEtsyDraft, type EtsyShelfReading, type EtsyDraftInput, type EtsyDraftSaved, type EtsyGlance, type EtsyOrder, type EtsyShelfItem, type EtsyShop } from '../services/etsy.js';
import { freshSales, salesSeen } from '../services/shop-bell.js';
import { gradeShelf } from '../services/shelf-check.js';
import { BOOTH_KINDS, BOOTH_NOTE_MAX, BOOTH_SCENES, BoothError, boothOwns, boothProgress, isBoothKind, isBoothScene, startBoothShot, type BoothJob, type BoothKind, type BoothProgress, type BoothScene } from '../services/mockup-booth.js';
import {
  SHOP_VOICE_KEY, ShopkeeperError, draftListing, keepArtForLooking, readTagNumbers, setTagNumber, LISTING_ART_MAX_BYTES, LISTING_TAGS, LISTING_TAG_MAX, LISTING_TITLE_MAX, LISTING_WORDS_MAX,
  type ListingRunner, type TagNumbers,
} from '../services/shopkeeper.js';

export interface ShopkeeperRouteOptions {
  ownerForRequest?: typeof webRestOwner; db?: () => Database.Database; runner?: ListingRunner; directory?: string;
  hasKey?: (name: string) => boolean;
  etsy?: Partial<EtsyDoor>;
  /** Her tag notebook. Tests hand in their own so nothing touches the house's. */
  /** How many shop asks a minute. The house keeps 12; tests need room. */
  perMinute?: number;
  numbers?: { read: () => TagNumbers; set: (tag: unknown, searches: unknown, listings: unknown) => TagNumbers };
  /** The booth's camera: the house's picture maker. Tests hand in their own so no picture is really made. */
  booth?: {
    start: (art: Buffer, ask: { scene: BoothScene; kind: BoothKind; note?: unknown; seed?: unknown }) => Promise<BoothJob>;
    progress: (id: string) => Promise<BoothProgress | null>; owns: (filename: string) => Promise<boolean>; galleryDir: () => Promise<string>;
  };
}
export interface EtsyDoor {
  begin: (redirectUri: string) => string; finish: (state: string, code: string) => Promise<EtsyShop>; disconnect: () => void;
  connected: () => boolean; shop: () => EtsyShop | null; halvesMatch: () => boolean; glance: () => Promise<EtsyGlance>;
  shelf: () => Promise<EtsyShelfItem[]>; saveDraft: (input: EtsyDraftInput) => Promise<EtsyDraftSaved>;
  addPicture: (listingId: unknown, data: Buffer, place?: 'first' | 'last') => Promise<{ listingId: number; imageId: number | null }>;
  orders: () => Promise<EtsyOrder[]>; fresh: () => number[]; heard: () => void;
  readings: () => Promise<EtsyShelfReading[]>; suggestedTitle: (listingId: unknown) => Promise<string | null>;
}
const houseDoor: EtsyDoor = {
  begin: uri => beginEtsyConnect(uri), finish: (state, code) => finishEtsyConnect(state, code), disconnect: () => disconnectEtsy(),
  connected: () => etsyConnected(), shop: () => etsyShop(), halvesMatch: () => etsyHalvesMatch(), glance: () => etsyGlance(),
  shelf: () => etsyShelf(), saveDraft: input => saveEtsyDraft(input), addPicture: (listingId, data, place) => addDraftPicture(listingId, data, undefined, place),
  orders: () => etsyOrders(), fresh: () => freshSales(), heard: () => salesSeen(),
  readings: () => etsyShelfReadings(), suggestedTitle: listingId => etsySuggestedTitle(listingId),
};

/** Where Etsy sends her back. It has to match, letter for letter, the callback
 * address she saves on her app at etsy.com/developers. */
export function etsyRedirectUri(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return `${forwarded === 'https' ? 'https' : req.protocol}://${req.get('host')}/api/auth/etsy/callback`;
}
const page = (title: string, line: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font:17px system-ui;padding:36px 28px;background:#111;color:#fff"><h1 style="font-size:24px">${title}</h1><p>${line}</p></body>`;
const plain = (text: string) => text.replace(/[<>&"']/g, '');

/** Etsy returns through a browser that may not carry the house's session
 * cookie. The random, single-use, ten-minute state made by the owner-only
 * connect route is the authorization for this one callback. Mounted before
 * the app's auth wall; everything else about Etsy stays behind it. */
export function createEtsyCallbackRoutes(door: Partial<EtsyDoor> = {}): Router {
  const router = Router(), finish = door.finish ?? houseDoor.finish;
  const limiter = rateLimit({ windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  router.get('/auth/etsy/callback', limiter, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const state = typeof req.query.state === 'string' ? req.query.state : '', code = typeof req.query.code === 'string' ? req.query.code : '';
      if (!state || !code) throw new EtsyError(req.query.error === 'access_denied' ? 'You said no on Etsy, so nothing was connected.' : 'Etsy came back without a code. Start again from the shop.', 400);
      const shop = await finish(state, code);
      res.type('html').send(page('The shop is connected', `Virelle can see <b>${plain(shop.shopName)}</b> now. Close this page and go back to the house.`));
    } catch (error) {
      res.status(400).type('html').send(page('Not connected', plain(error instanceof EtsyError ? error.message : 'Something went wrong on the way back from Etsy. Nothing was connected.')));
    }
  });
  return router;
}

/** The Shopkeeper: her Etsy back room. Owner-only. Tonight: the Writer. */
export function createShopkeeperRoutes(options: ShopkeeperRouteOptions = {}): Router {
  const router = Router(), ownerForRequest = options.ownerForRequest ?? webRestOwner;
  const db = options.db ?? getDb, hasKey = options.hasKey ?? ((name: string) => Boolean(getSecret(name)));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: LISTING_ART_MAX_BYTES, files: 1, fields: 4, fieldSize: 4096 } });
  const limiter = rateLimit({ windowMs: 60_000, max: options.perMinute ?? 12, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  // Looking at the counter has its own allowance, so a few looks never use up the writer's.
  const counterLimiter = rateLimit({ windowMs: 60_000, max: 12, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  const door: EtsyDoor = { ...houseDoor, ...options.etsy };
  // What the writer is told about the shop: its name once connected, and how it sounds (config `shopkeeper.voice`).
  const shopSelf = () => {
    try { return { shop: door.connected() ? door.shop()?.shopName ?? '' : '', voice: getConfig(SHOP_VOICE_KEY) ?? '' }; } catch { return {}; }
  };
  const numbers = options.numbers ?? { read: () => readTagNumbers(), set: (tag: unknown, searches: unknown, listings: unknown) => setTagNumber(tag, searches, listings) };
  const numbersLimiter = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  let writing = false;
  const fail = (res: Response, error: unknown): void => {
    if (error instanceof ShopkeeperError || error instanceof EtsyError || error instanceof BoothError) res.status(error.status).json({ error: error.message });
    else res.status(500).json({ error: 'The shop had trouble with that. Nothing was changed.' });
  };
  router.use('/shopkeeper', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try { ownerForRequest(req); } catch { res.status(403).json({ error: 'owner_session_required' }); return; }
    next();
  });
  // What the room can do right now. Key slots are reported as held or not, never their values.
  router.get('/shopkeeper', (req, res) => {
    try {
      const connected = door.connected();
      res.json({
        writer: true, drafts: true, pictures: true, counter: true, numbers: true, shelfCheck: true,
        booth: { scenes: BOOTH_SCENES, kinds: BOOTH_KINDS, note: BOOTH_NOTE_MAX },
        etsy: {
          keystring: hasKey('etsy_keystring'), sharedSecret: hasKey('etsy_shared_secret'), sameInBoth: door.halvesMatch(),
          connected, shopName: connected ? door.shop()?.shopName ?? null : null, callback: etsyRedirectUri(req),
        },
        limits: { title: LISTING_TITLE_MAX, tags: LISTING_TAGS, tag: LISTING_TAG_MAX, words: LISTING_WORDS_MAX, artBytes: LISTING_ART_MAX_BYTES },
      });
    } catch (error) { fail(res, error); }
  });
  // The address of Etsy's own "allow" page. Nothing is connected until she taps allow there.
  router.post('/shopkeeper/etsy/connect', limiter, (req, res) => {
    try { res.json({ url: door.begin(etsyRedirectUri(req)), callback: etsyRedirectUri(req) }); } catch (error) { fail(res, error); }
  });
  // Forgets the token in this house. Her shop and her app on Etsy are untouched.
  router.post('/shopkeeper/etsy/disconnect', limiter, (_req, res) => {
    try { door.disconnect(); res.json({ ok: true, connected: false }); } catch (error) { fail(res, error); }
  });
  // Her tag notebook: search numbers she looked up on Etsy and typed in. It
  // lives in this house only; nothing here asks Etsy anything or touches her shop.
  router.get('/shopkeeper/numbers', numbersLimiter, (_req, res) => {
    try { res.json({ numbers: numbers.read() }); } catch (error) { fail(res, error); }
  });
  router.put('/shopkeeper/numbers', numbersLimiter, (req, res) => {
    try { const b = req.body ?? {}; res.json({ numbers: numbers.set(b.tag, b.searches, b.listings) }); } catch (error) { fail(res, error); }
  });
  // Two numbers read from her shop. Reads only; nothing on Etsy changes.
  router.get('/shopkeeper/etsy/glance', limiter, async (_req, res) => {
    try { res.json(await door.glance()); } catch (error) { fail(res, error); }
  });
  // The counter: paid orders still waiting on her, and which sales the bell
  // rang for since she last looked. Reads only; a first name is the only
  // thing about a buyer that ever leaves Etsy.
  router.get('/shopkeeper/etsy/orders', counterLimiter, async (_req, res) => {
    try { res.json({ orders: await door.orders(), fresh: door.fresh() }); } catch (error) { fail(res, error); }
  });
  // She has looked at the counter: nothing on it is new any more. Changes nothing on Etsy.
  router.post('/shopkeeper/etsy/orders/heard', counterLimiter, (_req, res) => {
    try { door.heard(); res.json({ ok: true }); } catch (error) { fail(res, error); }
  });
  // The shelf check: every listing she has up, graded against Etsy's own
  // advice, worst first. It reads her shop and her tag notebook; it changes
  // nothing anywhere. One at a time, since it is the biggest read in the room.
  let checking = false;
  router.get('/shopkeeper/etsy/shelf-check', counterLimiter, async (_req, res) => {
    if (checking) { res.status(409).json({ error: 'The shelf is already being checked. Give it a moment.' }); return; }
    checking = true;
    try { res.json({ listings: gradeShelf(await door.readings(), numbers.read()), checkedAt: Date.now() }); } catch (error) { fail(res, error); }
    finally { checking = false; }
  });
  // Etsy's own idea for one listing's title, when it has one. Reads only.
  router.get('/shopkeeper/etsy/listing/:listingId/suggested-title', counterLimiter, async (req, res) => {
    try { res.json({ suggested: await door.suggestedTitle(req.params.listingId) }); } catch (error) { fail(res, error); }
  });
  // Her listings that are up, for the "list it like" chooser. Reads only.
  router.get('/shopkeeper/etsy/shelf', limiter, async (_req, res) => {
    try { res.json({ shelf: await door.shelf() }); } catch (error) { fail(res, error); }
  });
  // The one route that writes to her shop: it adds a single draft. Never a
  // publish, an edit or a delete. One at a time, so a double tap is one draft.
  let saving = false;
  router.post('/shopkeeper/etsy/draft', limiter, async (req, res) => {
    if (saving) { res.status(409).json({ error: 'A draft is already on its way to Etsy. Give it a moment.' }); return; }
    saving = true;
    try {
      const b = req.body ?? {};
      res.json({ saved: await door.saveDraft({ title: b.title, description: b.description, tags: b.tags, price: b.price, quantity: b.quantity, likeListingId: b.likeListingId }) });
    } catch (error) { fail(res, error); }
    finally { saving = false; }
  });
  // Hangs her picture on a draft she just made. Drafts in her own shop only;
  // the door refuses anything that is up. One at a time.
  let hanging = false;
  router.post('/shopkeeper/etsy/draft/:listingId/picture', limiter, (req, res) => {
    if (hanging) { res.status(409).json({ error: 'A picture is already on its way to Etsy. Give it a moment.' }); req.resume(); return; }
    hanging = true;
    upload.single('art')(req, res, async error => {
      try {
        if (error) {
          const tooBig = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
          throw new ShopkeeperError(tooBig ? `That picture is over ${Math.round(LISTING_ART_MAX_BYTES / (1024 * 1024))} MB. Try a smaller export.` : 'That upload did not arrive whole. Try again.', tooBig ? 413 : 400);
        }
        if (!req.file) throw new ShopkeeperError('No picture arrived.');
        // A mockup from the booth goes after the photos already there; her art itself goes first.
        const hung = await door.addPicture(req.params.listingId, req.file.buffer, req.body?.place === 'last' ? 'last' : 'first');
        if (!res.destroyed) res.json({ picture: hung });
      } catch (failure) { if (!res.destroyed) fail(res, failure); }
      finally { hanging = false; }
    });
  });
  // The mockup booth: her art handed to the house's picture maker as the
  // reference, with a prompt dealt from her family, so every picture is a
  // different realistic photo. It takes a minute or two, so asking returns a
  // ticket and the phone asks about it. Nothing here talks to Etsy.
  const booth = options.booth ?? {
    start: (art: Buffer, ask: { scene: BoothScene; kind: BoothKind; note?: unknown; seed?: unknown }) => startBoothShot(art, ask),
    progress: (id: string) => boothProgress(id), owns: (filename: string) => boothOwns(filename),
    galleryDir: async () => (await import('../services/image-gen.js')).GALLERY_DIR,
  };
  const boothLimiter = rateLimit({ windowMs: 60_000, max: options.perMinute ?? 6, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  const boothAskLimiter = rateLimit({ windowMs: 60_000, max: 90, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  router.post('/shopkeeper/booth/shot', boothLimiter, (req, res) => {
    upload.single('art')(req, res, async error => {
      try {
        if (error) {
          const tooBig = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
          throw new ShopkeeperError(tooBig ? `That picture is over ${Math.round(LISTING_ART_MAX_BYTES / (1024 * 1024))} MB. Try a smaller export.` : 'That upload did not arrive whole. Try again.', tooBig ? 413 : 400);
        }
        if (!req.file) throw new ShopkeeperError('Set your art down first.');
        const scene = req.body?.scene, kind = req.body?.kind ?? 'sticker';
        if (!isBoothScene(scene)) throw new ShopkeeperError('The booth has no scene by that name.');
        if (!isBoothKind(kind)) throw new ShopkeeperError('The booth does not know that kind of thing.');
        const job = await booth.start(req.file.buffer, { scene, kind, note: req.body?.note, seed: req.body?.seed });
        if (!res.destroyed) res.status(202).json({ job: { id: job.id, scene: job.scene, kind: job.kind } });
      } catch (failure) { if (!res.destroyed) fail(res, failure); }
    });
  });
  router.get('/shopkeeper/booth/shot/:id', boothAskLimiter, async (req, res) => {
    try {
      const progress = await booth.progress(String(req.params.id));
      if (!progress) { res.status(404).json({ error: 'The booth has no picture by that ticket. Take it again.' }); return; }
      res.json({ progress });
    } catch (error) { fail(res, error); }
  });
  // A finished picture, only if the booth made it.
  router.get('/shopkeeper/booth/picture/:filename', boothAskLimiter, async (req, res) => {
    try {
      const filename = String(req.params.filename);
      if (basename(filename) !== filename || !/^[\w.-]{1,200}$/.test(filename) || !(await booth.owns(filename))) { res.status(404).json({ error: 'That picture is not in the booth.' }); return; }
      const file = join(await booth.galleryDir(), filename);
      if (!existsSync(file)) { res.status(404).json({ error: 'That picture is gone from the gallery.' }); return; }
      res.sendFile(file, { dotfiles: 'deny' });
    } catch (error) { fail(res, error); }
  });
  router.post('/shopkeeper/listing', limiter, (req, res) => {
    if (writing) { res.status(409).json({ error: 'One listing is already being written. Give it a moment.' }); req.resume(); return; }
    writing = true;
    upload.single('art')(req, res, async error => {
      try {
        if (error) {
          const tooBig = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
          throw new ShopkeeperError(tooBig ? `That picture is over ${Math.round(LISTING_ART_MAX_BYTES / (1024 * 1024))} MB. Try a smaller export.` : 'That upload did not arrive whole. Try again.', tooBig ? 413 : 400);
        }
        const artPath = req.file ? await keepArtForLooking(req.file.buffer, options.directory) : null;
        const listing = await draftListing(db(), req.body?.words, artPath, options.runner, undefined, numbers.read(), shopSelf());
        if (!res.destroyed) res.json({ listing });
      } catch (failure) { if (!res.destroyed) fail(res, failure); }
      finally { writing = false; }
    });
  });
  return router;
}
