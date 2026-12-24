import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Almanac,
  contactsOn,
  aspect,
  available,
  defaultPlace,
  delta,
  fresh,
  house,
  hour,
  intentions,
  longitude,
  lunarMonth,
  passes,
  shift,
  validBook,
  validChart,
  validDate,
  wrap,
  type Profile,
} from './observatory.js'

const a = new Almanac(defaultPlace, null)
const date = '2026-12-24'
test('civil days include the previous night even across a clock change', () => {
  for (const [d, n] of [
    ['2026-03-08', 23],
    ['2026-11-01', 25],
    [date, 24],
  ] as const) {
    const start = a.local(d, 0),
      end = a.local(shift(d, 1), 0),
      slots = a.hours(d)
    assert.equal((end - start) / hour, n)
    assert.ok(slots[0].night && slots[0].start <= start)
    assert.ok(slots.at(-1)!.end >= end)
    slots.slice(1).forEach((s, i) => assert.equal(slots[i].end, s.start))
  }
})
test('Thursday begins with Jupiter and has two daytime Venus windows', () => {
  const h = a.cycle(date)
  assert.equal(h.length, 24)
  assert.equal(h[0].i, 5)
  assert.equal(h[12].start, a.solar(date)[1])
  assert.deepEqual(
    h.filter((x) => x.i === 3 && !x.night).map((x) => a.clock(x.start)),
    ['9:24 AM', '3:10 PM'],
  )
  assert.deepEqual(new Almanac({ ...defaultPlace, lat: 89 }, null).hours(date), [])
})
test('conflicts block windows and back-to-back times do not', () => {
  const rule = intentions.Create
  const s = available(a, date, rule, [])[0]
  const entry = { day: date, id: 'test', kind: 'Plan', text: 'test', start: s.end, end: s.end + hour }
  const free = (start: number) =>
    available(a, date, rule, [{ ...entry, start }]).some((x) => x.start === s.start)
  assert.ok(free(s.end))
  assert.ok(!free(s.end - 1))
})
test('cusps, personal rules and angles work across 0 degrees', () => {
  const chart: Profile = {
    version: 1,
    cusps: Array.from({ length: 12 }, (_, i) => wrap(350 + i * 30)),
    points: Array.from({ length: 17 }, () => [0, 1, 0]),
  }
  assert.equal(house(2, chart.cusps), 1)
  assert.deepEqual(aspect(359, 1, 2), { a: 0, orb: 2 })
  chart.points[8] = [wrap(a.sky(date).xs[3] + 60.7), 1, 0]
  assert.ok(validChart(chart))
  const sky = new Almanac(defaultPlace, chart)
  const rule = { ...intentions.Create, targets: [8] }
  assert.equal(sky.gold(date, rule)?.i, 3)
  assert.equal(sky.gold(date, rule, 0.5), undefined)
  assert.equal(validChart({ ...chart, cusps: chart.cusps.slice().reverse() }), false)
})
test('refined lunar crossings fall in the requested local month', () => {
  const moon = lunarMonth(a, date)
  assert.ok(moon.some((m) => m.label === 'Full Moon'))
  assert.ok(moon.every((m) => a.date(m.t).startsWith('2026-12')))
  const target = longitude(1, a.local(date, 4))
  const hit = passes(1, target, 0, a.local(date, 0), a.local(date, 24))
  assert.equal(hit.length, 1)
  assert.ok(Math.abs(delta(longitude(1, hit[0]), target)) < 0.0001)
})
test('reject invalid calendar dates, zones, intentions, ranges and duplicate entries', () => {
  const b = fresh(),
    e = { kind: 'Plan', day: date, text: 'A', id: 'a' }
  assert.ok(validBook(b))
  assert.ok(!validDate('2026-02-29'))
  for (const v of [
    { place: { ...b.place, zone: 'No/Such' } },
    { theme: 'constructor' },
    { entries: [e, e] },
    { entries: [{ ...e, start: 9, end: 8 }] },
    { entries: [{ ...e, day: '2026-02-29' }] },
  ])
    assert.ok(!validBook({ ...b, ...v }))
})
test('a Moon contact well outside the noon orb is still in the day timeline', () => {
  const t = a.local(date, 2)
  const profile: Profile = {
    version: 1,
    cusps: Array.from({ length: 12 }, (_, i) => i * 30),
    points: Array.from({ length: 17 }, (_, i) => [wrap(longitude(1, t) + i * 15), 1, 0]),
  }
  const c = new Almanac(defaultPlace, profile)
  assert.equal(
    c.sky(date).hits.some((h) => h.i === 1 && h.j === 0),
    false,
  )
  const hit = contactsOn(c, date).find((v) => v.h.i === 1 && v.h.j === 0)
  assert.ok(hit && Math.abs(hit.t - t) < 1000)
})
