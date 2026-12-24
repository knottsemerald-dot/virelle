import React, { useState } from 'react'
import {
  Almanac,
  intentions,
  bodies,
  names,
  validBook,
  validPlace,
  type Book,
  type Place,
} from '@bytelight/shared/observatory'
import { useRoom, Panel } from './common'
import { Import } from './Chart'
export function download(b: Book) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'Observatory-backup.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export default function Settings() {
  const { b, save, tell, a } = useRoom()
  const [place, setPlace] = useState<Place>(b.place),
    [time, birth] = useState(b.birth.slice(0, 16)),
    [extra, points] = useState(b.extra)
  const [name, choose] = useState(b.theme),
    rule = b.rules[name] ?? intentions[name]
  function toggle(key: 'lords' | 'targets', i: number) {
    const values = rule[key],
      next = values.includes(i) ? values.filter((j) => i !== j) : [...values, i]
    if (!next.length) return tell('Keep at least one selection.')
    save({ rules: { ...b.rules, [name]: { ...rule, [key]: next } } })
  }
  return (
    <div className="ob-layout">
      <Panel title="my private chart" tone="pink">
        <p>
          {b.chart
            ? 'Your chart is in the house. Importing another will replace it.'
            : 'Use the private JSON file from your Observatory kit. Your chart and journal live in your signed-in house.'}
        </p>
        <Import
          load={(chart) => {
            if (!b.chart || confirm('Replace the chart?')) {
              points([null, null, null, null])
              birth('')
              save({ chart, extra: [null, null, null, null], birth: '' })
            }
          }}
        />
        <label>
          Optional birth instant in UTC
          <input
            type="datetime-local"
            min="1900-01-01T00:00"
            max="2099-12-31T23:59"
            value={time}
            onChange={(e) => birth(e.target.value)}
          />
        </label>
        <small>
          Used for secondary progressions, profections and angular lines. Convert local birth time to UTC
          first.
        </small>
        <details>
          <summary>Optional natal asteroids</summary>
          <small>Tropical longitude, 0–360° (0 Aries = 0°, 0 Taurus = 30°).</small>
          {extra.map((x, i) => (
            <label key={i}>
              {names[17 + i]}
              <input
                type="number"
                min={0}
                max={359.99999}
                step="any"
                value={x ?? ''}
                onChange={(e) =>
                  points(
                    extra.map((y, j) => (j === i ? (e.target.value === '' ? null : +e.target.value) : y)),
                  )
                }
              />
            </label>
          ))}
        </details>
        <button onClick={() => save({ birth: time ? time + 'Z' : '', extra })}>Save birth details</button>
        <div className="ob-switch">
          <span>Let your companions read the sky and your open hours, in private house chats only.</span>
          <button
            type="button"
            role="switch"
            aria-checked={b.share}
            aria-label="Let your companions read the sky"
            className="dk-switch"
            data-on={b.share}
            onClick={() => save({ share: !b.share })}
          >
            <b data-side="on">ON</b>
            <b data-side="off">OFF</b>
          </button>
        </div>
        <small>
          This tool excludes birth details, coordinates, task text and journal entries. An explicitly sent
          chat prompt is separate.
        </small>
      </Panel>
      <Panel title="observing from">
        <p>Defaults to Los Angeles. Use negative numbers for west and south.</p>
        {(['city', 'lat', 'lon', 'zone'] as const).map((k, i) => (
          <label key={k}>
            {['City', 'Latitude', 'Longitude', 'IANA time zone'][i]}
            <input
              type={i === 1 || i === 2 ? 'number' : 'text'}
              step="any"
              value={place[k]}
              onChange={(e) =>
                setPlace({ ...place, [k]: i === 1 || i === 2 ? Number(e.target.value) : e.target.value })
              }
            />
          </label>
        ))}
        <button
          onClick={() => {
            if (!validPlace(place))
              return tell('Check coordinates and the IANA zone, e.g. America/Los_Angeles.')
            const next = new Almanac(place, b.chart)
            save({ place, entries: b.entries.map((e) => (e.start ? { ...e, day: next.date(e.start) } : e)) })
          }}
        >
          Save location
        </button>
        <small>
          Timed plans keep their original instant and follow the selected zone. Notes stay on their dates.
        </small>
      </Panel>
      <Panel title="golden day rules" styleName="ob-wide" tone="foil">
        <div className="ob-line">
          <select aria-label="Tune intention" value={name} onChange={(e) => choose(e.target.value)}>
            {Object.keys(intentions).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select aria-label="Maximum orb" value={b.orb} onChange={(e) => save({ orb: +e.target.value })}>
            {[0.5, 1, 1.5, 2].map((v) => (
              <option key={v} value={v}>
                {v}° global orb
              </option>
            ))}
          </select>
        </div>
        <p>Planetary hours and moving planets · Venus and Jupiter always count for golden aspects.</p>
        <div className="ob-line">{bodies.slice(0, 7).map((v, i) => (
          <button aria-pressed={rule.lords.includes(i)} key={i} onClick={() => toggle('lords', i)}>
            {v}
          </button>
        ))}</div>
        <p>Natal targets · trines and sextiles</p>
        <div className="ob-line">{names.map((v, i) => (
          <button key={i} aria-pressed={rule.targets.includes(i)} onClick={() => toggle('targets', i)}>
            {v}
          </button>
        ))}</div>
        <button onClick={() => save({ rules: { ...b.rules, [name]: intentions[name] } })}>
          Restore {name}
        </button>
      </Panel>
      <Panel title="private backup">
        <button onClick={() => download(b)}>Export book</button>
        <label className="ob-import">
          <span>Restore a book</span>
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              try {
                if (f.size > 8000000) throw Error()
                const v = JSON.parse(await f.text())
                if (!validBook(v)) throw Error()
                if (confirm('Replace this book with your backup? Companion access will reset to off.')) {
                  save({ ...v, share: false })
                  setPlace(v.place)
                  birth(v.birth.slice(0, 16))
                  points(v.extra)
                }
              } catch {
                tell('Choose an Observatory backup file.')
              }
            }}
          />
        </label>
      </Panel>
    </div>
  )
}
