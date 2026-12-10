import { Router } from 'express';
import { getDb, getConfig, setConfig, deleteConfig } from '../services/db.js';
import { DEFAULT_GM_CRAFT, GM_CRAFT_KEY, GM_CRAFT_MAX, gmCraft, readNotebook, strikeNote, withCraft } from '../services/adventure-gm.js';
import { WORLD_KEY, knownWorld, refreshScene } from '../services/home-scene.js';
import { runHelperPrompt } from '../services/memory-extraction.js';
import { generateImage } from '../services/image-gen.js';
import {
  AdventureError, NARRATOR_ENGINE, abandonQuest, adventureState, beginQuest, detectRealm, drawSeeds, nameRealm, paintBackdrop, releaseRealm,
} from '../services/adventure.js';
import { makeMove, makeRoll, openScene, playState, seenEnding } from '../services/adventure-play.js';
import { runNativeDraft } from '../services/boss-companion.js';
import { resolveModelForTurn } from '../services/agent/model-resolution.js';

const router = Router();
// His craft (editable in the room) goes in front of every narrator call.
const narrate = (system: string, prompt: string) => runHelperPrompt(NARRATOR_ENGINE, withCraft(system, gmCraft(getConfig)), prompt);
/** Home's painting borrows the same engine but isn't a game: no GM craft there. */
const narratePlain = (system: string, prompt: string) => runHelperPrompt(NARRATOR_ENGINE, system, prompt);
const paint = async (prompt: string, subjects?: string[]) => {
  const image = await generateImage({ backend: 'codex', size: 'portrait', prompt, ...(subjects?.length ? { subjects } : {}) } as any);
  return `/api/studio/gallery/${encodeURIComponent(image.filename)}`;
};
const store = { get: getConfig, set: setConfig };
const FRESH_MS = 20 * 60 * 1000;
/** Our lines at the table: on the Claude lane, runNativeDraft hands them to the warm conversation. */
const voices = async (prompt: string) => {
  // The narrator is done by now; say it's the companions, so the screen doesn't read as a stalled narrator.
  if (busy) busy = 'Your companions are answering';
  const db = getDb();
  const companion = db.prepare("SELECT id, display_name FROM companions WHERE id = 'companion-a'").get() as { id: string; display_name: string } | undefined;
  const thread = db.prepare("SELECT id FROM threads WHERE type IN ('daily','named') AND archived_at IS NULL ORDER BY COALESCE(last_activity_at, created_at) DESC LIMIT 1").get() as { id: string } | undefined;
  if (!companion || !thread) return '';
  const selected = resolveModelForTurn({ isAutonomous: false, threadId: thread.id, companionId: companion.id });
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 150_000);
  try {
    return await runNativeDraft({ threadId: thread.id, companionId: companion.id, companion: companion.display_name, modelRef: selected.modelRef, effort: selected.tierConfig.effort } as any, prompt, controller.signal);
  } finally { clearTimeout(timer); controller.abort(); }
};
let lastError: string | null = null;
/** A table turn takes a minute or two (narrator, then us), so it runs in the background and the phone polls. */
const background = (label: string, fn: () => Promise<unknown>) => (_req: any, res: any) => {
  if (busy) { res.status(409).json({ error: `The narrator is busy ${busy}.` }); return; }
  busy = label; lastError = null;
  void fn().catch((e) => { lastError = e instanceof AdventureError ? e.message : 'The narrator lost the thread. Try again in a moment.'; if (!(e instanceof AdventureError)) console.warn('[adventure]', (e as Error)?.message); })
    .finally(() => { busy = null; });
  res.status(202).json({ ...playState(getDb()), narratorBusy: busy, lastError: null });
};
let busy: string | null = null;

router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
const handle = (label: string | null, fn: (req: any, res: any) => Promise<unknown> | unknown) => async (req: any, res: any) => {
  if (label && busy) { res.status(409).json({ error: `The narrator is busy ${busy}.` }); return; }
  if (label) busy = label;
  try { await fn(req, res); }
  catch (e) {
    const err = e as any;
    if (!(e instanceof AdventureError)) console.warn('[adventure]', err?.message);
    res.status(e instanceof AdventureError ? err.status : 502).json({ error: e instanceof AdventureError ? err.message : 'The narrator lost the thread. Try again in a moment.' });
  } finally { if (label) busy = null; }
};

router.get('/', handle(null, (_req, res) => res.json({ ...playState(getDb()), narratorBusy: busy, lastError })));
router.post('/realm/detect', handle('finding where you are', async (req, res) => {
  const db = getDb(); const s = adventureState(db);
  const known = knownWorld(store);
  const fresh = s.realmSetAt && Date.now() - Date.parse(s.realmSetAt) < FRESH_MS;
  const agrees = !known || (s.realm && s.realm.name.toLowerCase() === known.toLowerCase());
  if (s.realm && fresh && agrees && !req.body?.force) { res.json({ moved: false, state: s }); return; }
  res.json(await detectRealm(db, narrate, paint, !!req.body?.force, known));
}));
// Her "Not here?" names the world for the whole house: Adventure, and Home's painting with it.
router.put('/realm', handle('mapping a new place', async (req, res) => {
  const state = await nameRealm(getDb(), req.body?.name, narrate, paint);
  const name = state.realm?.name;
  if (name && name.toLowerCase() !== (getConfig(WORLD_KEY) || '').toLowerCase()) {
    setConfig(WORLD_KEY, name);
    const homePaint = async (prompt: string) => { const image = await generateImage({ backend: 'codex', size: 'square', prompt } as any); return `/api/studio/gallery/${encodeURIComponent(image.filename)}`; };
    void refreshScene(getDb(), store, narratePlain, homePaint, true, new Date(), name).catch(() => {});
  }
  res.json(state);
}));
router.delete('/realm/pin', handle(null, (_req, res) => res.json(releaseRealm(getDb()))));
router.post('/backdrop', handle(null, (_req, res) => { void paintBackdrop(getDb(), paint); res.status(202).json(adventureState(getDb())); }));
router.post('/seeds', handle('dealing the cards', async (_req, res) => res.json(await drawSeeds(getDb(), narrate))));
// Answer with the table too, so the phone sees an empty log and asks the narrator to open the scene.
router.post('/quest', handle(null, (req, res) => { beginQuest(getDb(), req.body?.seed); res.status(201).json({ ...playState(getDb()), narratorBusy: busy, lastError }); }));
router.delete('/quest', handle(null, (_req, res) => res.json(abandonQuest(getDb()))));
router.post('/play/open', (req, res, next) => background('opening the scene', () => openScene(getDb(), narrate, voices, paint))(req, res));
router.post('/play/move', (req, res) => {
  const body = req.body ?? {};
  background('answering your move', () => makeMove(getDb(), body, narrate, voices, paint))(req, res);
});
router.post('/play/roll', (req, res) => background('reading the die', () => makeRoll(getDb(), narrate, voices, paint))(req, res));
router.post('/play/seen', handle(null, (_req, res) => res.json(seenEnding(getDb()))));
// The narrator's page in the room: his craft (hers to edit) and his notebook (hers to strike).
const gmPage = () => {
  const mine = (getConfig(GM_CRAFT_KEY) || '').trim();
  return { craft: mine || DEFAULT_GM_CRAFT, edited: !!mine, notebook: readNotebook(getDb()) };
};
router.get('/narrator', handle(null, (_req, res) => res.json(gmPage())));
router.put('/narrator/craft', handle(null, (req, res) => {
  const text = typeof req.body?.craft === 'string' ? req.body.craft.trim() : '';
  if (!text) throw new AdventureError('His rules can’t be empty. Use “put back the draft” instead.');
  if (text.length > GM_CRAFT_MAX) throw new AdventureError(`That’s too long for him to carry (${text.length} of ${GM_CRAFT_MAX} letters).`);
  if (text === DEFAULT_GM_CRAFT.trim()) deleteConfig(GM_CRAFT_KEY); else setConfig(GM_CRAFT_KEY, text);
  res.json(gmPage());
}));
router.delete('/narrator/craft', handle(null, (_req, res) => { deleteConfig(GM_CRAFT_KEY); res.json(gmPage()); }));
router.delete('/narrator/notebook/:name', handle(null, (req, res) => { strikeNote(getDb(), String(req.params.name || '')); res.json(gmPage()); }));
export default router;
