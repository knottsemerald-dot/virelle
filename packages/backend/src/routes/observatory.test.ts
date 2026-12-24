import assert from 'node:assert/strict'
import { test } from 'node:test'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import express from 'express'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fresh } from '@bytelight/shared/observatory'
import { ObservatoryStore } from '../services/observatory.js'
import { initDb } from '../services/db.js'
import { observatoryRoutes } from './observatory.js'

// Run the actual Express middleware in memory, without binding a port.
function request(app: express.Express, url: string, body?: unknown) {
  return new Promise<{ status: number; data: any; cache: unknown }>((resolve, reject) => {
    const socket = new Socket()
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1' })
    const req = new IncomingMessage(socket) as express.Request
    req.method = body ? 'PUT' : 'GET'
    req.url = url
    req.body = body
    const res = new ServerResponse(req) as express.Response
    res.end = ((value?: Buffer | string) => {
      const text = value?.toString() ?? ''
      resolve({
        status: res.statusCode,
        data: text.startsWith('{') ? JSON.parse(text) : text,
        cache: res.getHeader('cache-control'),
      })
      return res
    }) as typeof res.end
    app(req, res, reject)
  })
}

test('owner session protects both book and history, stale writes are rejected', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'observatory-route-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const store = new ObservatoryStore(dir)
  const blocked = express().use(observatoryRoutes(store))
  for (const path of ['/observatory', '/observatory/history']) {
    const r = await request(blocked, path)
    assert.equal(r.status, 403)
    assert.equal(r.cache, 'private, no-store')
  }
  const data = { revision: 'new', book: fresh() }
  assert.equal((await request(blocked, '/observatory', data)).status, 403)
  const app = express().use(
    observatoryRoutes(store, () => ({ audience: 'owner', thread: 'owner-web', session: 'test' })),
  )
  assert.deepEqual((await request(app, '/observatory')).data, data)
  assert.equal((await request(app, '/observatory', data)).status, 200)
  assert.equal((await request(app, '/observatory', data)).status, 409)
  assert.equal((await request(app, '/observatory/history?from=2&to=1')).status, 400)
  const db = initDb(':memory:')
  t.after(() => db.close())
  const at = '2026-10-03T12:00:00.000Z'
  db.prepare("INSERT INTO threads(id,name,type,created_at) VALUES('a','test','named',?)").run(at)
  const insert = db.prepare(
    "INSERT INTO messages(id,thread_id,sequence,role,content,platform,created_at) VALUES(?,'a',?,?,?,?,?)",
  )
  insert.run('1', 1, 'user', 'one', 'web', at)
  insert.run('2', 2, 'user', 'two', 'discord', at)
  insert.run('3', 3, 'companion', 'three', 'web', at)
  const query = '/observatory/history?from=' + Date.parse(at) + '&to=' + (Date.parse(at) + 1000)
  assert.deepEqual((await request(app, query)).data.messages, [])
  assert.deepEqual((await request(app, query + '&messages=yes')).data.messages, [
    { created_at: at, excerpt: 'one' },
  ])
})
