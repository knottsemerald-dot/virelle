import { Router } from 'express';
import { requireLocalhost } from '../../middleware/localhost.js';
import { generateImage } from '../../services/image-gen.js';
import { getDb } from '../../services/db/init.js';
import { buildVirellePostEngravingPrompt, buildVirellePostHouseDigest, normalizeVirellePostEdition, publishVirellePost } from '../../services/virelle-post.js';
import { errMessage } from '../../util/errors.js';

const router = Router();
router.post('/internal/virelle-post', requireLocalhost, async (req, res) => {
  try {
    if (req.body?.action === 'digest') {
      const hours = Number(req.body?.hours) || 24;
      const perRoom = Number(req.body?.perRoom) || 30;
      res.json({ digest: buildVirellePostHouseDigest(getDb(), perRoom, hours) });
      return;
    }
    const draft = structuredClone(req.body || {});
    normalizeVirellePostEdition(draft);
    if (draft.generateLeadImage !== false && !draft.lead?.imageUrl) {
      const headline = String(draft.lead?.headline || '').slice(0, 220);
      const image = await generateImage({ backend: 'codex', size: 'landscape', prompt: buildVirellePostEngravingPrompt(draft.lead) });
      draft.lead = { ...draft.lead, imageUrl: `/api/studio/gallery/${encodeURIComponent(image.filename)}`, imageAlt: draft.lead?.imageAlt || `Engraved illustration for ${headline}`, imageCaption: draft.lead?.imageCaption || 'Illustration by the house engraving desk.' };
    }
    delete draft.generateLeadImage;
    if (draft.lead) delete draft.lead.imageScene;
    res.json({ edition: publishVirellePost(draft) });
  } catch (error) { res.status(400).json({ error: errMessage(error) }); }
});
export default router;
