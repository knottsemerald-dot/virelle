import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fresh } from '@bytelight/shared/observatory'
import { ObservatoryStore, companionSky } from './observatory.js'

test('atomic replacement, stale writes, bad data and damaged files', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'observatory-test-')),
    path = join(dir, 'book.json')
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const s = new ObservatoryStore(dir)
  const { revision, book } = s.read()
  book.theme = 'Connect'
  assert.equal(s.save(revision, book).status, 200)
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600)
  assert.equal(s.save(revision, fresh()).status, 409)
  const saved = new ObservatoryStore(dir).read()
  assert.equal(saved.book.theme, 'Connect')
  assert.equal(s.save(saved.revision, { ...book, orb: 5 }).status, 400)
  assert.equal(s.save(saved.revision, fresh()).status, 200)
  writeFileSync(path, 'broken')
  assert.throws(() => s.save('new', fresh()))
  assert.equal(readFileSync(path, 'utf8'), 'broken')
})
test('companion access defaults off, summary is bounded and excludes journal and location details', () => {
  const b = fresh(),
    now = Date.parse('2026-12-24T17:40Z')
  b.birth = '1990-01-01T00:00Z'
  b.place.city = 'private city'
  b.entries = [{ day: '2026-12-24', kind: 'Dream', id: 'secret', text: 'private text' }]
  assert.equal(companionSky(b, {}, now), null)
  b.share = true
  const v = companionSky(b, { days: 50 }, now)!
  assert.equal(v.currentHour?.planet, 'Venus')
  assert.equal(v.calendar.length, 31)
  assert.doesNotMatch(JSON.stringify(v), /private|secret|1990|34\.0522/)
  assert.throws(() => companionSky(b, { date: '2026-02-29' }, now))
})
