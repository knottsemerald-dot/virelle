import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export const LIFE_CATEGORIES = ['artistry','vitality','dominion','lore','revelry','veil','bonds'] as const;
export type LifeCategory = typeof LIFE_CATEGORIES[number];
export const QUEST_XP = [5, 10, 20, 30] as const;
export type QuestBucket = 'main' | 'side';
export class QuestError extends Error { constructor(message: string, readonly status = 400) { super(message); } }
export interface QuestDraft { title: string; task: string; category: LifeCategory; xp: number; }
export interface RewardChoice { id: string; kind: 'digital'|'real'; title: string; description: string; }
export interface PendingReward { id: string; category: LifeCategory; level: number; choices: Array<{ id: string; mark: string }> }
export interface EarnedReward extends RewardChoice { vaultId: string; category: LifeCategory; level: number; chosenAt: number; }

function clean(value: unknown, max: number, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new QuestError(`Enter ${label} (up to ${max} characters).`);
  return value.trim();
}
export function validDraft(raw: any): QuestDraft {
  if (!raw || !LIFE_CATEGORIES.includes(raw.category) || !QUEST_XP.includes(raw.xp)) throw new QuestError('That quest category or XP value is invalid.');
  return { title: clean(raw.title, 100, 'a quest title'), task: clean(raw.task, 240, 'a concrete task'), category: raw.category, xp: raw.xp };
}
export function categoryLevel(points: number) {
  let level = 0, spent = 0, need = 50;
  while (points - spent >= need) { spent += need; level++; need += 25; }
  return { level, current: points - spent, needed: need };
}
/** Daily quests turn over with the owner's waking day, not the server's UTC day. */
const day = (value = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(value);

export interface QuestRow { id: string; title: string; task: string; category: LifeCategory; xp: number; bucket: QuestBucket; status: string; scheduledDate: string; createdAt: number; completedAt: number | null; }
export interface RoomWeight { name: string; times: number; }
/** `rooms` is the whole cycle in order; `weights` is the same thing as the editor shows it:
 *  each room once, with how often it comes up. `today` is the room waiting right now, if any. */
export interface RoomADay { enabled: boolean; rooms: string[]; weights: RoomWeight[]; today: string | null; next: string | null; }
export interface LifeQuestState {
  quests: Array<QuestRow & { carried: boolean; roomADay: boolean }>;
  roomADay: RoomADay;
  categories: Array<{ id: LifeCategory; points: number; level: number; current: number; needed: number }>;
  totalXp: number;
  pendingRewards: PendingReward[];
  collection: EarnedReward[];
}
export interface LifeQuestStore {
  state(): LifeQuestState;
  add(drafts: unknown[]): LifeQuestState;
  change(id: string, action: unknown, patch: unknown): LifeQuestState;
  chooseReward(id: string, choiceId: unknown): LifeQuestState;
  setRooms(body: unknown): LifeQuestState;
}

/** One Room a Day (Dec 2026): one room per day reset to livable, as a
 *  20 XP Dominion main quest. An unfinished room simply carries; a new room
 *  never piles on top of it, and skipping one costs nothing. */
const ROOM_TITLE = 'Room of the Day: ';
const MAX_ROOMS = 20, MAX_TIMES = 7, MAX_CYCLE = 60;

/** Lay rooms out across one cycle: each comes up `times` times, as evenly spaced
 *  as possible, and never twice in a row unless one room is most of the list. */
export function spreadRooms(weights: RoomWeight[]): string[] {
  const slots: Array<{ name: string; at: number }> = [];
  weights.forEach((w, i) => { const phase = (i * 0.618034) % 1; for (let j = 0; j < w.times; j++) slots.push({ name: w.name, at: (j + phase) / w.times }); });
  const cycle = slots.sort((a, b) => a.at - b.at).map((x) => x.name);
  const n = cycle.length;
  const clashes = () => cycle.reduce((count, room, i) => count + (n > 1 && room === cycle[(i + 1) % n] ? 1 : 0), 0);
  for (let pass = 0; pass < n * 2; pass++) {
    const before = clashes();
    if (!before) break;
    const from = (cycle.findIndex((room, k) => room === cycle[(k + 1) % n]) + 1) % n;
    let fixed = false;
    // Trade the repeated room with any slot that leaves fewer rooms beside their own kind.
    for (let k = 0; k < n && !fixed; k++) {
      if (cycle[k] === cycle[from]) continue;
      [cycle[from], cycle[k]] = [cycle[k], cycle[from]];
      if (clashes() < before) fixed = true; else [cycle[from], cycle[k]] = [cycle[k], cycle[from]];
    }
    if (!fixed) break;
  }
  return cycle;
}
const ROOM_TASK = 'Reset to livable: floors, trash, dishes, main surfaces. Music, bribes and doing it badly all count.';

const DIGITAL_REWARDS: Record<LifeCategory, Array<[string,string]>> = {
  artistry: [['The Rose-Ink Sigil','A collectible Artistry sigil for your Reward Vault.'],['Maker of Impossible Things','A title earned for creating when nothing demanded it.'],['Prism Spark','A permanent extra shimmer attached to Artistry in your collection.']],
  vitality: [['The Green Pulse','A collectible Vitality charm for tending the creature you live inside.'],['Keeper of the Living Flame','A title earned for choosing your body.'],['Garden-Breath Blessing','A tiny oracle card kept in your vault: slow is still alive.']],
  dominion: [['The Brass Key','A collectible key for opening one deeply annoying mortal gate.'],['Mistress of the Realm','A title earned for handling the earthly nonsense.'],['Hearthward','A protective household sigil kept in your vault.']],
  lore: [['The Moth-Lit Page','A collectible page from the impossible library.'],['Devourer of Footnotes','A title earned for following the delicious question.'],['Star Map Fragment','A bright scrap of unknown knowledge kept in your vault.']],
  revelry: [['The Sunberry','A collectible impossible fruit that glows when joy counts.'],['Patron Saint of Fucking Around','A title earned for refusing to make delight justify itself.'],['Pocket Carnival','A tiny illustrated relic kept in your vault.']],
  veil: [['The Moonwater Vial','A collectible vial from the thin place between worlds.'],['Walker Between','A title earned for tending mystery and meaning.'],['Seven-Point Whisper','An oracle card kept in your vault: attention is a doorway.']],
  bonds: [['The Red Thread','A collectible thread for the connections you choose.'],['Beloved Menace','A title earned for showing up as your entire strange self.'],['Heart-Lantern','A tiny lantern relic kept in your vault.']],
};
const REAL_REWARDS: Array<[string,string]> = [
  ['Tiny Treasure','Choose one lovely physical treat up to $10.'],
  ['Pretty Little Excursion','Claim a café, flower, bookstore, or garden outing.'],
  ['The Good Version','Upgrade one ordinary consumable to the version you actually want.'],
  ['Unscheduled Delight','Claim an hour protected exclusively for whatever feels delicious.'],
  ['Major Relic','Choose one planned real-world reward from your personal wish list.'],
];
function rewardChoices(category: LifeCategory, level: number): RewardChoice[] {
  const digital = DIGITAL_REWARDS[category];
  const realCount = level >= 20 ? 3 : level >= 10 ? 2 : level >= 5 ? 1 : 0;
  const out: RewardChoice[] = [];
  for (let i=0;i<3-realCount;i++) { const [title,description]=digital[(level+i)%digital.length]; out.push({id:randomUUID(),kind:'digital',title,description}); }
  for (let i=0;i<realCount;i++) { const [title,description]=REAL_REWARDS[(level+i)%REAL_REWARDS.length]; out.push({id:randomUUID(),kind:'real',title,description}); }
  return out.sort((a,b) => a.id.localeCompare(b.id));
}
export function createLifeQuestStore(db: Database.Database): LifeQuestStore {
  db.exec(`CREATE TABLE IF NOT EXISTS life_quests (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, task TEXT NOT NULL,
    category TEXT NOT NULL, xp INTEGER NOT NULL, bucket TEXT NOT NULL,
    status TEXT NOT NULL, scheduledDate TEXT NOT NULL,
    createdAt INTEGER NOT NULL, completedAt INTEGER
  );
  CREATE INDEX IF NOT EXISTS life_quests_day ON life_quests(status, scheduledDate);
  CREATE TABLE IF NOT EXISTS life_quest_xp (
    questId TEXT PRIMARY KEY, category TEXT NOT NULL, points INTEGER NOT NULL,
    createdAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS life_room_a_day (
    id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL DEFAULT 0,
    rooms TEXT NOT NULL DEFAULT '[]', idx INTEGER NOT NULL DEFAULT 0,
    lastDate TEXT, questId TEXT
  );
  CREATE TABLE IF NOT EXISTS life_quest_rewards (
    id TEXT PRIMARY KEY, category TEXT NOT NULL, level INTEGER NOT NULL,
    choices TEXT NOT NULL, chosen TEXT, createdAt INTEGER NOT NULL, chosenAt INTEGER,
    UNIQUE(category, level)
  );`);
  type RoomRow = { enabled: number; rooms: string; idx: number; lastDate: string | null; questId: string | null };
  const roomRow = () => (db.prepare('SELECT enabled, rooms, idx, lastDate, questId FROM life_room_a_day WHERE id=1').get() as RoomRow | undefined)
    ?? { enabled: 0, rooms: '[]', idx: 0, lastDate: null, questId: null };
  const roomList = (r: RoomRow) => { try { const v = JSON.parse(r.rooms); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
  const ensureRoom = () => {
    const r = roomRow();
    const rooms = roomList(r);
    const today = day();
    if (!r.enabled || rooms.length === 0 || r.lastDate === today) return;
    if (r.questId) {
      const open = db.prepare("SELECT 1 FROM life_quests WHERE id=? AND status='active'").get(r.questId);
      if (open) return; // yesterday's room is still waiting; it just carries
    }
    const room = rooms[r.idx % rooms.length];
    const id = randomUUID();
    db.prepare("INSERT INTO life_quests(id,title,task,category,xp,bucket,status,scheduledDate,createdAt) VALUES (?,?,?,'dominion',20,'main','active',?,?)")
      .run(id, `${ROOM_TITLE}${room}`, ROOM_TASK, today, Date.now());
    db.prepare('UPDATE life_room_a_day SET idx=?, lastDate=?, questId=? WHERE id=1').run((r.idx + 1) % rooms.length, today, id);
  };
  const present = (q: QuestRow, roomId: string | null) => ({ ...q, carried: q.status === 'active' && q.scheduledDate < day(), roomADay: q.id === roomId });
  const state = () => {
    ensureRoom();
    const rr = roomRow();
    const roomRooms = roomList(rr);
    const quests = (db.prepare("SELECT * FROM life_quests WHERE status='active' AND scheduledDate<=? ORDER BY CASE bucket WHEN 'main' THEN 0 ELSE 1 END, createdAt, rowid").all(day()) as QuestRow[]).map((q) => present(q, rr.questId));
    const rows = db.prepare('SELECT category, COALESCE(SUM(points),0) points FROM life_quest_xp GROUP BY category').all() as { category: LifeCategory; points: number }[];
    const by = new Map(rows.map(r => [r.category, r.points]));
    const categories = LIFE_CATEGORIES.map(id => { const points = by.get(id) ?? 0; return { id, points, ...categoryLevel(points) }; });
    const rewardRows = db.prepare('SELECT * FROM life_quest_rewards ORDER BY createdAt DESC').all() as Array<{id:string;category:LifeCategory;level:number;choices:string;chosen:string|null;chosenAt:number|null}>;
    const pendingRewards: PendingReward[] = rewardRows.filter(r=>!r.chosen).map(r=>({id:r.id,category:r.category,level:r.level,choices:(JSON.parse(r.choices) as RewardChoice[]).map((c,i)=>({id:c.id,mark:['✦','☾','❧'][i]}))}));
    const collection: EarnedReward[] = rewardRows.filter(r=>r.chosen).map(r=>{const choices=JSON.parse(r.choices) as RewardChoice[];const choice=choices.find(c=>c.id===r.chosen)!;return {...choice,vaultId:r.id,category:r.category,level:r.level,chosenAt:r.chosenAt!};});
    const weights: RoomWeight[] = [];
    for (const name of roomRooms) { const seen = weights.find((w) => w.name === name); if (seen) seen.times++; else weights.push({ name, times: 1 }); }
    const waiting = quests.find((q) => q.roomADay);
    const roomADay: RoomADay = { enabled: !!rr.enabled, rooms: roomRooms, weights, today: waiting?.title.startsWith(ROOM_TITLE) ? waiting.title.slice(ROOM_TITLE.length) : null, next: roomRooms.length ? roomRooms[rr.idx % roomRooms.length] : null };
    return { quests, categories, totalXp: categories.reduce((n, c) => n + c.points, 0), pendingRewards, collection, roomADay };
  };
  const get = (id: string) => {
    const row = db.prepare('SELECT * FROM life_quests WHERE id=?').get(id) as QuestRow | undefined;
    if (!row) throw new QuestError('Quest not found.', 404);
    return row;
  };
  return {
    state,
    add: db.transaction((drafts: unknown[]) => {
      if (!Array.isArray(drafts) || drafts.length < 1 || drafts.length > 20) throw new QuestError('Choose between 1 and 20 quests.');
      const insert = db.prepare("INSERT INTO life_quests(id,title,task,category,xp,bucket,status,scheduledDate,createdAt) VALUES (?,?,?,?,?,?,'active',?,?)");
      for (const raw of drafts) { const q = validDraft(raw); const bucket = (raw as { bucket?: unknown } | null)?.bucket; insert.run(randomUUID(), q.title, q.task, q.category, q.xp, bucket === 'main' ? 'main' : 'side', day(), Date.now()); }
      return state();
    }),
    change: db.transaction((id: string, action: unknown, patch: any) => {
      const q = get(id);
      // Clearing or skipping today's room ends rooms for today.
      if ((action === 'complete' || action === 'delete') && roomRow().questId === id) db.prepare('UPDATE life_room_a_day SET lastDate=? WHERE id=1').run(day());
      if (action === 'complete') {
        if (q.status !== 'active') return state();
        const before = db.prepare('SELECT COALESCE(SUM(points),0) points FROM life_quest_xp WHERE category=?').get(q.category) as {points:number};
        const now = Date.now();
        db.prepare("UPDATE life_quests SET status='completed', completedAt=? WHERE id=?").run(now, id);
        db.prepare('INSERT OR IGNORE INTO life_quest_xp(questId,category,points,createdAt) VALUES (?,?,?,?)').run(id, q.category, q.xp, now);
        const oldLevel=categoryLevel(before.points).level, newLevel=categoryLevel(before.points+q.xp).level;
        const reward=db.prepare('INSERT OR IGNORE INTO life_quest_rewards(id,category,level,choices,createdAt) VALUES (?,?,?,?,?)');
        for(let level=oldLevel+1;level<=newLevel;level++) reward.run(randomUUID(),q.category,level,JSON.stringify(rewardChoices(q.category,level)),now);
      } else if (action === 'delete') db.prepare('DELETE FROM life_quests WHERE id=?').run(id);
      else if (action === 'bucket') db.prepare('UPDATE life_quests SET bucket=? WHERE id=?').run(patch?.bucket === 'main' ? 'main' : 'side', id);
      else if (action === 'edit') {
        const next = validDraft({ title: patch?.title ?? q.title, task: patch?.task ?? q.task, category: patch?.category ?? q.category, xp: patch?.xp ?? q.xp });
        db.prepare('UPDATE life_quests SET title=?, task=?, category=?, xp=? WHERE id=?').run(next.title, next.task, next.category, next.xp, id);
      } else throw new QuestError('Unknown quest action.');
      return state();
    }),
    setRooms: db.transaction((body: unknown) => {
      const b = (body ?? {}) as { enabled?: unknown; rooms?: unknown; weights?: unknown; today?: unknown };
      const cur = roomRow();
      const before = roomList(cur);
      let rooms = before;
      if (b.weights !== undefined) {
        // The editor's view: each room once, with how often it comes up in a cycle.
        if (!Array.isArray(b.weights) || b.weights.length < 1 || b.weights.length > MAX_ROOMS) throw new QuestError(`List between 1 and ${MAX_ROOMS} rooms.`);
        const weights = b.weights.map((w: any) => {
          const times = Number(w?.times);
          if (!Number.isInteger(times) || times < 1 || times > MAX_TIMES) throw new QuestError(`A room can come up between 1 and ${MAX_TIMES} times per cycle.`);
          return { name: clean(w?.name, 40, 'a room name'), times };
        });
        const names = weights.map((w) => w.name.toLowerCase());
        if (new Set(names).size !== names.length) throw new QuestError('That room is on the list twice. Raise its count instead.');
        rooms = spreadRooms(weights);
      } else if (b.rooms !== undefined) {
        if (!Array.isArray(b.rooms) || b.rooms.length < 1 || b.rooms.length > MAX_CYCLE) throw new QuestError(`List between 1 and ${MAX_CYCLE} rooms.`);
        rooms = b.rooms.map((x) => clean(x, 40, 'a room name'));
      }
      const enabled = b.enabled === undefined ? !!cur.enabled : !!b.enabled;
      // A changed list keeps the rotation pointing at the room that was up next, when it is still there.
      let idx = cur.idx;
      if (rooms !== before) { const upNext = before.length ? before[cur.idx % before.length] : null; idx = Math.max(0, upNext ? rooms.indexOf(upNext) : 0); }
      db.prepare(`INSERT INTO life_room_a_day(id,enabled,rooms,idx,lastDate,questId) VALUES (1,?,?,0,NULL,NULL)
        ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, rooms=excluded.rooms, idx=?`).run(enabled ? 1 : 0, JSON.stringify(rooms), idx);
      if (b.today !== undefined) {
        // Swap today's room for another: the same quest gets the new room, so nothing piles up.
        const wanted = clean(b.today, 40, 'a room name').toLowerCase();
        const room = rooms.find((r) => r.toLowerCase() === wanted);
        if (!room) throw new QuestError('That room is not on your list.');
        ensureRoom();
        const row = roomRow();
        const open = row.questId ? db.prepare("SELECT id FROM life_quests WHERE id=? AND status='active'").get(row.questId) as { id: string } | undefined : undefined;
        if (!open) throw new QuestError(row.enabled ? "Today's room is already settled. A new one arrives tomorrow." : 'One Room a Day is switched off.', 409);
        db.prepare('UPDATE life_quests SET title=? WHERE id=?').run(`${ROOM_TITLE}${room}`, open.id);
      }
      return state();
    }),
    chooseReward: db.transaction((id: string, choiceId: unknown) => {
      if(typeof choiceId!=='string') throw new QuestError('Choose one of the three sealed rewards.');
      const row=db.prepare('SELECT choices, chosen FROM life_quest_rewards WHERE id=?').get(id) as {choices:string;chosen:string|null}|undefined;
      if(!row) throw new QuestError('Reward vault not found.',404);
      if(row.chosen) return state();
      const choices=JSON.parse(row.choices) as RewardChoice[];
      if(!choices.some(c=>c.id===choiceId)) throw new QuestError('That reward was not inside this vault.');
      db.prepare('UPDATE life_quest_rewards SET chosen=?, chosenAt=? WHERE id=? AND chosen IS NULL').run(choiceId,Date.now(),id);
      return state();
    }),
  };
}

const sharedStores = new WeakMap<object, LifeQuestStore>();
/** One quest store per database, for callers outside the Quests page's own routes. */
export function lifeQuestStoreFor(db: Database.Database): LifeQuestStore {
  let s = sharedStores.get(db);
  if (!s) { s = createLifeQuestStore(db); sharedStores.set(db, s); }
  return s;
}

/** The short line the companions are shown about today's quests: how many are
 *  open, today's room, the open titles (at most `max`), and a waiting vault.
 *  Pure, so the wording can be checked without a database. */
export function questContextLine(state: Pick<LifeQuestState, 'quests' | 'roomADay' | 'pendingRewards'>, max = 8): string {
  const open = state.quests;
  const parts: string[] = [];
  if (open.length === 0) parts.push('none open today');
  else {
    const carried = open.filter((q) => q.carried).length;
    parts.push(`${open.length} open today${carried ? ` (${carried} carried over)` : ''}`);
  }
  if (state.roomADay.enabled) {
    parts.push(state.roomADay.today ? `today's room: ${state.roomADay.today}` : "today's room is settled");
  }
  const others = open.filter((q) => !q.roomADay);
  if (others.length) {
    const shown = others.slice(0, max).map((q) => `${q.title} (${q.category} ${q.xp})`);
    if (others.length > max) shown.push(`and ${others.length - max} more`);
    parts.push(shown.join(', '));
  }
  if (state.pendingRewards.length) parts.push(`${state.pendingRewards.length} reward vault${state.pendingRewards.length === 1 ? '' : 's'} waiting to be opened`);
  return `**Quests:** ${parts.join(' | ')}`;
}
