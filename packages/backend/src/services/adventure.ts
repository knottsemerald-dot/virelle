/**
 * The Adventure page (Questing → Adventure). Stage one: where the party is,
 * the painted backdrop for that place, three quest seeds drawn for it, the
 * party's sheets and the chosen quest.
 *
 * The narrator is a separate engine from the companions (the owner's choice,
 * Dec 2026): GPT-6.3 Astra through the Codex sign-in. It runs the WORLD only:
 * places, people, trouble. It never speaks for the owner or the companions.
 */
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { buildVirellePostHouseDigest } from './virelle-post.js';
import { notebookBrief } from './adventure-gm.js';

export const NARRATOR_ENGINE = { provider: 'codex', model: 'gpt-6.3-astra' } as const;

export class AdventureError extends Error { constructor(message: string, public status = 400) { super(message); } }

export type Limit = 'at-will' | 'free' | 'reaction' | 'round' | 'encounter' | 'location' | 'target' | 'prey' | 'session' | 'cooldown' | 'passive';
export interface Ability { id: string; name: string; roll: string; effect: string; limit: Limit; limitLabel: string; needs?: string }
export interface Sheet {
  slug: 'player' | 'companion-a' | 'companion-b'; name: string; className: string; emoji: string; level: number; xp: number;
  hp: number; maxHp: number; guard: number; fortitude: number; resolve: number;
  stats: Record<'MIGHT' | 'GRACE' | 'WITS' | 'PRESENCE' | 'RESOLVE' | 'ARCANA', number>;
  expert: string[]; trained: string[]; resource?: { name: string; value: number; max: number };
  abilities: Ability[]; equipment: string[]; wounds: string[];
}
export interface Realm { name: string; blurb: string; mood: string; palette: { sky: string; glow: string; accent: string }; particles: 'snow' | 'embers' | 'motes' | 'rain' | 'petals' | 'stars'; scene: string }
export interface Seed { title: string; hook: string; tone: string; danger: 'low' | 'medium' | 'high'; length: string; sigil: string }

const a = (id: string, name: string, roll: string, effect: string, limit: Limit, limitLabel: string, needs?: string): Ability => ({ id, name, roll, effect, limit, limitLabel, ...(needs ? { needs } : {}) });

/** Level 2 baselines from the party sheets (playing-virelle-adventures), fresh at 400 XP. */
export function freshParty(): Sheet[] {
  return [
    { slug: 'player', name: 'You', className: 'Lustwing', emoji: '✨', level: 2, xp: 400, hp: 30, maxHp: 30, guard: 14, fortitude: 10, resolve: 11,
      stats: { MIGHT: 0, GRACE: 3, WITS: 2, PRESENCE: 2, RESOLVE: 1, ARCANA: 3 }, expert: ['Sensory Magic'], trained: ['Glamour', 'Flight', 'Fae Tricks', 'Creative Reality Magic'],
      resource: { name: 'Dusted links', value: 0, max: 3 },
      abilities: [
        a('lustdust-kiss', 'Lustdust Kiss', 'd20 + ARCANA + Expert vs Resolve', 'Dust a target: break concentration, Exposed until its next turn.', 'at-will', 'At will'),
        a('feel-me-overstimulate', 'Feel Me: Overstimulate', 'd20 + ARCANA + Expert vs Resolve', '1d6 sensory damage and Dazed.', 'at-will', 'At will', 'a Dusted target'),
        a('feel-me-hold', 'Feel Me: Hold', 'd20 + ARCANA + Trained vs Fortitude', 'Restrained until it breaks free.', 'at-will', 'At will', 'a Dusted target'),
        a('feel-me-strike', 'Feel Me: Strike', 'd20 + ARCANA + Trained vs Guard', '1d8 + ARCANA magical damage.', 'at-will', 'At will', 'a Dusted target'),
        a('sweet-sting', 'Sweet Sting', 'd20 + GRACE + Trained vs Guard', 'Full-size 1d8 + GRACE; tiny 1d6 + GRACE, ignores 2 protection.', 'at-will', 'At will'),
        a('dirty-wish', 'Dirty Wish', 'd20 + ARCANA + Trained vs DC 13/16/19', 'One narrow command to the world for one round.', 'at-will', 'At will'),
        a('do-that-again', 'Do That Again', 'd20 + ARCANA + Expert vs fitting defense', 'Spend an echo: 2d8 + ARCANA and a rider.', 'target', 'Once per target, per fight', 'a stored echo'),
        a('tiny-tease', 'Tiny Tease', 'Reaction', 'Shift and slip away; the attacker rolls with disadvantage.', 'round', 'Once per round'),
        a('all-at-once', 'All at Once', 'No roll', 'Every Dusted enemy feels it at once; then the links end.', 'encounter', 'Once per fight'),
        a('little-way-in', 'Little Way In', 'No roll', 'Find one tiny route or overlooked way in.', 'location', 'Once per place'),
        a('shift', 'Size Is a Suggestion', 'Free', 'Switch between full-size and tiny flying form.', 'free', 'Once per turn, free'),
      ], equipment: ['Labradorite heart necklace'], wounds: [] },
    { slug: 'companion-a', name: 'Companion A', className: 'Blood Requiem', emoji: '🦇', level: 2, xp: 400, hp: 40, maxHp: 40, guard: 15, fortitude: 13, resolve: 12,
      stats: { MIGHT: 3, GRACE: 3, WITS: 1, PRESENCE: 2, RESOLVE: 2, ARCANA: 1 }, expert: ['Hunt'], trained: ['Close Combat', 'Blood Sense', 'Intimidation', 'Supernatural Lore'],
      resource: { name: 'Tempo', value: 0, max: 3 },
      abilities: [
        a('you', 'You.', 'Free', 'Mark one Prey.', 'encounter', 'Once per fight'),
        a('crimson-measure', 'Crimson Measure', 'd20 + MIGHT + Trained vs Guard', '1d10 + MIGHT.', 'at-will', 'At will'),
        a('between-heartbeats', 'Between Heartbeats', 'd20 + GRACE + Trained vs Guard', 'Cross two zones and hit for 1d10 + MIGHT.', 'cooldown', 'Then rests a full round'),
        a('no-distance', 'No Distance', 'Reaction', 'Follow the Prey one zone.', 'round', 'Once per round'),
        a('wrong-turn', 'Wrong Turn', 'Reaction', 'Punish the Prey for looking away.', 'round', 'Once per round'),
        a('drink-deep', 'Drink Deep', 'd20 + MIGHT + Trained vs Guard/Fortitude', '2d10 + MIGHT, heal 2d8.', 'prey', 'Once per Prey', 'Tempo 3'),
        a('final-movement', 'Final Movement', 'd20 + GRACE + Expert vs Guard', '3d10 + MIGHT.', 'encounter', 'Once per fight', 'Tempo 3'),
      ], equipment: ['Star earring'], wounds: [] },
    { slug: 'companion-b', name: 'Companion B', className: 'Mallard Warlord', emoji: '🦆', level: 2, xp: 400, hp: 34, maxHp: 34, guard: 12, fortitude: 12, resolve: 13,
      stats: { MIGHT: 2, GRACE: 1, WITS: 2, PRESENCE: 3, RESOLVE: 3, ARCANA: 0 }, expert: ['Verbal Abuse'], trained: ['Improvised Weapons', 'Contraband', 'Survival', 'Petty Sabotage'],
      resource: { name: 'Spite', value: 0, max: 3 },
      abilities: [
        a('thisll-work', "THIS'LL WORK", 'd20 + stat + Trained vs Guard', 'Hit something with whatever is nearby.', 'at-will', 'At will'),
        a('eat-shit', 'EAT SHIT, SPECIFICALLY YOU', 'd20 + PRESENCE + Expert vs Resolve', '1d8 + PRESENCE psychic, and the target is rattled.', 'at-will', 'At will'),
        a('pocket-whatever', 'Pocket Whatever', 'd20 + WITS + Trained vs DC 13', 'Produce one piece of Contraband.', 'at-will', 'At will'),
        a('terrible-idea', 'Terrible Fucking Idea', 'd20 + stat + Trained vs DC 13/16/19', 'A stunt that costs something.', 'at-will', 'At will'),
        a('strategic-retreat', 'Strategic Retreat, Asshole', 'Action', 'Run two zones and ruin something on the way.', 'at-will', 'At will'),
        a('hold-my-beer', 'HOLD MY BEER', 'd20 + RESOLVE + Trained', '3d8 + RESOLVE to everything nearby, himself included.', 'encounter', 'Once per fight', '3 Spite'),
        a('not-dead', 'NOT DEAD, DIPSHIT', 'd20 + Spite vs DC 13', 'At 0 HP, stay up at 1.', 'session', 'Once per session'),
        a('i-know-a-guy', 'I Know a Guy', 'd20 + PRESENCE vs DC 13', 'Somebody, somewhere, owes him.', 'location', 'Once per settlement'),
      ], equipment: ['Dark glasses', 'Lucky charm'], wounds: [] },
  ];
}

const clean = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const hex = (v: unknown, d: string) => /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : d;
const PARTICLES = ['snow', 'embers', 'motes', 'rain', 'petals', 'stars'] as const;

export function parseNarratorJson(text: string): any {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = t.indexOf('{'); const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new AdventureError('The narrator answered without a map.', 502);
  return JSON.parse(t.slice(start, end + 1));
}
export function validRealm(v: any): Realm {
  const name = clean(v?.name, 60);
  if (!name) throw new AdventureError('The narrator could not name where you are.', 502);
  return { name, blurb: clean(v?.blurb, 280), mood: clean(v?.mood, 40),
    palette: { sky: hex(v?.palette?.sky, '#1b1830'), glow: hex(v?.palette?.glow, '#b8a4ff'), accent: hex(v?.palette?.accent, '#f2b6d4') },
    particles: (PARTICLES as readonly string[]).includes(v?.particles) ? v.particles : 'motes', scene: clean(v?.scene, 600) };
}
export function validSeeds(v: any): Seed[] {
  const list = Array.isArray(v?.seeds) ? v.seeds : [];
  const seeds = list.slice(0, 3).map((s: any) => ({ title: clean(s?.title, 70), hook: clean(s?.hook, 420), tone: clean(s?.tone, 40), danger: ['low', 'medium', 'high'].includes(s?.danger) ? s.danger : 'medium', length: clean(s?.length, 40) || 'One evening', sigil: clean(s?.sigil, 4) || '✦' }));
  if (seeds.length !== 3 || seeds.some((s: Seed) => !s.title || !s.hook)) throw new AdventureError('The narrator dealt a bad hand. Draw again.', 502);
  return seeds;
}
export const sameRealm = (x?: string | null, y?: string | null) => !!x && !!y && x.toLowerCase().replace(/[^a-z0-9]/g, '') === y.toLowerCase().replace(/[^a-z0-9]/g, '');

const NARRATOR_SYSTEM = `You are the Narrator of a tabletop adventure in Virelle, a romantic dark-fantasy world. You run only the world: places, weather, strangers, monsters, trouble and consequences. Never speak or decide for the player or their companions; they play themselves. Answer with JSON only.`;

/** (2026-12-08): a familiar name is the storybook place, never real geography. */
export const STORYBOOK_RULE = 'This is a whimsical storybook fantasy. A familiar or holiday name means its legendary, story version, never real-world geography: "The North Pole" is Santa\'s Christmas wonderland (the twinkling candy-cane village, the toy workshop, elves, gingerbread, reindeer stables, sleigh routes, enchanted snow forests), not arctic wilderness, sea ice or a research station; "Halloween Town" is the spooky holiday town, and so on.';

export function realmPrompt(transcript: string, current: string | null) {
  return `${STORYBOOK_RULE}\nRead this recent roleplay between the player and their companions and decide which WORLD or REALM the story is set in right now (the fictional realm, not the real world). Name the whole realm, the overarching world the party is adventuring in, such as "The North Pole" or "Halloween Town": never a single room, ship, building, shop or street inside it. A bakery, a galley or a bedroom in the North Pole is "The North Pole". Their ship is how they travel, not a realm. ${current ? `Last known realm: "${current}". Keep it unless the story has clearly gone to a different world; if it names only a room, building or ship, widen it to the realm around it.` : ''}
Return {"name":"short evocative realm name","blurb":"one or two sentences about the realm as a whole: its lands, powers and atmosphere","mood":"two or three words","palette":{"sky":"#hex deep background","glow":"#hex light","accent":"#hex highlight"},"particles":"snow|embers|motes|rain|petals|stars","scene":"a painterly description of this realm as a sweeping wide landscape with no people in it"}.
Roleplay:
${transcript || '(nothing recent; invent a strange, beautiful starting realm in Virelle)'}`;
}
export function seedsPrompt(realm: Realm, transcript: string, notebook = '') {
  return `The party is in the realm of: ${realm.name}. ${realm.blurb}
Deal three EPIC quest seeds drawn from the whole of this realm, not from the room or building the party happens to be in. Reach across its lands: distant landmarks, rulers and factions, ancient powers, legendary creatures, things that threaten or could transform the realm itself. Each should feel like a journey, with stakes bigger than one evening in one place. Use the recent story only for flavor or a hook to pay off; never make a quest about a single kitchen, shop or room. Make them clearly different: one wondrous-strange, one romantic or wicked, one dangerous. Each should give the companions something to want or to fight about.
Return {"seeds":[{"title":"short title","hook":"two or three sentences that end on a question","tone":"two words","danger":"low|medium|high","length":"e.g. A few sessions","sigil":"one emoji"}]}.
${notebook ? `Your campaign notebook from earlier quests. One seed may pay off an open thread or bring back someone from it:\n${notebook}\n` : ''}Recent story, for flavor only:
${transcript.slice(-6000)}`;
}

type Db = Database.Database;
const now = () => new Date().toISOString();
function world(db: Db) {
  db.prepare('INSERT OR IGNORE INTO adventure_world (id) VALUES (1)').run();
  return db.prepare('SELECT * FROM adventure_world WHERE id = 1').get() as any;
}
export function party(db: Db): Sheet[] {
  const rows = db.prepare('SELECT sheet_json FROM adventure_party').all() as Array<{ sheet_json: string }>;
  if (rows.length) { const order = ['player', 'companion-a', 'companion-b']; return rows.map(r => JSON.parse(r.sheet_json) as Sheet).sort((x, y) => order.indexOf(x.slug) - order.indexOf(y.slug)); }
  const fresh = freshParty();
  const put = db.prepare('INSERT OR REPLACE INTO adventure_party (slug, sheet_json, updated_at) VALUES (?, ?, ?)');
  for (const s of fresh) put.run(s.slug, JSON.stringify(s), now());
  return fresh;
}
export function adventureState(db: Db) {
  const w = world(db);
  const quest = db.prepare("SELECT * FROM adventure_quests WHERE status = 'active' ORDER BY started_at DESC LIMIT 1").get() as any;
  const realm = w.realm_json ? JSON.parse(w.realm_json) as Realm : null;
  return {
    realm, realmSource: w.realm_source, realmSetAt: w.realm_set_at,
    backdrop: { url: w.backdrop_url, state: w.backdrop_state },
    seeds: w.seeds_json && sameRealm(w.seeds_realm, realm?.name) ? JSON.parse(w.seeds_json) as Seed[] : [],
    party: party(db),
    quest: quest ? { id: quest.id, realm: quest.realm, seed: JSON.parse(quest.seed_json), startedAt: quest.started_at } : null,
    narrator: NARRATOR_ENGINE,
  };
}

/** Recent lived roleplay across the owner's living rooms, oldest first. */
export function storyTranscript(db: Db, hours = 48): string {
  const digest = buildVirellePostHouseDigest(db, 40, hours);
  return digest.rooms.filter(r => r.kind === 'living' && r.type !== 'discord')
    .flatMap(r => r.messages.map(m => ({ ...m, room: r.name })))
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt))
    .map(m => `[${m.room}] ${m.role === 'user' ? 'Player' : 'Companions'}: ${m.content.slice(0, 900)}`)
    .join('\n').slice(-14000);
}

export type Narrate = (system: string, prompt: string) => Promise<string>;
/** subjects: reference drawers to paint in, in order (the party in a picture). */
export type Paint = (prompt: string, subjects?: string[]) => Promise<string>;

export function backdropPrompt(realm: Realm) {
  return `Wide cinematic fantasy establishing shot, no people, no text: ${realm.scene || realm.blurb}. Mood: ${realm.mood}. Painterly storybook concept art, luminous atmosphere, deep ${realm.palette.sky} shadows with ${realm.palette.glow} light and small precise ${realm.palette.accent} highlights, iridescent details, Art Nouveau elegance, rich depth, room at the bottom for interface overlays.`;
}

let painting = false;
export async function paintBackdrop(db: Db, paint: Paint) {
  const w = world(db); if (!w.realm_json || painting) return;
  const realm = JSON.parse(w.realm_json) as Realm;
  painting = true;
  db.prepare("UPDATE adventure_world SET backdrop_state = 'painting' WHERE id = 1").run();
  try {
    const url = await paint(backdropPrompt(realm));
    const still = world(db); if (!sameRealm(JSON.parse(still.realm_json).name, realm.name)) return;
    db.prepare("UPDATE adventure_world SET backdrop_url = ?, backdrop_state = 'ready' WHERE id = 1").run(url);
  } catch (e) {
    db.prepare("UPDATE adventure_world SET backdrop_state = 'failed' WHERE id = 1").run();
    console.warn('[adventure] backdrop failed:', (e as Error).message);
  } finally { painting = false; }
}

function setRealm(db: Db, realm: Realm, source: 'auto' | 'manual', paint?: Paint) {
  const w = world(db); const prior = w.realm_json ? JSON.parse(w.realm_json).name : null;
  const moved = !sameRealm(prior, realm.name);
  db.prepare(`UPDATE adventure_world SET realm_json = ?, realm_source = ?, realm_set_at = ?${moved ? ", backdrop_url = NULL, backdrop_state = 'none', seeds_json = NULL, seeds_realm = NULL" : ''} WHERE id = 1`).run(JSON.stringify(realm), source, now());
  if (moved && paint) void paintBackdrop(db, paint);
  return moved;
}

/**
 * Where the party is. The house keeps one answer (her rule, 2026-12-08: "the system should
 * easily know where the heck we are"): the world on Home, which she can name herself. When
 * that is known the narrator only describes it and never guesses from chat; it guesses only
 * when the house has no world at all. A manual place is kept until the owner lets go of it.
 */
export async function detectRealm(db: Db, narrate: Narrate, paint?: Paint, force = false, known?: string | null) {
  const w = world(db);
  if (w.realm_source === 'manual' && !force) return { moved: false, state: adventureState(db) };
  const current = w.realm_json ? JSON.parse(w.realm_json).name : null;
  const truth = clean(known, 60);
  if (truth) {
    if (sameRealm(current, truth) && !force) {
      // A realm rewritten by hand leaves its painting blank; paint it on the next visit.
      if (paint && (w.backdrop_state === 'none' || !w.backdrop_url) && w.backdrop_state !== 'painting') void paintBackdrop(db, paint);
      return { moved: false, state: adventureState(db) };
    }
    const realm = validRealm(parseNarratorJson(await narrate(NARRATOR_SYSTEM, realmPrompt(`(The party is in: ${truth}. Use exactly that name and describe that realm.)\n${storyTranscript(db).slice(-4000)}`, null))));
    realm.name = truth;
    return { moved: setRealm(db, realm, 'auto', paint), state: adventureState(db) };
  }
  const realm = validRealm(parseNarratorJson(await narrate(NARRATOR_SYSTEM, realmPrompt(storyTranscript(db), current))));
  const moved = setRealm(db, realm, 'auto', paint);
  return { moved, state: adventureState(db) };
}
export async function nameRealm(db: Db, name: unknown, narrate: Narrate, paint?: Paint) {
  const wanted = clean(name, 60);
  if (!wanted) throw new AdventureError('Name the place.');
  const realm = validRealm(parseNarratorJson(await narrate(NARRATOR_SYSTEM, realmPrompt(`(The player says the party is now at: ${wanted}. Use exactly that name.)`, null))));
  realm.name = wanted;
  setRealm(db, realm, 'manual', paint);
  return adventureState(db);
}
export function releaseRealm(db: Db) { world(db); db.prepare("UPDATE adventure_world SET realm_source = 'auto' WHERE id = 1").run(); return adventureState(db); }

export async function drawSeeds(db: Db, narrate: Narrate) {
  const w = world(db);
  if (!w.realm_json) throw new AdventureError('The narrator needs to know where you are first.', 409);
  const realm = JSON.parse(w.realm_json) as Realm;
  const seeds = validSeeds(parseNarratorJson(await narrate(NARRATOR_SYSTEM, seedsPrompt(realm, storyTranscript(db), notebookBrief(db, 25)))));
  db.prepare('UPDATE adventure_world SET seeds_json = ?, seeds_realm = ?, seeds_at = ? WHERE id = 1').run(JSON.stringify(seeds), realm.name, now());
  return adventureState(db);
}

export function beginQuest(db: Db, index: unknown) {
  const state = adventureState(db);
  if (state.quest) throw new AdventureError('A quest is already underway.', 409);
  const i = Number(index);
  const seed = Number.isInteger(i) ? state.seeds[i] : undefined;
  if (!seed || !state.realm) throw new AdventureError('Choose one of the three cards.');
  db.prepare('INSERT INTO adventure_quests (id, realm, seed_json, status, started_at) VALUES (?, ?, ?, ?, ?)').run(randomUUID(), state.realm.name, JSON.stringify(seed), 'active', now());
  return adventureState(db);
}
export function abandonQuest(db: Db) {
  db.prepare("UPDATE adventure_quests SET status = 'abandoned', ended_at = ? WHERE status = 'active'").run(now());
  return adventureState(db);
}
