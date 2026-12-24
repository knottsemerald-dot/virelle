import React, { useState, useEffect } from 'react'
import {
  available,
  bodies,
  daily,
  describe,
  dow,
  fields,
  house,
  intentions,
  light,
  phaseName,
  shift,
  sign,
  signs,
  type Rule,
  type Slot,
} from '@bytelight/shared/observatory'
import { tarotName } from '../lib/tarot'
import { useRoom, glyph, Panel, lord, colors, SlotRow, EntryList, DateBar } from './common'

function gem(i: number) {
  return i === 3 ? <i className="ob-venus" /> : <i className="ob-gem">{glyph(i)}</i>
}
export function Hours() {
  const { d, a } = useRoom(),
    sun = a.solar(d)
  return (
    <Panel title="planetary hours" tone="foil">
      <DateBar />
      <h3>
        {bodies[lord(d)]} day · {a.place.city}
      </h3>
      {sun.length ? (
        <p>
          Sunrise {a.clock(sun[0])} · Sunset {a.clock(sun[1])}
        </p>
      ) : (
        <p>No sunrise and sunset pair available here.</p>
      )}
      <details>
        <summary>Why are the hours unequal?</summary>Sunrise to sunset and sunset to next sunrise each have
        twelve divisions. The previous night continues until dawn. A missing rise or set can leave gaps.
      </details>
      {a.hours(d).map((h) => (
        <SlotRow key={h.start} slot={h} />
      ))}
    </Panel>
  )
}
function Plans() {
  const { b, d, edit, go, tell } = useRoom()
  const plans = b.entries
    .filter((e) => e.day === d && e.kind === 'Plan')
    .sort((x, y) => (x.start ?? Infinity) - (y.start ?? Infinity))
  return (
    <Panel title="my day" tone="pink" styleName="ob-plans">
      <div className="ob-priorities">
        {plans.slice(0, 3).map((e) => (
          <label key={e.id} className="ob-line">
            <Check id={e.id} />
            <button type="button" className={'ob-text ' + (e.done ? 'ob-done' : '')} onClick={() => edit(e)}>
              {e.text}
              {e.start && (
                <small>
                  {new Intl.DateTimeFormat('en-US', {
                    timeZone: b.place.zone,
                    hour: 'numeric',
                    minute: '2-digit',
                  }).format(e.start)}
                </small>
              )}
            </button>
          </label>
        ))}
        {Array.from({ length: Math.max(0, 3 - plans.length) }, (_, i) => (
          <button className="ob-line ob-text" key={i} onClick={() => edit({ kind: 'Plan' })}>
            + add priority {plans.length + i + 1}
          </button>
        ))}
      </div>
      <div className="ob-line">
        <button className="ob-small" onClick={() => go('Goals')}>
          All plans · {plans.length}
        </button>
        <button className="ob-small" onClick={() => edit({ kind: 'Plan' })}>
          + Add
        </button>
      </div>
    </Panel>
  )
}
function Check({ id }: { id: string }) {
  const { b, save } = useRoom(),
    e = b.entries.find((x) => x.id === id)!
  return (
    <input
      aria-label={'Complete ' + e.text}
      type="checkbox"
      checked={!!e.done}
      onChange={() => save({ entries: b.entries.map((x) => (x === e ? { ...x, done: !x.done } : x)) })}
    />
  )
}
export function Goals() {
  const { b, d, edit } = useRoom(),
    goals = b.entries.filter((e) => e.kind === 'Goal')
  return (
    <>
      <Panel title="plans & priorities">
        <DateBar />
        <button onClick={() => edit({ kind: 'Plan' })}>+ Plan</button>
        <EntryList items={b.entries.filter((e) => e.day === d && e.kind === 'Plan')} />
      </Panel>
      <Panel title="goals" tone="pink">
        <button onClick={() => edit({ kind: 'Goal' })}>+ New goal</button>
        {goals.map((g) => {
          const steps = b.entries.filter((e) => e.parent === g.id)
          return (
            <div key={g.id}>
              <EntryList items={[g]} />
              <details>
                <summary>
                  {steps.filter((e) => e.done).length} of {steps.length} steps done
                </summary>
                <EntryList items={steps} />
              </details>
            </div>
          )
        })}
      </Panel>
      <Panel title="coming up">
        <EntryList
          items={b.entries
            .filter((e) => e.kind === 'Plan' && e.day > d && !e.done)
            .sort((x, y) => x.day.localeCompare(y.day))}
        />
      </Panel>
    </>
  )
}
export function Today() {
  const { a, d, b, now, edit, go, pulls, tarot, ask } = useRoom()
  const live = d === a.date(now),
    t = live ? Math.floor(now / 60000) * 60000 : a.local(d)
  const s = a.sky(t),
    r = a.ruler,
    rule = b.rules[b.theme] ?? intentions[b.theme]
  const report = daily(a, d, rule, b.orb)
  const instant = live ? now : t
  const h = a.hours(d).find((x) => x.start <= instant && x.end > instant)
  const cards = pulls
    .filter((x) => a.date(Date.parse(x.at)) === d)
    .flatMap((x) => x.cards.map((c) => tarotName(c.card) + (c.reversed ? ' reversed' : '')))
  const [color, herb, stone] = colors[lord(d)]
  const moon = phaseName(s.phase)
  const prompt =
    'Plan my morning with me for ' +
    d +
    '. At local noon: ' +
    report.moon +
    '. ' +
    report.ruler +
    '. ' +
    report.story +
    ' My intention is ' +
    b.theme +
    '. Suggest one grounded idea and explain the astrology in plain language.'
  return (
    <div className="ob-layout">
      <Panel title="today.exe" styleName="ob-hero">
        <div className={'ob-arch ' + (live && h?.night ? 'night' : '')}>
          <div className="ob-stars" />
          <svg
            className="ob-phase"
            aria-hidden="true"
            viewBox="-50 -50 100 100"
            style={{ transform: s.phase < 180 ? 'none' : 'scaleX(-1)' }}
          >
            <path
              fill="#191144eb"
              d={
                'M0 -50 A50 50 0 0 0 0 50 A' +
                Math.abs(50 * Math.cos((s.phase * Math.PI) / 180)) +
                ' 50 0 0 ' +
                (light(s.phase) < 50 ? 0 : 1) +
                ' 0 -50Z'
              }
            />
          </svg>
        </div>
        <div>
          <button className="ob-text" onClick={() => go('Calendar')}>
            {a.format(t, { weekday: 'short', month: 'short', day: 'numeric' })} ▾
          </button>
          <h3>
            {moon}
            <br />
            in {signs[sign(s.xs[1])]}
          </h3>
          <small>
            ✦ {light(s.phase)}% lit {live ? '· Now' : '· Noon'}
          </small>
          {b.chart ? (
            <>
              <small className="ob-caps">Chart ruler</small>
              <b>
                {glyph(r)} {bodies[r]} in {signs[sign(s.xs[r])]}
              </b>
              <small>
                House {house(s.xs[r], b.chart.cusps)} · {fields[house(s.xs[r], b.chart.cusps) - 1]}
              </small>
              <button onClick={() => go('Transits')}>My transits ›</button>
            </>
          ) : (
            <button onClick={() => go('Settings')}>Import my chart ›</button>
          )}
        </div>
      </Panel>
      <Panel title="planetary hours" tone="foil" styleName="ob-hour">
        {h ? (
          <div className="ob-row">
            {gem(h.i)}
            <div>
              <h3>{bodies[h.i]} hour</h3>
              {a.clock(h.start)} – {a.clock(h.end)}
              <small>
                {live ? Math.ceil((h.end - now) / 60000) + ' min left' : 'At noon'} · {a.place.city}
              </small>
            </div>
            <button
              className="ob-mint"
              onClick={() =>
                edit({ kind: 'Plan', day: a.date(h.start), start: h.start, end: h.end, tag: bodies[h.i] })
              }
            >
              + Plan
            </button>
          </div>
        ) : (
          <p>No local solar interval found.</p>
        )}
      </Panel>
      <Plans />
      <Panel title="morning ritual" tone="lilac">
        <h3>{report.focus} ✦</h3>
        <p>{report.story}</p>
        <small>Local noon · {b.theme}</small>
        <p>{rule.hint}</p>
        {report.friction && <p>Give yourself room around {describe(report.friction)}.</p>}
        <details>
          <summary>Explain it like I’m learning</summary>The moving planet describes the theme. Your natal
          point gives it a personal connection. The angle between them is the aspect. Read a square as a
          question about competing needs, a trine as an invitation to use an existing strength.
        </details>
        <div className="ob-line">
          <button onClick={() => ask(prompt)}>Ask in chat ›</button>
          <button onClick={() => go('Dream Journal')}>My dreams</button>
        </div>
      </Panel>
      <Panel title="tarot & oracle" tone="pink">
        <p>{cards.join(' • ') || 'What came up at the table?'}</p>
        <EntryList items={b.entries.filter((x) => x.day === d && x.kind === 'Oracle')} />
        <div className="ob-line">
          <button onClick={tarot}>Open Tarot</button>
          <button onClick={() => edit({ kind: 'Oracle' })}>+ Oracle</button>
        </div>
      </Panel>
      <Panel title="correspondences">
        <h3>{bodies[lord(d)]} day</h3>
        <p>
          {color} · {herb} · {stone}
        </p>
        <div className="ob-line">
          <button onClick={() => go('Spellwork')}>Spellwork</button>
          <button onClick={() => edit({ kind: 'Journal' })}>Dock the day</button>
          <button
            onClick={() =>
              edit(b.entries.find((e) => e.day === d && e.kind === 'Check-in') ?? { kind: 'Check-in' })
            }
          >
            Daily check-in
          </button>
        </div>
        {!live && <button onClick={() => go('Today', a.date(now))}>Back to today</button>}
      </Panel>
    </div>
  )
}
const month = (d: string, n: number) =>
  new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10)
const list = (d: string, n: number) => Array.from({ length: n }, (_, i) => shift(d, i))
function monthDays(d: string) {
  return list(month(d, 0), Math.round((+new Date(month(d, 1)) - +new Date(month(d, 0))) / 86400000))
}
function Outlook({ dates, rule }: { dates: string[]; rule: Rule }) {
  const { a, b, go } = useRoom()
  const entries = b.entries.filter((e) => dates.includes(e.day) && e.kind === 'Plan')
  const sky = dates.map((d) => ({ d, g: a.gold(d, rule, b.orb), hit: a.sky(d).hits[0] }))
  const peak = sky.filter((x) => x.g).sort((x, y) => x.g!.orb - y.g!.orb)[0]
  const recurring = new Map<string, number>()
  for (const { d } of sky)
    for (const h of a.sky(d).hits.filter((x) => x.i >= 5)) {
      const key = describe(h)
      recurring.set(key, (recurring.get(key) || 0) + 1)
    }
  const theme = Array.from(recurring).sort((x, y) => y[1] - x[1])[0]
  return (
    <Panel styleName="ob-wide" title={dates.length === 7 ? 'your week' : 'your month'}>
      <p>
        {entries.filter((e) => e.done).length} of {entries.length} plans complete ·{' '}
        {sky.filter((x) => x.g).length} golden days for {b.theme.toLowerCase()}
      </p>
      {theme && (
        <p>
          {theme[0]} appears at {theme[1]} of {dates.length} local noons.
        </p>
      )}
      {peak && (
        <button onClick={() => go('Calendar', peak.d)}>
          Closest match · {peak.d} · {describe(peak.g!)}
        </button>
      )}
      <details>
        <summary>Day by day</summary>
        {sky.map(({ d, g, hit }) => (
          <button className="ob-row ob-lined" key={d} onClick={() => go('Today', d)}>
            {d} · {g ? '✦ ' + describe(g) : hit ? describe(hit) : phaseName(a.sky(d).phase)}
          </button>
        ))}
      </details>
    </Panel>
  )
}
function Year({ rule }: { rule: Rule }) {
  const { d, b, a, go } = useRoom(),
    [counts, setCounts] = useState<number[]>([])
  const year = d.slice(0, 4)
  useEffect(() => {
    let i = 0,
      id = 0
    setCounts([])
    const next = () => {
      const n = monthDays(year + '-' + String(++i).padStart(2, '0') + '-01').filter((x) =>
        a.gold(x, rule, b.orb),
      ).length
      setCounts((old) => [...old, n])
      if (i < 12) id = window.setTimeout(next, 12)
    }
    id = window.setTimeout(next, 12)
    return () => clearTimeout(id)
  }, [a, year, rule, b.orb])
  return (
    <div className="ob-year">
      {Array.from({ length: 12 }, (_, i) => {
        const x = month(year + '-01-01', i)
        return (
          <button key={i} onClick={() => go('Calendar', x)}>
            {a.format(a.local(x), { month: 'short' })} ✦ {counts[i] ?? '…'}
          </button>
        )
      })}
    </div>
  )
}
export function Calendar() {
  const { a, b, d, go, save, edit, now } = useRoom(),
    [view, set] = useState('Week')
  const [after, start] = useState(8),
    [before, stop] = useState(22),
    [skip, exclude] = useState<number[]>([])
  const rule = b.rules[b.theme] ?? intentions[b.theme],
    gold = (date: string) => a.gold(date, rule, b.orb)
  const week = shift(d, -((dow(d) + 6) % 7))
  const dates = view === 'Month' ? monthDays(d) : view === 'Week' ? list(week, 7) : [d]
  function move(n: number) {
    go(
      'Calendar',
      view === 'Year'
        ? month(d, 12 * n)
        : view === 'Month'
          ? month(d, n)
          : shift(d, n * (view === 'Week' ? 7 : 1)),
    )
  }
  const slots = (x: string) => available(a, x, rule, b.entries, after, before).filter((h) => h.end > now)
  const g = gold(d),
    best = slots(d).sort((x, y) => rule.lords.indexOf(x.i) - rule.lords.indexOf(y.i))[0]
  const plan = (h: Slot) =>
    edit({ kind: 'Plan', start: h.start, end: h.end, tag: bodies[h.i], day: a.date(h.start) })
  return (
    <div className="ob-layout">
      <Panel title="golden days" styleName="ob-wide">
        <div className="ob-row">
          <div className="ob-line">
            <button onClick={() => move(-1)} aria-label="Previous">
              ‹
            </button>
            <h3>
              {a.format(
                a.local(d),
                view === 'Year' ? { year: 'numeric' } : { month: 'long', year: 'numeric' },
              )}
            </h3>
            <button onClick={() => move(1)} aria-label="Next">
              ›
            </button>
          </div>
          <select aria-label="Intention" value={b.theme} onChange={(e) => save({ theme: e.target.value })}>
            {Object.keys(intentions).map((k) => (
              <option key={k} value={k}>
                Intention · {k}
              </option>
            ))}
          </select>
          <select aria-label="View" value={view} onChange={(e) => set(e.target.value)}>
            {['Day', 'Week', 'Month', 'Year'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        {view === 'Year' ? (
          <div
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('button')) set('Month')
            }}
          >
            <Year rule={rule} />
          </div>
        ) : view === 'Day' ? (
          <DateBar />
        ) : (
          <div className="ob-week">
            {dates.map((x, i) => (
              <button
                key={x}
                style={i === 0 ? { gridColumnStart: ((dow(x) + 6) % 7) + 1 } : undefined}
                aria-pressed={x === d}
                aria-label={x + (gold(x) ? ' golden' : '')}
                onClick={() => go('Calendar', x)}
              >
                <small>{a.format(a.local(x), { weekday: 'short' })}</small>
                {+x.slice(-2)}
                {gold(x) && <i>✦</i>}
                {b.entries.some((e) => e.day === x && e.kind === 'Plan') && <em>•</em>}
              </button>
            ))}
          </div>
        )}
        <div className="ob-row">
          <small>✦ Golden · • Planned</small>
          <button className="ob-small" onClick={() => go('Today', d)}>
            Open {a.format(a.local(d), { day: 'numeric', month: 'short' })} ›
          </button>
        </div>
      </Panel>
      <Panel title={a.format(a.local(d), { weekday: 'long', month: 'short', day: 'numeric' })} tone="foil">
        <div className="ob-line">
          <div className="ob-planets" />
          <div>
            <h3>{g ? describe(g) : 'An open day'}</h3>
            <p>{g ? '✦ ' + g.orb.toFixed(2) + '° · ' + b.theme : rule.hint}</p>
            {best ? (
              <>
                <b>{bodies[best.i]} hour</b>
                <small>
                  {a.clock(best.start)} – {a.clock(best.end)}
                </small>
                <button className="ob-mint" onClick={() => plan(best)}>
                  + Plan this hour
                </button>
              </>
            ) : (
              <button onClick={() => go('Planetary Hours')}>See all hours</button>
            )}
          </div>
        </div>
        <details>
          <summary>Why these dates?</summary>At local noon, a sextile or trine within {b.orb}° from{' '}
          {[...new Set([...rule.lords, 3, 5])].map((i) => bodies[i]).join(', ')} to one of the selected natal
          points earns a star. A day can be useful either way.
          <br />
          <button onClick={() => go('Settings')}>Tune the rules</button>
        </details>
      </Panel>
      <Plans />
      {dates.length > 1 && <Outlook dates={dates} rule={rule} />}
      <Panel title="find a window" styleName="ob-wide" tone="lilac">
        <p>30 days from {d} · skips overlapping timed plans</p>
        <div className="ob-line">
          {[after, before].map((v, i) => (
            <label key={i}>
              {i ? 'Finish by' : 'After'}{' '}
              <select value={v} onChange={(e) => (i ? stop : start)(+e.target.value)}>
                {Array.from({ length: 25 }, (_, j) => (
                  <option key={j} value={j}>
                    {j}:00
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="ob-line">
          Skip{' '}
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((name, i) => (
            <button
              key={i}
              aria-pressed={skip.includes(i)}
              onClick={() => exclude(skip.includes(i) ? skip.filter((x) => x !== i) : [...skip, i])}
            >
              {name}
            </button>
          ))}
        </div>
        {!b.chart ? (
          <button onClick={() => go('Settings')}>Bring your chart to find personal dates</button>
        ) : after >= before ? (
          'Choose an end after the start.'
        ) : (
          (() => {
            const options = list(d, 30)
              .filter((x) => !skip.includes(dow(x)) && gold(x))
              .flatMap((date) => slots(date).map((h) => ({ h, g: gold(date) })))
              .sort((x, y) => x.g.orb - y.g.orb)
            return options.length ? (
              options.slice(0, 8).map(({ h, g }) => (
                <div className="ob-row ob-lined" key={h.start}>
                  <div>
                    {a.stamp(h.start)} · {bodies[h.i]}
                    <small>
                      {describe(g)} · {g.orb.toFixed(2)}°
                    </small>
                  </div>
                  <button onClick={() => plan(h)}>+ Plan</button>
                </div>
              ))
            ) : (
              <p>No open golden windows in this range.</p>
            )
          })()
        )}
      </Panel>
    </div>
  )
}
