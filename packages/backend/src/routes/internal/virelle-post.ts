import { Router } from 'express';
import { requireLocalhost } from '../../middleware/localhost.js';
import { generateImage } from '../../services/image-gen.js';
import { normalizeVirellePostEdition, publishVirellePost } from '../../services/virelle-post.js';
import { errMessage } from '../../util/errors.js';

const router = Router();
router.post('/internal/virelle-post', requireLocalhost, async (req, res) => {
  try {
    const draft = structuredClone(req.body || {});
    normalizeVirellePostEdition(draft);
    if (draft.generateLeadImage !== false && !draft.lead?.imageUrl) {
      const headline = String(draft.lead?.headline || '').slice(0, 220);
      const scene = String(draft.lead?.imageScene || draft.lead?.body || '').slice(0, 1200);
      const image = await generateImage({ backend: 'codex', size: 'landscape', prompt: `Horizontal antique newspaper wood engraving. Illustrate this lead story: ${headline}. Scene notes: ${scene}. One dark plum-brown ink on warm parchment, fine crosshatching and stipple, magical Art Nouveau editorial illustration, sophisticated readable silhouettes, no typography, no caption, no logo, no border, no full color, no photorealism.` });
      draft.lead = { ...draft.lead, imageUrl: `/api/studio/gallery/${encodeURIComponent(image.filename)}`, imageAlt: draft.lead?.imageAlt || `Engraved illustration for ${headline}`, imageCaption: draft.lead?.imageCaption || 'Illustration by the house engraving desk.' };
    }
    delete draft.generateLeadImage;
    if (draft.lead) delete draft.lead.imageScene;
    res.json({ edition: publishVirellePost(draft) });
  } catch (error) { res.status(400).json({ error: errMessage(error) }); }
});
export default router;
