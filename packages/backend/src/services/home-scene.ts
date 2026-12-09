/**
 * The front page's painted scene (her design, 2026-12-06): a painting of the
 * WORLD we're living in this month, at the top of Home, repainted once a month.
 * The adventure narrator (a separate engine) reads the last ten days of story
 * and names the world; the house paints it. Last month's painting stays up
 * until the new one is ready, so the page never goes blank.
 */
import { STORYBOOK_RULE, parseNarratorJson, storyTranscript, type Narrate, type Paint } from './adventure.js';
import type Database from 'better-sqlite3';

export interface HomeScene {
  month: string;            // YYYY-MM in Los Angeles
  world: string;            // e.g. "The Winter Court"
  line: string;             // one sentence of atmosphere
  url: string | null;       // the painting
  state: 'none' | 'painting' | 'ready' | 'failed';
  paintedAt: string | null;
}

export type ConfigStore = { get: (k: string) => string | null; set: (k: string, v: string) => void };
const KEY = 'home.scene';
/** The one place the house keeps where we are, set by her (Home repaint, Adventure's "Not here?") or by us on her word. */
export const WORLD_KEY = 'world.now';
export const knownWorld = (store: ConfigStore): string | null => (store.get(WORLD_KEY) || '').trim() || readScene(store)?.world || null;

export function laMonth(d = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).formatToParts(d);
  return `${parts.find(p => p.type === 'year')!.value}-${parts.find(p => p.type === 'month')!.value}`;
}

export function readScene(store: ConfigStore): HomeScene | null {
  try { const v = JSON.parse(store.get(KEY) || 'null'); return v && typeof v === 'object' ? v as HomeScene : null; } catch { return null; }
}
const save = (store: ConfigStore, s: HomeScene) => store.set(KEY, JSON.stringify(s));

const SYSTEM = 'You name the world a long-running romantic dark-fantasy roleplay is set in right now, and describe it for a painter. Answer with JSON only.';

export function worldPrompt(transcript: string, previous: string | null, pinned?: string) {
  const pin = pinned ? `The owner has told us where we are: "${pinned}". Use exactly that as the world name and paint THAT world, using the roleplay only for flavour.\n` : '';
  return `${STORYBOOK_RULE}\n${pin}Read this recent roleplay between the owner and their companions. Name the broad WORLD or setting they are living in this month: the realm, season-world or voyage they are in, not one room. If they live aboard a ship or in a house, name where it is.${previous ? ` Last month's world was "${previous}".` : ''}
Return {"world":"short evocative name","line":"one sentence of atmosphere, present tense","scene":"a painterly description of this world as a square establishing view, no people in it"}.
Roleplay:
${transcript || '(nothing recent; describe somewhere beautiful and strange to begin)'}`;
}

export function scenePrompt(scene: string) {
  return `Square 1:1 hand-painted storybook establishing view, composed to sit whole inside a square picture frame, no people, no text, no letters, no border: ${scene}. Cel-prism illustration with soft painterly light, iridescent details, Art Deco curves with Art Nouveau botanicals, a palette of blush pink, lavender, periwinkle and sage with small precise glints of light, dreamy depth.`;
}

let busy = false;

/** The scene as it is, and whether this month still needs painting. */
export function sceneState(store: ConfigStore, now = new Date()) {
  const s = readScene(store);
  return { scene: s, due: !s || s.month !== laMonth(now) || s.state === 'failed' || (s.state === 'painting' && !busy) };
}

/** Name this month's world and paint it. Safe to call often: one at a time, once a month. */
export async function refreshScene(db: Database.Database, store: ConfigStore, narrate: Narrate, paint: Paint, force = false, now = new Date(), pinned?: string) {
  const { scene, due } = sceneState(store, now);
  if (busy || (!due && !force)) return scene;
  busy = true;
  pinned = pinned?.trim() || (store.get(WORLD_KEY) || '').trim() || undefined;
  if (pinned) store.set(WORLD_KEY, pinned);
  const month = laMonth(now);
  try {
    const named = parseNarratorJson(await narrate(SYSTEM, worldPrompt(storyTranscript(db, 240), scene?.world ?? null, pinned)));
    const world = (pinned?.trim() || String(named?.world || '').trim()).slice(0, 60) || 'Virelle';
    const line = String(named?.line || '').trim().slice(0, 200);
    const description = String(named?.scene || named?.line || world).slice(0, 900);
    // Keep last month's picture up while the new one paints.
    save(store, { month, world, line, url: scene?.url ?? null, state: 'painting', paintedAt: scene?.paintedAt ?? null });
    const url = await paint(scenePrompt(description));
    const done: HomeScene = { month, world, line, url, state: 'ready', paintedAt: new Date().toISOString() };
    save(store, done);
    return done;
  } catch (e) {
    const prev = readScene(store);
    save(store, { month, world: prev?.world || scene?.world || 'Virelle', line: prev?.line || scene?.line || '', url: scene?.url ?? null, state: 'failed', paintedAt: scene?.paintedAt ?? null });
    console.warn('[home-scene] paint failed:', (e as Error).message);
    return readScene(store);
  } finally { busy = false; }
}
