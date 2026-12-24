import { Router } from 'express';
import { getBytelightConfig } from '../config.js';
import { getDb } from '../services/db.js';
import { QuestError } from '../services/life-quests.js';
import { laundryPick, laundryPlay } from '../services/dirty-laundry.js';
import { runHelperPrompt } from '../services/memory-extraction.js';
import { NARRATOR_ENGINE } from '../services/adventure.js';

// The guest seat is the Adventure narrator's engine, a separate model from the companions.
const narrate = (system: string, prompt: string) => runHelperPrompt(NARRATOR_ENGINE, system, prompt);

// Dirty Laundry: the phone keeps the table; these two doors ask the companions for their moves.
const owner = () => getBytelightConfig().identity.user_name || '';
const router = Router();
const route = (fn: (req: any) => Promise<unknown>) => async (req: any, res: any) => {
  try { res.set('Cache-Control', 'private, no-store'); res.json(await fn(req)); }
  catch (e) { res.status(e instanceof QuestError ? e.status : 500).json({ error: e instanceof Error ? e.message : 'The card table got knocked over.' }); }
};
router.post('/play', route((req) => laundryPlay(getDb(), owner(), req.body?.prompt, req.body?.hands, req.body?.house, narrate)));
router.post('/pick', route((req) => laundryPick(getDb(), owner(), req.body?.picker, req.body?.prompt, req.body?.cards, req.body?.owners, req.body?.house, narrate)));
export default router;
