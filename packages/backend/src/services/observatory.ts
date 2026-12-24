import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import {
  Almanac,
  available,
  bodies,
  daily,
  describe,
  fresh,
  intentions,
  position,
  shift,
  validBook,
  validDate,
  type Book,
} from '@bytelight/shared/observatory'
import { getBytelightConfig } from '../config.js'

export class ObservatoryStore {
  constructor(
    private dir = join(
      process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : dirname(getBytelightConfig().server.db_path),
      'observatory',
    ),
  ) {}
  private get file() {
    return join(this.dir, 'book.json')
  }
  read(): { revision: string; book: Book } {
    if (!existsSync(this.file)) return { revision: 'new', book: fresh() }
    const st = lstatSync(this.file)
    if (!st.isFile() || st.size > 8000000) throw Error('Invalid book')
    const data = JSON.parse(readFileSync(this.file, 'utf8'))
    if (typeof data?.revision !== 'string' || !validBook(data.book)) throw Error('Invalid book')
    return data
  }
  // One house process. Compare and replace synchronously so two phones cannot silently clobber a book.
  save(revision: string, book: Book) {
    if (!validBook(book)) return { status: 400, error: 'Invalid planner data.' }
    if (revision !== this.read().revision)
      return { status: 409, error: 'Another screen saved first. Export your edits before reloading.' }
    const next = randomUUID(),
      raw = JSON.stringify({ revision: next, book })
    if (Buffer.byteLength(raw) > 8000000)
      return { status: 413, error: 'Book full. Export a copy and trim older entries.' }
    mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    const tmp = join(this.dir, '.' + next)
    writeFileSync(tmp, raw, { flag: 'wx', mode: 0o600 })
    renameSync(tmp, this.file)
    return { status: 200, revision: next }
  }
}

// The tool gets a calculated summary only. Never return a raw book, notes, place coordinates or birth inputs.
export function companionSky(b: Book, args: Record<string, unknown>, now = Date.now()) {
  if (!b.share) return null
  const a = new Almanac(b.place, b.chart, b.extra)
  const d = args.date ?? a.date(now)
  if (!validDate(d)) throw Error('Use YYYY-MM-DD between 1900 and 2099')
  const theme =
    typeof args.intention === 'string' && Object.hasOwn(intentions, args.intention) ? args.intention : b.theme
  const rule = b.rules[theme] ?? intentions[theme]
  const n = typeof args.days === 'number' ? Math.min(31, Math.max(1, Math.trunc(args.days))) : 1
  const s = a.sky(d)
  const span = (h: { i: number; start: number; end: number }) => ({
    planet: bodies[h.i],
    start: a.stamp(h.start),
    end: a.stamp(h.end),
  })
  const h = a.hours(d).find((x) => x.start <= now && x.end > now)
  const { moon, ruler, story, focus } = daily(a, d, rule, b.orb)
  return {
    date: d,
    zone: b.place.zone,
    intention: theme,
    sample: 'local noon',
    moon,
    ruler,
    story,
    focus,
    currentHour: h ? span(h) : null,
    transits: s.hits
      .slice(0, 8)
      .map((x) => ({
        contact: describe(x),
        orb: x.orb.toFixed(2),
        applying: x.closing,
        position: position(s.xs[x.i]),
      })),
    calendar: Array.from({ length: n }, (_, i) => {
      const date = shift(d, i),
        gold = a.gold(date, rule, b.orb)
      return {
        date,
        golden: gold ? describe(gold) : null,
        open: available(a, date, rule, b.entries)
          .filter((x) => x.end > now)
          .slice(0, 3)
          .map(span),
      }
    }),
  }
}
