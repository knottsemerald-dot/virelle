import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { webRestOwner } from '../middleware/owner.js';
import { TarotStore, TarotError, TAROT_LIMITS } from '../services/tarot.js';

export interface TarotRouteOptions { store?: TarotStore; ownerForRequest?: typeof webRestOwner }

/** The tarot table: her journal of pulls, her own spreads, how the cards are read,
 * and her paintings. Owner-only. The house stores what she keeps; it never draws a card. */
export function createTarotRoutes(options: TarotRouteOptions = {}): Router {
  const router = Router(), ownerForRequest = options.ownerForRequest ?? webRestOwner;
  // Resolve the default folder only for an admitted request, never at import.
  let store = options.store;
  const table = () => store ??= new TarotStore();
  const limiter = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  const fail = (res: Response, error: unknown): void => {
    if (error instanceof TarotError) res.status(error.status).json({ error: error.message });
    else res.status(500).json({ error: 'The table had trouble with that. Nothing was changed.' });
  };
  router.use('/tarot', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try { ownerForRequest(req); } catch { res.status(403).json({ error: 'owner_session_required' }); return; }
    next();
  });
  router.get('/tarot', (_req, res) => {
    try {
      const t = table().table();
      res.json({ pulls: [...t.pulls].reverse(), spreads: t.spreads, settings: t.settings, meanings: table().meanings(), painted: table().painted(), limits: TAROT_LIMITS });
    } catch (error) { fail(res, error); }
  });
  router.get('/tarot/art/:name', (req, res) => {
    try {
      const path = table().artPath(String(req.params.name));
      if (!path) { res.status(404).json({ error: 'That card has no painting of yours yet.' }); return; }
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.sendFile(path, error => { if (error && !res.headersSent) res.status(500).json({ error: 'That painting would not open.' }); });
    } catch (error) { fail(res, error); }
  });
  router.post('/tarot/pulls', limiter, (req, res) => {
    try { res.status(201).json({ pull: table().keep(req.body ?? {}) }); } catch (error) { fail(res, error); }
  });
  router.patch('/tarot/pulls/:id', limiter, (req, res) => {
    try {
      const pull = table().annotate(String(req.params.id), req.body?.note);
      if (!pull) { res.status(404).json({ error: 'That page is not in the journal any more.' }); return; }
      res.json({ pull });
    } catch (error) { fail(res, error); }
  });
  router.delete('/tarot/pulls/:id', limiter, (req, res) => {
    try {
      if (!table().tearOut(String(req.params.id))) { res.status(404).json({ error: 'That page is not in the journal any more.' }); return; }
      res.json({ deleted: true });
    } catch (error) { fail(res, error); }
  });
  router.post('/tarot/spreads', limiter, (req, res) => {
    try { res.status(201).json({ spread: table().addSpread(req.body ?? {}) }); } catch (error) { fail(res, error); }
  });
  router.delete('/tarot/spreads/:id', limiter, (req, res) => {
    try {
      if (!table().removeSpread(String(req.params.id))) { res.status(404).json({ error: 'That spread is not in the drawer any more.' }); return; }
      res.json({ deleted: true });
    } catch (error) { fail(res, error); }
  });
  router.patch('/tarot/settings', limiter, (req, res) => {
    try { res.json({ settings: table().setReversals(req.body?.reversals) }); } catch (error) { fail(res, error); }
  });
  return router;
}
