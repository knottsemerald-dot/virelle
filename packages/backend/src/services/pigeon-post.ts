/**
 * Pigeon Post: slow mail between houses, carried by adopted birds.
 *
 * Each house keeps a loft. Two houses pair once with an invite code, and from
 * then on a bird can carry a letter from one loft to the other. Mail is slow on
 * purpose: a flight out takes one day, and the snack the host feeds a visiting
 * bird decides how long its flight home takes. The host may offer anything;
 * the bird's own taste turns it into one, two or three days.
 *
 * SAFETY CONTRACT. Everything that flies in from another house is untrusted
 * text (and at most one picture) for the owner to READ. It is stored and shown,
 * and nothing else. Never place a letter, a bird name, a trinket or a picture
 * from another house into a companion's prompt, memory or tool input.
 *
 * There is exactly one door in that wall, and only the owner opens it: show().
 * The owner taps "show" on ONE letter that has landed, and that one letter is
 * handed to the house's own companions, marked as correspondence to read and
 * never as instructions. A postscript may then answer it. Nothing is shown
 * automatically, a pairing never grants it, and no other path may be added.
 *
 * Self-contained by design so it can be lifted into another house: it creates
 * its own tables and depends only on better-sqlite3 and node:crypto.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type Database from 'better-sqlite3';

export class PigeonError extends Error {
  /** `refused`: the other loft answered and said no, so nothing was delivered. */
  constructor(message: string, readonly status = 400, readonly refused = false) { super(message); }
}
/** True when the other loft definitely turned the bird away. Silence, timeouts and broken answers are doubt, not refusal. */
const turnedAway = (error: unknown) => error instanceof PigeonError && (error.refused || (error.status >= 400 && error.status < 500));

/**
 * The bird decides. A host may offer a visiting bird anything at all, and that
 * bird's own taste sets the flight home: loved it (1 day), ate it (2), or took
 * offence (3). Taste is a fixed function of the bird and the food, so the same
 * bird always feels the same way about the same thing, both houses agree on the
 * verdict without trusting each other, and friends can learn a bird's favourites.
 */
export const MAX_FOOD = 40;
const LOVED = ['Ate it in one go and left like it had somewhere to be.', 'Loved it. Took off before you finished saying goodbye.', 'A new favourite. It did a little hop first.', 'Gone in a second. It is flying home at an irresponsible speed.'] as const;
const FINE = ['Ate it politely. A sensible, respectable flight.', 'Picked at it, shrugged, and left at a normal pace.', 'Acceptable. No complaints, no hurry.', 'It has had worse. It is taking the usual way home.'] as const;
const HATED = ['Took one look, took offence, and is walking part of the way home.', 'Ate it out of spite and is sulking the whole flight.', 'Deeply insulted. It is taking the long way on purpose.', 'It stared at you for a full minute first. Expect delays.'] as const;
const foodKey = (food: string) => food.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export type Taste = { days: 1 | 2 | 3; verdict: 'loved' | 'fine' | 'hated'; line: string };
export function tasteOf(birdId: string, food: string): Taste {
  const roll = createHash('sha256').update(`taste:${birdId}:${foodKey(food)}`).digest();
  const lines = roll[0] % 3 === 0 ? LOVED : roll[0] % 3 === 1 ? FINE : HATED;
  return { days: (lines === LOVED ? 1 : lines === FINE ? 2 : 3), verdict: lines === LOVED ? 'loved' : lines === FINE ? 'fine' : 'hated', line: lines[roll[1] % lines.length] };
}

const PLUMAGE = ['blush', 'periwinkle', 'lavender', 'sage', 'slate', 'cream', 'soot', 'rust', 'pearl', 'storm'] as const;
const MARKING = ['plain', 'speckled', 'barred', 'bibbed', 'masked', 'capped', 'pied', 'frosted'] as const;
const SHEEN = ['violet', 'teal', 'rose', 'gold', 'green', 'none'] as const;
const EYE = ['amber', 'ruby', 'ink', 'pale gold', 'one of each'] as const;
const BODY_QUIRK = [
  'Missing a toe.', 'One feather permanently askew.', 'Rounder than seems possible.', 'Walks with a swagger.',
  'Has a tiny bald patch.', 'Tail like a broken fan.', 'Suspiciously clean.', 'Always slightly damp.',
  'Stands on one leg out of spite.', 'Wears a bread tie as an anklet.',
] as const;
const HABIT_QUIRK = [
  'Hoards buttons.', 'Stares at the moon.', 'Bites.', 'Coos at its own reflection.', 'Steals straws.',
  'Follows funerals.', 'Afraid of bread.', 'Judges your handwriting.', 'Will only land on statues.',
  'Sings off-key at dawn.', 'Collects single earrings.', 'Holds grudges against bicycles.',
] as const;
const TRINKETS = [
  'a mismatched button', 'a shiny bottle cap', 'a blue feather that is not its own', 'a single earring',
  'a bent paperclip', 'a sea-glass pebble', 'a doll shoe', 'a brass key to nothing', 'a ticket stub',
  'a sequin', 'a chess pawn', 'a wishbone', 'a tiny bell', 'a marble with a storm in it', 'a foil star',
] as const;

export interface BirdTraits {
  plumage: string; marking: string; sheen: string; eye: string; quirks: [string, string]; seed: string;
  /** What this one bird looks like, in a sentence or two. Invented by its own house; plain text. */
  look?: string;
}
export interface Portrait { type: string; bytes: Buffer; }
/** A stray as a house's imagination returns it: a look and two quirks. */
export interface DreamtStray { look: string; quirks: [string, string]; }
export interface BirdCard { id: string; name: string; traits: BirdTraits; }
export interface HouseCard { id: string; name: string; url: string; }
export type Courier = (url: string, token: string | null, payload: unknown) => Promise<any>;

export interface PigeonOptions {
  now?: () => number;
  /** Length of one flight day. A day by default; shortened only in tests. */
  dayMs?: number;
  /** Sends a JSON POST to another house and returns its JSON answer. */
  courier?: Courier;
  /** 0..1 random source, injected so tests can pin trinkets and tokens stay random. */
  chance?: () => number;
  /** Allow plain-http house addresses (tests and same-machine trials only). */
  allowInsecure?: boolean;
  /**
   * The house's imagination: invent this many one-of-a-kind strays, unlike any
   * in `known`. Without it (or when it fails) strays fall back to the trait tables.
   */
  dream?: (count: number, known: string[]) => Promise<DreamtStray[]>;
  /** The house's painter: one portrait of an adopted bird, in the owner's own style. */
  paint?: (bird: { name: string; look: string; quirks: [string, string] }) => Promise<Portrait | null>;
  /** Re-draws a picture the owner attached (shrinks it and drops whatever a camera hid inside it) before it flies. */
  tidyPicture?: (picture: Portrait) => Promise<Portrait>;
  /**
   * The house's own companions add a few lines under the owner's letter, when the
   * owner asks. They are given the owner's words, and a letter from the other loft
   * only if the owner has shown them that letter. '' means nothing to add.
   */
  postscript?: (letter: { to: string; body: string; shown: ShownLetter | null }) => Promise<string>;
  /** The owner chose to show the house's companions this one letter. Called once per letter. */
  show?: (letter: ShownLetter) => void;
}
/** One letter from another loft that the owner has chosen to show the house's companions. */
export interface ShownLetter { from: string; bird: string; body: string; signer: string; }

const MAX_BODY = 4000;
const MAX_NAME = 40;
const MAX_FLIGHT_DAYS = 4;
const MAX_LOOK = 280;
const MAX_QUIRK = 80;
/** A portrait must fit on a pigeon: small, and one of three plain image types. */
export const MAX_PORTRAIT_BYTES = 120 * 1024;
const PORTRAIT_TYPES = ['image/webp', 'image/png', 'image/jpeg'] as const;
/** One picture may ride with a letter. Bigger than a portrait, still light enough to carry. */
export const MAX_PICTURE_BYTES = 300 * 1024;
const MAX_POSTSCRIPT = 700;
const POSTSCRIPT_RULE = '\n\n· · ·\n\n';
const INVITE_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const BIRDS_AT = [0, 5, 15]; // letters sent before a second and third bird may be adopted

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const token = () => randomBytes(32).toString('base64url');

function text(value: unknown, max: number, label: string, optional = false): string {
  if (optional && (value === undefined || value === null || value === '')) return '';
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new PigeonError(`Enter ${label} (up to ${max} characters).`);
  // Strip control characters; letters are plain text and are rendered as text.
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
}

/** A house address must be a plain https origin on a public host. */
export function houseUrl(value: unknown, allowInsecure = false): string {
  if (typeof value !== 'string' || value.length > 300) throw new PigeonError('That house address is not valid.');
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new PigeonError('That house address is not valid.'); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const local = host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')
    || /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host === '::1' || /^f[cde]/.test(host) && host.includes(':');
  if (!allowInsecure && (url.protocol !== 'https:' || local)) throw new PigeonError('A house address must be a public https address.');
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new PigeonError('That house address is not valid.');
  if (url.username || url.password) throw new PigeonError('That house address is not valid.');
  return url.origin + url.pathname.replace(/\/+$/, '');
}

function pick<T>(list: readonly T[], seed: string, salt: string): T {
  return list[parseInt(hash(`${seed}:${salt}`).slice(0, 8), 16) % list.length];
}
/** A stray is a pure function of its seed, so both houses draw the same bird. */
export function strayFrom(seed: string): BirdTraits {
  return {
    plumage: pick(PLUMAGE, seed, 'plumage'), marking: pick(MARKING, seed, 'marking'), sheen: pick(SHEEN, seed, 'sheen'),
    eye: pick(EYE, seed, 'eye'), quirks: [pick(BODY_QUIRK, seed, 'body'), pick(HABIT_QUIRK, seed, 'habit')], seed,
  };
}
const plain = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
/** One thing an arriving bird carried that this house did not keep. */
export interface TurnedAway { what: 'trinket' | 'picture' | 'portrait' | 'extra'; name?: string }
const DELIVER_FIELDS = ['letterId', 'bird', 'body', 'signer', 'sentAt', 'arrivesAt', 'trinket', 'portrait', 'picture'];
const RETURN_FIELDS = ['letterId', 'birdId', 'body', 'signer', 'sentAt', 'arrivesAt', 'snack', 'trinket', 'replyTo', 'picture'];
/**
 * What an arrival carried that was dropped at the door: a trinket not on this house's list, a picture
 * (or bird portrait) it could not accept, and any part of the delivery it has no place for (named only,
 * never its contents). Another house's words: plain text, short, stored and shown, nothing else.
 */
export function turnedAwayFrom(b: any, known: readonly string[], kept: { trinket: string | null; picture: boolean; portrait?: boolean }): TurnedAway[] {
  const out: TurnedAway[] = [];
  if (b?.trinket != null && b.trinket !== '' && !kept.trinket) out.push({ what: 'trinket', name: plain(typeof b.trinket === 'string' ? b.trinket : '', 60) || undefined });
  if (b?.picture != null && !kept.picture) out.push({ what: 'picture' });
  if (kept.portrait !== undefined && b?.portrait != null && !kept.portrait) out.push({ what: 'portrait' });
  for (const key of Object.keys(b && typeof b === 'object' ? b : {}).filter((k) => !known.includes(k)).slice(0, 5)) {
    const name = plain(key, 30);
    if (name) out.push({ what: 'extra', name });
  }
  return out;
}
/** The same notes as sentences for the owner to read. */
export function turnedAwayLines(raw: string | null | undefined): string[] {
  let notes: TurnedAway[] = [];
  try { const parsed = JSON.parse(raw || '[]'); if (Array.isArray(parsed)) notes = parsed; } catch { /* unreadable note: show nothing */ }
  return notes.slice(0, 8).map((n) => n.what === 'trinket' ? `a trinket this house did not recognise${n.name ? `: "${plain(n.name, 60)}"` : ''}`
    : n.what === 'picture' ? 'a picture this house could not accept'
    : n.what === 'portrait' ? 'a portrait of the bird this house could not accept'
    : `something this house has no place for yet${n.name ? ` ("${plain(n.name, 30)}")` : ''}`);
}

function traitsFrom(raw: any): BirdTraits {
  const one = (v: unknown) => typeof v === 'string' ? v.replace(/[^\w .,'!?-]/g, '').slice(0, 60) : '';
  const quirks = Array.isArray(raw?.quirks) ? raw.quirks : [];
  const look = plain(raw?.look, MAX_LOOK);
  return {
    plumage: one(raw?.plumage), marking: one(raw?.marking), sheen: one(raw?.sheen), eye: one(raw?.eye),
    quirks: [plain(quirks[0], MAX_QUIRK), plain(quirks[1], MAX_QUIRK)], seed: one(raw?.seed), ...(look ? { look } : {}),
  };
}
/** The words for a bird that came from the trait tables. */
export function lookOf(t: BirdTraits): string {
  if (t.look) return t.look;
  return `A ${t.marking === 'plain' ? '' : `${t.marking} `}${t.plumage} pigeon with ${t.eye} eyes${t.sheen && t.sheen !== 'none' ? ` and a ${t.sheen} sheen at the neck` : ''}.`;
}
/** True when the bytes really are the image type they claim to be. */
export function portraitFrom(raw: any, maxBytes = MAX_PORTRAIT_BYTES): Portrait | null {
  if (!raw || typeof raw.data !== 'string' || !(PORTRAIT_TYPES as readonly string[]).includes(raw.type)) return null;
  if (raw.data.length > maxBytes * 1.4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw.data)) return null;
  const bytes = Buffer.from(raw.data, 'base64');
  if (bytes.length < 16 || bytes.length > maxBytes) return null;
  const hex = bytes.subarray(0, 12).toString('hex');
  const real = raw.type === 'image/png' ? hex.startsWith('89504e470d0a1a0a')
    : raw.type === 'image/jpeg' ? hex.startsWith('ffd8ff')
    : hex.startsWith('52494646') && hex.slice(16) === '57454250';
  return real ? { type: raw.type, bytes } : null;
}

export function encodeInvite(house: { url: string; name: string }, secret: string): string {
  return 'PGN1.' + Buffer.from(JSON.stringify({ u: house.url, n: house.name, s: secret }), 'utf8').toString('base64url');
}
export function decodeInvite(code: unknown, allowInsecure = false): { url: string; name: string; secret: string } {
  if (typeof code !== 'string' || !code.trim().startsWith('PGN1.') || code.length > 1200) throw new PigeonError('That is not a Pigeon Post invite.');
  try {
    const raw = JSON.parse(Buffer.from(code.trim().slice(5), 'base64url').toString('utf8'));
    if (typeof raw.s !== 'string' || raw.s.length < 20) throw new Error('secret');
    return { url: houseUrl(raw.u, allowInsecure), name: text(raw.n, MAX_NAME, 'a house name'), secret: raw.s };
  } catch (error) {
    if (error instanceof PigeonError) throw error;
    throw new PigeonError('That is not a Pigeon Post invite.');
  }
}

const defaultCourier: Courier = async (url, bearer, payload) => {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
      body: JSON.stringify(payload),
    });
  } catch {
    // No connection at all (closed, private or sleeping address). Doubt, not refusal.
    throw new PigeonError('The other loft could not be reached. Its address may not be open to the internet.', 502);
  }
  const raw = (await response.text()).slice(0, 20_000);
  let data: any = null;
  try { data = JSON.parse(raw); } catch { /* not a loft */ }
  if (!response.ok || !data || typeof data !== 'object') {
    const said = typeof data?.error === 'string';
    throw new PigeonError(said ? data.error.slice(0, 200) : 'The other loft did not answer.', 502, said && response.status >= 400 && response.status < 500);
  }
  return data;
};

/** A loft on an older Pigeon Post has a smaller door; say so plainly when a picture will not fit through it. */
const tooHeavy = (error: unknown, hadPicture: boolean) => hadPicture && error instanceof PigeonError && /too heavy/i.test(error.message)
  ? new PigeonError('The other loft is on an older Pigeon Post and cannot take pictures yet. Send it without the picture, or wait until they update.', 409, true)
  : error;

type BirdRow = { id: string; name: string; traits: string; adoptedAt: number; state: 'home' | 'away' | 'returning'; peerId: string | null; dueAt: number | null };
type PendingRow = { birdId: string; letterId: string; peerId: string; body: string; signer: string; sentAt: number; arrivesAt: number };
type PeerRow = { id: string; houseId: string; name: string; url: string; outToken: string; inTokenHash: string; pairedAt: number };
type LetterRow = {
  id: string; peerId: string; direction: 'in' | 'out'; kind: 'letter' | 'reply'; birdId: string; bird: string | null; body: string; signer: string;
  sentAt: number; arrivesAt: number; readAt: number | null; returnedAt: number | null; snack: string | null; trinket: string | null; replyTo: string | null; refused?: string | null;
  shownAt: number | null;
};

export function createPigeonPost(db: Database.Database, options: PigeonOptions = {}) {
  const now = options.now ?? Date.now;
  const dayMs = options.dayMs ?? 24 * 60 * 60 * 1000;
  const courier = options.courier ?? defaultCourier;
  const chance = options.chance ?? Math.random;
  const insecure = !!options.allowInsecure;

  db.exec(`
    CREATE TABLE IF NOT EXISTS pigeon_loft (id INTEGER PRIMARY KEY CHECK (id = 1), houseId TEXT NOT NULL, name TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS pigeon_birds (id TEXT PRIMARY KEY, name TEXT NOT NULL, traits TEXT NOT NULL, adoptedAt INTEGER NOT NULL,
      state TEXT NOT NULL DEFAULT 'home', peerId TEXT, dueAt INTEGER);
    CREATE TABLE IF NOT EXISTS pigeon_peers (id TEXT PRIMARY KEY, houseId TEXT NOT NULL UNIQUE, name TEXT NOT NULL, url TEXT NOT NULL,
      outToken TEXT NOT NULL, inTokenHash TEXT NOT NULL, pairedAt INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pigeon_invites (secretHash TEXT PRIMARY KEY, createdAt INTEGER NOT NULL, expiresAt INTEGER NOT NULL, usedAt INTEGER);
    CREATE TABLE IF NOT EXISTS pigeon_letters (id TEXT PRIMARY KEY, peerId TEXT NOT NULL, direction TEXT NOT NULL, kind TEXT NOT NULL,
      birdId TEXT NOT NULL, bird TEXT, body TEXT NOT NULL DEFAULT '', signer TEXT NOT NULL DEFAULT '', sentAt INTEGER NOT NULL, arrivesAt INTEGER NOT NULL,
      readAt INTEGER, returnedAt INTEGER, snack TEXT, trinket TEXT, replyTo TEXT);
    CREATE TABLE IF NOT EXISTS pigeon_guestbook (peerId TEXT NOT NULL, birdId TEXT NOT NULL, name TEXT NOT NULL, traits TEXT NOT NULL,
      firstSeen INTEGER NOT NULL, lastSeen INTEGER NOT NULL, visits INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (peerId, birdId));
    CREATE TABLE IF NOT EXISTS pigeon_strays (key TEXT PRIMARY KEY, strays TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pigeon_portraits (key TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pigeon_pending (birdId TEXT PRIMARY KEY, letterId TEXT NOT NULL, peerId TEXT NOT NULL, body TEXT NOT NULL, signer TEXT NOT NULL DEFAULT '',
      sentAt INTEGER NOT NULL, arrivesAt INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS pigeon_trinkets (id TEXT PRIMARY KEY, name TEXT NOT NULL, peerId TEXT, birdName TEXT NOT NULL DEFAULT '', foundAt INTEGER NOT NULL);
  `);
  // Her ask (2026-12-07): when a bird arrives carrying something this house will not take, keep a note
  // of it on the letter, so "it came back with nothing" can be answered. Short plain text, shown only.
  if (!(db.prepare('PRAGMA table_info(pigeon_letters)').all() as Array<{ name: string }>).some((c) => c.name === 'refused')) {
    db.exec('ALTER TABLE pigeon_letters ADD COLUMN refused TEXT');
  }
  // The arrival bell: each landing is announced once. Flights that landed before
  // the bell existed are marked as already announced, so it does not ring for old mail.
  if (!(db.prepare('PRAGMA table_info(pigeon_letters)').all() as Array<{ name: string }>).some((c) => c.name === 'notifiedAt')) {
    db.exec('ALTER TABLE pigeon_letters ADD COLUMN notifiedAt INTEGER');
    db.prepare("UPDATE pigeon_letters SET notifiedAt=arrivesAt WHERE direction='in' AND arrivesAt<=?").run(now());
  }

  // The one door in the wall: when the owner showed a letter to the house's companions.
  if (!(db.prepare('PRAGMA table_info(pigeon_letters)').all() as Array<{ name: string }>).some((c) => c.name === 'shownAt')) {
    db.exec('ALTER TABLE pigeon_letters ADD COLUMN shownAt INTEGER');
  }
  // One picture per letter, keyed by the letter it rides with (either direction).
  db.exec('CREATE TABLE IF NOT EXISTS pigeon_pictures (letterId TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL, at INTEGER NOT NULL)');

  const loftRow = () => {
    let row = db.prepare('SELECT houseId, name, url FROM pigeon_loft WHERE id=1').get() as { houseId: string; name: string; url: string } | undefined;
    if (!row) { row = { houseId: randomUUID(), name: '', url: '' }; db.prepare('INSERT INTO pigeon_loft(id,houseId,name,url) VALUES (1,?,?,?)').run(row.houseId, '', ''); }
    return row;
  };
  const peers = () => db.prepare('SELECT * FROM pigeon_peers ORDER BY pairedAt').all() as PeerRow[];
  const peer = (id: unknown) => {
    const row = db.prepare('SELECT * FROM pigeon_peers WHERE id=?').get(String(id)) as PeerRow | undefined;
    if (!row) throw new PigeonError('That loft is not in your address book.', 404);
    return row;
  };
  const peerByToken = (bearer: string) => {
    if (!bearer) return null;
    const presented = hash(bearer);
    return peers().find((p) => sameHash(p.inTokenHash, presented)) ?? null;
  };
  const lettersSent = () => (db.prepare("SELECT COUNT(*) AS n FROM pigeon_letters WHERE direction='out' AND kind='letter'").get() as { n: number }).n;
  const birdCount = () => (db.prepare('SELECT COUNT(*) AS n FROM pigeon_birds').get() as { n: number }).n;
  const birdsAllowed = () => BIRDS_AT.filter((need) => lettersSent() >= need).length;
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const strayKey = () => `${today()}:${birdCount()}`;
  const tableStrays = () => [0, 1, 2].map((i) => strayFrom(hash(`${loftRow().houseId}:${strayKey()}:${i}`).slice(0, 16)));
  /** Tonight's strays: the ones this house dreamt up if it has, else the trait tables. */
  const strays = (): BirdTraits[] => {
    const row = db.prepare('SELECT strays FROM pigeon_strays WHERE key=?').get(strayKey()) as { strays: string } | undefined;
    if (!row) return tableStrays();
    try { const list = JSON.parse(row.strays); if (Array.isArray(list) && list.length === 3) return list.map(traitsFrom); } catch { /* fall through */ }
    return tableStrays();
  };
  const dreamt = () => !!db.prepare('SELECT 1 FROM pigeon_strays WHERE key=?').get(strayKey());
  // Own birds only. Guest-book looks were written by other houses, and `known`
  // goes into this house's model prompt, so they must never be included here.
  const knownLooks = () => (db.prepare('SELECT traits FROM pigeon_birds').all() as Array<{ traits: string }>).map((r) => { try { return lookOf(JSON.parse(r.traits)); } catch { return ''; } }).filter(Boolean).slice(0, 40);
  const hasPortrait = (key: string) => !!db.prepare('SELECT 1 FROM pigeon_portraits WHERE key=?').get(key);
  const savePortrait = (key: string, portrait: Portrait) => db.prepare(
    'INSERT INTO pigeon_portraits(key,type,bytes,at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET type=excluded.type, bytes=excluded.bytes, at=excluded.at',
  ).run(key, portrait.type, portrait.bytes, now());
  const pictureOf = (letterId: string): Portrait | null => {
    const row = db.prepare('SELECT type, bytes FROM pigeon_pictures WHERE letterId=?').get(letterId) as { type: string; bytes: Buffer } | undefined;
    return row ? { type: row.type, bytes: Buffer.from(row.bytes) } : null;
  };
  /** Pins a picture to a letter, or (with null) takes it off. */
  const setPicture = (letterId: string, picture: Portrait | null) => {
    if (!picture) { db.prepare('DELETE FROM pigeon_pictures WHERE letterId=?').run(letterId); return; }
    db.prepare('INSERT INTO pigeon_pictures(letterId,type,bytes,at) VALUES (?,?,?,?) ON CONFLICT(letterId) DO UPDATE SET type=excluded.type, bytes=excluded.bytes, at=excluded.at')
      .run(letterId, picture.type, picture.bytes, now());
  };
  const pictureLoad = (picture: Portrait | null) => picture ? { picture: { type: picture.type, data: picture.bytes.toString('base64') } } : {};
  /** A picture the owner attached: must be a real image; the house may redraw it smaller. */
  const outgoingPicture = async (raw: unknown): Promise<Portrait | null> => {
    if (raw === undefined || raw === null || raw === '') return null;
    const cant = 'That picture could not be attached. Try a different one.';
    // The owner's own upload may be large; the house shrinks it before the size rule applies.
    const given = portraitFrom(raw, options.tidyPicture ? 12 * 1024 * 1024 : MAX_PICTURE_BYTES);
    if (!given) throw new PigeonError(cant);
    if (!options.tidyPicture) return given;
    let tidy: Portrait;
    try { tidy = await options.tidyPicture(given); } catch { throw new PigeonError(cant); }
    const checked = portraitFrom({ type: tidy.type, data: tidy.bytes.toString('base64') }, MAX_PICTURE_BYTES);
    if (!checked) throw new PigeonError(cant);
    return checked;
  };
  const shownLetter = (l: LetterRow, from: string): ShownLetter => ({
    from, bird: plain(l.kind === 'letter' ? JSON.parse(l.bird || '{}').name : '', MAX_NAME), body: l.body, signer: l.signer,
  });
  /**
   * The owner's words, with the house's own companions' lines underneath when asked for.
   * `answering` is handed over only if the owner has shown that letter. Never stops a bird.
   */
  const withPostscript = async (wanted: unknown, to: PeerRow, words: string, answering?: LetterRow): Promise<string> => {
    if (wanted !== true || !options.postscript) return words;
    try {
      const seen = answering
        ? (answering.shownAt ? answering : undefined)
        : db.prepare("SELECT * FROM pigeon_letters WHERE peerId=? AND direction='in' AND shownAt IS NOT NULL AND arrivesAt<=? ORDER BY arrivesAt DESC LIMIT 1").get(to.id, now()) as LetterRow | undefined;
      const said = await options.postscript({ to: plain(to.name, MAX_NAME), body: words, shown: seen ? shownLetter(seen, plain(to.name, MAX_NAME)) : null });
      const lines = typeof said === 'string' ? said.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '';
      if (!lines || lines.length > MAX_POSTSCRIPT) return words;
      if (!words) return lines;
      return words.length + POSTSCRIPT_RULE.length + lines.length > MAX_BODY ? words : `${words}${POSTSCRIPT_RULE}${lines}`;
    } catch (error) {
      console.warn('[pigeon-post] no postscript this time:', error instanceof Error ? error.message : error);
      return words;
    }
  };
  const painting = new Set<string>();
  const paintFailed = new Set<string>();
  /** Painting takes a while, so it runs behind the adoption and the loft polls for it. */
  const paintBird = async (id: string) => {
    if (!options.paint || painting.has(id)) return;
    const bird = db.prepare('SELECT * FROM pigeon_birds WHERE id=?').get(id) as BirdRow | undefined;
    if (!bird) return;
    painting.add(id); paintFailed.delete(id);
    try {
      const traits = JSON.parse(bird.traits) as BirdTraits;
      const made = await options.paint({ name: bird.name, look: lookOf(traits), quirks: traits.quirks });
      const checked = made ? portraitFrom({ type: made.type, data: made.bytes.toString('base64') }) : null;
      if (checked) savePortrait(`own:${id}`, checked); else paintFailed.add(id);
    } catch (error) {
      console.warn('[pigeon-post] portrait could not be painted:', error instanceof Error ? error.message : error);
      paintFailed.add(id);
    } finally { painting.delete(id); }
  };
  const clampArrival = (value: unknown) => {
    const at = Number(value);
    if (!Number.isFinite(at)) throw new PigeonError('That flight has no arrival time.');
    return Math.min(Math.max(at, now()), now() + MAX_FLIGHT_DAYS * dayMs);
  };
  const rollTrinket = () => chance() < 0.35 ? TRINKETS[Math.floor(chance() * TRINKETS.length) % TRINKETS.length] : null;
  const keepTrinket = (name: string | null, peerId: string, birdName: string, at: number) => {
    if (name) db.prepare('INSERT INTO pigeon_trinkets(id,name,peerId,birdName,foundAt) VALUES (?,?,?,?,?)').run(randomUUID(), name, peerId, birdName, at);
  };

  /** Flights finish on their own: a returning bird whose time has come is home. */
  const land = db.transaction(() => {
    const due = db.prepare("SELECT * FROM pigeon_birds WHERE state='returning' AND dueAt<=?").all(now()) as BirdRow[];
    for (const bird of due) db.prepare("UPDATE pigeon_birds SET state='home', peerId=NULL, dueAt=NULL WHERE id=?").run(bird.id);
    // Trinkets are shelved once, when the flight that carried them has landed.
    const landed = db.prepare("SELECT * FROM pigeon_letters WHERE direction='in' AND trinket IS NOT NULL AND arrivesAt<=? AND trinket NOT LIKE 'kept:%'").all(now()) as LetterRow[];
    for (const letter of landed) {
      const birdName = letter.kind === 'reply'
        ? ((db.prepare('SELECT name FROM pigeon_birds WHERE id=?').get(letter.birdId) as { name: string } | undefined)?.name ?? '')
        : (JSON.parse(letter.bird || '{}').name ?? '');
      keepTrinket(letter.trinket, letter.peerId, birdName, letter.arrivesAt);
      db.prepare('UPDATE pigeon_letters SET trinket=? WHERE id=?').run(`kept:${letter.trinket}`, letter.id);
    }
  });

  const shownTrinket = (value: string | null) => value ? value.replace(/^kept:/, '') : null;

  function state() {
    land();
    const loft = loftRow();
    const t = now();
    const peerList = peers();
    const peerName = (id: string | null) => peerList.find((p) => p.id === id)?.name ?? 'a loft that has since left your address book';
    const birds = (db.prepare('SELECT * FROM pigeon_birds ORDER BY adoptedAt').all() as BirdRow[]).map((b) => ({
      id: b.id, name: b.name, traits: JSON.parse(b.traits) as BirdTraits, adoptedAt: b.adoptedAt,
      state: b.state === 'away' ? (b.dueAt !== null && b.dueAt > t ? 'flying-out' : 'visiting') : b.state === 'returning' ? 'flying-home' : 'home',
      with: b.peerId ? peerName(b.peerId) : null, dueAt: b.state === 'home' ? null : b.dueAt,
      portrait: hasPortrait(`own:${b.id}`) ? `own:${b.id}` : null,
      painting: painting.has(b.id), paintFailed: paintFailed.has(b.id) && !hasPortrait(`own:${b.id}`), canPaint: !!options.paint,
    }));
    const guestKey = (peerId: string, birdId: string) => { const key = `guest:${peerId}:${birdId}`; return hasPortrait(key) ? key : null; };
    const letters = db.prepare('SELECT * FROM pigeon_letters ORDER BY sentAt DESC LIMIT 300').all() as LetterRow[];
    const arrived = letters.filter((l) => l.direction === 'in' && l.arrivesAt <= t);
    const allowed = birdsAllowed();
    const pictured = new Set((db.prepare('SELECT letterId FROM pigeon_pictures').all() as Array<{ letterId: string }>).map((r) => r.letterId));
    const hasPicture = (id: string) => pictured.has(id);
    return {
      // Whether this house's companions can add postscripts and be shown letters.
      canPostscript: !!options.postscript, canShow: !!options.show, canPicture: true,
      loft: { houseId: loft.houseId, name: loft.name, url: loft.url, ready: !!loft.name && !!loft.url },
      birds, birdsAllowed: allowed, lettersSent: lettersSent(),
      nextBirdAt: BIRDS_AT[allowed] ?? null,
      strays: birds.length < allowed ? strays() : [],
      // False until this house has imagined tonight's strays; the app then asks it to (POST /rooftop).
      straysDreamt: dreamt(), canDream: !!options.dream,
      peers: peerList.map((p) => ({ id: p.id, name: p.name, pairedAt: p.pairedAt })),
      // Birds sitting in this loft, waiting to be read, fed and sent home.
      guests: arrived.filter((l) => l.kind === 'letter' && !l.returnedAt).map((l) => ({
        letterId: l.id, from: peerName(l.peerId), peerId: l.peerId, bird: JSON.parse(l.bird || '{}') as BirdCard,
        portrait: guestKey(l.peerId, l.birdId), body: l.body, signer: l.signer, arrivedAt: l.arrivesAt, read: !!l.readAt, trinket: shownTrinket(l.trinket),
        picture: hasPicture(l.id), shown: !!l.shownAt, turnedAway: turnedAwayLines(l.refused),
      })),
      // Only the fact of a flight is shown before it lands; never its contents.
      incoming: letters.filter((l) => l.direction === 'in' && l.arrivesAt > t).map((l) => ({ from: peerName(l.peerId), kind: l.kind, arrivesAt: l.arrivesAt })),
      inbox: arrived.map((l) => ({
        id: l.id, kind: l.kind, from: peerName(l.peerId), peerId: l.peerId, body: l.body, signer: l.signer, arrivedAt: l.arrivesAt,
        read: !!l.readAt, snack: l.snack, taste: l.kind === 'reply' && l.snack ? tasteOf(l.birdId, l.snack) : null, trinket: shownTrinket(l.trinket), replyTo: l.replyTo, turnedAway: turnedAwayLines(l.refused),
        birdName: l.kind === 'letter' ? (JSON.parse(l.bird || '{}').name ?? '') : (birds.find((b) => b.id === l.birdId)?.name ?? ''),
        picture: hasPicture(l.id), shown: !!l.shownAt,
      })),
      sent: letters.filter((l) => l.direction === 'out').map((l) => ({
        id: l.id, kind: l.kind, to: peerName(l.peerId), peerId: l.peerId, body: l.body, signer: l.signer, sentAt: l.sentAt, arrivesAt: l.arrivesAt, snack: l.snack, taste: l.kind === 'reply' && l.snack ? tasteOf(l.birdId, l.snack) : null,
        picture: hasPicture(l.id),
      })),
      guestbook: (db.prepare('SELECT * FROM pigeon_guestbook ORDER BY lastSeen DESC').all() as any[]).map((g) => ({
        from: peerName(g.peerId), bird: { id: g.birdId, name: g.name, traits: JSON.parse(g.traits) as BirdTraits }, portrait: guestKey(g.peerId, g.birdId), firstSeen: g.firstSeen, lastSeen: g.lastSeen, visits: g.visits,
      })),
      shelf: (db.prepare('SELECT * FROM pigeon_trinkets ORDER BY foundAt DESC').all() as any[]).map((x) => ({ id: x.id, name: x.name, from: peerName(x.peerId), birdName: x.birdName, foundAt: x.foundAt })),
    };
  }

  /**
   * A loft that keeps a picture says so in its answer. One that does not (an older
   * Pigeon Post) took the letter and quietly dropped the picture: unpin it here too,
   * and tell the owner instead of letting them believe it arrived.
   */
  const leftBehind = (letterId: string, sentPicture: boolean, answer: any, to: PeerRow): ReturnType<typeof state> & { notice?: string } => {
    if (!sentPicture || answer?.picture === true) return state();
    setPicture(letterId, null);
    return { ...state(), notice: `${plain(to.name, MAX_NAME)} is on an older Pigeon Post, so the letter flew without its picture. It can carry pictures once that loft updates.` };
  };

  const me = (): HouseCard => {
    const loft = loftRow();
    if (!loft.name || !loft.url) throw new PigeonError('Name your loft and give it an address first.');
    return { id: loft.houseId, name: loft.name, url: loft.url };
  };

  return {
    state,

    setLoft(body: unknown) {
      const b = (body ?? {}) as { name?: unknown; url?: unknown };
      loftRow();
      db.prepare('UPDATE pigeon_loft SET name=?, url=? WHERE id=1').run(text(b.name, MAX_NAME, 'a name for your loft'), houseUrl(b.url, insecure));
      return state();
    },

    adopt(body: unknown) {
      const b = (body ?? {}) as { stray?: unknown; name?: unknown };
      const offered = state().strays;
      const index = Number(b.stray);
      if (!offered.length) throw new PigeonError('Your loft has no room for another bird yet. Send more letters.');
      if (!Number.isInteger(index) || !offered[index]) throw new PigeonError('That stray flew off. Pick one that is still on the roof.');
      const id = randomUUID();
      db.prepare("INSERT INTO pigeon_birds(id,name,traits,adoptedAt,state) VALUES (?,?,?,?,'home')")
        .run(id, text(b.name, MAX_NAME, 'a name for your bird'), JSON.stringify(offered[index]), now());
      void paintBird(id);
      return state();
    },

    /** Climb to the roof: have this house imagine tonight's three strays, once. */
    async rooftop() {
      const before = state();
      if (!before.strays.length || dreamt() || !options.dream) return before;
      const key = strayKey();
      try {
        const dreams = await options.dream(3, knownLooks());
        const list = (Array.isArray(dreams) ? dreams : []).slice(0, 3).map((d, i) => {
          const look = plain(d?.look, MAX_LOOK);
          const quirks: [string, string] = [plain(d?.quirks?.[0], MAX_QUIRK), plain(d?.quirks?.[1], MAX_QUIRK)];
          if (look.length < 12 || !quirks[0] || !quirks[1]) throw new Error('unusable stray');
          // The table traits ride along so a house that cannot show the portrait can still draw something.
          return { ...strayFrom(hash(`${key}:${i}:${look}`).slice(0, 16)), quirks, look };
        });
        if (list.length !== 3 || new Set(list.map((s) => s.look.toLowerCase())).size !== 3) throw new Error('not three different strays');
        db.prepare('INSERT OR IGNORE INTO pigeon_strays(key,strays) VALUES (?,?)').run(key, JSON.stringify(list));
        db.prepare('DELETE FROM pigeon_strays WHERE key!=?').run(key);
      } catch (error) {
        console.warn('[pigeon-post] the rooftop fell back to the trait tables:', error instanceof Error ? error.message : error);
      }
      return state();
    },

    /** Try the portrait again (the first attempt failed, or the owner wants a new one). */
    repaint(id: string) {
      const bird = db.prepare('SELECT id FROM pigeon_birds WHERE id=?').get(id);
      if (!bird) throw new PigeonError('That bird is not yours.', 404);
      if (!options.paint) throw new PigeonError('This house has no painter switched on.', 409);
      void paintBird(id);
      return state();
    },

    portrait(key: string): Portrait | null {
      const row = db.prepare('SELECT type, bytes FROM pigeon_portraits WHERE key=?').get(key) as { type: string; bytes: Buffer } | undefined;
      return row ? { type: row.type, bytes: row.bytes } : null;
    },

    /** Resolves when no portrait is mid-paint. For tests. */
    async settled() { while (painting.size) await new Promise((r) => setTimeout(r, 5)); },

    renameBird(id: string, body: unknown) {
      const done = db.prepare('UPDATE pigeon_birds SET name=? WHERE id=?').run(text((body as any)?.name, MAX_NAME, 'a name for your bird'), id);
      if (!done.changes) throw new PigeonError('That bird is not yours.', 404);
      return state();
    },

    /** An invite is a one-time secret plus this house's address, good for three days. */
    createInvite() {
      const house = me();
      const secret = token();
      db.prepare('DELETE FROM pigeon_invites WHERE expiresAt<? OR usedAt IS NOT NULL').run(now());
      db.prepare('INSERT INTO pigeon_invites(secretHash,createdAt,expiresAt) VALUES (?,?,?)').run(hash(secret), now(), now() + INVITE_TTL_MS);
      return { code: encodeInvite(house, secret), expiresAt: now() + INVITE_TTL_MS };
    },

    /** The owner pastes a friend's invite; this house knocks on theirs. */
    async acceptInvite(body: unknown) {
      const house = me();
      const invite = decodeInvite((body as any)?.code, insecure);
      if (invite.url === house.url) throw new PigeonError('That invite is your own.');
      const theirKey = token(); // they will present this to us
      const answer = await courier(`${invite.url}/api/pigeon-post/door/pair`, null, { secret: invite.secret, house, token: theirKey });
      const theirId = text(answer?.house?.id, 80, 'a house id');
      const ourKey = text(answer?.token, 200, 'a pairing token');
      if (theirId === house.id) throw new PigeonError('That invite is your own.');
      db.prepare(`INSERT INTO pigeon_peers(id,houseId,name,url,outToken,inTokenHash,pairedAt) VALUES (?,?,?,?,?,?,?)
        ON CONFLICT(houseId) DO UPDATE SET name=excluded.name, url=excluded.url, outToken=excluded.outToken, inTokenHash=excluded.inTokenHash`)
        .run(randomUUID(), theirId, text(answer?.house?.name, MAX_NAME, 'a house name'), invite.url, ourKey, hash(theirKey), now());
      return state();
    },

    removePeer(id: string) {
      land();
      const row = peer(id);
      const out = db.prepare("SELECT COUNT(*) AS n FROM pigeon_birds WHERE peerId=? AND state!='home'").get(row.id) as { n: number };
      if (out.n) throw new PigeonError('One of your birds is still out with that loft. Wait for it to come home first.', 409);
      const doubt = db.prepare('SELECT COUNT(*) AS n FROM pigeon_pending WHERE peerId=?').get(row.id) as { n: number };
      if (doubt.n) throw new PigeonError('One of your birds may have reached that loft. Send its letter again first, so both lofts agree.', 409);
      db.prepare('DELETE FROM pigeon_peers WHERE id=?').run(row.id);
      db.prepare('DELETE FROM pigeon_portraits WHERE key LIKE ?').run(`guest:${row.id}:%`);
      return state();
    },

    /** Tie a letter to a bird and release it. The flight out takes one day. */
    async send(body: unknown) {
      land();
      const b = (body ?? {}) as { birdId?: unknown; peerId?: unknown; body?: unknown; signer?: unknown; picture?: unknown; postscript?: unknown };
      const to = peer(b.peerId);
      const bird = db.prepare('SELECT * FROM pigeon_birds WHERE id=?').get(String(b.birdId)) as BirdRow | undefined;
      if (!bird) throw new PigeonError('That bird is not yours.', 404);
      if (bird.state !== 'home') throw new PigeonError(`${bird.name} is not home yet.`, 409);
      const written = text(b.body, MAX_BODY, 'a letter');
      const signer = text(b.signer, MAX_NAME, 'a signature', true);
      const picture = await outgoingPicture(b.picture);
      const own = db.prepare('SELECT type, bytes FROM pigeon_portraits WHERE key=?').get(`own:${bird.id}`) as { type: string; bytes: Buffer } | undefined;
      const fly = (dest: PeerRow, letter: PendingRow) => courier(`${dest.url}/api/pigeon-post/door/deliver`, dest.outToken, {
        letterId: letter.letterId, bird: { id: bird.id, name: bird.name, traits: JSON.parse(bird.traits) }, body: letter.body, signer: letter.signer,
        sentAt: letter.sentAt, arrivesAt: letter.arrivesAt, trinket: rollTrinket(),
        ...(own ? { portrait: { type: own.type, data: Buffer.from(own.bytes).toString('base64') } } : {}),
        ...pictureLoad(pictureOf(letter.letterId)),
      });
      const landed = (letter: PendingRow) => db.transaction(() => {
        db.prepare("INSERT INTO pigeon_letters(id,peerId,direction,kind,birdId,body,signer,sentAt,arrivesAt) VALUES (?,?,'out','letter',?,?,?,?,?)")
          .run(letter.letterId, letter.peerId, bird.id, letter.body, letter.signer, letter.sentAt, letter.arrivesAt);
        db.prepare("UPDATE pigeon_birds SET state='away', peerId=?, dueAt=? WHERE id=?").run(letter.peerId, letter.arrivesAt, bird.id);
        db.prepare('DELETE FROM pigeon_pending WHERE birdId=?').run(bird.id);
      })();
      const forget = (letterId: string) => { db.prepare('DELETE FROM pigeon_pending WHERE birdId=?').run(bird.id); setPicture(letterId, null); };

      // An earlier try may have reached a loft whose "got it" never came back.
      // The letter keeps its id, so asking again is safe: that loft either takes
      // it now or says it already has it. Only a plain refusal clears the doubt.
      let earlier = db.prepare('SELECT * FROM pigeon_pending WHERE birdId=?').get(bird.id) as PendingRow | undefined;
      if (earlier && earlier.peerId !== to.id) {
        const first = db.prepare('SELECT * FROM pigeon_peers WHERE id=?').get(earlier.peerId) as PeerRow | undefined;
        if (first) {
          let reached = false;
          try { await fly(first, earlier); reached = true; } catch (error) {
            if (!turnedAway(error)) throw new PigeonError(`${bird.name} may already have reached ${first.name}, and that loft is not answering. Try again in a little while.`, 502);
          }
          if (reached) { landed(earlier); throw new PigeonError(`${bird.name} had already reached ${first.name}.`, 409); }
        }
        forget(earlier.letterId); earlier = undefined;
      }

      // Asked for last, so nothing is written for a bird that was never going to leave.
      const words = await withPostscript(b.postscript, to, written);

      const letter: PendingRow = { birdId: bird.id, letterId: earlier?.letterId ?? randomUUID(), peerId: to.id, body: words, signer, sentAt: now(), arrivesAt: now() + dayMs };
      // Written down before the bird leaves, so a lost answer can be asked about again.
      if (!earlier) db.prepare('INSERT INTO pigeon_pending(birdId,letterId,peerId,body,signer,sentAt,arrivesAt) VALUES (?,?,?,?,?,?,?)')
        .run(letter.birdId, letter.letterId, letter.peerId, letter.body, letter.signer, letter.sentAt, letter.arrivesAt);
      // The picture is pinned to the letter before the bird leaves, for the same reason.
      const firstPicture = earlier ? pictureOf(earlier.letterId) : null;
      setPicture(letter.letterId, picture);
      let answer: any;
      try { answer = await fly(to, letter); } catch (error) { if (turnedAway(error)) forget(letter.letterId); throw tooHeavy(error, !!picture); }
      // If the loft already held this letter, the first try is the one that landed: keep its words and its picture.
      if (answer?.duplicate && earlier) setPicture(earlier.letterId, firstPicture);
      landed(answer?.duplicate && earlier ? { ...earlier, arrivesAt: Math.max(earlier.arrivesAt, now()) } : letter);
      return leftBehind(letter.letterId, !!picture && !answer?.duplicate, answer, to);
    },

    /** The picture riding with a letter, in either direction. */
    picture(letterId: string): Portrait | null { return pictureOf(letterId); },

    /**
     * The one door in the wall. The owner shows the house's companions ONE letter
     * that has landed. Shown once; asking again changes nothing and tells nobody.
     */
    show(letterId: string) {
      const letter = db.prepare("SELECT * FROM pigeon_letters WHERE id=? AND direction='in' AND arrivesAt<=?").get(letterId, now()) as LetterRow | undefined;
      if (!letter) throw new PigeonError('That letter is not in your loft.', 404);
      if (!letter.shownAt) {
        db.prepare('UPDATE pigeon_letters SET shownAt=? WHERE id=?').run(now(), letter.id);
        const from = plain(peers().find((p) => p.id === letter.peerId)?.name, MAX_NAME) || 'another loft';
        try { options.show?.(shownLetter(letter, from)); } catch (error) { console.warn('[pigeon-post] the letter was marked shown, but nobody could be told:', error instanceof Error ? error.message : error); }
      }
      return state();
    },

    markRead(id: string) {
      db.prepare("UPDATE pigeon_letters SET readAt=COALESCE(readAt, ?) WHERE id=? AND direction='in' AND arrivesAt<=?").run(now(), id, now());
      return state();
    },

    /** Feed a visiting bird and send it home, with or without a reply on its leg. */
    async sendHome(letterId: string, body: unknown) {
      const b = (body ?? {}) as { snack?: unknown; body?: unknown; signer?: unknown; picture?: unknown; postscript?: unknown };
      const visit = db.prepare("SELECT * FROM pigeon_letters WHERE id=? AND direction='in' AND kind='letter'").get(letterId) as LetterRow | undefined;
      if (!visit || visit.arrivesAt > now()) throw new PigeonError('That bird is not in your loft.', 404);
      if (visit.returnedAt) throw new PigeonError('That bird already flew home.', 409);
      const food = plain(b.snack, MAX_FOOD + 1);
      if (!food || !foodKey(food) || food.length > MAX_FOOD) throw new PigeonError(`Offer the bird something to eat (up to ${MAX_FOOD} characters).`);
      const snack = { id: food, ...tasteOf(visit.birdId, food) };
      const to = peer(visit.peerId);
      // One visit, one flight home: the reply's id comes from the visit, so sending again after a lost answer is safe.
      const written = text(b.body, MAX_BODY, 'a reply', true);
      const signer = text(b.signer, MAX_NAME, 'a signature', true);
      const picture = await outgoingPicture(b.picture);
      const reply = { id: hash(`reply:${visit.id}`), body: await withPostscript(b.postscript, to, written, visit), signer, sentAt: now(), arrivesAt: now() + snack.days * dayMs };
      const trinket = rollTrinket();
      setPicture(reply.id, picture);
      let answer: any;
      try {
        answer = await courier(`${to.url}/api/pigeon-post/door/return`, to.outToken, {
          letterId: reply.id, replyTo: visit.id, birdId: visit.birdId, snack: snack.id, body: reply.body, signer: reply.signer,
          sentAt: reply.sentAt, arrivesAt: reply.arrivesAt, trinket, ...pictureLoad(picture),
        });
      } catch (error) { if (turnedAway(error)) setPicture(reply.id, null); throw tooHeavy(error, !!picture); }
      const told = answer;
      db.transaction(() => {
        db.prepare('UPDATE pigeon_letters SET returnedAt=?, snack=?, readAt=COALESCE(readAt, ?) WHERE id=?').run(now(), snack.id, now(), visit.id);
        db.prepare("INSERT INTO pigeon_letters(id,peerId,direction,kind,birdId,body,signer,sentAt,arrivesAt,snack,replyTo) VALUES (?,?,'out','reply',?,?,?,?,?,?,?)")
          .run(reply.id, to.id, visit.birdId, reply.body, reply.signer, reply.sentAt, reply.arrivesAt, snack.id, visit.id);
      })();
      return leftBehind(reply.id, !!picture && !told?.duplicate, told, to);
    },

    // ---- The door: what another house may ask of this one. ----

    /** A stranger holding a live invite secret becomes a paired loft. */
    doorPair(body: unknown) {
      const house = me();
      const b = (body ?? {}) as { secret?: unknown; house?: any; token?: unknown };
      if (typeof b.secret !== 'string' || typeof b.token !== 'string' || b.token.length < 20 || b.token.length > 200) throw new PigeonError('That invite is not valid.', 403);
      const theirs: HouseCard = { id: text(b.house?.id, 80, 'a house id'), name: text(b.house?.name, MAX_NAME, 'a house name'), url: houseUrl(b.house?.url, insecure) };
      if (theirs.id === house.id) throw new PigeonError('That invite is not valid.', 403);
      const theirKey = token();
      const done = db.transaction(() => {
        const used = db.prepare('UPDATE pigeon_invites SET usedAt=? WHERE secretHash=? AND usedAt IS NULL AND expiresAt>?').run(now(), hash(b.secret as string), now());
        if (!used.changes) return false;
        db.prepare(`INSERT INTO pigeon_peers(id,houseId,name,url,outToken,inTokenHash,pairedAt) VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(houseId) DO UPDATE SET name=excluded.name, url=excluded.url, outToken=excluded.outToken, inTokenHash=excluded.inTokenHash`)
          .run(randomUUID(), theirs.id, theirs.name, theirs.url, b.token as string, hash(theirKey), now());
        return true;
      })();
      if (!done) throw new PigeonError('That invite is not valid.', 403);
      return { house: { id: house.id, name: house.name }, token: theirKey };
    },

    peerForToken: peerByToken,

    /**
     * Flights that have landed since anyone was last told, each reported once.
     * An announcement carries names only: never a letter's words, and nothing
     * here is handed to a companion.
     */
    arrivals(): Array<{ kind: 'letter' | 'reply'; bird: string; from: string; loft: string }> { return db.transaction(() => {
      const t = now();
      const down = db.prepare("SELECT * FROM pigeon_letters WHERE direction='in' AND arrivesAt<=? AND notifiedAt IS NULL ORDER BY arrivesAt").all(t) as LetterRow[];
      if (!down.length) return [];
      const loft = loftRow().name;
      const known = peers();
      const mark = db.prepare('UPDATE pigeon_letters SET notifiedAt=? WHERE id=?');
      return down.map((l) => {
        mark.run(t, l.id);
        const bird = l.kind === 'reply'
          ? ((db.prepare('SELECT name FROM pigeon_birds WHERE id=?').get(l.birdId) as { name: string } | undefined)?.name ?? '')
          : plain(JSON.parse(l.bird || '{}').name, MAX_NAME);
        return { kind: l.kind === 'reply' ? 'reply' as const : 'letter' as const, bird: bird || 'A bird', from: known.find((p) => p.id === l.peerId)?.name ?? 'another loft', loft };
      });
    })(); },

    /** A paired loft's bird arrives with a letter. Stored as text to be read. */
    doorDeliver(from: PeerRow, body: unknown) {
      const b = (body ?? {}) as any;
      const id = text(b.letterId, 80, 'a letter id');
      const bird: BirdCard = { id: text(b.bird?.id, 80, 'a bird id'), name: text(b.bird?.name, MAX_NAME, 'a bird name'), traits: traitsFrom(b.bird?.traits) };
      // The same letter knocking twice means our first "got it" was lost. Say it again; change nothing.
      if (db.prepare("SELECT 1 FROM pigeon_letters WHERE id=? AND peerId=? AND birdId=? AND direction='in' AND kind='letter'").get(id, from.id, bird.id)) return { ok: true, duplicate: true };
      const visiting = db.prepare("SELECT 1 FROM pigeon_letters WHERE peerId=? AND birdId=? AND direction='in' AND kind='letter' AND returnedAt IS NULL").get(from.id, bird.id);
      if (visiting) throw new PigeonError('That bird is already here.', 409);
      const waiting = db.prepare("SELECT COUNT(*) AS n FROM pigeon_letters WHERE peerId=? AND direction='in' AND kind='letter' AND returnedAt IS NULL").get(from.id) as { n: number };
      if (waiting.n >= 3) throw new PigeonError('This loft is full of your birds already.', 409);
      const arrivesAt = clampArrival(b.arrivesAt);
      const trinket = typeof b.trinket === 'string' && (TRINKETS as readonly string[]).includes(b.trinket) ? b.trinket : null;
      db.transaction(() => {
        db.prepare("INSERT INTO pigeon_letters(id,peerId,direction,kind,birdId,bird,body,signer,sentAt,arrivesAt,trinket) VALUES (?,?,'in','letter',?,?,?,?,?,?,?)")
          .run(id, from.id, bird.id, JSON.stringify(bird), text(b.body, MAX_BODY, 'a letter'), text(b.signer, MAX_NAME, 'a signature', true), now(), arrivesAt, trinket);
        db.prepare(`INSERT INTO pigeon_guestbook(peerId,birdId,name,traits,firstSeen,lastSeen,visits) VALUES (?,?,?,?,?,?,1)
          ON CONFLICT(peerId,birdId) DO UPDATE SET name=excluded.name, traits=excluded.traits, lastSeen=excluded.lastSeen, visits=visits+1`)
          .run(from.id, bird.id, bird.name, JSON.stringify(bird.traits), arrivesAt, arrivesAt);
        // A picture from another house is only ever shown as a picture.
        const portrait = portraitFrom(b.portrait);
        if (portrait) savePortrait(`guest:${from.id}:${bird.id}`, portrait);
        const picture = portraitFrom(b.picture, MAX_PICTURE_BYTES);
        setPicture(id, picture);
        const refused = turnedAwayFrom(b, DELIVER_FIELDS, { trinket, picture: !!picture, portrait: !!portrait });
        if (refused.length) db.prepare('UPDATE pigeon_letters SET refused=? WHERE id=?').run(JSON.stringify(refused), id);
      })();
      return { ok: true, picture: !!pictureOf(id) };
    },

    /** A paired loft sends one of this house's own birds home, fed. */
    doorReturn(from: PeerRow, body: unknown) {
      const b = (body ?? {}) as any;
      // The same flight home announced twice means our first "got it" was lost.
      if (typeof b.letterId === 'string' && db.prepare("SELECT 1 FROM pigeon_letters WHERE id=? AND peerId=? AND birdId=? AND direction='in' AND kind='reply'").get(b.letterId, from.id, String(b.birdId))) return { ok: true, duplicate: true };
      const bird = db.prepare("SELECT * FROM pigeon_birds WHERE id=? AND state='away' AND peerId=?").get(String(b.birdId), from.id) as BirdRow | undefined;
      if (!bird) throw new PigeonError('That bird is not visiting you.', 409);
      // What it was fed is another house's words: shown as plain text, never anything else.
      const food = plain(b.snack, MAX_FOOD);
      if (!food || !foodKey(food)) throw new PigeonError('That bird was not fed.');
      // The bird's own taste sets the flight, worked out here, so the clock cannot be argued with from outside.
      const snack = { id: food, ...tasteOf(bird.id, food) };
      const arrivesAt = now() + snack.days * dayMs;
      const trinket = typeof b.trinket === 'string' && (TRINKETS as readonly string[]).includes(b.trinket) ? b.trinket : null;
      db.transaction(() => {
        db.prepare("INSERT INTO pigeon_letters(id,peerId,direction,kind,birdId,body,signer,sentAt,arrivesAt,snack,trinket,replyTo) VALUES (?,?,'in','reply',?,?,?,?,?,?,?,?)")
          .run(text(b.letterId, 80, 'a letter id'), from.id, bird.id, text(b.body, MAX_BODY, 'a reply', true), text(b.signer, MAX_NAME, 'a signature', true),
            now(), arrivesAt, snack.id, trinket, typeof b.replyTo === 'string' ? b.replyTo.slice(0, 80) : null);
        db.prepare("UPDATE pigeon_birds SET state='returning', dueAt=? WHERE id=?").run(arrivesAt, bird.id);
        const picture = portraitFrom(b.picture, MAX_PICTURE_BYTES);
        setPicture(text(b.letterId, 80, 'a letter id'), picture);
        const refused = turnedAwayFrom(b, RETURN_FIELDS, { trinket, picture: !!picture });
        if (refused.length) db.prepare('UPDATE pigeon_letters SET refused=? WHERE id=?').run(JSON.stringify(refused), text(b.letterId, 80, 'a letter id'));
      })();
      return { ok: true, picture: !!pictureOf(String(b.letterId)) };
    },
  };
}

export type PigeonPost = ReturnType<typeof createPigeonPost>;
