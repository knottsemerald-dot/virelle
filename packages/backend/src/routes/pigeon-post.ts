/**
 * Pigeon Post routes.
 *
 * createPigeonDoorRoutes(): the narrow door other houses knock on. Mounted
 * BEFORE the owner session wall; every request but the one-time pairing claim
 * must carry a paired loft's bearer token.
 *
 * createPigeonPostRoutes(): the owner's own loft. Mounted behind the session wall.
 *
 * Letters from other houses are text for the owner to read. Nothing here hands
 * them to a companion, except the one route the owner calls on purpose for one
 * letter: POST /letters/:id/show.
 */
import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { getDb } from '../services/db.js';
import { PigeonError, type PigeonPost } from '../services/pigeon-post.js';
import { housePigeonPost, pigeonStyleId, setPigeonStyleId } from '../services/pigeon-post-house.js';
import { getStudioStyles } from '../services/studio-styles.js';

const post = () => housePigeonPost(getDb());

function answer(res: Response, error: unknown, fallback: string): void {
  if (error instanceof PigeonError) { res.status(error.status).json({ error: error.message }); return; }
  console.error('[pigeon-post] request failed:', error);
  res.status(500).json({ error: fallback });
}
const handle = (fallback: string, fn: (req: Request, res: Response) => unknown) => async (req: Request, res: Response) => {
  try { res.json(await fn(req, res)); } catch (error) { answer(res, error, fallback); }
};

// A letter is small; the bird's portrait and one picture (both base64) are most of the weight.
const MAX_DOOR_BYTES = 700 * 1024;
function cap(req: Request, res: Response, next: NextFunction) {
  const declared = Number(req.headers['content-length']);
  if ((Number.isFinite(declared) && declared > MAX_DOOR_BYTES) || Buffer.byteLength(JSON.stringify(req.body ?? {}), 'utf8') > MAX_DOOR_BYTES) {
    return res.status(413).json({ error: 'That is too heavy for a pigeon.' });
  }
  next();
}

export function createPigeonDoorRoutes(opts: { perMinute?: number; pairsPer15Min?: number; post?: () => PigeonPost } = {}): Router {
  const loft = opts.post ?? post;
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.use(rateLimit({ windowMs: 60_000, max: opts.perMinute ?? 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many birds at once. Try again in a minute.' } }));
  router.use(cap);

  // Guessing invite secrets is the only thing a stranger can try here; keep it slow.
  const pairLimit = rateLimit({ windowMs: 15 * 60_000, max: opts.pairsPer15Min ?? 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many pairing attempts. Try again later.' } });
  router.post('/pair', pairLimit, handle('The loft could not pair just now.', (req) => loft().doorPair(req.body)));

  const paired = (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const bearer = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const from = bearer.length <= 200 ? loft().peerForToken(bearer) : null;
    if (!from) return res.status(401).json({ error: 'This loft does not know you.' });
    res.locals.pigeonPeer = from;
    next();
  };
  router.post('/deliver', paired, handle('The loft could not take that letter.', (req, res) => loft().doorDeliver(res.locals.pigeonPeer, req.body)));
  router.post('/return', paired, handle('The loft could not take that bird back.', (req, res) => loft().doorReturn(res.locals.pigeonPeer, req.body)));
  return router;
}

type StyleList = { chosen: string; styles: Array<{ id: string; title: string }> };
export function createPigeonPostRoutes(opts: { post?: () => PigeonPost; styles?: () => StyleList; setStyle?: (id: string) => void } = {}): Router {
  const loft = opts.post ?? post;
  const router = Router();
  const fail = 'Pigeon Post could not do that just now.';
  router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  router.get('/', handle(fail, () => loft().state()));
  router.put('/loft', handle(fail, (req) => loft().setLoft(req.body)));
  router.post('/rooftop', handle(fail, () => loft().rooftop()));
  router.post('/adopt', handle(fail, (req) => loft().adopt(req.body)));
  router.post('/birds/:id/repaint', handle(fail, (req) => loft().repaint(String(req.params.id))));
  // Portraits are pictures and are served as nothing else: fixed image type,
  // no sniffing, and a locked-down policy if one is opened on its own.
  router.get('/portraits/:key', (req, res) => {
    const portrait = loft().portrait(String(req.params.key));
    if (!portrait) return res.status(404).json({ error: 'No portrait.' });
    res.set({ 'Content-Type': portrait.type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    res.end(portrait.bytes);
  });
  // A picture that rode in with a letter (or out with one of the owner's): the same rules as a portrait.
  router.get('/pictures/:id', (req, res) => {
    const picture = loft().picture(String(req.params.id));
    if (!picture) return res.status(404).json({ error: 'No picture.' });
    res.set({ 'Content-Type': picture.type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    res.end(picture.bytes);
  });
  // Which of the owner's own saved styles new birds are painted in. House-specific:
  // a house without saved styles can drop these two routes.
  const styles = opts.styles ?? (() => ({ chosen: pigeonStyleId(), styles: getStudioStyles().styles.map((s) => ({ id: s.id, title: s.title })) }));
  router.get('/style', handle(fail, () => styles()));
  router.put('/style', handle(fail, (req) => {
    const id = typeof req.body?.styleId === 'string' ? req.body.styleId : '';
    if (id && !styles().styles.some((s) => s.id === id)) throw new PigeonError('That style is not in your Studio.', 404);
    (opts.setStyle ?? setPigeonStyleId)(id);
    return styles();
  }));
  router.patch('/birds/:id', handle(fail, (req) => loft().renameBird(String(req.params.id), req.body)));
  router.post('/invites', handle(fail, () => loft().createInvite()));
  router.post('/peers', handle(fail, (req) => loft().acceptInvite(req.body)));
  router.delete('/peers/:id', handle(fail, (req) => loft().removePeer(String(req.params.id))));
  router.post('/letters', handle(fail, (req) => loft().send(req.body)));
  // The owner shows this house's companions one letter. The only way a letter ever reaches them.
  router.post('/letters/:id/show', handle(fail, (req) => loft().show(String(req.params.id))));
  router.post('/letters/:id/read', handle(fail, (req) => loft().markRead(String(req.params.id))));
  router.post('/guests/:id/send-home', handle(fail, (req) => loft().sendHome(String(req.params.id), req.body)));
  return router;
}
