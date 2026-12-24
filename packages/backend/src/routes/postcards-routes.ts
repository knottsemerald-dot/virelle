import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { webRestOwner } from '../middleware/owner.js';
import { requireLocalhost } from '../middleware/localhost.js';
import { PostcardStore, PostcardError, POSTCARD_LIMITS, postcardPaintPrompt } from '../services/postcards.js';

export type PostcardPaint = (prompt: string, subjects?: string[]) => Promise<string>;
export interface PostcardRouteOptions { store?: PostcardStore; ownerForRequest?: typeof webRestOwner }

const fail = (res: Response, error: unknown): void => {
  if (error instanceof PostcardError) res.status(error.status).json({ error: error.message });
  else res.status(500).json({ error: 'The rack had trouble with that. Nothing was changed.' });
};

/** The owner's side of the rack: read the cards, and say they have been seen. Owner-only. */
export function createPostcardRoutes(options: PostcardRouteOptions = {}): Router {
  const router = Router(), ownerForRequest = options.ownerForRequest ?? webRestOwner;
  // Resolve the default file only for an admitted request, never at import.
  let store = options.store;
  const rack = () => store ??= new PostcardStore();
  const limiter = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  router.use('/postcards', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try { ownerForRequest(req); } catch { res.status(403).json({ error: 'owner_session_required' }); return; }
    next();
  });
  router.get('/postcards', (_req, res) => {
    try { const cards = rack().list(); res.json({ cards, unseen: cards.filter(c => !c.seenAt).length }); } catch (error) { fail(res, error); }
  });
  router.post('/postcards/seen', limiter, (_req, res) => {
    try { res.json({ seen: rack().markSeen() }); } catch (error) { fail(res, error); }
  });
  return router;
}

/** The companions' side: write one and send it. Localhost only, mounted with the other /internal routes.
 * The card is on the rack at once; its painted front follows when the Studio has finished. */
export function mountPostcardInternal(router: Router, deps: { paint: PostcardPaint; paintingOn: () => boolean; store?: PostcardStore }): void {
  let store = deps.store;
  const rack = () => store ??= new PostcardStore();
  router.post('/internal/postcards', requireLocalhost, (req, res) => {
    try {
      const body = (req.body ?? {}) as { by?: unknown; place?: unknown; message?: unknown; paint?: unknown; plain?: unknown; subjects?: unknown };
      const paint = typeof body.paint === 'string' ? body.paint.replace(/\s+/g, ' ').trim() : '';
      if (paint.length > POSTCARD_LIMITS.paintMax) throw new PostcardError(`The painter's note holds ${POSTCARD_LIMITS.paintMax} letters.`);
      const subjects = Array.isArray(body.subjects) ? body.subjects.filter((s): s is string => typeof s === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(s)).slice(0, 4) : undefined;
      const wantsPainting = body.plain !== true && deps.paintingOn();
      const card = rack().send(body.by, body.place, body.message, { painting: wantsPainting });
      res.status(201).json({ card, note: card.frontState === 'painting' ? 'Sent. The front is being painted and follows in a few minutes.' : 'Sent with a plain front.' });
      if (card.frontState !== 'painting') return;
      void deps.paint(postcardPaintPrompt(card.place, paint), subjects)
        .then(url => { rack().setFront(card.id, url); })
        .catch((error) => {
          console.warn('[postcards] the front could not be painted:', error instanceof Error ? error.message : error);
          try { rack().setFront(card.id, null); } catch { /* the card keeps waiting; the rack shows it plain */ }
        });
    } catch (error) { fail(res, error); }
  });
  router.get('/internal/postcards', requireLocalhost, (_req, res) => {
    try { res.json({ cards: rack().list() }); } catch (error) { fail(res, error); }
  });
}
