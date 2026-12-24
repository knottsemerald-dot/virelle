import React, { useState, useMemo } from 'react'
import {
  contactsOn,
  angles,
  aspect,
  aspects,
  astroLines,
  bodies,
  dayMs,
  delta,
  describe,
  eclipses,
  fields,
  house,
  meanings,
  names,
  passes,
  position,
  positions,
  rulers,
  shift,
  sign,
  signs,
  stations,
  transitSpan,
  validChart,
  wrap,
  type Hit,
  type Profile,
} from '@bytelight/shared/observatory'
import { useRoom, glyph, Panel, EntryList, DateBar, Overlay } from './common'
import { History } from './Practices'

const SkyMap = React.lazy(() => import('./SkyMap'))
export function Import({ load }: { load: (v: Profile) => void }) {
  const { tell } = useRoom()
  return (
    <label className="ob-import">
      <span>Choose my chart file</span>
      <input
        type="file"
        accept=".json,application/json"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try {
            if (f.size > 30000) throw Error()
            const c = JSON.parse(await f.text())
            if (!validChart(c)) throw Error()
            load({ version: 1, cusps: c.cusps, points: c.points })
          } catch {
            tell('Choose a valid chart with 17 placements and 12 cusps.')
          }
        }}
      />
    </label>
  )
}
const glyphs = Array.from('♈♉♊♋♌♍♎♏♐♑♒♓')
const styles = [
  'direct',
  'steady',
  'curious',
  'protective',
  'expressive',
  'precise',
  'collaborative',
  'intense',
  'adventurous',
  'ambitious',
  'inventive',
  'intuitive',
]
const elements = ['Fire', 'Earth', 'Air', 'Water'],
  modes = ['Cardinal', 'Fixed', 'Mutable']
function Wheel({ pick }: { pick: (i: number) => void }) {
  const { a } = useRoom(),
    c = a.chart!.cusps,
    xs = a.points.slice(0, 10)
  const xy = (x: number, r: number) => {
    const t = ((x - c[0]) * Math.PI) / 180
    return [200 - r * Math.cos(t), 200 + r * Math.sin(t)]
  }
  const line = (p: number[], q: number[], key: string, color = '#e6bb87') => (
    <line key={key} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={color} />
  )
  const dots = xs.map((x, i) => xy(x, xs.slice(0, i).some((y) => Math.abs(delta(x, y)) < 12) ? 105 : 132))
  return (
    <svg className="ob-wheel" viewBox="0 0 400 400" aria-label="Natal zodiac wheel">
      {[194, 184, 150, 85].map((r) => (
        <circle key={r} cx={200} cy={200} r={r} stroke="#ffd99c" fill="none" />
      ))}
      {signs.map((n, i) => (
        <g key={n}>
          {line(xy(i * 30, 150), xy(i * 30, 184), 's')}
          {line(xy(c[i], 85), xy(c[i], 150), 'h', '#e6d1ff99')}
          <text transform={'translate(' + xy(i * 30 + 15, 167) + ')'}>{glyphs[i]}︎</text>
          <text
            fontSize="11"
            transform={'translate(' + xy(c[i] + wrap(c[(i + 1) % 12] - c[i]) / 2, 75) + ')'}
          >
            {i + 1}
          </text>
        </g>
      ))}
      {xs.map((x, i) =>
        xs.slice(0, i).map((y, j) => {
          const h = aspect(x, y, 5)
          return h
            ? line(xy(x, 85), xy(y, 85), i + '-' + j, [2, 4].includes(h.a) ? '#ff9ab9' : '#91efde')
            : null
        }),
      )}
      {xs.map((x, i) => (
        <g
          key={i}
          role="button"
          tabIndex={0}
          aria-label={names[i]}
          onClick={() => pick(i)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') pick(i)
          }}
          transform={'translate(' + dots[i] + ')'}
        >
          <circle r={13} fill={i === a.ruler ? '#ad5770' : '#413a7a'} stroke="#ffdfa2" />
          <text>{glyph(i)}</text>
        </g>
      ))}
    </svg>
  )
}
function patterns(xs: number[]) {
  const results: string[] = []
  const p = xs.slice(0, 10)
  p.forEach((x, i) =>
    p.slice(0, i).forEach((y, j) =>
      p.slice(0, j).forEach((z, k) => {
        const triplet = [aspect(x, y, 5), aspect(x, z, 5), aspect(y, z, 5)]
          .map((h) => h?.a)
          .sort()
          .join(',')
        const title = (
          { '3,3,3': 'Grand trine', '2,2,4': 'T-square', '0,0,0': 'Conjunction cluster' } as Record<
            string,
            string
          >
        )[triplet]
        if (title) results.push(title + ' · ' + [i, j, k].map((n) => names[n]).join(', '))
      }),
    ),
  )
  return results
}
export function Chart() {
  const { a, b, edit, go } = useRoom(),
    [i, pick] = useState(a.ruler)
  if (!a.chart)
    return (
      <Panel title="birth chart">
        <p>
          Import your saved chart once in Settings to see your wheel, natal houses, transits and personal
          timing.
        </p>
        <button onClick={() => go('Settings')}>Bring my chart</button>
      </Panel>
    )
  const x = a.points[i],
    s = sign(x),
    hs = house(x, a.chart.cusps),
    tags = patterns(a.points)
  const detail = (n: number) =>
    Number.isFinite(a.points[n]) && (
      <button key={n} aria-pressed={i === n} onClick={() => pick(n)} className="ob-row ob-lined ob-place">
        <span>
          {glyph(n)} {names[n]} {a.chart!.points[n]?.[2] ? '℞' : ''}
        </span>
        <span>
          {position(a.points[n])} • H{house(a.points[n], a.chart!.cusps)}
        </span>
      </button>
    )
  return (
    <div className="ob-layout">
      <Panel title="my birth chart" tone="pink">
        <Wheel pick={pick} />
        <p>
          {signs[sign(a.chart.cusps[0])]} rising · {bodies[a.ruler]} rules your chart
        </p>
        <small>
          Green lines show sextiles and trines. Pink marks squares and oppositions. Tap a planet or choose any
          point below.
        </small>
      </Panel>
      <Panel title={names[i]} tone="foil">
        <h3>
          {position(x)} · House {hs}
        </h3>
        <p>
          Explore {meanings[i]} through the {styles[s]} style of {signs[s]}, especially in {fields[hs - 1]}.
        </p>
        <p>
          {elements[s % 4]} · {modes[s % 3]} · Degree {Math.floor(x % 30) + 1} of 30
        </p>
        <details>
          <summary>Degree symbolism</summary>In a three-part reading of a sign, the first ten degrees
          introduce its themes, the middle ten develop them and the last ten refine them. Your placement falls
          in the {['first', 'second', 'third'][Math.floor((x % 30) / 10)]} part.
        </details>
        {a.points.map((y, j) => {
          const h = aspect(x, y, 6)
          return h && i !== j ? (
            <button className="ob-small" key={j} onClick={() => pick(j)}>
              {aspects[h.a]} {names[j]} · {h.orb.toFixed(2)}°
            </button>
          ) : null
        })}
        <EntryList items={b.entries.filter((e) => e.kind === 'Chart note' && e.tag === names[i])} />
        <button onClick={() => edit({ kind: 'Chart note', tag: names[i] })}>+ My observation</button>
      </Panel>
      <Panel title="placements">
        {names.map((_, n) => detail(n))}
        <button onClick={() => go('Settings')}>Edit asteroid positions</button>
      </Panel>
      <Panel title="dominants & houses" tone="lilac">
        {[elements, modes].map((group) => (
          <p key={group[0]}>
            {group
              .map(
                (name, j) =>
                  name + ' ' + a.points.slice(0, 10).filter((y) => sign(y) % group.length === j).length,
              )
              .join(' · ')}
          </p>
        ))}
        <p>Most connected by major aspects (6°)</p>
        {a.points
          .slice(0, 10)
          .map((y, j) => ({
            name: names[j],
            count: a.points.slice(0, 10).filter((v, k) => j !== k && aspect(y, v, 6)).length,
          }))
          .sort((p, q) => q.count - p.count)
          .slice(0, 3)
          .map((v) => (
            <small key={v.name}>
              {v.name} · {v.count}
            </small>
          ))}
        {tags.map((v) => (
          <p key={v}>{v}</p>
        ))}
        {a.chart.cusps.map((v, j) => (
          <div key={j} className="ob-row ob-lined">
            <span>
              {j + 1} · {fields[j]}
            </span>
            {position(v)}
          </div>
        ))}
      </Panel>
    </div>
  )
}
function Contact({ h, t, close }: { h: Hit; t: number; close: () => void }) {
  const { a, edit } = useRoom()
  const dates = useMemo(() => transitSpan(h, a.points[h.j], t), [h, t, a])
  const [past, select] = useState(dates.previous.filter((v) => a.date(v) >= '1900-01-01').at(-1))
  return (
    <Overlay title={describe(h)} close={close}>
      <p>
        {h.orb.toFixed(2)}° from exact · {h.closing ? 'Tightening' : 'Widening'} over the next hour
      </p>
      <p>
        Consider where {meanings[h.i]} and {meanings[h.j]}{' '}
        {
          [
            'meet',
            'could help one another',
            'pull in different directions',
            'flow together',
            'ask for balance',
          ][h.a]
        }
        . Try one small experiment in {fields[house(a.points[h.j], a.chart!.cusps) - 1]}.
      </p>
      <small>Estimated 2° window</small>
      <p>
        {dates.start ? a.stamp(dates.start) : 'Earlier'} → {dates.end ? a.stamp(dates.end) : 'Later'}
      </p>
      {dates.exact.map((v) => (
        <button
          className="ob-text"
          key={v}
          onClick={() =>
            edit({ kind: 'Plan', text: describe(h), day: a.date(v), start: v, end: v + 1800000 })
          }
        >
          Exact · {a.stamp(v)} + Plan
        </button>
      ))}
      {!dates.exact.length && <p>No exact crossing found inside this window.</p>}
      {dates.repeat.map((v) => (
        <small key={v}>Another pass · {a.stamp(v)}</small>
      ))}
      <button onClick={() => edit({ kind: 'Plan', text: 'Explore ' + describe(h) })}>
        + Plan around this
      </button>
      <h3>When did this happen before?</h3>
      {dates.previous
        .filter((v) => a.date(v) >= '1900-01-01')
        .map((v) => (
          <button key={v} aria-pressed={past === v} onClick={() => select(v)}>
            {a.stamp(v)}
          </button>
        ))}
      {past ? (
        <History key={past} date={a.date(past)} />
      ) : (
        <p>No earlier exact pass found within the search range.</p>
      )}
    </Overlay>
  )
}
export function Transits() {
  const { a, d, now, go } = useRoom(),
    [at, set] = useState('Noon'),
    [selected, open] = useState<{ h: Hit; t: number } | null>(null)
  const live = at === 'Now' && d === a.date(now)
  const s = a.sky(live ? Math.floor(now / 60000) * 60000 : d)
  const events = useMemo(() => contactsOn(a, d), [a, d])
  return (
    <>
      <Panel title="transits">
        <DateBar />
        <div className="ob-line">
          {['Now', 'Noon'].map((x) => (
            <button
              key={x}
              onClick={() => {
                set(x)
                if (x === 'Now') go('Transits', a.date(now))
              }}
              aria-pressed={live ? x === 'Now' : x === 'Noon'}
            >
              {x}
            </button>
          ))}
          <small>{a.stamp(s.t)}</small>
        </div>
        {!a.chart ? (
          <button onClick={() => go('Settings')}>Import chart for personal transits</button>
        ) : (
          <>
            <p>Chart ruler first · within 2° · tap a contact for its dates.</p>
            {['Faster influences', 'Long cycles'].map((title, j) => (
              <details key={title} open>
                <summary>{title}</summary>
                {s.hits
                  .filter((h) => +(h.i >= 5) === j)
                  .map((h) => (
                    <button
                      className="ob-row ob-lined"
                      key={h.i + '-' + h.j}
                      onClick={() => open({ h, t: s.t })}
                    >
                      <b>{describe(h)}</b>
                      <span>
                        {h.orb.toFixed(2)}° {h.orb === 0 ? 'exact' : h.closing ? 'applying' : 'separating'}
                      </span>
                    </button>
                  ))}
              </details>
            ))}
          </>
        )}
        {a.chart && (
          <details>
            <summary>
              Exact contacts on {d} · {events.length}
            </summary>
            <small>
              Estimated crossings through the whole local day, including the Moon. Closely spaced turns can be
              missed.
            </small>
            {events.map(({ h, t }) => (
              <button
                className="ob-row ob-lined"
                key={t + '-' + h.i + '-' + h.j}
                onClick={() => open({ h, t })}
              >
                {describe(h)} · {a.clock(t)}
              </button>
            ))}
          </details>
        )}
        {bodies.map((v, i) => (
          <div key={v} className="ob-row ob-lined">
            {v} {s.rx[i] ? '℞' : ''}{' '}
            <span>
              {position(s.xs[i])} {a.chart ? ' · H' + house(s.xs[i], a.chart.cusps) : ''}
            </span>
          </div>
        ))}
        <button onClick={() => go('Cycles')}>Longer timelines ›</button>
      </Panel>
      {selected && <Contact {...selected} close={() => open(null)} />}
    </>
  )
}
export function Cycles() {
  const { a, b, d, go } = useRoom(),
    [planet, setPlanet] = useState(0),
    [other, setOther] = useState<Profile | null>(null)
  const year = +d.slice(0, 4),
    t = a.local(d),
    birth = Date.parse(b.birth)
  const age = (t - birth) / (365.2422 * dayMs),
    progressed = age >= 0 ? positions(birth + age * dayMs) : []
  const years = year - new Date(birth || 0).getUTCFullYear() - (d.slice(5) < b.birth.slice(5, 10) ? 1 : 0)
  const events = useMemo(() => eclipses(year), [year])
  const returns = useMemo(
    () =>
      a.chart
        ? passes(planet, a.points[planet], 0, a.local(year + '-01-01', 0), a.local(year + 1 + '-01-01', 0))
        : [],
    [a, planet, year],
  )
  const turns = useMemo(() => (planet >= 2 ? stations(planet, year) : []), [planet, year])
  const lines = Number.isFinite(birth) ? astroLines(birth, a.place.lat) : []
  return (
    <>
      <DateBar />
      <div className="ob-layout">
        <Panel title="returns & retrogrades">
          <h3>{year}</h3>
          <select aria-label="Planet" value={planet} onChange={(e) => setPlanet(+e.target.value)}>
            {bodies.map((x, i) => (
              <option value={i} key={i}>
                {x}
              </option>
            ))}
          </select>
          {returns.length ? (
            returns.map((v) => (
              <button className="ob-text" key={v} onClick={() => go('Transits', a.date(v))}>
                {bodies[planet]} return · {a.stamp(v)} ›
              </button>
            ))
          ) : (
            <p>{a.chart ? 'No return found this year.' : 'Import a natal chart for returns.'}</p>
          )}
          {turns.map((x) => (
            <p key={x.t}>
              {x.retro ? 'Retrograde' : 'Direct'} · {a.stamp(x.t)}
              {x.shadow && (
                <small>
                  Shadow {x.retro ? 'starts' : 'ends'} · {a.stamp(x.shadow)}
                </small>
              )}
            </p>
          ))}
        </Panel>
        <Panel title="eclipse seasons" tone="pink">
          {events.map((x) => (
            <button className="ob-text" key={x.t} onClick={() => go('Moon Almanac', a.date(x.t))}>
              {x.label} · {a.stamp(x.t)}
            </button>
          ))}
          <small>Global peaks. Visibility varies by place.</small>
        </Panel>
        <Panel title="progressions & profections" tone="lilac">
          {progressed.length && a.chart ? (
            <>
              <h3>Annual house {(years % 12) + 1}</h3>
              <p>
                {bodies[rulers[(sign(a.chart.cusps[0]) + years) % 12]]} is the traditional time lord. Explore{' '}
                {fields[years % 12]}.
              </p>
              <small>
                Whole-sign profections by UTC birthday. Secondary progressions use one day per tropical year.
              </small>
              {progressed.map((v, i) => (
                <p key={i}>
                  {names[i]} · {position(v)}
                </p>
              ))}
            </>
          ) : (
            <button onClick={() => go('Settings')}>Set birth instant and chart</button>
          )}
        </Panel>
        <Panel title="astrocartography">
          {lines.length > 0 && (
            <React.Suspense fallback={<p>Drawing the map…</p>}>
              <SkyMap birth={birth} />
            </React.Suspense>
          )}
          <p>
            Angular longitudes at {a.place.lat}° latitude for your birth sky. East positive. Change latitude
            in Settings to explore another parallel.
          </p>
          {!lines.length ? (
            <button onClick={() => go('Settings')}>Set birth instant</button>
          ) : (
            lines.map((row, i) => (
              <p key={i}>
                {names[i]}
                <small>
                  {row
                    .map(
                      (v, j) =>
                        ['MC', 'IC', 'Asc', 'Dsc'][j] + ' ' + (isFinite(v) ? v.toFixed(1) + '°' : '—'),
                    )
                    .join(' · ')}
                </small>
              </p>
            ))
          )}
        </Panel>
        <Panel title="synastry & composite" tone="foil">
          <p>
            Load a second chart for this visit only. Compare major contacts within 3° and shorter-arc
            composite midpoints.
          </p>
          <Import load={setOther} />
          {other &&
            a.chart &&
            other.points.slice(0, 10).map(([x], i) => (
              <details key={i}>
                <summary>
                  {names[i]} · composite {position(x + delta(a.points[i], x) / 2)}
                </summary>
                {a.points.map((y, j) => {
                  const h = aspect(x, y, 3)
                  return h ? (
                    <p key={j}>
                      Their {names[i]} {aspects[h.a]} your {names[j]} · {h.orb.toFixed(2)}°
                    </p>
                  ) : null
                })}
              </details>
            ))}
        </Panel>
      </div>
    </>
  )
}
