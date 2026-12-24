import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { webRestOwner } from '../middleware/owner.js'
import { ObservatoryStore } from '../services/observatory.js'
import { getDb } from '../services/db.js'

export function observatoryRoutes(store?: ObservatoryStore, owner = webRestOwner) {
  const router = Router()
  const book = () => (store ??= new ObservatoryStore())
  router.use(
    '/observatory',
    (req, res, next) => {
      res.set('Cache-Control', 'private, no-store')
      try {
        owner(req)
      } catch {
        res.status(403).json({ error: 'owner_session_required' })
        return
      }
      next()
    },
    rateLimit({ windowMs: 60000, max: 120, validate: { trustProxy: false } }),
  )
  router.get('/observatory', (_req, res) => {
    try {
      res.json(book().read())
    } catch {
      res.status(500).json({ error: 'Unable to read the Observatory. Your book has been left in place.' })
    }
  })
  router.put('/observatory', (req, res) => {
    try {
      const result = book().save(req.body?.revision, req.body?.book)
      res.status(result.status).json(result)
    } catch {
      res.status(500).json({ error: 'Could not save this change.' })
    }
  })
  router.get('/observatory/history', (req, res) => {
    const start = Number(req.query.from),
      end = Number(req.query.to)
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      Math.abs(start) > 4200000000000 ||
      end <= start ||
      end - start > 32 * 86400000
    ) {
      res.sendStatus(400)
      return
    }
    try {
      const db = getDb()
      const quests = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='life_quests'").get()
        ? db
            .prepare(
              'SELECT title,completedAt FROM life_quests WHERE completedAt>=? AND completedAt<? ORDER BY completedAt DESC LIMIT 200',
            )
            .all(start, end)
        : []
      const messages =
        req.query.messages === 'yes'
          ? db
              .prepare(
                `SELECT created_at,substr(content,1,360) AS excerpt FROM messages WHERE
    deleted_at IS NULL AND role='user' AND platform='web' AND content_type='text'
    AND created_at>=? AND created_at<? ORDER BY created_at DESC LIMIT 100`,
              )
              .all(new Date(start).toISOString(), new Date(end).toISOString())
          : []
      res.json({ quests, messages })
    } catch {
      res.status(500).json({ error: 'History unavailable.' })
    }
  })
  return router
}
