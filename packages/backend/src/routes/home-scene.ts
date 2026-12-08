import { Router } from 'express';
import { getDb, getConfig, setConfig } from '../services/db.js';
import { runHelperPrompt } from '../services/memory-extraction.js';
import { generateImage } from '../services/image-gen.js';
import { NARRATOR_ENGINE } from '../services/adventure.js';
import { refreshScene, sceneState } from '../services/home-scene.js';

const router = Router();
const store = { get: getConfig, set: setConfig };
const narrate = (system: string, prompt: string) => runHelperPrompt(NARRATOR_ENGINE, system, prompt);
const paint = async (prompt: string) => {
  const image = await generateImage({ backend: 'codex', size: 'square', prompt } as any);
  return `/api/studio/gallery/${encodeURIComponent(image.filename)}`;
};

router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
// Home asks for the scene; a new month starts the painting in the background.
router.get('/scene', (_req, res) => {
  const { scene, due } = sceneState(store);
  if (due) void refreshScene(getDb(), store, narrate, paint).catch(() => {});
  res.json({ scene, painting: due || scene?.state === 'painting' });
});
// Repaint now; {"world":"The Night Market"} names the world yourself when the narrator guesses wrong.
router.post('/scene/repaint', (req, res) => {
  const world = typeof req.body?.world === 'string' ? req.body.world.trim().slice(0, 60) : '';
  void refreshScene(getDb(), store, narrate, paint, true, new Date(), world || undefined).catch(() => {});
  res.status(202).json({ painting: true });
});
export default router;
