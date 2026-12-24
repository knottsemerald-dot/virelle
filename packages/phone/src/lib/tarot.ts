// The tarot table's own rules: the deck, an honest shuffle, the spreads, and the
// words a pull is handed to chat in. Nothing in here knows what a card means:
// the meanings live in a private file beside her data and arrive through the API.

export type TarotSuit = 'major' | 'cups' | 'swords' | 'wands' | 'pentacles';
export interface TarotCard { id: string; name: string; suit: TarotSuit; rank: number; numeral: string }
export interface DeckCard { card: string; reversed: boolean }
export interface LaidCard extends DeckCard { place: string; up: boolean }
export interface TarotSpread { id: string; name: string; places: string[]; own?: boolean; follow?: boolean }
export interface TarotMeaning { source: 'book' | 'companion'; book: string; gist: string; questions: string[] }
export interface TarotMeanings { cards: Record<string, TarotMeaning>; columns: Record<string, string>; author: string }
export interface TarotPull { id: string; at: string; spreadId: string; spreadName: string; question: string; cards: { card: string; reversed: boolean; place: string }[]; note: string }

const MAJORS = ['The Fool', 'The Magician', 'The High Priestess', 'The Empress', 'The Emperor', 'The Hierophant', 'The Lovers', 'The Chariot', 'Strength', 'The Hermit', 'Wheel of Fortune', 'Justice', 'The Hanged Man', 'Death', 'Temperance', 'The Devil', 'The Tower', 'The Star', 'The Moon', 'The Sun', 'Judgement', 'The World'];
const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];
const RANKS = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Page', 'Knight', 'Queen', 'King'];
export const TAROT_SUITS: { suit: Exclude<TarotSuit, 'major'>; name: string }[] = [
  { suit: 'cups', name: 'Cups' }, { suit: 'swords', name: 'Swords' }, { suit: 'wands', name: 'Wands' }, { suit: 'pentacles', name: 'Pentacles' },
];
const two = (n: number) => String(n).padStart(2, '0');

/** All 78, in the order a new deck comes out of its box. */
export const TAROT_DECK: TarotCard[] = [
  ...MAJORS.map((name, rank): TarotCard => ({ id: `major-${two(rank)}`, name, suit: 'major', rank, numeral: ROMAN[rank] })),
  ...TAROT_SUITS.flatMap(({ suit, name }) => RANKS.map((rank, i): TarotCard => ({ id: `${suit}-${two(i + 1)}`, name: `${rank} of ${name}`, suit, rank: i + 1, numeral: i < 10 ? String(i + 1) : rank })),
  ),
];
const BY_ID = new Map(TAROT_DECK.map(card => [card.id, card]));
export const tarotCard = (id: string): TarotCard | undefined => BY_ID.get(id);
export const tarotName = (id: string): string => BY_ID.get(id)?.name ?? 'a card';

/** The Majors as three rows of seven beside the Fool: which row, which column. */
export function majorPlace(card: TarotCard): { line: 'First Row' | 'Second Row' | 'Third Row'; column: number; mates: string[] } | null {
  if (card.suit !== 'major' || card.rank === 0) return null;
  const column = ((card.rank - 1) % 7) + 1;
  const line = card.rank <= 7 ? 'First Row' : card.rank <= 14 ? 'Second Row' : 'Third Row';
  const mates = [column, column + 7, column + 14].filter(rank => rank !== card.rank).map(rank => MAJORS[rank]);
  return { line, column, mates };
}

// --- the shuffle -------------------------------------------------------------

/** A whole number from 0 up to (not including) `below`, with no lean toward any of them. */
export type RandomBelow = (below: number) => number;
export const fairRandom: RandomBelow = (below) => {
  if (below <= 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / below) * below, box = new Uint32Array(1);
  // Throw away the few numbers that would make the low cards a hair likelier.
  for (;;) { crypto.getRandomValues(box); if (box[0] < limit) return box[0] % below; }
};
/** A full shuffle: every order of the deck is as likely as any other. With reversals on, each card lands either way up. */
export function shuffleDeck(reversals: boolean, random: RandomBelow = fairRandom, from: readonly string[] = TAROT_DECK.map(c => c.id)): DeckCard[] {
  const ids = [...from];
  for (let i = ids.length - 1; i > 0; i--) { const j = random(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.map(card => ({ card, reversed: reversals ? random(2) === 1 : false }));
}
/** Cut the deck somewhere in its middle and put the bottom on top. */
export function cutDeck(deck: readonly DeckCard[], random: RandomBelow = fairRandom): DeckCard[] {
  if (deck.length < 4) return [...deck];
  const quarter = Math.floor(deck.length / 4), at = quarter + random(deck.length - 2 * quarter);
  return [...deck.slice(at), ...deck.slice(0, at)];
}

// --- spreads -----------------------------------------------------------------

/** The three that come with the table. `follow` = one card, then one more for each question about it. */
export const BUILT_IN_SPREADS: TarotSpread[] = [
  { id: 'one', name: 'one card', places: [''] },
  { id: 'three', name: 'three cards', places: ['', '', ''] },
  { id: 'sit', name: 'sit with it', places: [''], follow: true },
];
export const allSpreads = (own: readonly TarotSpread[]): TarotSpread[] => [...BUILT_IN_SPREADS, ...own.map(s => ({ ...s, own: true }))];

/** Take the top of the deck for a spread. Cards land face down in the order they were drawn. */
export function layCards(deck: readonly DeckCard[], spread: TarotSpread, meanings: TarotMeanings): LaidCard[] {
  if (!deck.length) return [];
  if (spread.follow) {
    const first = deck[0], asked = meanings.cards[first.card]?.questions ?? [];
    const questions = asked.length ? asked : ['', '', ''];
    return [{ ...first, place: '', up: false }, ...deck.slice(1, 1 + questions.length).map((c, i) => ({ ...c, place: questions[i], up: false }))];
  }
  return deck.slice(0, spread.places.length).map((c, i) => ({ ...c, place: spread.places[i] ?? '', up: false }));
}
export function pullWord(spread: TarotSpread): string {
  if (spread.follow) return 'pull';
  const n = spread.places.length;
  return n === 1 ? 'pull one' : `pull ${['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? n}`;
}

// --- words -------------------------------------------------------------------

/** Where a card's reading comes from, as the stamp on its window says it. */
export function readingStamp(meaning: TarotMeaning | undefined, author: string, reader: string): { text: string; own: boolean } {
  if (meaning?.source === 'book') return { text: author ? `from ${author}'s book` : 'from your book', own: false };
  return { text: `${reader}'s reading · not from your books yet`, own: true };
}
/** One line for a card: its name, which way up, and where it sits if it is a Major. */
export function cardLine(entry: { card: string; reversed: boolean }, meanings: TarotMeanings): string {
  const card = tarotCard(entry.card);
  if (!card) return 'a card';
  const place = majorPlace(card), truth = place ? meanings.columns[String(place.column)] : '';
  const where = place ? ` (${place.line}, column ${place.column}${truth ? ` ${truth}` : ''})` : '';
  return `${card.name}${entry.reversed ? ', reversed' : ''}${where}`;
}
/** A pull, written out to hand to chat. Plain words; the reading happens there. */
export function pullMessage(spreadName: string, question: string, laid: readonly { card: string; reversed: boolean; place: string }[], meanings: TarotMeanings): string {
  const lines = [`Tarot pull · ${spreadName}`];
  lines.push(question.trim() ? `My question: ${question.trim()}` : 'No question, just a pull.');
  laid.forEach((entry, i) => {
    const source = meanings.cards[entry.card]?.source === 'book' ? '' : ' · no workbook for this one yet';
    lines.push(`${i + 1}. ${cardLine(entry, meanings)}${entry.place ? ` · for: ${entry.place}` : ''}${source}`);
  });
  lines.push('Read it with me?');
  return lines.join('\n');
}
/** Where a pull is read: her own chat named Tarot when she keeps one, else the chat she has open (never the Treehouse), else the one she last spoke in. */
export function readingThread<T extends { id: string; name?: string | null; type?: string; last_activity_at?: string | null }>(threads: readonly T[], openId: string | null): T | null {
  const chats = threads.filter((t) => t.type !== 'treehouse');
  const latest = (list: readonly T[]) => [...list].sort((x, y) => (y.last_activity_at ?? '').localeCompare(x.last_activity_at ?? ''))[0] ?? null;
  return latest(chats.filter((t) => (t.name ?? '').trim().toLowerCase() === 'tarot')) ?? chats.find((t) => t.id === openId) ?? latest(chats);
}
export function pullDay(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '').toUpperCase();
}
/** What keeps coming up in the pulls she kept: cards seen twice or more, columns of Majors seen three times or more. No dates, no streaks. */
export function showingUp(pulls: readonly TarotPull[], meanings: TarotMeanings, max = 6): { label: string; count: number }[] {
  const cards = new Map<string, number>(), columns = new Map<number, number>();
  for (const pull of pulls) for (const { card: id } of pull.cards) {
    cards.set(id, (cards.get(id) ?? 0) + 1);
    const card = tarotCard(id), place = card ? majorPlace(card) : null;
    if (place) columns.set(place.column, (columns.get(place.column) ?? 0) + 1);
  }
  const out = [
    ...[...cards].filter(([, n]) => n >= 2).map(([id, count]) => ({ label: tarotName(id), count })),
    ...[...columns].filter(([, n]) => n >= 3).map(([column, count]) => ({ label: `column ${column}${meanings.columns[String(column)] ? ` · ${meanings.columns[String(column)]}` : ''}`, count })),
  ];
  return out.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, max);
}
/** Which workbooks are on the shelf, and which are still to come, worked out from the meanings alone. */
export function bookShelf(meanings: TarotMeanings): { have: string[]; missing: string[]; fromBooks: number } {
  const have: string[] = [];
  let fromBooks = 0;
  const hasBook = (id: string) => meanings.cards[id]?.source === 'book';
  for (const card of TAROT_DECK) {
    const m = meanings.cards[card.id];
    if (m?.source !== 'book') continue;
    fromBooks++;
    if (m.book && !have.includes(m.book)) have.push(m.book);
  }
  const missing: string[] = [];
  if (!TAROT_DECK.some(c => c.suit === 'major' && hasBook(c.id))) missing.push('Majors');
  for (const { suit, name } of TAROT_SUITS) if (!TAROT_DECK.some(c => c.suit === suit && c.rank <= 10 && hasBook(c.id))) missing.push(name);
  if (!TAROT_DECK.some(c => c.suit !== 'major' && c.rank > 10 && hasBook(c.id))) missing.push('Courts');
  return { have, missing, fromBooks };
}
export const classicArt = (id: string): string => `/tarot/classic/${id}.webp`;
export const paintedArt = (id: string): string => `/api/tarot/art/${id}`;
