import { Router, type Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { webRestOwner } from '../middleware/owner.js';
import { WorkbenchStore, WorkbenchError, DEFAULT_WORKBENCH_LIMITS, WORKBENCH_NOTE_MAX } from '../services/workbench.js';

export interface WorkbenchRouteOptions { store?: WorkbenchStore; ownerForRequest?: typeof webRestOwner }

/** The Workbench: full-size pieces the operator sets down for the companions.
 * Owner-only, like the theme library. Nothing is resized on the way in. */
export function createWorkbenchRoutes(options: WorkbenchRouteOptions = {}): Router {
  const router = Router(), ownerForRequest = options.ownerForRequest ?? webRestOwner;
  // Route composition happens before configuration loads: resolve the default
  // directory only for an admitted request, never at import.
  let store = options.store;
  const bench = () => store ??= new WorkbenchStore();
  const maxBytes = options.store?.limits.maxBytes ?? DEFAULT_WORKBENCH_LIMITS.maxBytes;
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1, fields: 2, fieldSize: 1024 } });
  const limiter = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false, validate: { trustProxy: false } });
  let landing = 0;
  const fail = (res: Response, error: unknown): void => {
    if (error instanceof WorkbenchError) res.status(error.status).json({ error: error.message });
    else res.status(500).json({ error: 'The bench had trouble with that. Nothing was changed.' });
  };
  router.use('/workbench', (req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    try { ownerForRequest(req); } catch { res.status(403).json({ error: 'owner_session_required' }); return; }
    next();
  });
  router.get('/workbench', (_req, res) => {
    try { res.json({ pieces: bench().list(), limits: { maxBytes: bench().limits.maxBytes, noteMax: WORKBENCH_NOTE_MAX } }); } catch (error) { fail(res, error); }
  });
  router.post('/workbench', limiter, (req, res) => {
    // Each upload is held in memory until it is checked, so only two at once.
    if (landing >= 2) {
      res.setHeader('Retry-After', '1'); res.setHeader('Connection', 'close');
      res.status(429).json({ error: 'Two pieces are already landing. Give it a second.' });
      req.resume();
      return;
    }
    landing++;
    let released = false, checking = false;
    const release = () => { if (released) return; released = true; landing--; req.off('aborted', closed); res.off('close', closed); };
    const closed = () => { if (!checking) release(); };
    req.once('aborted', closed); res.once('close', closed);
    try {
      upload.single('file')(req, res, async error => {
        if (released || req.aborted || res.destroyed) { release(); return; }
        if (error) {
          release();
          const tooBig = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
          res.status(tooBig ? 413 : 400).json({ error: tooBig ? `That one is over ${Math.round(maxBytes / (1024 * 1024))} MB, which is all the bench holds. Nothing was saved. Try a smaller export.` : 'That upload did not arrive whole. Nothing was saved.' });
          return;
        }
        if (!req.file) { release(); res.status(400).json({ error: 'Set a file down.' }); return; }
        checking = true;
        try {
          // Browsers send the filename as latin1 bytes; read it back as UTF-8.
          const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
          const piece = await bench().save(req.file.buffer, name, typeof req.body?.note === 'string' ? req.body.note : '');
          if (!res.destroyed) res.status(201).json({ piece });
        } catch (failure) { if (!res.destroyed) fail(res, failure); }
        finally { checking = false; release(); }
      });
    } catch (error) { release(); if (!res.destroyed) fail(res, error); }
  });
  router.get('/workbench/:id/file', async (req, res) => {
    try {
      const found = bench().get(req.params.id);
      if (!found) { res.status(404).json({ error: 'That piece is not on the bench.' }); return; }
      const { piece, path } = found;
      if (req.query.thumb === '1' && piece.kind === 'picture') {
        const small = await bench().thumb(piece.id);
        if (small) {
          res.setHeader('Content-Type', 'image/webp'); res.setHeader('Cache-Control', 'private, max-age=86400'); res.setHeader('Content-Disposition', 'inline');
          res.sendFile(small, error => { if (error && !res.headersSent) res.status(500).json({ error: 'That piece would not open.' }); });
          return;
        }
      }
      // Only pictures, sounds and fonts are shown in place. Everything else,
      // and anything asked for as a download, leaves as an attachment.
      const inline = req.query.download !== '1' && (piece.kind === 'picture' || piece.kind === 'sound' || piece.kind === 'font');
      const asciiName = piece.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
      res.setHeader('Content-Type', inline ? piece.mime : 'application/octet-stream');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Disposition', inline ? 'inline' : `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(piece.name)}`);
      res.sendFile(path, error => { if (error && !res.headersSent) res.status(500).json({ error: 'That piece would not open.' }); });
    } catch (error) { fail(res, error); }
  });
  router.patch('/workbench/:id', (req, res) => {
    try {
      const piece = bench().setNote(req.params.id, req.body?.note);
      if (!piece) { res.status(404).json({ error: 'That piece is not on the bench.' }); return; }
      res.json({ piece });
    } catch (error) { fail(res, error); }
  });
  router.delete('/workbench/:id', (req, res) => {
    try {
      if (!bench().remove(req.params.id)) { res.status(404).json({ error: 'That piece is not on the bench.' }); return; }
      res.json({ deleted: true });
    } catch (error) { fail(res, error); }
  });
  return router;
}
