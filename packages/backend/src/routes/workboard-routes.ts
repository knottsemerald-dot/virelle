import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { webRestOwner } from '../middleware/owner.js';
import { WorkboardStore, WorkboardError, WORKBOARD_LIMITS } from '../services/workboard.js';

export interface WorkboardRouteOptions { store?: WorkboardStore; ownerForRequest?: typeof webRestOwner }

/** The Workboard: her plans, pinned. Owner-only, like the bench beside it.
 * Whatever is pinned through this door is pinned by her. */
export function createWorkboardRoutes(options: WorkboardRouteOptions = {}): Router {
  const router = Router(), ownerForRequest = options.ownerForRequest ?? webRestOwner;
  // Resolve the default file only for an admitted request, never at import.
  let store = options.store;
  const board = () => store ??= new WorkboardStore();
  const limiter = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  const fail = (res: Response, error: unknown): void => {
    if (error instanceof WorkboardError) res.status(error.status).json({ error: error.message });
    else res.status(500).json({ error: 'The board had trouble with that. Nothing was changed.' });
  };
  const gone = (res: Response) => { res.status(404).json({ error: 'That note is not on the board any more.' }); };
  router.use('/workboard', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try { ownerForRequest(req); } catch { res.status(403).json({ error: 'owner_session_required' }); return; }
    next();
  });
  router.get('/workboard', (_req, res) => {
    try { res.json({ notes: board().list(), limits: WORKBOARD_LIMITS }); } catch (error) { fail(res, error); }
  });
  router.post('/workboard', limiter, (req, res) => {
    try { res.status(201).json({ notes: board().pin(req.body?.text, 'owner') }); } catch (error) { fail(res, error); }
  });
  router.patch('/workboard/:id', limiter, (req, res) => {
    try {
      const body = req.body ?? {};
      const note = board().edit(String(req.params.id), { text: body.text, detail: body.detail, where: body.where });
      if (!note) { gone(res); return; }
      res.json({ note });
    } catch (error) { fail(res, error); }
  });
  router.delete('/workboard/:id', limiter, (req, res) => {
    try {
      if (!board().remove(String(req.params.id))) { gone(res); return; }
      res.json({ deleted: true });
    } catch (error) { fail(res, error); }
  });
  return router;
}
