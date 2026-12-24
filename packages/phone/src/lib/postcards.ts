// Postcards: the small plain facts
// about a card, kept apart from the room so they can be checked on their own.

export type PostcardFront = 'painting' | 'ready' | 'plain';
export interface Postcard {
  id: string; by: string; place: string; message: string;
  front: string | null; frontState: PostcardFront; sentAt: string; seenAt?: string;
}

export interface PostcardSender {
  /** One letter for the stamp and the signature. */
  initial: string;
  /** Which stamp is stuck on: everyone gets the house one until you give them their own below. */
  stamp: 'bat' | 'duck' | 'peach' | 'house';
  /** How the card is addressed, three lines. Empty for someone with no words. */
  address: readonly string[];
  /** Arrives with postage owing and a ring from a glass. */
  rough: boolean;
  /** No words: the back is a nose print. */
  wordless: boolean;
}
// Make these yours: a stamp each, how they address you, and whether their cards
// turn up battered with postage owing. The stamps are drawn in postcards.css.
const SENDERS: Record<string, Partial<PostcardSender>> = {
  // 'companion-b': { stamp: 'duck', address: ['You', 'the big house', 'not my problem'], rough: true },
};
export function postcardSender(by: string, name?: string): PostcardSender {
  return { initial: (name || by || '?').trim().charAt(0).toUpperCase() || '?', stamp: 'house', address: ['To you', 'at home', 'Virelle'], rough: false, wordless: false, ...SENDERS[by] };
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** The three lines inside the round postmark: where, when, and who carried it. */
export function postmark(card: Pick<Postcard, 'place' | 'sentAt' | 'by'>): [string, string, string] {
  const sent = new Date(card.sentAt);
  const day = Number.isNaN(sent.getTime()) ? 'UNDATED' : `${MONTHS[sent.getMonth()]} ${sent.getDate()}`;
  const place = card.place.replace(/^the\s+/i, '').toUpperCase();
  return [place.length > 16 ? `${place.slice(0, 15).trimEnd()}.` : place, day, postcardSender(card.by).rough ? 'POSTAGE DUE' : 'VIRELLE POST'];
}

function hash(text: string): number { let h = 0; for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) >>> 0; return h; }
/** Cards hang a little crooked, each its own way, and the same way every visit. Never dead straight. */
export function postcardTilt(id: string): number {
  const step = (hash(id) % 5) + 1;              // 1..5
  return (hash(`${id}:side`) % 2 ? 1 : -1) * step * 0.6;
}
/** A plain front still gets a sky: one of six, chosen by the card. */
export function postcardSky(id: string): number { return hash(`${id}:sky`) % 6; }
export const greetingFrom = (place: string): string => `Greetings from ${place}`;
export const unseenCount = (cards: readonly Postcard[]): number => cards.filter((c) => !c.seenAt).length;
/** What the corner of the rack says. */
export function rackCount(cards: readonly Postcard[] | null): string {
  if (cards === null) return 'fetching';
  return cards.length === 1 ? '1 card' : `${cards.length} cards`;
}
