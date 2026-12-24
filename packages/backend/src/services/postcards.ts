import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, lstatSync, renameSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { getBytelightConfig } from '../config.js';

// Postcards: wherever the companions
// have been, one of them writes home. A painted front, a few lines on the
// back, a stamp and a postmark. They are sent when somebody feels like it,
// never on a schedule, so nothing in here counts days or expects a card.
//
// One small JSON file, read fresh for every call and rewritten by rename.

export type PostcardFront = 'painting' | 'ready' | 'plain';
export interface Postcard {
  id: string;
  /** The slug of whoever wrote it: a companion, or a resident with no words. */
  by: string;
  place: string;
  /** The back of the card. Empty only for a sender with no words. */
  message: string;
  /** Where the painted front lives, once it has dried. */
  front: string | null;
  frontState: PostcardFront;
  sentAt: string;
  seenAt?: string;
}
export const POSTCARD_LIMITS = { placeMax: 60, messageMax: 280, paintMax: 600, maxCards: 500 } as const;
/** Anyone here who has no words (a pet, say): add their slug, and in lib/postcards.ts on the
 * phone too. Their cards carry a mark and nothing written. */
export const WORDLESS_SENDERS: readonly string[] = [];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SLUG = /^[a-z][a-z0-9-]{0,39}$/;
const FRONT_URL = /^\/api\/studio\/gallery\/[A-Za-z0-9._%-]{1,200}$/;

export class PostcardError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function defaultPostcardFile(): string {
  return join(process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : dirname(getBytelightConfig().server.db_path), 'postcards', 'cards.json');
}
function words(value: unknown, max: number, what: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new PostcardError(`${what} is plain words.`);
  const text = value.replace(/[\x00-\x09\x0b-\x1f\x7f]+/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  if (text.length > max) throw new PostcardError(`${what} holds ${max} letters. Trim it a little.`);
  return text;
}
function isCard(value: unknown): value is Postcard {
  const c = value as Postcard;
  return !!c && typeof c === 'object' && typeof c.id === 'string' && UUID.test(c.id) && typeof c.by === 'string' && SLUG.test(c.by)
    && typeof c.place === 'string' && !!c.place && typeof c.message === 'string' && typeof c.sentAt === 'string'
    && (c.front === null || typeof c.front === 'string') && ['painting', 'ready', 'plain'].includes(c.frontState);
}
/** What the painter is told. The lettering is added by the rack, so the painting itself carries none. */
export function postcardPaintPrompt(place: string, paint: string): string {
  return `A vintage travel postcard painting of ${place}${paint ? `: ${paint}` : ''}. One wide establishing view in gouache, rich colour and warm light, a little whimsical. `
    + 'Only show people or creatures if the description names them. No text, no lettering, no captions, no border, no stamp.';
}

export class PostcardStore {
  readonly file: string;
  private readonly wordless: readonly string[];
  constructor(file = defaultPostcardFile(), wordless = WORDLESS_SENDERS) { this.file = resolve(file); this.wordless = wordless; }
  /** Newest first, the way a rack is stocked. */
  list(): Postcard[] {
    if (!existsSync(this.file)) return [];
    const stat = lstatSync(this.file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4_000_000) throw new Error('Invalid postcard file');
    const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as { cards?: unknown };
    const cards = Array.isArray(parsed?.cards) ? parsed.cards.filter(isCard) : [];
    return cards.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  }
  private write(cards: Postcard[]): void {
    const dir = dirname(this.file);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 });
    const temporary = join(dir, `.cards-${randomUUID()}`);
    writeFileSync(temporary, JSON.stringify({ cards }, null, 1), { mode: 0o600, flag: 'wx' });
    renameSync(temporary, this.file);
  }
  /** `painting` says a front is on its way; otherwise the card goes out with a plain front. */
  send(by: unknown, rawPlace: unknown, rawMessage: unknown, options: { painting?: boolean; now?: Date } = {}): Postcard {
    if (typeof by !== 'string' || !SLUG.test(by) || by === 'owner') throw new PostcardError('Say who is writing it.');
    const place = words(rawPlace, POSTCARD_LIMITS.placeMax, 'The place').replace(/\n/g, ' ');
    if (!place) throw new PostcardError('A postcard comes from somewhere. Name the place.');
    const message = words(rawMessage, POSTCARD_LIMITS.messageMax, 'The back of the card');
    const wordless = this.wordless.includes(by);
    if (wordless && message) throw new PostcardError('That one has no words. Send the card blank.');
    if (!wordless && !message) throw new PostcardError('Write something on the back first.');
    const cards = this.list();
    if (cards.length >= POSTCARD_LIMITS.maxCards) throw new PostcardError('The rack is full.', 413);
    const painting = !!options.painting && !wordless;
    const card: Postcard = { id: randomUUID(), by, place, message, front: null, frontState: painting ? 'painting' : 'plain', sentAt: (options.now ?? new Date()).toISOString() };
    this.write([card, ...cards]);
    return card;
  }
  private change(id: string, edit: (card: Postcard) => Postcard): Postcard | null {
    if (!UUID.test(id)) return null;
    const cards = this.list(), index = cards.findIndex(c => c.id === id);
    if (index < 0) return null;
    cards[index] = edit(cards[index]);
    this.write(cards);
    return cards[index];
  }
  /** The painting dried (a gallery address), or it never came (null): the card keeps its plain front. */
  setFront(id: string, front: string | null): Postcard | null {
    if (front !== null && !FRONT_URL.test(front)) throw new PostcardError('That is not a picture from the Studio.');
    return this.change(id, card => ({ ...card, front, frontState: front ? 'ready' : 'plain' }));
  }
  /** The owner opened the rack: everything waiting has now been seen. */
  markSeen(now = new Date()): number {
    const cards = this.list(), waiting = cards.filter(c => !c.seenAt);
    if (!waiting.length) return 0;
    const at = now.toISOString();
    this.write(cards.map(c => (c.seenAt ? c : { ...c, seenAt: at })));
    return waiting.length;
  }
  unseen(): number { return this.list().filter(c => !c.seenAt).length; }
}
