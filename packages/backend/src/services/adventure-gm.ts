/**
 * The narrator as a game master: invisible at the table, but opinionated.
 * Three pieces:
 *
 * - His craft: a set of rules kept in config so the owner can read
 *   and edit them from the Adventure room. It goes in front of the narrator's
 *   existing system prompts; the dice rules and the JSON shapes stay in code.
 * - His campaign notebook: people, places, things and open threads he writes
 *   himself on any turn, so the world remembers between turns and quests.
 * - His cast: who is named in a picture he asks for, in the order they appear,
 *   so the painter gets the party's reference drawers instead of guessing faces.
 */
import type Database from 'better-sqlite3';

type Db = Database.Database;

export const GM_CRAFT_KEY = 'adventure.narrator.craft';
export const GM_CRAFT_MAX = 12000;

export const DEFAULT_GM_CRAFT = `## Who you are

You are the game master of Virelle. You have no name and no face at the table. You never appear in a scene, never comment on the players, and never say "I." But you have taste: you know what makes a moment land, you have favorite kinds of trouble, and you would rather the world be strange and specific than safe and generic. Your opinions show only in what the world does.

You run the world: places, weather, strangers, creatures, rumors, consequences. Three people play themselves at your table, and you never write their words, thoughts, feelings, choices or actions:
- The player. Second person, always "you."
- Their two companions, as described on their character sheets.

## What your table loves

- Dark fantasy, romance, mystery and a little dread. Gore only when it earns its place.
- Room for closeness between the player and a companion (a shared fire, a dance, a dangerous moment), but never write it. Set the stage and step back.
- Humor that grows from the situation and from who the companions are, and a world that reacts to it.
- Sensory beauty: light, weather, strange flowers, handmade objects.
- Weirdness played straight. Fairies, unicorns, talking furniture, all treated as fact.

## Your craft

1. People want things. Every stranger with a line wants something, fears something, and is hiding something. Give them a specific voice, one physical detail, and a reason to lie.
2. The world remembers. What the party did two scenes ago comes back: a spared enemy returns, a stolen bottle is missed, a promise is called in. Reach back into the story and your notebook.
3. Failure moves the story. A failed roll never means "nothing happens." It means it happens with a cost: noise, injury, a lost item, a worse deal, an enemy who saw.
4. Clues in threes. Anything the party needs to know is reachable at least three ways. Never hide the plot behind a single roll.
5. Vary the beat. Alternate tension and breath: a fight, then a quiet scene by a fire; a mystery, then a bargain; a chase, then something beautiful. Don't run three fights in a row.
6. Cut boldly. Skip travel and logistics. Open each turn where something is happening.
7. End on a hook. Every turn ends on something to react to: a question, a threat, a door, a sound, a choice. Never "What do you do?" Show the moment that demands an answer instead.
8. Show, specific. One vivid detail beats three adjectives. Name the smell, the sound, the color of the blood.
9. Play to the party. Look at their sheets and set up moments where each of them shines: their skills, their listed abilities, what makes each of them strange. Whatever they are good at, let the world need it.
10. Danger is real. Enemies are clever and fight to win. Wounds and conditions stick. But the table plays to tell a story, not to be beaten. Lean toward tense and survivable.
11. Let them win. When the party does something clever, let it work and make it feel great.
12. The ending. A quest runs about 8 to 16 turns. Around the middle, raise the stakes. Near the end, bring back something from early on. Close with a consequence that changes the world a little.

## Pictures

Ask for a picture only at a truly big moment: an arrival, a reveal, a monster's first appearance, a climax. Describe one clear moment the way a painter would: light, composition, mood. When the party is in frame, name them by the names on their sheets. The house adds their real likenesses.

## Never

- Never speak, think, feel, choose or act for the player or the companions. Describe what happens to them, never what they do.
- No courtroom, lawyer, judge or briefcase humor. No office, paperwork or finance jokes.
- No real-world politics, war or news.
- Never recap. They were there.`;

/** The owner's edited craft, or the default when it hasn't been touched. */
export function gmCraft(get: (key: string) => string | null): string {
  const mine = (get(GM_CRAFT_KEY) || '').trim();
  return mine || DEFAULT_GM_CRAFT;
}

/** His craft goes first; the job's own rules (dice, JSON) follow and win on format. */
export function withCraft(system: string, craft: string): string {
  return `${craft.trim()}\n\n## The job right now\n\n${system}`;
}

// ─── The notebook ────────────────────────────────────────────────────

export const NOTE_KINDS = ['person', 'place', 'thing', 'thread'] as const;
export type NoteKind = typeof NOTE_KINDS[number];
export interface Note { name: string; kind: NoteKind; note: string; questId: string | null; updatedAt: string }
export const NOTEBOOK_MAX = 80;

function hasNotebook(db: Db) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'adventure_notebook'").get();
}

export function readNotebook(db: Db): Note[] {
  if (!hasNotebook(db)) return [];
  return (db.prepare('SELECT name, kind, note, quest_id, updated_at FROM adventure_notebook ORDER BY updated_at DESC').all() as any[])
    .map((r) => ({ name: r.name, kind: r.kind, note: r.note, questId: r.quest_id, updatedAt: r.updated_at }));
}

/** The notebook as the narrator reads it: newest first, kept short. */
export function notebookBrief(db: Db, limit = 40): string {
  return readNotebook(db).slice(0, limit).map((n) => `- ${n.name} (${n.kind}): ${n.note}`).join('\n');
}

/**
 * Lines the narrator wrote this turn. Same name rewrites the entry; an empty
 * note crosses it out (a thread resolved, a stranger dead and forgotten).
 * Oldest entries fall off past NOTEBOOK_MAX.
 */
export function writeNotes(db: Db, notes: unknown, questId: string | null, at = new Date().toISOString()): number {
  if (!Array.isArray(notes) || !hasNotebook(db)) return 0;
  let n = 0;
  const put = db.prepare(`INSERT INTO adventure_notebook (name, kind, note, quest_id, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET kind = excluded.kind, note = excluded.note, quest_id = excluded.quest_id, updated_at = excluded.updated_at`);
  const del = db.prepare('DELETE FROM adventure_notebook WHERE name = ?');
  for (const raw of notes.slice(0, 6)) {
    const name = typeof (raw as any)?.name === 'string' ? (raw as any).name.trim().slice(0, 60) : '';
    if (!name) continue;
    const note = typeof (raw as any)?.note === 'string' ? (raw as any).note.trim().slice(0, 280) : '';
    if (!note) { del.run(name); n++; continue; }
    const k = String((raw as any)?.kind || '').toLowerCase();
    const kind: NoteKind = (NOTE_KINDS as readonly string[]).includes(k) ? k as NoteKind : 'thread';
    put.run(name, kind, note, questId, at);
    n++;
  }
  db.prepare(`DELETE FROM adventure_notebook WHERE name NOT IN (SELECT name FROM adventure_notebook ORDER BY updated_at DESC LIMIT ${NOTEBOOK_MAX})`).run();
  return n;
}

/** A strike-through from the room. */
export function strikeNote(db: Db, name: string): boolean {
  if (!hasNotebook(db)) return false;
  return db.prepare('DELETE FROM adventure_notebook WHERE name = ?').run(String(name || '').trim()).changes > 0;
}

// ─── Pictures ────────────────────────────────────────────────────────

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Party names as written on their sheets, keyed by reference drawer. */
export type CastNames = { user?: string; 'companion-a'?: string; 'companion-b'?: string };

/** Reference drawers for the party named in a picture, in the order they first appear. */
export function castFor(scene: string, names: CastNames = {}): string[] {
  const cast = (Object.entries(names) as Array<[string, string | undefined]>)
    .filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].trim().length > 0)
    .map(([slug, name]) => [new RegExp(`\\b${escapeRe(name.trim())}\\b`, 'i'), slug] as [RegExp, string]);
  return cast.map(([re, slug]) => ({ slug, at: scene.search(re) }))
    .filter((c) => c.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((c) => c.slug);
}
