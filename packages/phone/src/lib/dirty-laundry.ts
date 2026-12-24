// Dirty Laundry: the table lives on the phone. Four seats (you, two companions
// and a guest, so whoever picks always has strangers on the table), a picker who
// moves round, seven cards in every hand, first to 7.
// Pure functions only; the component asks the house for the companions' moves.
import { LAUNDRY_ANSWERS, LAUNDRY_PROMPTS } from './dirty-laundry-deck';

export type Seat = 'you' | 'a' | 'b' | 'guest';
export const SEATS: Seat[] = ['you', 'a', 'b', 'guest'];
export const HAND = 7;
export const TARGET = 7;
export const STORE_KEY = 'virelle.dirty-laundry';
export const DECK_KEY = 'virelle.dirty-laundry.deck';

/** What makes the table yours: the cards, the tone, and who sits in the fourth seat. */
export interface Deck { prompts: string[]; answers: string[]; tone: string; guestName: string; guestPersona: string }
export const DECK_MIN = { prompts: 8, answers: 40 } as const;
export const DEFAULT_DECK: Deck = { prompts: [...LAUNDRY_PROMPTS], answers: [...LAUNDRY_ANSWERS], tone: '', guestName: 'The Guest', guestPersona: '' };

const lines = (t: string) => [...new Set(t.split('\n').map((l) => l.trim()).filter(Boolean))];
/** One card per line. Throws in plain words when the deck cannot be dealt. */
export function parseDeck(raw: { prompts: string; answers: string; tone: string; guestName: string; guestPersona: string }): Deck {
  const prompts = lines(raw.prompts).map((p) => p.slice(0, 300)), answers = lines(raw.answers).map((a) => a.slice(0, 200));
  const bad = prompts.find((p) => p.split('____').length !== 2);
  if (bad) throw new Error(`Every prompt needs exactly one blank (____). This one doesn't: "${bad.slice(0, 60)}"`);
  if (prompts.length < DECK_MIN.prompts) throw new Error(`The deck needs at least ${DECK_MIN.prompts} different prompts. You have ${prompts.length}.`);
  if (answers.length < DECK_MIN.answers) throw new Error(`The deck needs at least ${DECK_MIN.answers} different answers. You have ${answers.length}.`);
  return { prompts, answers, tone: raw.tone.trim().slice(0, 300), guestName: raw.guestName.trim().slice(0, 40) || DEFAULT_DECK.guestName, guestPersona: raw.guestPersona.trim().slice(0, 1500) };
}
export function loadDeck(raw: string | null): Deck {
  try {
    const d = raw ? JSON.parse(raw) : null;
    if (!d || !Array.isArray(d.prompts) || !Array.isArray(d.answers)) return DEFAULT_DECK;
    return parseDeck({ prompts: d.prompts.join('\n'), answers: d.answers.join('\n'), tone: String(d.tone ?? ''), guestName: String(d.guestName ?? ''), guestPersona: String(d.guestPersona ?? '') });
  } catch { return DEFAULT_DECK; }
}

export interface Play { who: Seat; card: string; line: string }
export interface Say { who: Seat; text: string }
export interface Round {
  prompt: string;
  picker: Seat;
  phase: 'choose' | 'asking' | 'flip' | 'picking' | 'done';
  plays: Play[];          // shuffled order, face down until flipped
  flipped: number[];
  winner: number | null;  // index into plays
  says: Say[];            // reactions once the winner is out
}
export interface Game {
  v: 1;
  scores: Record<Seat, number>;
  pickerAt: number;
  /** The whole deck this game was dealt from, so the piles can be refilled. */
  deck: { prompts: string[]; answers: string[] };
  prompts: string[];
  answers: string[];
  hands: Record<Seat, string[]>;
  round: Round | null;
  champion: Seat | null;
}

export type Rng = () => number;
export function shuffle<T>(list: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}


function draw(g: Game, seat: Seat, rng: Rng): void {
  while (g.hands[seat].length < HAND) {
    if (!g.answers.length) g.answers = shuffle(g.deck.answers.filter((a) => !SEATS.some((s) => g.hands[s].includes(a))), rng);
    if (!g.answers.length) return;
    g.hands[seat].push(g.answers.shift()!);
  }
}

export function newGame(rng: Rng = Math.random, deck: Pick<Deck, 'prompts' | 'answers'> = DEFAULT_DECK): Game {
  const g: Game = { v: 1, scores: { you: 0, a: 0, b: 0, guest: 0 }, pickerAt: Math.floor(rng() * SEATS.length), deck: { prompts: [...deck.prompts], answers: [...deck.answers] }, prompts: shuffle(deck.prompts, rng), answers: shuffle(deck.answers, rng), hands: { you: [], a: [], b: [], guest: [] }, round: null, champion: null };
  SEATS.forEach((s) => draw(g, s, rng));
  return g;
}

export function startRound(g: Game, rng: Rng = Math.random): Game {
  const n: Game = structuredClone(g);
  if (!n.prompts.length) n.prompts = shuffle(n.deck.prompts, rng);
  const picker = SEATS[n.pickerAt % SEATS.length];
  n.round = { prompt: n.prompts.shift()!, picker, phase: picker === 'you' ? 'asking' : 'choose', plays: [], flipped: [], winner: null, says: [] };
  return n;
}

/** Who plays a card this round (everyone but the picker). */
export const players = (picker: Seat) => SEATS.filter((s) => s !== picker);
/** The companions whose cards the house must ask for. */
export const companionsPlaying = (picker: Seat) => players(picker).filter((s) => s === 'a' || s === 'b') as Array<'a' | 'b'>;
/** Everyone the house plays for this round: the companions, and the guest unless the guest picks. */
export const housePlaying = (picker: Seat) => players(picker).filter((s) => s !== 'you') as Array<'a' | 'b' | 'guest'>;

/** Lay the round's cards face down, in an order that hides whose is whose. */
export function layCards(g: Game, plays: Play[], rng: Rng = Math.random): Game {
  const n: Game = structuredClone(g);
  const r = n.round!;
  for (const p of plays) n.hands[p.who] = n.hands[p.who].filter((c) => c !== p.card);
  r.plays = shuffle(plays, rng);
  r.flipped = [];
  r.phase = r.picker === 'you' ? 'flip' : 'picking';
  return n;
}

export function flip(g: Game, i: number): Game {
  const n: Game = structuredClone(g);
  if (!n.round!.flipped.includes(i)) n.round!.flipped.push(i);
  return n;
}

export function crown(g: Game, i: number, says: Say[] = [], rng: Rng = Math.random): Game {
  const n: Game = structuredClone(g);
  const r = n.round!;
  r.winner = i; r.says = says; r.phase = 'done';
  r.flipped = r.plays.map((_, k) => k);
  const who = r.plays[i].who;
  n.scores[who] += 1;
  if (n.scores[who] >= TARGET) n.champion = who;
  n.pickerAt = (n.pickerAt + 1) % SEATS.length;
  SEATS.forEach((s) => draw(n, s, rng));
  return n;
}

export function fillBlank(prompt: string, card: string): string {
  const bit = card.replace(/[.!]$/, '');
  return prompt.includes('____') ? prompt.replace('____', bit) : `${prompt} ${card}`;
}

/** A saved game, or null when there isn't a readable one. */
export function load(raw: string | null): Game | null {
  try {
    const g = raw ? JSON.parse(raw) : null;
    return g && g.v === 1 && g.scores && g.deck && SEATS.every((s) => Array.isArray(g.hands?.[s])) ? g as Game : null;
  } catch { return null; }
}
