// Tropical, geocentric sky. No global observer or personal data in the bundle.
import {
  Body,
  Ecliptic,
  GeoVector,
  MoonPhase,
  Observer,
  SearchRiseSet,
  SearchMoonPhase,
  SearchLunarEclipse,
  SearchGlobalSolarEclipse,
  SiderealTime,
  Rotation_EQJ_EQD,
  RotateVector,
  EquatorFromVector,
} from 'astronomy-engine'

export const bodies = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
]
export const names = [
  ...bodies,
  'North Node',
  'Lilith',
  'Chiron',
  'Part of Fortune',
  'Vertex',
  'Ascendant',
  'Midheaven',
  'Ceres',
  'Pallas',
  'Juno',
  'Vesta',
  'South Node',
]
export const symbols = [
  '☉',
  '☽',
  '☿',
  '♀',
  '♂',
  '♃',
  '♄',
  '♅',
  '♆',
  '♇',
  '☊',
  '⚸',
  '⚷',
  '⊗',
  'Vx',
  'AC',
  'MC',
  '⚳',
  '⚴',
  '⚵',
  '⚶',
  '☋',
]
export const signs =
  'Aries Taurus Gemini Cancer Leo Virgo Libra Scorpio Sagittarius Capricorn Aquarius Pisces'.split(' ')
export const rulers = [4, 3, 2, 1, 0, 2, 3, 4, 5, 6, 6, 5]
export const fields = [
  'identity',
  'resources',
  'communication',
  'home',
  'creative play',
  'daily rhythms',
  'relationships',
  'intimacy',
  'discovery',
  'public work',
  'community',
  'rest',
]
export const meanings = [
  'self-expression',
  'feelings',
  'language',
  'beauty',
  'initiative',
  'expansion',
  'structure',
  'experimentation',
  'imagination',
  'transformation',
  'growth',
  'independence',
  'tender spots',
  'ease',
  'encounters',
  'first impressions',
  'vocation',
  'nurture',
  'strategy',
  'commitment',
  'devotion',
  'familiar gifts',
]
export const angles = [0, 60, 90, 120, 180]
export const aspects = ['conjunct', 'sextile', 'square', 'trine', 'opposite']
export const phases = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent',
]
export const dayLords = [0, 1, 4, 2, 5, 3, 6]
const order = [6, 5, 4, 0, 3, 2, 1]
export const hour = 3600000,
  dayMs = hour * 24
export const wrap = (x: number) => ((x % 360) + 360) % 360
export const delta = (x: number, y: number) => wrap(x - y + 180) - 180
export const sign = (x: number) => Math.floor(wrap(x) / 30)
export const pad = (n: number) => String(n).padStart(2, '0')
export function position(x: number) {
  const m = Math.round(wrap(x) * 60) % 21600
  return signs[Math.floor(m / 1800)] + ' ' + Math.floor((m % 1800) / 60) + '°' + pad(m % 60) + '′'
}
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d + 'T12:00Z') + n * dayMs).toISOString().slice(0, 10)
export const dow = (d: string) => new Date(d + 'T12:00Z').getUTCDay()
export function validDate(d: unknown): d is string {
  return (
    typeof d === 'string' &&
    /^(19|20)\d\d-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    shift(d, 0) === d
  )
}
export interface Place {
  city: string
  lat: number
  lon: number
  zone: string
}
export const defaultPlace: Place = {
  city: 'Los Angeles',
  lat: 34.0522,
  lon: -118.2437,
  zone: 'America/Los_Angeles',
}
export type Profile = { version: 1; cusps: number[]; points: number[][] }
export function validChart(c: any): c is Profile {
  const degree = (v: number) => Number.isFinite(v) && v >= 0 && v < 360
  return (
    !!c &&
    c.version === 1 &&
    Array.isArray(c.cusps) &&
    c.cusps.length === 12 &&
    c.cusps.every(degree) &&
    c.cusps.every((x: number, i: number) => wrap(c.cusps[(i + 1) % 12] - x) > 0) &&
    Math.abs(
      c.cusps.reduce((sum: number, x: number, i: number) => sum + wrap(c.cusps[(i + 1) % 12] - x), 0) - 360,
    ) < 0.001 &&
    Array.isArray(c.points) &&
    c.points.length === 17 &&
    c.points.every(
      (p: any) =>
        Array.isArray(p) &&
        p.length === 3 &&
        degree(p[0]) &&
        Number.isInteger(p[1]) &&
        p[1] >= 1 &&
        p[1] <= 12 &&
        (p[2] === 0 || p[2] === 1),
    )
  )
}
export function validPlace(p: any): p is Place {
  if (
    !p ||
    typeof p.city !== 'string' ||
    !p.city.trim() ||
    p.city.length > 90 ||
    typeof p.zone !== 'string' ||
    p.zone.length > 80 ||
    !Number.isFinite(p.lat) ||
    Math.abs(p.lat) > 90 ||
    !Number.isFinite(p.lon) ||
    Math.abs(p.lon) > 180
  )
    return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: p.zone })
    return true
  } catch {
    return false
  }
}
export function house(x: number, c: number[]) {
  return c.findIndex((a, i) => wrap(x - a) < wrap(c[(i + 1) % 12] - a)) + 1
}
export type Hit = { i: number; j: number; a: number; orb: number; closing: boolean }
export function aspect(x: number, y: number, limit: number) {
  const dist = Math.abs(delta(x, y)),
    a = angles.findIndex((v) => Math.abs(v - dist) <= limit)
  return a < 0 ? null : { a, orb: Math.abs(dist - angles[a]) }
}
export const describe = (h: Hit) => bodies[h.i] + ' ' + aspects[h.a] + ' natal ' + names[h.j]
export const longitude = (i: number, t: number) =>
  Ecliptic(GeoVector(bodies[i] as Body, new Date(t), true)).elon
export function positions(t: number) {
  return bodies.map((_, i) => longitude(i, t))
}
export type Rule = { lords: number[]; targets: number[]; hint: string }
export const intentions: Record<string, Rule> = {
  Create: {
    lords: [3, 1],
    targets: [3, 8, 1, 4],
    hint: 'Try one drawing in three impossible colors. Keep the strangest.',
  },
  Abundance: {
    lords: [5, 3],
    targets: [5, 3, 0, 13],
    hint: 'Give one beautiful thing you already made a wider audience.',
  },
  Launch: {
    lords: [2, 5],
    targets: [0, 16, 5, 4],
    hint: 'Choose the image that shows why you love it. Lead with that.',
  },
  Connect: {
    lords: [3, 2],
    targets: [1, 3, 2, 15],
    hint: 'Send someone the oddly specific thing that made you think of them.',
  },
  Move: { lords: [4, 0], targets: [4, 0, 15], hint: 'Choose a physical first step that takes five minutes.' },
  Learn: {
    lords: [2, 5],
    targets: [2, 5, 7],
    hint: 'Make a tiny working example of something you want to learn.',
  },
  Spellwork: {
    lords: [1, 5],
    targets: [1, 8, 10],
    hint: 'Pick one intention you can revisit at the next lunar phase.',
  },
  Begin: { lords: [0, 4], targets: [0, 4, 15], hint: 'Leave a first mark on the blank page.' },
  Cleanse: {
    lords: [6, 1],
    targets: [1, 6, 9],
    hint: 'Clear one surface and choose what earns a place there.',
  },
  Rest: {
    lords: [1, 3],
    targets: [1, 8, 6],
    hint: 'Save a pocket of time for a bath, a book or nothing at all.',
  },
  Home: {
    lords: [1, 3],
    targets: [1, 3, 4],
    hint: 'Make a small corner of your home lovelier to wake up to.',
  },
  Intuition: {
    lords: [1, 5],
    targets: [1, 8, 14],
    hint: 'Write down your first impression before looking up a symbol.',
  },
  Focus: {
    lords: [2, 6],
    targets: [2, 6, 4, 16],
    hint: 'Choose one thing you could finish in a single sitting.',
  },
}
export type Slot = { start: number; end: number; i: number; night: boolean }
export type Forecast = { t: number; xs: number[]; rx: boolean[]; phase: number; hits: Hit[] }
export class Almanac {
  private formats = new Map<string, Intl.DateTimeFormat>()
  private cache = new Map<number, Forecast>()
  private rises = new Map<string, number[]>()
  readonly ruler: number
  readonly points: number[]
  constructor(
    readonly place: Place,
    readonly chart: Profile | null,
    extra: (number | null)[] = [],
  ) {
    this.ruler = chart ? rulers[sign(chart.cusps[0])] : 4
    this.points = chart
      ? [
          ...chart.points.map((p) => p[0]),
          ...Array.from({ length: 4 }, (_, i) => extra[i] ?? NaN),
          wrap(chart.points[10][0] + 180),
        ]
      : []
  }
  format(t: number, o: Intl.DateTimeFormatOptions) {
    const k = JSON.stringify(o)
    if (!this.formats.has(k))
      this.formats.set(k, new Intl.DateTimeFormat('en-US', { ...o, timeZone: this.place.zone }))
    return this.formats.get(k)!.format(t)
  }
  date(t = Date.now()) {
    const [m, d, y] = this.format(t, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/')
    return [y, m, d].join('-')
  }
  stamp(t: number) {
    return this.format(t, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    })
  }
  clock(t: number) {
    return this.format(Math.round(t / 60000) * 60000, { hour: 'numeric', minute: '2-digit' })
  }
  local(d: string, h = 12) {
    const target = Date.parse(d + 'T00:00Z') + Math.round(h * 60) * 60000
    let t = target
    for (let i = 0; i < 5; i++) {
      const wall = Date.parse(
        this.date(t) + 'T' + this.format(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + 'Z',
      )
      if (wall === target) break
      t += target - wall
    }
    return t
  }
  solar(d: string) {
    if (!this.rises.has(d)) {
      const obs = new Observer(this.place.lat, this.place.lon, 0)
      const times = [1, -1].map(
        (dir) => SearchRiseSet(Body.Sun, obs, dir, new Date(this.local(d, 0)), 1.1)?.date.getTime() ?? NaN,
      )
      this.rises.set(
        d,
        times.every((t) => isFinite(t) && this.date(t) === d) && times[0] < times[1] ? times : [],
      )
    }
    return this.rises.get(d)!
  }
  cycle(d: string): Slot[] {
    const [rise, set] = this.solar(d),
      next = this.solar(shift(d, 1))[0]
    if (!rise || !set || !next || next <= set) return []
    const first = order.indexOf(dayLords[dow(d)])
    return Array.from({ length: 24 }, (_, j) => {
      const a = j < 12 ? rise : set,
        b = j < 12 ? set : next,
        k = j % 12
      return {
        i: order[(first + j) % 7],
        start: Math.round(a + ((b - a) * k) / 12),
        end: Math.round(a + ((b - a) * (k + 1)) / 12),
        night: j >= 12,
      }
    })
  }
  hours(d: string) {
    const a = this.local(d, 0),
      b = this.local(shift(d, 1), 0)
    return [...this.cycle(shift(d, -1)), ...this.cycle(d)].filter((h) => h.end > a && h.start < b)
  }
  sky(d: string | number): Forecast {
    const t = typeof d === 'string' ? this.local(d) : d
    const cached = this.cache.get(t)
    if (cached) return cached
    const xs = positions(t),
      next = positions(t + hour),
      hits: Hit[] = []
    xs.forEach((x, i) =>
      this.points.forEach((y, j) => {
        const m = aspect(x, y, 2)
        if (m) hits.push({ ...m, i, j, closing: Math.abs(Math.abs(delta(next[i], y)) - angles[m.a]) < m.orb })
      }),
    )
    const priority = (h: Hit) => (h.i === this.ruler || h.j === this.ruler ? 3 : 0) - h.orb
    hits.sort((a, b) => priority(b) - priority(a))
    const s = { t, xs, hits, rx: xs.map((x, i) => delta(next[i], x) < 0), phase: MoonPhase(new Date(t)) }
    if (this.cache.size > 1200) this.cache.clear()
    this.cache.set(t, s)
    return s
  }
  gold(d: string, rule: Rule, orb = 1) {
    return this.sky(d)
      .hits.filter(
        (h) =>
          [1, 3].includes(h.a) &&
          h.orb <= orb &&
          rule.targets.includes(h.j) &&
          [...rule.lords, 3, 5].includes(h.i),
      )
      .sort((a, b) => a.orb - b.orb)[0]
  }
}
export const phaseName = (x: number) => phases[Math.floor((x + 22.5) / 45) % 8]
export const light = (x: number) => Math.round((1 - Math.cos((x * Math.PI) / 180)) * 50)
export function daily(a: Almanac, d: string, rule: Rule, orb = 1) {
  const s = a.sky(d),
    r = a.ruler,
    h = s.hits[0],
    g = a.gold(d, rule, orb)
  const area = a.chart ? fields[house(s.xs[r], a.chart.cusps) - 1] : 'your day'
  const story = h
    ? describe(h) +
      '. ' +
      (h.a === 2 || h.a === 4 ? 'Balance ' : 'Explore ') +
      meanings[h.i] +
      ' and ' +
      meanings[h.j] +
      ' in ' +
      fields[house(a.points[h.j], a.chart!.cusps) - 1] +
      '.'
    : 'The Moon in ' + signs[sign(s.xs[1])] + ' sets the mood.'
  return {
    moon: phaseName(s.phase) + ' in ' + signs[sign(s.xs[1])],
    ruler: a.chart ? bodies[r] + ' in ' + position(s.xs[r]) : '',
    story,
    focus: area,
    opportunity: g ? describe(g) : rule.hint,
    friction: s.hits.find((x) => [2, 4].includes(x.a)),
    hint: rule.hint,
  }
}

// Only refine sign changes that do not cross the discontinuity at ±180°.
function crossings(fn: (t: number) => number, from: number, to: number, step: number) {
  const times: number[] = []
  let x = fn(from)
  for (let t = from; t < to; t += step) {
    const end = Math.min(t + step, to),
      y = fn(end)
    if ((x === 0 || x * y < 0) && Math.abs(x - y) < 180) {
      let l = t,
        r = end
      if (x === 0) r = l
      while (r - l > 500) {
        const mid = (l + r) / 2
        if (fn(mid) * x > 0) l = mid
        else r = mid
      }
      times.push(Math.round((l + r) / 2))
    }
    x = y
  }
  return times
}
export function passes(i: number, target: number, angle: number, from: number, to: number) {
  const step = [2, 0.25, 0.5, 1, 2, 5, 8, 10, 10, 10][i] * dayMs
  const sides = angle === 0 || angle === 180 ? [angle] : [angle, -angle]
  return sides
    .flatMap((v) => crossings((t) => delta(longitude(i, t), target + v), from, to, step))
    .sort((x, y) => x - y)
}
export function transitSpan(h: Hit, target: number, t: number) {
  const offset = (u: number) => Math.abs(Math.abs(delta(longitude(h.i, u), target)) - angles[h.a]) - 2
  const jump = [6, 1, 3, 4, 8, 24, 48, 72, 72, 72][h.i] * hour
  function boundary(dir: number) {
    let inside = t
    for (let k = 0; k < 780; k++) {
      let outside = inside + dir * jump
      if (offset(outside) > 0) {
        while (Math.abs(inside - outside) > 1000) {
          const m = (outside + inside) / 2
          if (offset(m) > 0) outside = m
          else inside = m
        }
        return Math.round(inside)
      }
      inside = outside
    }
    return null
  }
  const start = boundary(-1),
    end = boundary(1)
  const range = [400, 45, 450, 650, 900, 4600, 11200, 31500, 64000, 95000][h.i] * dayMs
  const all = passes(
    h.i,
    target,
    angles[h.a],
    t - range,
    Math.max(end ?? t, t + Math.min(range, 800 * dayMs)),
  )
  return {
    start,
    end,
    exact: all.filter((v) => v >= (start ?? t) && v <= (end ?? t)),
    previous: all.filter((v) => v < (start ?? t)).slice(-4),
    repeat: all.filter((v) => v > (end ?? t)).slice(0, 3),
  }
}
export function lunarMonth(a: Almanac, d: string) {
  const first = d.slice(0, 8) + '01',
    end = a.local(shift(shift(first, 32).slice(0, 8) + '01', 0), 0)
  const out: { t: number; label: string; lon: number }[] = []
  let t = a.local(first, 0)
  for (const angle of [0, 90, 180, 270]) {
    let n = SearchMoonPhase(angle, new Date(t), 33)
    while (n && n.date.getTime() < end) {
      out.push({ t: +n.date, label: phaseName(angle), lon: longitude(1, +n.date) })
      n = SearchMoonPhase(angle, new Date(+n.date + dayMs), 33)
    }
  }
  for (let u = t; u < end; u += dayMs) {
    const x = longitude(1, u),
      y = longitude(1, u + dayMs)
    if (sign(x) !== sign(y)) {
      const next = sign(y) * 30,
        at = crossings((v) => delta(longitude(1, v), next), u, u + dayMs, dayMs)[0]
      if (at && at < end) out.push({ t: at, label: 'Moon enters ' + signs[sign(y)], lon: next })
    }
  }
  return out.sort((x, y) => x.t - y.t)
}
export function voidMoon(t: number) {
  const x = longitude(1, t),
    base = sign(x) * 30
  const ingress = (target: number) =>
    crossings((u) => delta(longitude(1, u), target), t - 3 * dayMs, t + 3 * dayMs, dayMs)[0]
  const from = ingress(base),
    to = ingress(base + 30)
  if (!from || !to) return null
  let last = from
  for (const i of [0, 2, 3, 4, 5, 6]) {
    const rel = (u: number) => delta(longitude(1, u), longitude(i, u))
    const x = rel(from),
      y = x + wrap(rel(to) - x)
    for (const target of [0, 60, 90, 120, 180, 240, 270, 300]) {
      const v = x + wrap(target - x)
      if (v <= y)
        last = Math.max(last, crossings((u) => delta(rel(u), target), from, to, to - from)[0] ?? from)
    }
  }
  return { start: last, end: to }
}
export function eclipses(year: number) {
  const out: { t: number; label: string }[] = []
  for (const lunar of [true, false]) {
    let t = Date.UTC(year, 0, 1)
    for (let i = 0; i < 6; i++) {
      const ev = lunar ? SearchLunarEclipse(new Date(t)) : SearchGlobalSolarEclipse(new Date(t))
      if (+ev.peak.date >= Date.UTC(year + 1, 0, 1)) break
      out.push({ t: +ev.peak.date, label: ev.kind + (lunar ? ' lunar' : ' solar') + ' eclipse' })
      t = +ev.peak.date + dayMs * 10
    }
  }
  return out.sort((a, b) => a.t - b.t)
}
export function stations(i: number, year: number) {
  const speed = (t: number) => delta(longitude(i, t + hour / 2), longitude(i, t - hour / 2))
  return crossings(speed, Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1), dayMs * 3).map((t) => {
    const retro = speed(t + dayMs) < 0
    const side = retro ? 1 : -1
    const next = crossings(
      speed,
      t + side * dayMs + (retro ? 0 : -220 * dayMs),
      t + side * dayMs + (retro ? 220 * dayMs : 0),
      3 * dayMs,
    )
    const pair = retro ? next[0] : next.at(-1)
    const shadow = pair
      ? passes(i, longitude(i, pair), 0, t - (retro ? 220 : 0) * dayMs, t + (retro ? 0 : 220) * dayMs)
      : []
    return { t, retro, shadow: retro ? shadow.at(-1) : shadow[0] }
  })
}
export function astroLines(t: number, lat: number) {
  const time = new Date(t),
    theta = SiderealTime(time) * 15
  return bodies.map((_, i) => {
    const eq = EquatorFromVector(
      RotateVector(Rotation_EQJ_EQD(time), GeoVector(bodies[i] as Body, time, true)),
    )
    const mc = delta(eq.ra * 15, theta),
      x = -Math.tan((lat * Math.PI) / 180) * Math.tan((eq.dec * Math.PI) / 180)
    const arc = (Math.acos(x) * 180) / Math.PI
    return [mc, delta(mc + 180, 0), delta(mc - arc, 0), delta(mc + arc, 0)]
  })
}

export const kinds = [
  'Check-in',
  'Plan',
  'Goal',
  'Dream',
  'Synchronicity',
  'Oracle',
  'Journal',
  'Theory',
  'Intention',
  'Spell',
  'Follow-up',
  'Book',
  'Chart note',
  'Observation',
  'Milestone',
  'Project',
  'Conversation',
  'Supplies',
]
export interface Entry {
  id: string
  day: string
  kind: string
  text: string
  done?: boolean
  parent?: string
  start?: number
  end?: number
  tag?: string
}
export interface Book {
  place: Place
  chart: Profile | null
  extra: (number | null)[]
  birth: string
  share: boolean
  entries: Entry[]
  theme: string
  orb: number
  rules: Record<string, Rule>
}
export const fresh = (): Book => ({
  place: { ...defaultPlace },
  chart: null,
  extra: [null, null, null, null],
  birth: '',
  share: false,
  entries: [],
  theme: 'Create',
  orb: 1,
  rules: {},
})
export function validBook(b: any): b is Book {
  const str = (v: unknown, n: number) => typeof v === 'string' && v.length <= n
  const indices = (v: any, n: number) =>
    Array.isArray(v) &&
    v.length > 0 &&
    v.length <= n &&
    v.every((i) => Number.isInteger(i) && i >= 0 && i < n)
  const instant = (v: any) => Number.isSafeInteger(v) && Math.abs(v) < 4200000000000
  return (
    !!b &&
    validPlace(b.place) &&
    (b.chart === null || validChart(b.chart)) &&
    Array.isArray(b.extra) &&
    b.extra.length === 4 &&
    b.extra.every((v: any) => v === null || (Number.isFinite(v) && v >= 0 && v < 360)) &&
    str(b.birth, 30) &&
    (!b.birth ||
      (/^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/.test(b.birth) &&
        validDate(b.birth.slice(0, 10)) &&
        Number.isFinite(Date.parse(b.birth)))) &&
    typeof b.share === 'boolean' &&
    str(b.theme, 30) &&
    Object.hasOwn(intentions, b.theme) &&
    [0.5, 1, 1.5, 2].includes(b.orb) &&
    !!b.rules &&
    typeof b.rules === 'object' &&
    !Array.isArray(b.rules) &&
    Object.entries(b.rules).every(
      ([k, r]: [string, any]) =>
        Object.hasOwn(intentions, k) &&
        r &&
        indices(r.lords, 7) &&
        indices(r.targets, names.length) &&
        str(r.hint, 300),
    ) &&
    Array.isArray(b.entries) &&
    b.entries.length < 15000 &&
    b.entries.every(
      (e: any) =>
        e &&
        str(e.id, 80) &&
        !!e.id &&
        validDate(e.day) &&
        kinds.includes(e.kind) &&
        str(e.text, 8000) &&
        (e.tag === undefined || str(e.tag, 160)) &&
        (e.parent === undefined || str(e.parent, 80)) &&
        (e.done === undefined || typeof e.done === 'boolean') &&
        ((e.start === undefined && e.end === undefined) ||
          (instant(e.start) && instant(e.end) && e.start < e.end)),
    ) &&
    new Set(b.entries.map((e: Entry) => e.id)).size === b.entries.length
  )
}
export function available(a: Almanac, d: string, rule: Rule, entries: Entry[], after = 8, before = 22) {
  return a
    .hours(d)
    .filter(
      (h) =>
        rule.lords.includes(h.i) &&
        h.start >= a.local(d, after) &&
        h.end <= a.local(d, before) &&
        !entries.some(
          (e) =>
            e.kind === 'Plan' &&
            e.start !== undefined &&
            e.end !== undefined &&
            e.start < h.end &&
            e.end > h.start,
        ),
    )
}

// Walk short arcs once per planet so a contact between noon samples is still discoverable.
// A near-station double crossing within one subdivision can be missed.
export function contactsOn(a: Almanac, d: string) {
  const from = a.local(d, 0),
    to = a.local(shift(d, 1), 0)
  const out: { h: Hit; t: number }[] = []
  if (!a.chart) return out
  for (let t = from; t < to; t += 3 * hour) {
    const end = Math.min(to, t + 3 * hour),
      startXs = positions(t),
      endXs = positions(end)
    startXs.forEach((x, i) =>
      a.points.forEach((y, j) => {
        if (!Number.isFinite(y)) return
        const limit = Math.abs(delta(endXs[i], x))
        const match = aspect(x, y, limit + 1e-7)
        if (!match) return
        for (const at of passes(i, y, angles[match.a], t, end)) {
          out.push({ t: at, h: { i, j, a: match.a, closing: false, orb: 0 } })
        }
      }),
    )
  }
  return out.sort((u, v) => u.t - v.t)
}
