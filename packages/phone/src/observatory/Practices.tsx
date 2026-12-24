import React, { useState, useMemo } from 'react'
import {
  bodies,
  describe,
  fields,
  house,
  intentions,
  lunarMonth,
  phaseName,
  position,
  shift,
  sign,
  signs,
  voidMoon,
  type Entry,
} from '@bytelight/shared/observatory'
import { api } from '../bytelight/api'
import { tarotName } from '../lib/tarot'
import { colors, lord, useRoom, EntryList, Panel, DateBar } from './common'

export function History({ date }: { date: string }) {
  const { b, a, pulls } = useRoom()
  const [lines, show] = useState<string[]>([]),
    [status, statusOf] = useState('')
  async function load(source: string) {
    statusOf('Looking…')
    show([])
    try {
      const journal = source === 'journal'
      const r = await api.get(
        journal
          ? '/api/journal?limit=200'
          : '/api/observatory/history?from=' +
              a.local(date, 0) +
              '&to=' +
              a.local(shift(date, 1), 0) +
              '&messages=' +
              (source === 'messages' ? 'yes' : 'no'),
      )
      if (!r.ok) throw Error()
      const v = await r.json()
      const results: string[] = journal
        ? v.entries
            .filter((e: any) => a.date(Date.parse(e.created_at)) === date)
            .map((e: any) => e.companion_id + ' • ' + e.content)
        : source === 'messages'
          ? v.messages.map((e: any) => 'You • ' + e.excerpt)
          : v.quests.map((e: any) => 'Quest • ' + e.title)
      show(results)
      statusOf(results.length ? '' : 'No matching entries in this source.')
    } catch {
      statusOf('This history source is unavailable.')
    }
  }
  return (
    <div>
      <h3>{date}</h3>
      <EntryList items={b.entries.filter((e) => e.day === date)} />
      {pulls
        .filter((p) => a.date(Date.parse(p.at)) === date)
        .map((p) => (
          <p key={p.id}>
            Tarot • {p.cards.map((c) => tarotName(c.card)).join(', ')} {p.note}
          </p>
        ))}
      <div className="ob-line">
        <button onClick={() => load('quests')}>Completed quests</button>
        <button onClick={() => load('journal')}>Companion journals</button>
        <button onClick={() => load('messages')}>My chat excerpts</button>
      </div>
      <small>
        Checks the latest 200 companion entries, up to 200 quests or 100 of your web messages on this date.
        Results stay in this view.
      </small>
      <p role="status">{status}</p>
      {lines.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
    </div>
  )
}
export function Moon() {
  const { a, b, d, go, edit } = useRoom(),
    t = a.local(d)
  const events = useMemo(() => lunarMonth(a, d), [a, d]),
    v = useMemo(() => voidMoon(t), [t])
  const focus = a.chart ? fields[house(a.sky(d).xs[1], a.chart.cusps) - 1] : 'the day'
  const waxing = a.sky(d).phase < 180
  return (
    <>
      <DateBar />
      <div className="ob-layout">
        <Panel title="lunar almanac" tone="foil">
          <h3>{phaseName(a.sky(d).phase)}</h3>
          <p>
            {waxing ? 'What would you like to grow' : 'What are you ready to release'} in {focus}?
          </p>
          {v && (
            <p>
              Void of course · {a.stamp(v.start)} – {a.stamp(v.end)}
              <small>
                From the final major aspect to a classical planet until the next sign, for the Moon’s sign at
                noon.
              </small>
            </p>
          )}
          <div className="ob-line">
            <button onClick={() => edit({ kind: 'Intention' })}>+ Plant an intention</button>
            <button
              onClick={() => edit({ kind: 'Plan', text: 'Set out moon water and choose a token to charge' })}
            >
              Plan a ritual
            </button>
          </div>
          <h3>Revisit this cycle</h3>
          <EntryList
            items={b.entries.filter(
              (e) =>
                (e.kind === 'Intention' && e.day <= d && e.day >= shift(d, -31)) ||
                (e.kind === 'Follow-up' && e.day === d),
            )}
          />
        </Panel>
        <Panel title="this month">
          {events.map((ev) => (
            <div key={ev.t} className="ob-row ob-lined">
              <button className="ob-text" onClick={() => go('Moon Almanac', a.date(ev.t))}>
                {ev.label} · {position(ev.lon)} {a.chart ? 'H' + house(ev.lon, a.chart.cusps) : ''}
                <small>{a.stamp(ev.t)}</small>
              </button>
              <button
                onClick={() =>
                  edit({
                    kind: 'Plan',
                    day: a.date(ev.t),
                    text: ev.label + ' ritual',
                    start: ev.t,
                    end: ev.t + 1800000,
                  })
                }
              >
                + Plan
              </button>
            </div>
          ))}
        </Panel>
      </div>
    </>
  )
}
export function Spells() {
  const { b, a, d, edit, go } = useRoom()
  const [mode, set] = useState(b.theme),
    [planet, choose] = useState(lord(d)),
    [wish, write] = useState('')
  const [color, herb, stone, idea] = colors[planet]
  const [supplies, stock] = useState(b.entries.find((e) => e.kind === 'Supplies')?.text || '')
  const items = [color, herb, stone].filter((x) => supplies.toLowerCase().includes(x.toLowerCase()))
  const rule = b.rules[mode] ?? intentions[mode]
  const suggestions = Array.from({ length: 30 }, (_, i) => shift(d, i)).filter((x) => lord(x) === planet)
  const gold = (x: string) => a.gold(x, rule, b.orb)
  const working = [
    wish || mode,
    phaseName(a.sky(d).phase),
    bodies[planet] + ' · ' + [color, herb, stone].join(', '),
    'Prepare a quiet place. Choose a token. Name the intention, then write one small action.',
    idea,
    'Revisit at the next quarter Moon.',
  ].join('\n')
  return (
    <>
      <DateBar />
      <div className="ob-layout">
        <Panel title="plan a working" tone="pink">
          <label>
            Intention
            <select
              value={mode}
              onChange={(e) => {
                set(e.target.value)
                choose((b.rules[e.target.value] ?? intentions[e.target.value]).lords[0])
              }}
            >
              {Object.keys(intentions).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <input
            placeholder="A honeyed path…"
            aria-label="Name your working"
            value={wish}
            maxLength={150}
            onChange={(e) => write(e.target.value)}
          />
          <label>
            Planetary correspondence
            <select value={planet} onChange={(e) => choose(+e.target.value)}>
              {bodies.slice(0, 7).map((p, i) => (
                <option value={i} key={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <p className="ob-pre">{working}</p>
          <p>On hand · {items.join(', ') || 'Check your supplies'}</p>
          <button onClick={() => edit({ kind: 'Spell', text: working })}>Save a working</button>
          <label>
            My supplies
            <textarea value={supplies} onChange={(e) => stock(e.target.value)} maxLength={8000} />
          </label>
          <button
            onClick={() =>
              edit({ ...b.entries.find((e) => e.kind === 'Supplies'), kind: 'Supplies', text: supplies })
            }
          >
            Review supplies
          </button>
        </Panel>
        <Panel title="matching days">
          <p>Next {bodies[planet]} days · local daylight hours</p>
          {suggestions.map((x) => (
            <div className="ob-lined" key={x}>
              <b>
                {x} · {phaseName(a.sky(x).phase)}
              </b>
              <small>{gold(x) ? '✦ ' + describe(gold(x)) : a.sky(x).hits.slice(0, 1).map(describe)}</small>
              {a
                .cycle(x)
                .filter((h) => !h.night && h.i === planet)
                .map((h) => (
                  <button
                    key={h.start}
                    onClick={() =>
                      edit({
                        kind: 'Spell',
                        text: working.replace(phaseName(a.sky(d).phase), phaseName(a.sky(x).phase)),
                        day: x,
                        start: h.start,
                        end: h.end,
                      })
                    }
                  >
                    {a.clock(h.start)}
                  </button>
                ))}
            </div>
          ))}
          <button onClick={() => go('Moon Almanac')}>Lunar almanac</button>
        </Panel>
        <Panel title="my workings" styleName="ob-wide">
          {!b.entries.some((e) => e.kind === 'Spell') && <p>Nothing on the shelf yet. Save a working and it lives here.</p>}
          <EntryList
            items={b.entries.filter(
              (e) =>
                e.kind === 'Spell' ||
                (e.kind === 'Follow-up' && b.entries.some((p) => p.kind === 'Spell' && p.id === e.parent)),
            )}
          />
        </Panel>
      </div>
    </>
  )
}
export function Notebook() {
  const { b, page, edit, go } = useRoom(),
    [q, find] = useState('')
  const kind = page === 'Dream Journal' ? 'Dream' : page === 'Synchronicities' ? 'Synchronicity' : 'Book'
  const all = kind === 'Book'
  const items = b.entries.filter(
    (x) =>
      (all || x.kind === kind || b.entries.some((p) => p.id === x.parent && p.kind === kind)) &&
      (x.text + ' ' + x.tag + ' ' + x.day + ' ' + x.kind).toLowerCase().includes(q.toLowerCase()),
  )
  return (
    <>
      <Panel title={page} tone="foil">
        <DateBar />
        <div className="ob-line">
          {(all
            ? [
                'Check-in',
                'Book',
                'Journal',
                'Milestone',
                'Project',
                'Conversation',
                'Observation',
                'Intention',
                'Oracle',
              ]
            : [kind]
          ).map((k) => (
            <button key={k} onClick={() => edit({ kind: k })}>
              + {k}
            </button>
          ))}
        </div>
        <p>
          {all
            ? 'Your searchable collection of workings, dreams, plans and notes.'
            : kind === 'Dream'
              ? 'What image followed you out of sleep?'
              : 'Where did the pattern repeat?'}
        </p>
        <input
          type="search"
          aria-label="Search entries"
          placeholder="Search words, tags or a date"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
        <button onClick={() => go('Patterns')}>Explore patterns</button>
        <EntryList items={items} />
      </Panel>
    </>
  )
}
export function Patterns() {
  const { b, d, a, edit, pulls, go } = useRoom()
  const [q, set] = useState(''),
    [planet, choose] = useState(1),
    [filter, change] = useState('Sign'),
    [n, num] = useState(0)
  const { days, matched, all, baseline } = useMemo(() => {
    const records = [
      ...b.entries.map((e) => ({ day: e.day, text: e.kind + ' ' + e.text + ' ' + (e.tag || '') })),
      ...pulls.map((p) => ({
        day: a.date(Date.parse(p.at)),
        text: p.cards.map((c) => tarotName(c.card)).join(' '),
      })),
    ]
    const relevant = records.filter((e) => e.day <= d && !e.text.startsWith('Theory ')),
      all = new Set(relevant.map((e) => e.day))
    const recent = Array.from(all).sort().reverse().slice(0, 365)
    const hits = new Set(
      relevant.filter((e) => e.text.toLowerCase().includes(q.trim().toLowerCase())).map((e) => e.day),
    )
    const days = recent.filter((day) => hits.has(day))
    const baseline = recent.filter((day) => {
      const s = a.sky(day)
      return filter === 'Sign'
        ? sign(s.xs[planet]) === n
        : filter === 'House'
          ? a.chart && house(s.xs[planet], a.chart.cusps) === n + 1
          : filter === 'Phase'
            ? phaseName(s.phase) === phaseList[n]
            : s.hits.some((h) => h.i === planet && h.j === n)
    })
    return { all, days, baseline, matched: baseline.filter((x) => hits.has(x)) }
  }, [b, pulls, a, d, q, planet, filter, n])
  const opts =
    filter === 'Sign' ? signs : filter === 'House' ? fields : filter === 'Phase' ? phaseList : bodies
  function replay(e: Entry) {
    try {
      const [word, body, test, index] = JSON.parse(e.tag ?? '')
      const count = ({ Sign: 12, Phase: 8, House: 12, 'Aspect to': 10 } as Record<string, number>)[test]
      if (
        typeof word !== 'string' ||
        !Number.isInteger(body) ||
        !bodies[body] ||
        !Number.isInteger(index) ||
        index < 0 ||
        !(index < count)
      )
        return
      return (
        <button
          key={e.id}
          onClick={() => {
            set(word)
            choose(body)
            change(test)
            num(index)
          }}
        >
          Retest · {e.text.slice(0, 55)}
        </button>
      )
    } catch {
      return null
    }
  }
  return (
    <div className="ob-layout">
      <Panel title="test a theory" tone="pink">
        <label>
          Keyword in entries or tarot pulls
          <input
            maxLength={20}
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Queen of Wands, sleep, vivid…"
          />
        </label>
        <div className="ob-line">
          {filter !== 'Phase' && (
            <select aria-label="Moving planet" value={planet} onChange={(e) => choose(+e.target.value)}>
              {bodies.map((v, i) => (
                <option key={v} value={i}>
                  {v}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Match by"
            value={filter}
            onChange={(e) => {
              change(e.target.value)
              num(0)
            }}
          >
            {['Sign', 'House', 'Phase', 'Aspect to'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select aria-label="Target" value={n} onChange={(e) => num(+e.target.value)}>
            {opts.map((x, i) => (
              <option value={i} key={x}>
                {filter === 'House' ? i + 1 + ' · ' : ''}
                {x}
              </option>
            ))}
          </select>
        </div>
        <h3>
          {matched.length} of {days.length} dates
        </h3>
        <small>
          The same sky condition occurs on {baseline.length} of {Math.min(all.size, 365)} recent logged dates
          through {d}. Try “sleep 5” or “energy 1” for check-ins. Local noon samples. Unlogged days are
          unknown. Patterns can happen by chance.
        </small>
        <button
          onClick={() =>
            edit({
              kind: 'Theory',
              tag: JSON.stringify([q, planet, filter, n]),
              text: [
                q,
                filter === 'Phase' ? 'Moon' : bodies[planet],
                filter,
                opts[n],
                matched.length + ' of ' + days.length + ' dates',
              ].join(' · '),
            })
          }
        >
          Save theory
        </button>
        {matched.map((x) => (
          <button key={x} className="ob-small" onClick={() => go('Patterns', x)}>
            {x}
          </button>
        ))}
        <div className="ob-line">{b.entries.filter((e) => e.kind === 'Theory').map(replay)}</div>
        <EntryList items={b.entries.filter((e) => e.kind === 'Theory')} />
      </Panel>
      <Panel title="on this day">
        <DateBar />
        <History key={d} date={d} />
      </Panel>
    </div>
  )
}
const phaseList = Array.from({ length: 8 }, (_, i) => phaseName(45 * i))
