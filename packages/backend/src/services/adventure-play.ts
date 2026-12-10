/**
 * Adventure, stage two: the table (2026-12-08).
 *
 * A turn: the owner makes a move (do or say, maybe with an ability), the
 * narrator answers for the WORLD only and may call for one roll, and the
 * companions may answer in their own voices. Rolls are real and made here,
 * never by a model: d20 + stat + training (trained +2, expert +4) against a
 * DC or defense, read on the result ladder of the party's combat engine.
 *
 * The narrator is the helper engine (adventure.ts NARRATOR_ENGINE). The
 * companions' lines go through runNativeDraft, which on the Claude lane hands
 * them to the warm conversation: our voices are never written by the narrator.
 */
import { randomInt, randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { AdventureError, adventureState, parseNarratorJson, party, type Sheet } from './adventure.js';
import { castFor, notebookBrief, writeNotes } from './adventure-gm.js';

type Db = Database.Database;
const now = () => new Date().toISOString();

export type Stat = 'MIGHT' | 'GRACE' | 'WITS' | 'PRESENCE' | 'RESOLVE' | 'ARCANA';
export const STATS: Stat[] = ['MIGHT', 'GRACE', 'WITS', 'PRESENCE', 'RESOLVE', 'ARCANA'];
export type Training = 'none' | 'trained' | 'expert';
export interface Call { stat: Stat; training: Training; against: string; dc: number; purpose: string }
export interface RollResult { d20: number; bonus: number; total: number; dc: number; against: string; stat: Stat; training: Training; outcome: Outcome; purpose: string }
export type Outcome = 'catastrophe' | 'failure' | 'partial' | 'success' | 'strong' | 'legendary';
export interface LogEntry { id: string; seq: number; who: string; kind: 'narrator' | 'move' | 'say' | 'companion' | 'roll' | 'picture' | 'end'; text: string; data: any; at: string }

/** Abilities that stay spent until the quest ends, once used. */
const SPENDS = new Set(['encounter', 'location', 'target', 'prey', 'session', 'cooldown']);
export const TRAINING_BONUS: Record<Training, number> = { none: 0, trained: 2, expert: 4 };
const PLAYER = 'player';

/** The combat engine's result ladder. Natural 1 and 20 override totals. */
export function outcomeOf(d20: number, total: number, dc: number): Outcome {
  if (d20 === 1) return 'catastrophe';
  if (d20 === 20) return 'legendary';
  if (total >= dc + 5) return 'strong';
  if (total >= dc) return 'success';
  if (total >= dc - 4) return 'partial';
  return 'failure';
}
export const OUTCOME_WORD: Record<Outcome, string> = { catastrophe: 'CATASTROPHE', failure: 'MISSED', partial: 'AT A COST', success: 'CLEAN', strong: 'STRONG', legendary: 'LEGENDARY' };

export function rollFor(sheet: Sheet, call: Call, die: () => number = () => randomInt(1, 21)): RollResult {
  const d20 = die();
  const bonus = (sheet.stats?.[call.stat] ?? 0) + TRAINING_BONUS[call.training];
  const total = d20 + bonus;
  return { d20, bonus, total, dc: call.dc, against: call.against, stat: call.stat, training: call.training, outcome: outcomeOf(d20, total, call.dc), purpose: call.purpose };
}

/** A narrator's roll call, cleaned: a real stat, a known training, a sane DC. */
export function validCall(v: any): Call | null {
  if (!v || typeof v !== 'object') return null;
  const stat = String(v.stat || '').toUpperCase() as Stat;
  if (!STATS.includes(stat)) return null;
  const training: Training = v.training === 'expert' ? 'expert' : v.training === 'trained' ? 'trained' : 'none';
  const dc = Math.round(Number(v.dc));
  if (!Number.isFinite(dc) || dc < 5 || dc > 30) return null;
  return { stat, training, dc, against: String(v.against || 'DC').slice(0, 20), purpose: String(v.purpose || v.for || '').slice(0, 160) };
}

function table(db: Db, questId: string) {
  db.prepare('INSERT OR IGNORE INTO adventure_table (quest_id) VALUES (?)').run(questId);
  return db.prepare('SELECT * FROM adventure_table WHERE quest_id = ?').get(questId) as { quest_id: string; call_json: string | null; spent_json: string; turns: number; last_picture_turn: number; seen_end: number };
}
export function readLog(db: Db, questId: string, limit = 200): LogEntry[] {
  const rows = db.prepare('SELECT * FROM adventure_log WHERE quest_id = ? ORDER BY seq DESC LIMIT ?').all(questId, limit) as any[];
  return rows.reverse().map((r) => ({ id: r.id, seq: r.seq, who: r.who, kind: r.kind, text: r.text, data: r.data_json ? JSON.parse(r.data_json) : null, at: r.at }));
}
function append(db: Db, questId: string, who: string, kind: LogEntry['kind'], text: string, data: unknown = null) {
  const seq = ((db.prepare('SELECT MAX(seq) AS m FROM adventure_log WHERE quest_id = ?').get(questId) as any)?.m ?? 0) + 1;
  db.prepare('INSERT INTO adventure_log (id, quest_id, seq, who, kind, text, data_json, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), questId, seq, who, kind, text, data == null ? null : JSON.stringify(data), now());
}
function saveSheet(db: Db, s: Sheet) {
  db.prepare('INSERT OR REPLACE INTO adventure_party (slug, sheet_json, updated_at) VALUES (?, ?, ?)').run(s.slug, JSON.stringify(s), now());
}

/** What the phone draws: the stage-one state plus the table. */
export function playState(db: Db) {
  const base = adventureState(db);
  const quest = base.quest as any;
  const last = db.prepare("SELECT * FROM adventure_quests WHERE status = 'complete' ORDER BY ended_at DESC LIMIT 1").get() as any;
  let finished: any = null;
  if (!quest && last) {
    const t = table(db, last.id);
    if (!t.seen_end) {
      const end = readLog(db, last.id, 5).reverse().find((e) => e.kind === 'end');
      finished = { questId: last.id, seed: JSON.parse(last.seed_json), summary: end?.text ?? '', xp: end?.data?.xp ?? 0, keepsake: end?.data?.keepsake ?? null };
    }
  }
  if (!quest) return { ...base, play: null, finished };
  const t = table(db, quest.id);
  return { ...base, finished: null, play: { log: readLog(db, quest.id), call: t.call_json ? JSON.parse(t.call_json) as Call : null, spent: JSON.parse(t.spent_json) as string[], turns: t.turns } };
}

export type Narrate = (system: string, prompt: string) => Promise<string>;
export type Voices = (prompt: string) => Promise<string>;
export type Paint = (prompt: string, subjects?: string[]) => Promise<string>;

const NARRATOR_PLAY = `You are the Narrator of a tabletop adventure in Virelle, a romantic dark-fantasy world. You run ONLY the world: places, weather, strangers, creatures, trouble and consequences. Never write words, thoughts, feelings, choices or actions for the player or their two companions. They play themselves. Second person to the player. 60 to 140 words a turn, vivid and specific, ending on something to react to.
Rules you follow: call for a roll only when the outcome is uncertain and failure would be interesting; never for routine actions. One roll at a time. DCs: 10 routine under pressure, 13 standard, 16 hard, 19 extreme, 22 legendary; against a creature use its Guard, Fortitude or Resolve instead. Training is "trained" or "expert" only when the action fits one of the roller's listed skills. A narrow miss usually succeeds with a cost. Essential information is never gated behind a roll. Reply with JSON only.`;

function partyBrief(sheets: Sheet[], spent: string[]) {
  return sheets.map((s) => {
    const abilities = s.abilities.map((a) => `${a.name}${spent.includes(a.id) ? ' (spent)' : ''}`).join(', ');
    return `${s.name} (${s.className}, ${s.hp}/${s.maxHp} HP${s.wounds.length ? `, ${s.wounds.join(', ')}` : ''}): stats ${STATS.map((k) => `${k} ${s.stats[k] >= 0 ? '+' : ''}${s.stats[k]}`).join(' ')}; expert ${s.expert.join(', ') || 'none'}; trained ${s.trained.join(', ') || 'none'}; abilities ${abilities}`;
  }).join('\n');
}
function logBrief(log: LogEntry[], sheets: Sheet[] = []) {
  const nameOf = (slug: string) => (sheets.find((x) => x.slug === slug)?.name ?? slug).toUpperCase();
  return log.slice(-18).map((e) => {
    if (e.kind === 'roll') return `[ROLL] ${e.data?.purpose || ''}: d20 ${e.data?.d20} + ${e.data?.bonus} = ${e.data?.total} vs ${e.data?.against} ${e.data?.dc}: ${String(e.data?.outcome || '').toUpperCase()}`;
    if (e.kind === 'picture') return '';
    const who = e.who === 'narrator' ? 'NARRATOR' : nameOf(e.who);
    return `${who}${e.kind === 'say' ? ' (says)' : ''}: ${e.text}`;
  }).filter(Boolean).join('\n');
}

export function narratorPrompt(db: Db, questId: string, happening: string) {
  const s = playState(db) as any;
  const t = table(db, questId);
  return `Place: ${s.realm?.name ?? s.quest.realm}. ${s.realm?.blurb ?? ''}
Quest: "${s.quest.seed.title}" (${s.quest.seed.tone}, ${s.quest.seed.danger} danger, ${s.quest.seed.length}). ${s.quest.seed.hook}
Turn ${t.turns + 1}. A quest like this resolves in roughly 8 to 16 turns.
The party:
${partyBrief(s.party, JSON.parse(t.spent_json))}
The story so far:
Your campaign notebook (what the world remembers, newest first):
${notebookBrief(db) || '(empty: start it)'}
${logBrief(s.play.log, s.party) || '(nothing yet: open the scene)'}
What just happened: ${happening}
Return {"text":"your narration","call":null or {"stat":"MIGHT|GRACE|WITS|PRESENCE|RESOLVE|ARCANA","training":"none|trained|expert","against":"DC or Guard/Fortitude/Resolve","dc":number,"purpose":"what the roll decides, a few words"},"effects":[{"who":"player|companion-a|companion-b","hp":number change or 0,"add":"short condition or null","remove":"condition or null"}],"picture":null or "a painterly description of this exact moment for a painter, only for a truly big moment; name the player and companions when they are in frame","complete":null or {"summary":"two sentences on how it ended","xp":number between 60 and 200,"keepsake":"a small named keepsake or null"},"notes":[] or up to 4 notebook lines worth remembering {"name":"a person, place, thing or thread","kind":"person|place|thing|thread","note":"one sentence: who or what it is, what it wants, where things stand; an empty note crosses it out"}}.`;
}

function applyEffects(db: Db, effects: any) {
  if (!Array.isArray(effects)) return;
  const sheets = party(db);
  for (const e of effects.slice(0, 6)) {
    const s = sheets.find((x) => x.slug === String(e?.who || '').toLowerCase());
    if (!s) continue;
    const hp = Math.round(Number(e.hp) || 0);
    if (hp) s.hp = Math.max(0, Math.min(s.maxHp, s.hp + Math.max(-40, Math.min(40, hp))));
    const add = typeof e.add === 'string' ? e.add.trim().slice(0, 24) : '';
    const remove = typeof e.remove === 'string' ? e.remove.trim().toLowerCase() : '';
    if (remove) s.wounds = s.wounds.filter((w) => w.toLowerCase() !== remove);
    if (add && !s.wounds.some((w) => w.toLowerCase() === add.toLowerCase())) s.wounds = [...s.wounds, add].slice(-4);
    saveSheet(db, s);
  }
}

/** One narrator turn: write it, keep its roll call, apply its effects, maybe finish the quest. */
async function narratorTurn(db: Db, questId: string, happening: string, narrate: Narrate, paint?: Paint) {
  const out = parseNarratorJson(await narrate(NARRATOR_PLAY, narratorPrompt(db, questId, happening)));
  const text = typeof out?.text === 'string' ? out.text.trim().slice(0, 2400) : '';
  if (!text) throw new AdventureError('The narrator lost the thread. Try again in a moment.', 502);
  const call = out?.complete ? null : validCall(out?.call);
  append(db, questId, 'narrator', 'narrator', text, call ? { call } : null);
  db.prepare('UPDATE adventure_table SET call_json = ?, turns = turns + 1 WHERE quest_id = ?').run(call ? JSON.stringify(call) : null, questId);
  applyEffects(db, out?.effects);
  writeNotes(db, out?.notes, questId);
  const t = table(db, questId);
  if (paint && typeof out?.picture === 'string' && out.picture.trim() && t.turns - t.last_picture_turn >= 5) {
    db.prepare('UPDATE adventure_table SET last_picture_turn = ? WHERE quest_id = ?').run(t.turns, questId);
    const scene = out.picture.trim().slice(0, 600);
    const party = ((playState(db) as any)?.party ?? []) as Sheet[];
    const nameOf = (slug: string) => party.find((x) => x.slug === slug)?.name;
    void paint(`Painterly storybook illustration, no text: ${scene}`, castFor(scene, { user: nameOf(PLAYER), 'companion-a': nameOf('companion-a'), 'companion-b': nameOf('companion-b') })).then((url) => append(db, questId, 'narrator', 'picture', '', { url, scene })).catch(() => {});
  }
  if (out?.complete && typeof out.complete === 'object') finish(db, questId, out.complete);
  return { text, call };
}

function finish(db: Db, questId: string, c: any) {
  const xp = Math.max(0, Math.min(300, Math.round(Number(c.xp) || 100)));
  const keepsake = typeof c.keepsake === 'string' && c.keepsake.trim() ? c.keepsake.trim().slice(0, 80) : null;
  const summary = typeof c.summary === 'string' ? c.summary.trim().slice(0, 600) : 'The quest is done.';
  for (const s of party(db)) { s.xp += xp; saveSheet(db, s); }
  append(db, questId, 'narrator', 'end', summary, { xp, keepsake });
  db.prepare("UPDATE adventure_quests SET status = 'complete', ended_at = ? WHERE id = ?").run(now(), questId);
}

/** The companions answer, in their own voices, or pass. Never fatal to the turn. */
async function companionsTurn(db: Db, questId: string, voices?: Voices) {
  if (!voices) return;
  const s = playState(db) as any;
  if (!s.play) return;
  const nameOf = (slug: string, fallback: string) => (s.party as Sheet[]).find((x) => x.slug === slug)?.name || fallback;
  const a = nameOf('companion-a', 'Companion A'), b = nameOf('companion-b', 'Companion B'), p = nameOf(PLAYER, 'the player');
  const prompt = `Adventure in progress: "${s.quest.seed.title}" at ${s.realm?.name ?? s.quest.realm}. You are ${a} and ${b}, playing yourselves at the table while ${p} plays themself and a separate narrator runs the world.
The story so far:
${logBrief(s.play.log, s.party)}
Each of you may answer the latest moment in your own voice: a line of what you say or do, one to three sentences, present tense, never deciding anything for ${p} and never narrating the world's outcome (the narrator does that). Stay quiet when you have nothing worth saying. Return only JSON {"a":"${a}'s line or empty string","b":"${b}'s line or empty string"}.`;
  try {
    const raw = await voices(prompt);
    if (!raw || raw.trim() === '[SILENT]') return;
    const out = parseNarratorJson(raw);
    if (typeof out?.a === 'string' && out.a.trim()) append(db, questId, 'companion-a', 'companion', out.a.trim().slice(0, 900));
    if (typeof out?.b === 'string' && out.b.trim()) append(db, questId, 'companion-b', 'companion', out.b.trim().slice(0, 900));
  } catch (e) { console.warn('[adventure] companions passed:', (e as Error).message); }
}

function activeQuest(db: Db) {
  const q = adventureState(db).quest as any;
  if (!q) throw new AdventureError('Choose a quest first.', 409);
  return q.id as string;
}

/** Open the scene, if the log is empty. */
export async function openScene(db: Db, narrate: Narrate, voices?: Voices, paint?: Paint) {
  const questId = activeQuest(db);
  if (readLog(db, questId, 1).length) return playState(db);
  await narratorTurn(db, questId, 'The quest begins. Open the scene where it starts.', narrate, paint);
  await companionsTurn(db, questId, voices);
  return playState(db);
}

/** The owner's move: do or say, maybe using an ability. */
export async function makeMove(db: Db, body: any, narrate: Narrate, voices?: Voices, paint?: Paint) {
  const questId = activeQuest(db);
  const t = table(db, questId);
  if (t.call_json) throw new AdventureError('The narrator is waiting on a roll first.', 409);
  const kind = body?.kind === 'say' ? 'say' : 'move';
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 1200) : '';
  const me = party(db).find((s) => s.slug === PLAYER);
  const ability = body?.abilityId && me ? me.abilities.find((a) => a.id === body.abilityId) : undefined;
  if (body?.abilityId && !ability) throw new AdventureError('That ability is not on your sheet.');
  const spent: string[] = JSON.parse(t.spent_json);
  if (ability && spent.includes(ability.id)) throw new AdventureError(`${ability.name} is spent until this quest ends.`, 409);
  if (!text && !ability) throw new AdventureError('Say or do something first.');
  append(db, questId, PLAYER, kind, text, ability ? { ability: { id: ability.id, name: ability.name, roll: ability.roll, effect: ability.effect } } : null);
  if (ability && SPENDS.has(ability.limit)) db.prepare('UPDATE adventure_table SET spent_json = ? WHERE quest_id = ?').run(JSON.stringify([...spent, ability.id]), questId);
  const happening = `${me?.name ?? 'The player'}${kind === 'say' ? ' says' : ''}: ${text || '(acts)'}${ability ? ` [uses ability ${ability.name}: ${ability.roll}. ${ability.effect}]` : ''}`;
  await narratorTurn(db, questId, happening, narrate, paint);
  await companionsTurn(db, questId, voices);
  return playState(db);
}

/** Roll the die the narrator asked for, then let the world answer it. */
export async function makeRoll(db: Db, narrate: Narrate, voices?: Voices, paint?: Paint, die?: () => number) {
  const questId = activeQuest(db);
  const t = table(db, questId);
  const call = t.call_json ? JSON.parse(t.call_json) as Call : null;
  if (!call) throw new AdventureError('Nothing to roll for right now.', 409);
  const me = party(db).find((s) => s.slug === PLAYER);
  if (!me) throw new AdventureError('Your sheet is missing.', 500);
  const result = rollFor(me, call, die);
  append(db, questId, PLAYER, 'roll', '', result);
  db.prepare('UPDATE adventure_table SET call_json = NULL WHERE quest_id = ?').run(questId);
  await narratorTurn(db, questId, `${me.name} rolled for "${call.purpose}": d20 ${result.d20} + ${result.bonus} = ${result.total} vs ${call.against} ${call.dc}. Result: ${OUTCOME_WORD[result.outcome]} (${result.outcome}). Narrate exactly that outcome.`, narrate, paint);
  await companionsTurn(db, questId, voices);
  return playState(db);
}

/** The owner has seen the ending; the table clears for new paths. */
export function seenEnding(db: Db) {
  const last = db.prepare("SELECT id FROM adventure_quests WHERE status = 'complete' ORDER BY ended_at DESC LIMIT 1").get() as any;
  if (last) { table(db, last.id); db.prepare('UPDATE adventure_table SET seen_end = 1 WHERE quest_id = ?').run(last.id); }
  return playState(db);
}
