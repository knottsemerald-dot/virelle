import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, lstatSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { getBytelightConfig } from '../config.js';

// The tarot table. The house keeps three things for it and decides nothing:
//   table.json    the pulls she chose to keep, the spreads she made, her switches
//   meanings.json how each card is read. Private words, kept beside her data and
//                 never in the source, so a new workbook is a file change, not a build.
//   painted/      her own card paintings, one per card id, plus back.webp
// The shuffle happens on her phone. Nothing in here picks a card, and nothing in
// here counts days: a journal that can be behind is not a journal.

export interface TarotPulledCard { card: string; reversed: boolean; place: string }
export interface TarotPull {
  id: string; at: string; spreadId: string; spreadName: string; question: string;
  cards: TarotPulledCard[]; note: string;
}
export interface TarotSpread { id: string; name: string; places: string[] }
export interface TarotSettings { reversals: boolean }
export interface TarotMeaning { source: 'book' | 'companion'; book: string; gist: string; questions: string[] }
/** `author` is whose workbooks the 'book' readings come from, for the stamp on the card. */
export interface TarotMeanings { cards: Record<string, TarotMeaning>; columns: Record<string, string>; author: string }

export const TAROT_LIMITS = { questionMax: 200, noteMax: 500, nameMax: 40, placeMax: 40, maxPlaces: 10, maxSpreads: 30, maxPulls: 3000 } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const TAROT_CARD_ID = /^(?:major-(?:0\d|1\d|2[01])|(?:cups|swords|wands|pentacles)-(?:0[1-9]|1[0-4]))$/;
const SPREAD_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;

export class TarotError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function defaultTarotDir(): string {
  return join(process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : dirname(getBytelightConfig().server.db_path), 'tarot');
}
function words(value: unknown, max: number, what: string): string {
  if (typeof value !== 'string') throw new TarotError(`${what} is plain words.`);
  const text = value.replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length > max) throw new TarotError(`${what} holds ${max} letters. Trim it a little.`);
  return text;
}
function isPull(value: unknown): value is TarotPull {
  const p = value as TarotPull;
  return !!p && typeof p === 'object' && typeof p.id === 'string' && UUID.test(p.id) && typeof p.at === 'string'
    && typeof p.spreadId === 'string' && typeof p.spreadName === 'string' && typeof p.question === 'string' && typeof p.note === 'string'
    && Array.isArray(p.cards) && p.cards.length > 0 && p.cards.every(c => !!c && typeof c.card === 'string' && TAROT_CARD_ID.test(c.card) && typeof c.reversed === 'boolean' && typeof c.place === 'string');
}
function isSpread(value: unknown): value is TarotSpread {
  const s = value as TarotSpread;
  return !!s && typeof s === 'object' && typeof s.id === 'string' && UUID.test(s.id) && typeof s.name === 'string' && !!s.name
    && Array.isArray(s.places) && s.places.length > 0 && s.places.length <= TAROT_LIMITS.maxPlaces && s.places.every(p => typeof p === 'string');
}
function readJsonFile(file: string, maxBytes: number): unknown {
  if (!existsSync(file)) return null;
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) throw new Error('Invalid tarot file');
  return JSON.parse(readFileSync(file, 'utf8'));
}

interface Table { pulls: TarotPull[]; spreads: TarotSpread[]; settings: TarotSettings }

export class TarotStore {
  readonly dir: string;
  constructor(dir = defaultTarotDir()) { this.dir = resolve(dir); }
  private get file(): string { return join(this.dir, 'table.json'); }

  table(): Table {
    const parsed = (readJsonFile(this.file, 8_000_000) ?? {}) as { pulls?: unknown; spreads?: unknown; settings?: { reversals?: unknown } };
    return {
      pulls: Array.isArray(parsed.pulls) ? parsed.pulls.filter(isPull) : [],
      spreads: Array.isArray(parsed.spreads) ? parsed.spreads.filter(isSpread) : [],
      settings: { reversals: parsed.settings?.reversals === true },
    };
  }
  private write(table: Table): void {
    if (!existsSync(this.dir)) mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const temporary = join(this.dir, `.table-${randomUUID()}`);
    writeFileSync(temporary, JSON.stringify(table, null, 1), { mode: 0o600, flag: 'wx' });
    renameSync(temporary, this.file);
  }

  /** How each card is read. A missing or broken file reads as "no words yet", never as an error. */
  meanings(): TarotMeanings {
    const out: TarotMeanings = { cards: {}, columns: {}, author: '' };
    type MeaningsFile = { cards?: Record<string, unknown>; columns?: Record<string, unknown>; author?: unknown } | null;
    let parsed: MeaningsFile;
    try { parsed = readJsonFile(join(this.dir, 'meanings.json'), 2_000_000) as MeaningsFile; } catch { return out; }
    if (!parsed || typeof parsed !== 'object') return out;
    if (typeof parsed.author === 'string') out.author = parsed.author.replace(/[\x00-\x1f<>]+/g, ' ').trim().slice(0, 40);
    for (const [id, raw] of Object.entries(parsed.cards ?? {})) {
      const m = raw as Partial<TarotMeaning>;
      if (!TAROT_CARD_ID.test(id) || !m || typeof m.gist !== 'string') continue;
      out.cards[id] = {
        source: m.source === 'book' ? 'book' : 'companion',
        book: typeof m.book === 'string' ? m.book.slice(0, 60) : '',
        gist: m.gist.slice(0, 900),
        questions: Array.isArray(m.questions) ? m.questions.filter((q): q is string => typeof q === 'string').slice(0, 6).map(q => q.slice(0, 240)) : [],
      };
    }
    for (const [column, truth] of Object.entries(parsed.columns ?? {})) {
      if (/^[1-7]$/.test(column) && typeof truth === 'string') out.columns[column] = truth.slice(0, 40);
    }
    return out;
  }

  /** Which cards she has painted herself, and whether her own card back is hung. */
  painted(): { cards: string[]; back: boolean } {
    const dir = join(this.dir, 'painted');
    if (!existsSync(dir)) return { cards: [], back: false };
    const names = readdirSync(dir).filter(name => name.endsWith('.webp')).map(name => name.slice(0, -5));
    return { cards: names.filter(name => TAROT_CARD_ID.test(name)).sort(), back: names.includes('back') };
  }
  /** The file for one painting, or null. Only ever a name this store listed itself. */
  artPath(name: string): string | null {
    if (name !== 'back' && !TAROT_CARD_ID.test(name)) return null;
    const file = join(this.dir, 'painted', `${name}.webp`);
    if (!existsSync(file)) return null;
    const stat = lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink() ? file : null;
  }

  keep(raw: { spreadId?: unknown; spreadName?: unknown; question?: unknown; cards?: unknown; note?: unknown }): TarotPull {
    const spreadId = typeof raw.spreadId === 'string' && (SPREAD_ID.test(raw.spreadId) || UUID.test(raw.spreadId)) ? raw.spreadId : null;
    if (!spreadId) throw new TarotError('Say which spread this was.');
    const spreadName = words(raw.spreadName, TAROT_LIMITS.nameMax, 'A spread name');
    if (!spreadName) throw new TarotError('Say which spread this was.');
    const question = raw.question === undefined ? '' : words(raw.question, TAROT_LIMITS.questionMax, 'The question');
    const note = raw.note === undefined ? '' : words(raw.note, TAROT_LIMITS.noteMax, 'Your note');
    if (!Array.isArray(raw.cards) || !raw.cards.length) throw new TarotError('There are no cards on the cloth to keep.');
    if (raw.cards.length > 12) throw new TarotError('That is more cards than one pull holds.');
    const seen = new Set<string>();
    const cards = raw.cards.map((entry): TarotPulledCard => {
      const c = entry as Partial<TarotPulledCard>;
      if (!c || typeof c.card !== 'string' || !TAROT_CARD_ID.test(c.card)) throw new TarotError('One of those is not a card in the deck.');
      if (seen.has(c.card)) throw new TarotError('The same card cannot be pulled twice from one deck.');
      seen.add(c.card);
      return { card: c.card, reversed: c.reversed === true, place: c.place === undefined ? '' : words(c.place, TAROT_LIMITS.placeMax + 80, 'A place on the cloth') };
    });
    const table = this.table();
    if (table.pulls.length >= TAROT_LIMITS.maxPulls) throw new TarotError('The journal is full. Tear out a few old pages to make room.', 413);
    const pull: TarotPull = { id: randomUUID(), at: new Date().toISOString(), spreadId, spreadName, question, cards, note };
    table.pulls.push(pull);
    this.write(table);
    return pull;
  }
  annotate(id: string, rawNote: unknown): TarotPull | null {
    if (!UUID.test(id)) return null;
    const note = words(rawNote, TAROT_LIMITS.noteMax, 'Your note');
    const table = this.table(), pull = table.pulls.find(p => p.id === id);
    if (!pull) return null;
    pull.note = note;
    this.write(table);
    return pull;
  }
  tearOut(id: string): boolean {
    if (!UUID.test(id)) return false;
    const table = this.table(), kept = table.pulls.filter(p => p.id !== id);
    if (kept.length === table.pulls.length) return false;
    this.write({ ...table, pulls: kept });
    return true;
  }

  addSpread(raw: { name?: unknown; places?: unknown }): TarotSpread {
    const name = words(raw.name, TAROT_LIMITS.nameMax, 'A spread name');
    if (!name) throw new TarotError('Give the spread a name.');
    if (!Array.isArray(raw.places) || !raw.places.length) throw new TarotError('A spread needs at least one card.');
    if (raw.places.length > TAROT_LIMITS.maxPlaces) throw new TarotError(`A spread holds ${TAROT_LIMITS.maxPlaces} cards at most.`);
    const places = raw.places.map(place => words(place, TAROT_LIMITS.placeMax, 'A place on the cloth'));
    const table = this.table();
    if (table.spreads.length >= TAROT_LIMITS.maxSpreads) throw new TarotError('The spread drawer is full. Take one out to make room.', 413);
    if (table.spreads.some(s => s.name.toLowerCase() === name.toLowerCase())) throw new TarotError('You already have a spread by that name.');
    const spread: TarotSpread = { id: randomUUID(), name, places };
    table.spreads.push(spread);
    this.write(table);
    return spread;
  }
  removeSpread(id: string): boolean {
    if (!UUID.test(id)) return false;
    const table = this.table(), kept = table.spreads.filter(s => s.id !== id);
    if (kept.length === table.spreads.length) return false;
    this.write({ ...table, spreads: kept });
    return true;
  }
  setReversals(value: unknown): TarotSettings {
    if (typeof value !== 'boolean') throw new TarotError('Reversals are on or off.');
    const table = this.table();
    table.settings = { reversals: value };
    this.write(table);
    return table.settings;
  }
}
