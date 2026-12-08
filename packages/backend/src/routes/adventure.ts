import { Router } from 'express';
import { getDb } from '../services/db.js';
import { runHelperPrompt } from '../services/memory-extraction.js';
import { generateImage } from '../services/image-gen.js';
import {
  AdventureError, NARRATOR_ENGINE, abandonQuest, adventureState, beginQuest, detectRealm, drawSeeds, nameRealm, paintBackdrop, releaseRealm,
} from '../services/adventure.js';

const router = Router();
const narrate = (system: string, prompt: string) => runHelperPrompt(NARRATOR_ENGINE, system, prompt);
const paint = async (prompt: string) => {
  const image = await generateImage({ backend: 'codex', size: 'portrait', prompt } as any);
  return `/api/studio/gallery/${encodeURIComponent(image.filename)}`;
};
const FRESH_MS = 20 * 60 * 1000;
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

router.get('/', handle(null, (_req, res) => res.json({ ...adventureState(getDb()), narratorBusy: busy })));
router.post('/realm/detect', handle('finding where you are', async (req, res) => {
  const db = getDb(); const s = adventureState(db);
  const fresh = s.realmSetAt && Date.now() - Date.parse(s.realmSetAt) < FRESH_MS;
  if (s.realm && fresh && !req.body?.force) { res.json({ moved: false, state: s }); return; }
  res.json(await detectRealm(db, narrate, paint, !!req.body?.force));
}));
router.put('/realm', handle('mapping a new place', async (req, res) => res.json(await nameRealm(getDb(), req.body?.name, narrate, paint))));
router.delete('/realm/pin', handle(null, (_req, res) => res.json(releaseRealm(getDb()))));
router.post('/backdrop', handle(null, (_req, res) => { void paintBackdrop(getDb(), paint); res.status(202).json(adventureState(getDb())); }));
router.post('/seeds', handle('dealing the cards', async (_req, res) => res.json(await drawSeeds(getDb(), narrate))));
router.post('/quest', handle(null, (req, res) => res.status(201).json(beginQuest(getDb(), req.body?.seed))));
router.delete('/quest', handle(null, (_req, res) => res.json(abandonQuest(getDb()))));
export default router;
