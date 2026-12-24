import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  Almanac,
  validBook,
  bodies,
  symbols,
  dayLords,
  dow,
  shift,
  validDate,
  type Book,
  type Entry,
  type Slot,
} from '@bytelight/shared/observatory'
import { apiFetch } from '../bytelight/api'
import { Moon as MoonIcon, Sun as SunIcon } from 'lucide-react'
import { DeskWin } from '../components/DeskBits'
import { pushBackHandler } from '../lib/back-stack'
import type { TarotPull } from '../lib/tarot'

export const colors = [
  ['Gold', 'Sunflower', 'Sunstone', 'Show a finished piece to someone.'],
  ['Pearl', 'Jasmine', 'Moonstone', 'Record a dream or recharge.'],
  ['Yellow', 'Lavender', 'Fluorite', 'Write, study or debug one thing.'],
  ['Rose', 'Rose', 'Rose quartz', 'Make art or reach out to a friend.'],
  ['Red', 'Ginger', 'Carnelian', 'Move your body or start a challenge.'],
  ['Royal blue', 'Sage', 'Lapis', 'Share a project or explore a bigger idea.'],
  ['Indigo', 'Rosemary', 'Onyx', 'Set a boundary or sort a shelf.'],
]
export const lord = (day: string) => dayLords[dow(day)]
export interface RoomState {
  a: Almanac
  b: Book
  now: number
  d: string
  page: string
  go: (page: string, d?: string) => void
  save: (v: Partial<Book>) => Promise<boolean>
  edit: (item: Partial<Entry>) => void
  pulls: TarotPull[]
  tarot: () => void
  tell: (v: string) => void
  ask: (v: string) => void
}
export const Context = createContext<RoomState>(null!)
export const useRoom = () => useContext(Context)
/** A planet's sign drawn as lettering, never as the phone's colored emoji. */
export const glyph = (i: number) => symbols[i] + '\uFE0E'
/** Each tone is a slot in the dealt palette, so Shuffle recolors this room with the rest of the house. */
const slots: Record<string, number> = { '': 1, pink: 2, lilac: 3, foil: 4 }
export const uid = () => crypto.randomUUID()
export function Panel({
  title,
  children,
  tone = '',
  styleName = '',
}: {
  title: string
  children: React.ReactNode
  tone?: string
  styleName?: string
}) {
  return (
    <DeskWin title={title.toLowerCase()} slot={slots[tone] ?? 1} className={'ob-win ' + styleName}>
      <div className="ob-paper">{children}</div>
    </DeskWin>
  )
}
export function Overlay({
  title,
  children,
  close,
}: {
  title: string
  children: React.ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(
    () =>
      pushBackHandler(() => {
        close()
        return true
      }),
    [close],
  )
  return (
    <dialog
      ref={ref}
      className="ob-dialog"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <DeskWin
        title={title.toLowerCase()}
        slot={2}
        tilt={1}
        right={
          <button type="button" className="ob-x" onClick={close} aria-label="Close">
            ✕
          </button>
        }
      >
        <div className="ob-paper">{children}</div>
      </DeskWin>
    </dialog>
  )
}
export function DateBar() {
  const { a, d, page, go } = useRoom()
  return (
    <div className="ob-row ob-date">
      <button aria-label="Previous day" onClick={() => go(page, shift(d, -1))}>
        ‹
      </button>
      <input
        aria-label="Choose date"
        type="date"
        value={d}
        min="1900-01-01"
        max="2099-12-31"
        onChange={(e) => validDate(e.target.value) && go(page, e.target.value)}
      />
      <button aria-label="Next day" onClick={() => go(page, shift(d, 1))}>
        ›
      </button>
      <button onClick={() => go(page, a.date())}>Today</button>
    </div>
  )
}
export function SlotRow({ slot: h }: { slot: Slot }) {
  const { a, d, edit, now, b } = useRoom()
  const plans = b.entries.filter((e) => e.kind === 'Plan' && e.start! < h.end && e.end! > h.start)
  const live = now >= h.start && now < h.end
  return (
    <div className={'ob-row ob-lined ' + (live ? 'active' : '')}>
      <div>
        <b>
          {bodies[h.i]} {live ? '· Now' : ''}
        </b>{' '}
        {h.night ? <MoonIcon size={14} aria-label="night" /> : <SunIcon size={14} aria-label="day" />}
        <br />
        {a.date(h.start) === d ? a.clock(h.start) : a.stamp(h.start)} – {a.clock(h.end)}
        {a.date(h.start) === d && a.date(h.end) !== d ? ' (+1 day)' : ''}
        <small>{colors[h.i][3]}</small>
        {plans.map((p) => (
          <small key={p.id}>• {p.text}</small>
        ))}
      </div>
      <button
        onClick={() =>
          edit({ kind: 'Plan', day: a.date(h.start), start: h.start, end: h.end, tag: bodies[h.i] })
        }
      >
        {now > h.end ? 'Log' : '+ Plan'}
      </button>
    </div>
  )
}
export function EntryList({ items }: { items: Entry[] }) {
  const { b, a, save, edit, tell } = useRoom()
  async function quest(e: Entry) {
    if (!confirm('Add this step to today’s Questing list for 10 XP?')) return
    try {
      const r = await apiFetch('/api/questing/life', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quests: [
            {
              title: e.text.slice(0, 100).trim(),
              task: e.text.slice(0, 240).trim(),
              xp: 10,
              bucket: 'side',
              category: 'veil',
            },
          ],
        }),
      })
      if (!r.ok) throw Error()
      tell('Added to Questing')
    } catch {
      tell('Quest could not be added. Check the Questing list before retrying.')
    }
  }
  return (
    <>
      {items.map((e) => (
        <div className="ob-entry" key={e.id}>
          <div className="ob-line">
            {['Plan', 'Goal'].includes(e.kind) && (
              <input
                aria-label={'Complete ' + e.text}
                type="checkbox"
                checked={!!e.done}
                onChange={() =>
                  save({ entries: b.entries.map((x) => (x.id === e.id ? { ...e, done: !e.done } : x)) })
                }
              />
            )}
            <button className="ob-text" onClick={() => edit(e)}>
              <span className={e.done ? 'ob-done' : ''}>{e.text}</span>
              <small>
                {e.start ? a.stamp(e.start) + ' – ' + a.clock(e.end!) : e.day} · {e.kind}{' '}
                {e.kind !== 'Theory' && e.tag}{' '}
                {e.parent && ' · ' + (b.entries.find((p) => p.id === e.parent)?.text.slice(0, 45) ?? '')}
              </small>
            </button>
          </div>
          {e.kind === 'Plan' && !e.done && (
            <button className="ob-small" onClick={() => quest(e)}>
              + Today’s quests
            </button>
          )}
          {e.kind === 'Goal' && <button onClick={() => edit({ kind: 'Plan', parent: e.id })}>+ Step</button>}
          {['Spell', 'Intention', 'Dream', 'Theory'].includes(e.kind) && (
            <button className="ob-small" onClick={() => edit({ kind: 'Follow-up', parent: e.id })}>
              + Follow-up
            </button>
          )}
        </div>
      ))}
    </>
  )
}
export function Editor({ item, close }: { item: Partial<Entry>; close: () => void }) {
  const { b, a, d, save, tell } = useRoom()
  const [date, setDate] = useState(item.day || d),
    [start, setStart] = useState(item.start || 0),
    [body, setBody] = useState(item.text || '')
  const [tag, setTag] = useState(item.tag || ''),
    [parent, setParent] = useState(item.parent || '')
  const kind = item.kind || 'Journal'
  const [custom, time] = useState('09:00'),
    [duration, minutes] = useState('30')
  const [saving, wait] = useState(false),
    [warning, warn] = useState('')
  const [hh, mm] = custom.split(':').map(Number)
  const at = custom ? a.local(date, hh + mm / 60) : NaN
  const exact =
    item.start !== undefined && item.end !== undefined && date === item.day
      ? { start: item.start, end: item.end, i: -1 }
      : undefined
  const hours = a.hours(date).filter((h) => a.date(h.start) === date)
  const preset = hours.find(
    (h) => h.start === start && (!exact || start !== exact.start || exact.end === h.end),
  )
  const slot =
    start === -1
      ? { start: at, end: at + Number(duration) * 60000, i: -1 }
      : (preset ?? (start === exact?.start ? exact : undefined))
  const invalid =
    start === -1 &&
    (!Number.isFinite(at) ||
      a.date(at) !== date ||
      a.format(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) !== custom)
  const ratings = ['Mood', 'Energy', 'Sleep', 'Focus']
  const [scores, rate] = useState(
    ratings.map((key) => Number(tag.match(new RegExp(key + ' ([1-5])'))?.[1] || 3)),
  )
  const check = kind === 'Check-in'
  const summary = ratings.map((key, i) => key + ' ' + scores[i]).join(' · ')
  const [alarm, setAlarm] = useState(false)
  const id = useRef(item.id || uid()).current
  const alarmId = Array.from(id).reduce((s, c) => (s * 31 + c.charCodeAt(0)) & 0x7fffffff, 1)
  async function updateReminder(remove: boolean) {
    if (!alarm && (!item.start || (!remove && slot?.start === item.start))) return
    try {
      const { Capacitor } = await import('@capacitor/core')
      if (!Capacitor.isNativePlatform()) {
        if (alarm) tell('Plan saved. Timed alerts need the native phone app.')
        return
      }
      const { LocalNotifications: L } = await import('@capacitor/local-notifications')
      if (item.start) await L.cancel({ notifications: [{ id: alarmId }] })
      if (remove || !alarm || !slot) return
      if ((await L.requestPermissions()).display !== 'granted') throw Error()
      await L.schedule({
        notifications: [
          {
            id: alarmId,
            title: 'The Observatory',
            body: slot.i < 0 ? 'Your scheduled time is here.' : bodies[slot.i] + ' hour is beginning.',
            schedule: { at: new Date(slot.start) },
          },
        ],
      })
    } catch {
      tell('Check phone notification settings. The reminder could not be updated.')
    }
  }
  async function commit(remove = false) {
    if (saving || (!remove && invalid)) return
    const entry: Entry = {
      id,
      kind,
      text: body.trim() || (check ? 'Daily check-in' : ''),
      day: date,
      tag: check ? summary : tag,
      parent,
      done: item.done,
      ...(slot ? { start: slot.start, end: slot.end } : {}),
    }
    if (!remove && (!entry.text || !validDate(date))) return
    const rest = b.entries.filter((e) => e.id !== id)
    const entries = remove ? rest.map((e) => (e.parent === id ? { ...e, parent: '' } : e)) : [entry, ...rest]
    if (!validBook({ ...b, entries })) {
      warn('Unable to save this entry. Check the date and size, then try again.')
      return
    }
    wait(true)
    const ok = await save({ entries })
    wait(false)
    if (ok) void updateReminder(remove)
    close()
  }
  return (
    <Overlay
      close={() => {
        if (!saving) close()
      }}
      title={kind}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          commit()
        }}
      >
        <label>
          Date
          <input
            type="date"
            min="1900-01-01"
            max="2099-12-31"
            required
            value={date}
            onChange={(e) => {
              if (validDate(e.target.value)) {
                setDate(e.target.value)
                if (start !== -1) setStart(0)
              }
            }}
          />
        </label>
        {check && (
          <>
            <small>1 is low, 5 is high. Add a note if you like.</small>
            {ratings.map((key, i) => (
              <label key={key}>
                {key} · {scores[i]}
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={scores[i]}
                  onChange={(e) => rate(scores.map((v, j) => (i === j ? +e.target.value : v)))}
                />
              </label>
            ))}
          </>
        )}
        <label>
          {kind === 'Theory'
            ? 'What pattern do you want to test?'
            : kind === 'Plan'
              ? 'What will you do?'
              : 'Your entry'}
          <textarea
            rows={4}
            autoFocus={!check}
            maxLength={8000}
            required={!check}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {!check && kind !== 'Chart note' && kind !== 'Theory' && (
          <label>
            Tags or details
            <input maxLength={160} value={tag} onChange={(e) => setTag(e.target.value)} />
          </label>
        )}
        {['Plan', 'Spell', 'Intention', 'Follow-up'].includes(kind) && (
          <>
            <label>
              Time
              <select value={start} onChange={(e) => setStart(Number(e.target.value))}>
                <option value={0}>Any time</option>
                <option value={-1}>Choose my own time</option>
                {exact && !hours.some((h) => h.start === exact.start && h.end === exact.end) && (
                  <option value={exact.start}>
                    Keep {a.clock(exact.start)} – {a.clock(exact.end)}
                  </option>
                )}
                {hours
                  .filter((h) => !exact || h.start !== exact.start || h.end === exact.end)
                  .map((h) => (
                    <option key={h.start} value={h.start}>
                      {a.clock(h.start)} · {bodies[h.i]}
                    </option>
                  ))}
              </select>
            </label>
            {start === -1 && (
              <>
                <label>
                  Start in {a.place.city}
                  <input type="time" required value={custom} onChange={(e) => time(e.target.value)} />
                </label>
                <label>
                  Minutes
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    required
                    value={duration}
                    onChange={(e) => minutes(e.target.value)}
                  />
                </label>
                {invalid && <small>Choose an existing local time.</small>}
              </>
            )}
            {slot && slot.start > Date.now() && (
              <label>
                <input type="checkbox" checked={alarm} onChange={(e) => setAlarm(e.target.checked)} />{' '}
                Schedule reminder on this phone {item.start ? '(replaces old alert)' : ''}
              </label>
            )}
            <label>
              Link to
              <select value={parent} onChange={(e) => setParent(e.target.value)}>
                <option value="">Independent</option>
                {b.entries
                  .filter(
                    (e) => e.id !== id && ['Goal', 'Intention', 'Spell', 'Theory', 'Dream'].includes(e.kind),
                  )
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.text.slice(0, 55)}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        {warning && <p role="alert">{warning}</p>}
        <div className="ob-row">
          {item.id && (
            <button type="button" onClick={() => confirm('Delete this entry?') && commit(true)}>
              Delete
            </button>
          )}
          <button className="ob-mint" disabled={saving || invalid || (!check && !body.trim())}>
            Save {kind.toLowerCase()}
          </button>
        </div>
      </form>
    </Overlay>
  )
}
