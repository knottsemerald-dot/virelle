// Dirty Laundry: a fill-in-the-blank party game.
// The phone keeps the table (deck, hands, score); the house only asks the
// companions for their moves, through the same Questing door Doubles & Dice uses.
// One draft per move covers both voices, so you wait for one answer, not two.
import type Database from 'better-sqlite3';
import { draft } from './doubles-companion.js';
import { QuestError } from './life-quests.js';

/** The guest's engine call (the Adventure narrator, a separate model). */
export type Narrate = (system: string, prompt: string) => Promise<string>;

export type Mate = 'a' | 'b';
export type Seat = 'you' | Mate | 'guest';
export type Names = Record<Seat, string>;
/** The table's own tone and its fourth seat, written on the phone under "make it yours". */
export interface House { tone: string; guestName: string; guestPersona: string }
export interface Played { card: string; line: string }
export interface Say { who: Seat; text: string }
export const LAUNDRY_HAND_MAX = 10;
export const LAUNDRY_CARD_MAX = 200;

/** Whatever the owner wrote about their table, tidied. Nothing written means the defaults. */
export function cleanHouse(raw: any): House {
  const text = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  return { tone: text(raw?.tone, 300), guestName: text(raw?.guestName, 40) || 'The Guest', guestPersona: text(raw?.guestPersona, 1500) };
}

const voice = (h: House) => `Each of you speaks as yourself, in your own usual voice. ${h.tone ? `The table's tone, in the owner's words: ${h.tone}.` : 'Match the tone of the cards: no cruder than the deck is.'} Plain text only: no asterisks, no markdown.`;

// The chatter is one little conversation: every line answers the one before.
const talk = (n: Names) => `Write it as a real back-and-forth between ${n.a} and ${n.b}, sitting at the same table: each line answers, teases or one-ups the line right before it, by name, about what was just said. No two lines that could be swapped around. Do not repeat the card text, the table already shows it.`;
const TALK_SHAPE = '"talk":[{"who":"a or b","text":"one short line, under 20 words"}, ...]';
const key = (n: Names) => `In the JSON, "a" is ${n.a} and "b" is ${n.b}.`;

/** Asterisks render raw on the table, so bold-insult markdown comes out. */
const plain = (t: string) => t.replace(/\*+/g, '').replace(/\s+/g, ' ').trim();

/** A conversation, in order. Only the companions at the table may speak, and at most six lines. */
export function parseTalk(raw: unknown, allowed: Mate[]): Say[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => x && allowed.includes(x.who) && typeof x.text === 'string' && plain(x.text))
    .slice(0, 6).map((x) => ({ who: x.who as Mate, text: plain(x.text).slice(0, 300) }));
}

function cleanList(raw: unknown, label: string): string[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > LAUNDRY_HAND_MAX) throw new QuestError(`${label} needs between 1 and ${LAUNDRY_HAND_MAX} cards.`, 400);
  return raw.map((c) => { if (typeof c !== 'string' || !c.trim()) throw new QuestError(`${label} has a blank card.`, 400); return c.trim().slice(0, LAUNDRY_CARD_MAX); });
}

export function cleanPrompt(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) throw new QuestError('There is no prompt card on the table.', 400);
  return raw.trim().slice(0, 300);
}

export function cleanHands(raw: any): Partial<Record<Mate | 'guest', string[]>> {
  const out: Partial<Record<Mate | 'guest', string[]>> = {};
  for (const mate of ['a', 'b'] as Mate[]) if (raw?.[mate] != null) out[mate] = cleanList(raw[mate], `Companion ${mate.toUpperCase()}'s hand`);
  if (raw?.guest != null) out.guest = cleanList(raw.guest, "The guest's hand");
  if (!out.a && !out.b && !out.guest) throw new QuestError('Nobody is playing a card this round.', 400);
  return out;
}

/** The companions' hands only: the guest's cards never reach their prompt. */
const mateHands = (h: Partial<Record<Mate | 'guest', string[]>>): Partial<Record<Mate, string[]>> => {
  const out: Partial<Record<Mate, string[]>> = {};
  if (h.a) out.a = h.a; if (h.b) out.b = h.b;
  return out;
};

export function playPrompt(prompt: string, hands: Partial<Record<Mate, string[]>>, n: Names, h: House): string {
  const who = (Object.keys(hands) as Mate[]);
  const lines = who.map((b) => `${n[b]}'s hand:\n${hands[b]!.map((c, i) => `${i + 1}. ${c}`).join('\n')}`).join('\n\n');
  const shape = who.map((b) => `"${b}":{"card":"exact text of one card from ${n[b]}'s hand","line":"one short in-character line, under 25 words, said as you slap it down"}`).join(',');
  const banter = who.length > 1 ? ` ${n.a} slaps a card down first; ${n.b}'s line answers ${n.a}'s line directly, trash-talking across the table. Neither line may give away which card was played.` : ' The line must not give away which card was played.';
  return `Dirty Laundry, a fill-in-the-blank card game with ${n.you}. A prompt card is face up:\n"${prompt}"\n\n${lines}\n\nPlay the card from your own hand that makes the funniest completed sentence.${banter} ${voice(h)} ${key(n)}\nReturn only JSON {${shape}}.`;
}

function matchCard(hand: string[], raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const want = raw.trim().toLowerCase();
  return hand.find((c) => c.toLowerCase() === want) ?? hand.find((c) => c.toLowerCase().includes(want) || want.includes(c.toLowerCase())) ?? null;
}

export function parsePlay(j: any, hands: Partial<Record<Mate, string[]>>): Partial<Record<Mate, Played>> {
  const out: Partial<Record<Mate, Played>> = {};
  for (const b of Object.keys(hands) as Mate[]) {
    const card = matchCard(hands[b]!, j?.[b]?.card);
    if (!card) throw new QuestError(`Companion ${b.toUpperCase()} played a card that wasn't in hand.`, 502);
    out[b] = { card, line: typeof j[b].line === 'string' ? plain(j[b].line).slice(0, 300) : '' };
  }
  return out;
}

// The fourth seat: a guest who plays a card every round and takes a turn
// picking, blind. It runs on the Adventure narrator's engine, a separate model,
// and never writes a word for the companions or for you. Name it and give it a
// personality under "make it yours"; with nothing written it is a plain good sport.
export function guestSystem(n: Names, h: House): string {
  return `You are ${n.guest}, a seat at Dirty Laundry, a fill-in-the-blank card game ${n.you} plays with ${n.a} and ${n.b}.

Who you are: ${h.guestPersona || 'a cheerful stranger who wandered in, takes the game far too seriously, and has a short, odd story for everything.'}

${h.tone ? `The table's tone, in the owner's words: ${h.tone}.` : 'Match the tone of the cards: no cruder than the deck is.'}

Rules: speak only as ${n.guest}, one short line, never for anyone else. Answer with JSON only.`;
}

export function guestPlayPrompt(prompt: string, hand: string[]): string {
  return `The prompt card, face up:\n"${prompt}"\n\nYour hand:\n${hand.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\nPlay the card that makes the funniest completed sentence. You are trying to win. Your line is said as you slap it down face down, so it must NOT reveal or hint at which card you played. Return only JSON {"card":"exact text of one card from your hand","line":"one short line from you, under 20 words"}.`;
}

export function guestPickPrompt(prompt: string, cards: string[]): string {
  return `You are picking this round. The prompt card:\n"${prompt}"\n\nThe answers, face down. You can't see who played which:\n${cards.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\nRead each one into the blank. Pick the funniest completed sentence. Don't read the card back word for word, the table already shows it: just react to it. Return only JSON {"pick":number of the winning card,"line":"you reacting to the winner, under 35 words"}.`;
}

/** After the guest's blind pick the companions react. The pick is over, so knowing whose is whose rigs nothing. */
export function reactPrompt(prompt: string, cards: string[], owners: Seat[], win: number, guestSaid: string, n: Names, h: House): string {
  const mates = (['a', 'b'] as Mate[]).filter((b) => owners.includes(b));
  const table = cards.map((c, i) => `${i + 1}. "${c}" (played by ${n[owners[i]]})`).join('\n');
  const said = guestSaid ? `\n\n${n.guest} just said, reading it out: "${guestSaid}"` : '';
  const how = mates.length > 1
    ? `Three or four lines, alternating, starting with whichever of you has the most to say. The first line answers ${n.guest} directly. ${talk(n)} Gloat if you won, complain if you lost.`
    : `One or two lines from ${n[mates[0]]}, answering ${n.guest} directly. Do not repeat the card text.`;
  return `Dirty Laundry, a fill-in-the-blank card game with ${n.you}. ${n.guest}, the fourth seat, picked the winner this round, blind. The prompt card:\n"${prompt}"\n\nThe table, now flipped:\n${table}\n\nThe winner: card ${win + 1}, played by ${n[owners[win]]}.${said}\n\n${how} ${voice(h)} ${key(n)}\nReturn only JSON {${TALK_SHAPE}}.`;
}

export const parseReact = (j: any, owners: Seat[]): Say[] => parseTalk(j?.talk, (['a', 'b'] as Mate[]).filter((b) => owners.includes(b)));

const guestLine = (raw: unknown, max: number) => typeof raw === 'string' ? plain(raw).slice(0, max) : '';

export function parseGuestCard(j: any, hand: string[]): Played {
  const card = matchCard(hand, j?.card);
  if (!card) throw new QuestError("The guest played a card that wasn't in hand. Try again.", 502);
  return { card, line: guestLine(j?.line, 200) };
}

export function parseGuestPick(j: any, cards: string[]): { index: number; line: string } {
  const n = Number(j?.pick);
  if (!Number.isInteger(n) || n < 1 || n > cards.length) throw new QuestError('The guest pointed at a card that is not on the table. Try again.', 502);
  return { index: n - 1, line: guestLine(j?.line, 300) };
}

function json(text: string): any {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new QuestError('The guest mumbled something. Try again.', 502);
  try { return JSON.parse(t.slice(a, b + 1)); } catch { throw new QuestError('The guest mumbled something. Try again.', 502); }
}

async function guest(narrate: Narrate, system: string, prompt: string): Promise<any> {
  try { return json(await narrate(system, prompt)); }
  catch (e) { if (e instanceof QuestError) throw e; throw new QuestError('The guest stepped out for a minute. Try again.', 502); }
}

export function pickPrompt(picker: Mate, prompt: string, cards: string[], n: Names, h: House): string {
  const me = n[picker], other = n[picker === 'a' ? 'b' : 'a'];
  return `Dirty Laundry, a fill-in-the-blank card game with ${n.you}. ${me} is the picker this round. The prompt card:\n"${prompt}"\n\nThe answers, face down, so you don't know whose is whose:\n${cards.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\n${me}, pick the funniest one. Then the talk: three or four lines, alternating, ${me} first, reacting to the winner. ${other} answers ${me}'s pick, ${me} fires back. ${talk(n)} ${voice(h)} ${key(n)}\nReturn only JSON {"pick":number of the winning card,${TALK_SHAPE}}.`;
}

export function parsePick(j: any, cards: string[]): { index: number; says: Say[] } {
  const n = Number(j?.pick);
  if (!Number.isInteger(n) || n < 1 || n > cards.length) throw new QuestError('The picker pointed at a card that is not on the table.', 502);
  return { index: n - 1, says: parseTalk(j?.talk, ['a', 'b']) };
}

export const MATE_ID: Record<Mate, string> = { a: 'companion-a', b: 'companion-b' };

/** Who is sitting down: the companions' own names, and yours from the house settings. */
export function tableNames(db: Database.Database, you: string, h: House): Names {
  const name = (id: string, fallback: string) => (db.prepare('SELECT display_name FROM companions WHERE id = ?').get(id) as { display_name?: string } | undefined)?.display_name?.trim() || fallback;
  return { you: you.trim() || 'the owner', a: name(MATE_ID.a, 'Companion A'), b: name(MATE_ID.b, 'Companion B'), guest: h.guestName };
}

export async function laundryPlay(db: Database.Database, you: string, rawPrompt: unknown, rawHands: unknown, rawHouse: unknown, narrate: Narrate) {
  const prompt = cleanPrompt(rawPrompt), hands = cleanHands(rawHands), h = cleanHouse(rawHouse), n = tableNames(db, you, h);
  const mates = mateHands(hands);
  const lead: Mate | null = mates.a ? 'a' : mates.b ? 'b' : null;
  const [theirs, guestCard] = await Promise.all([
    lead ? draft(db, MATE_ID[lead], playPrompt(prompt, mates, n, h)).then((j) => parsePlay(j, mates)) : Promise.resolve({} as Partial<Record<Mate, Played>>),
    hands.guest ? guest(narrate, guestSystem(n, h), guestPlayPrompt(prompt, hands.guest)).then((j) => parseGuestCard(j, hands.guest!)) : Promise.resolve(null),
  ]);
  const played: Partial<Record<Mate | 'guest', Played>> = { ...theirs };
  if (guestCard) played.guest = guestCard;
  return { played };
}

const SEATS: Seat[] = ['you', 'a', 'b', 'guest'];

export async function laundryPick(db: Database.Database, you: string, rawPicker: unknown, rawPrompt: unknown, rawCards: unknown, rawOwners: unknown, rawHouse: unknown, narrate: Narrate) {
  if (rawPicker !== 'a' && rawPicker !== 'b' && rawPicker !== 'guest') throw new QuestError('Only a companion or the guest can be asked to pick.', 400);
  const prompt = cleanPrompt(rawPrompt), cards = cleanList(rawCards, 'The table'), h = cleanHouse(rawHouse), n = tableNames(db, you, h);
  if (rawPicker === 'guest') {
    // Owners are only for the companions' reaction AFTER the blind pick; the guest never sees them.
    const owners = Array.isArray(rawOwners) && rawOwners.length === cards.length && rawOwners.every((o) => SEATS.includes(o)) ? rawOwners as Seat[] : null;
    if (!owners) throw new QuestError('The table lost track of whose cards are whose.', 400);
    const { index, line } = parseGuestPick(await guest(narrate, guestSystem(n, h), guestPickPrompt(prompt, cards)), cards);
    const mates = (['a', 'b'] as Mate[]).filter((b) => owners.includes(b));
    let says: Say[] = [];
    if (mates.length) { try { says = parseReact(await draft(db, MATE_ID[mates[0]], reactPrompt(prompt, cards, owners, index, line, n, h)), owners); } catch { says = []; } }
    return { index, says: [...(line ? [{ who: 'guest' as Seat, text: line }] : []), ...says] };
  }
  return parsePick(await draft(db, MATE_ID[rawPicker], pickPrompt(rawPicker, prompt, cards, n, h)), cards);
}
