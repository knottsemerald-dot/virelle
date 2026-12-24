import React, { useState, useRef, useMemo, useEffect, useContext, lazy, Suspense } from 'react'
import { Almanac, validBook, validDate, type Book, type Entry } from '@bytelight/shared/observatory'
import { api } from '../bytelight/api'
import { useBytelight, sendUserMessageToThread } from '../bytelight'
import { readTarotTable } from '../bytelight/tarot'
import { readingThread, type TarotPull } from '../lib/tarot'
import { pushBackHandler } from '../lib/back-stack'
import { Settings as Gear } from 'lucide-react'
import { DeskShellContext, DeskTaskbar } from '../components/DeskChrome'
import { DeskWin } from '../components/DeskBits'
import { haptic } from '../lib/utils'
import { Context, Editor, Overlay } from './common'
import { Calendar, Goals, Hours, Today } from './Planner'
import { Chart, Cycles, Transits } from './Chart'
import { Moon, Notebook, Patterns, Spells } from './Practices'
import Settings, { download } from './Settings'
import './room.css'

const Table = lazy(() => import('../components/TarotApp').then((m) => ({ default: m.TarotApp })))
const tabs = ['Today', 'Calendar', 'My Chart', 'Transits', 'Planetary Hours']
const short: Record<string, string> = { 'My Chart': 'my chart', 'Planetary Hours': 'hours' }
const rooms = [
  'Observatory',
  'Tarot',
  'Moon Almanac',
  'Spellwork',
  'Dream Journal',
  'Synchronicities',
  'Book of Shadows',
  'Patterns',
  'Cycles',
  'Goals',
  'Settings',
]
/** The painted sticker beside each room in the list. The rest get a line star. */
const stickers = ['observatory', 'tarot', 'moon', 'spell', 'dream', 'sync', 'book']
const art = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?url', import: 'default' })
const endpoint = '/api/observatory'
export default function Room({ onClose }: { onClose: () => void }) {
  const shell = useContext(DeskShellContext)
  const [b, setBook] = useState<Book | null>(null),
    [error, fail] = useState(''),
    [pending, waiting] = useState(false)
  const [now, tick] = useState(Date.now),
    [d, day] = useState(''),
    [page, select] = useState('Today')
  const [menu, toggle] = useState(false),
    [item, edit] = useState<Partial<Entry> | null>(null),
    [table, tarot] = useState(false)
  const [pulls, cards] = useState<TarotPull[]>([]),
    [note, tell] = useState(''),
    [prompt, ask] = useState('')
  const [attempt, retry] = useState(0),
    [loading, wait] = useState(true)
  const thread = useBytelight((s) => readingThread(s.threads, s.activeThreadId))
  const lastDay = useRef(''),
    revision = useRef(''),
    busy = useRef(false),
    scroll = useRef<HTMLDivElement>(null)
  const a = useMemo(() => (b ? new Almanac(b.place, b.chart, b.extra) : null), [b?.place, b?.chart, b?.extra])
  useEffect(() => {
    let active = true
    wait(true)
    api
      .get(endpoint)
      .then(async (r) => {
        if (!r.ok) throw Error()
        const v = await r.json()
        if (!validBook(v.book)) throw Error()
        if (active) {
          revision.current = v.revision
          setBook(v.book)
          day(new Almanac(v.book.place, v.book.chart).date())
          fail('')
        }
      })
      .catch(() => {
        if (active) fail('The Observatory needs the updated house server and an owner session.')
      })
      .finally(() => {
        if (active) wait(false)
      })
    return () => {
      active = false
    }
  }, [attempt])
  useEffect(() => {
    if (table || !b) return
    let active = true
    readTarotTable()
      .then((t) => {
        if (active) cards(t.pulls)
      })
      .catch(() => {
        if (active) tell('Tarot history is unavailable.')
      })
    return () => {
      active = false
    }
  }, [table, !!b])
  useEffect(() => {
    const k = setInterval(() => tick(Date.now()), 15000)
    return () => clearInterval(k)
  }, [])
  useEffect(() => {
    if (!note) return
    const k = setTimeout(() => tell(''), 5000)
    return () => clearTimeout(k)
  }, [note])
  useEffect(() => {
    if (!a) return
    const prev = lastDay.current
    lastDay.current = a.date(now)
    if (prev === d && prev !== lastDay.current) day(lastDay.current)
  }, [now, a])
  function go(p: string, x = d) {
    if (!validDate(x)) return tell('Choose a date between 1900 and 2099.')
    if (p === 'Tarot') {
      toggle(false)
      tarot(true)
      return
    }
    if (p !== page) scroll.current?.scrollTo(0, 0)
    select(p === 'Observatory' ? 'Today' : p)
    day(x)
    toggle(false)
  }
  function back() {
    if (busy.current) {
      tell('Finishing your save…')
      return true
    }
    if (
      error &&
      b &&
      page === 'Today' &&
      !menu &&
      !table &&
      !confirm('Leave with unsaved changes? Export first to keep them.')
    )
      return true
    if (menu) {
      toggle(false)
      return true
    }
    if (table) {
      tarot(false)
      return true
    }
    if (page !== 'Today') {
      go('Today')
      return true
    }
    return false
  }
  useEffect(() => {
    if (!item && !prompt && !menu) return pushBackHandler(back)
  }, [page, d, item, prompt, table, menu, error, b])
  async function persist(book: Book) {
    if (busy.current) return false
    if (!validBook(book)) {
      tell('Check the date, fields and size before saving.')
      return false
    }
    busy.current = true
    waiting(true)
    setBook(book)
    fail('')
    try {
      const r = await api.put(endpoint, { revision: revision.current, book })
      const v = await r.json()
      if (!r.ok || !v.revision) throw Error(v.error || 'Unable to save.')
      revision.current = v.revision
      return true
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Unable to save.')
      return false
    } finally {
      waiting(false)
      busy.current = false
    }
  }
  const taskbar = shell && (
    <DeskTaskbar
      apps={shell.dockApps.slice(0, 4)}
      active={shell.active}
      onOpenApp={shell.onOpenApp}
      onStart={shell.onStart}
      onHome={shell.onHome}
      badge={shell.badge}
    />
  )
  if (!b || !a || !d || loading)
    return (
      <div className="dk dk-quests ob-root absolute inset-0 z-40 flex flex-col">
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <DeskWin title="observatory.exe" slot={0}>
            <div className="ob-paper">
              <p role="status">{loading ? 'Opening the dome.' : error}</p>
              <div className="ob-line">
                <button onClick={onClose}>Back</button>
                {!loading && <button onClick={() => retry(attempt + 1)}>Try again</button>}
              </div>
            </div>
          </DeskWin>
        </div>
        {taskbar}
      </div>
    )
  const save = (v: Partial<Book>) => {
    if (busy.current) {
      tell('Still saving. Please try again.')
      return Promise.resolve(false)
    }
    return persist({ ...b, ...v })
  }
  const leave = () => {
    if (!busy.current && (!error || confirm('Leave with unsaved changes?'))) onClose()
  }
  const roomList = (
    <div className="ob-rooms">
      {rooms.map((name, i) => (
        <button
          key={name}
          type="button"
          onClick={() => go(name)}
          aria-pressed={page === name || (name === 'Observatory' && tabs.includes(page))}
        >
          <i aria-hidden="true">
            {stickers[i] ? <img src={art['./art/' + stickers[i] + '.webp']} alt="" /> : '✦'}
          </i>
          {name}
        </button>
      ))}
    </div>
  )
  const views: Record<string, React.ReactNode> = {
    Today: <Today />,
    Calendar: <Calendar />,
    'My Chart': <Chart />,
    Transits: <Transits />,
    'Planetary Hours': <Hours />,
    Settings: <Settings />,
    Patterns: <Patterns />,
    Cycles: <Cycles />,
    Goals: <Goals />,
    Spellwork: <Spells />,
    'Moon Almanac': <Moon />,
  }
  if (table)
    return (
      <Suspense fallback={<div role="status">Opening Tarot…</div>}>
        <Table onClose={() => tarot(false)} />
      </Suspense>
    )
  return (
    <Context.Provider
      value={{ a, b, d, page, now, go, save, edit, pulls, tarot: () => tarot(true), tell, ask }}
    >
      <div className="dk dk-quests ob-root absolute inset-0 z-40 flex flex-col">
        <div className="dk-grid-paper" aria-hidden />
        {error && (
          <div className="ob-error" role="alert">
            Not saved. {error}
            <div className="ob-line">
              <button onClick={() => persist(b)}>Try again</button>
              <button onClick={() => download(b)}>Export</button>
              <button onClick={() => confirm('Discard unsaved changes and reload?') && retry(attempt + 1)}>
                Reload
              </button>
            </div>
          </div>
        )}
        {note && (
          <div className="ob-toast" role="status">
            {note}
          </div>
        )}
        {pending && (
          <div className="ob-toast" role="status">
            Saving.
          </div>
        )}
        <div className="dk-apps-scroll bytelight-app-body" data-desk="" inert={pending} ref={scroll}>
          <div className="ob-shell">
            <aside>
              <DeskWin title="rooms" slot={3}>
                {roomList}
                <div className="ob-scope" />
              </DeskWin>
            </aside>
            <main>
              <div className="dk-qtabs" role="tablist" aria-label="Observatory">
                {tabs.map((name) => (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    aria-selected={page === name}
                    className="dk-thread-tab"
                    data-on={page === name}
                    onClick={() => {
                      haptic(45)
                      go(name)
                    }}
                  >
                    {short[name] ?? name.toLowerCase()}
                  </button>
                ))}
              </div>
              <section className="dk-win dk-qwin dk-qfirst">
                <div className="dk-bar">
                  <button
                    type="button"
                    className="dk-apps-back"
                    aria-label="Back"
                    onClick={() => {
                      if (!back()) leave()
                    }}
                  >
                    ◂
                  </button>
                  <span className="dk-bar-title">observatory.exe</span>
                  <button
                    type="button"
                    className="ob-gear"
                    aria-label="Observatory settings"
                    onClick={() => go('Settings')}
                  >
                    <Gear size={16} aria-hidden />
                  </button>
                </div>
                <div className="ob-sign">
                  <img src={art['./art/' + (stickers[rooms.indexOf(page)] ?? 'observatory') + '.webp']} alt="" />
                  <div>
                    <h1>{tabs.includes(page) ? 'The Observatory' : page}</h1>
                    <small>
                      {a.place.city} · {a.clock(now)}
                    </small>
                  </div>
                  <button type="button" className="ob-allrooms" onClick={() => toggle(true)}>
                    all rooms
                  </button>
                </div>
              </section>
              {views[page] ?? <Notebook key={page} />}
            </main>
          </div>
        </div>
        {taskbar}
        {menu && (
          <Overlay title="Rooms" close={() => toggle(false)}>
            {roomList}
          </Overlay>
        )}
        {item && <Editor item={item} close={() => edit(null)} />}
        {prompt && (
          <Overlay title="Ask in chat" close={() => ask('')}>
            <p>{thread ? 'Send to ' + (thread.name || 'active chat') : 'No available conversation.'}</p>
            <textarea value={prompt} rows={8} onChange={(e) => ask(e.target.value)} />
            <button
              disabled={!thread || !prompt.trim()}
              onClick={() => {
                if (thread) {
                  sendUserMessageToThread(thread.id, prompt)
                  ask('')
                  tell('Sent to ' + (thread.name || 'chat'))
                }
              }}
            >
              Send to chat
            </button>
          </Overlay>
        )}
      </div>
    </Context.Provider>
  )
}
