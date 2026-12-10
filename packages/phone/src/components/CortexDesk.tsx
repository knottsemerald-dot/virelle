import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';

// Cortex in the Desktop look (2026-12-09): the long
// memory drawn as a card catalog. This file only draws. CortexApp keeps every
// piece of state and every request, and hands them in.

export type CortexTab = 'dashboard' | 'vault' | 'ledger' | 'cortex';
export interface CortexCard { id: string; content: string; domain?: string; created_at: string; similarity?: number }
export interface CortexReceipt { id: number; actor: string; action: string; detail: string; created_at: string }
interface Paged<T> { page: number; pageCount: number; setPage: (n: number) => void; visible: T[] }

export interface CortexDeskProps {
  embedded?: boolean;
  onClose: () => void;
  tab: CortexTab;
  onTab: (t: CortexTab) => void;
  online: boolean;
  loaded: boolean;
  kept: number;
  talks: number;
  concepts: string[];
  principles: { name: string; description: string }[];
  drawers: { domain: string; count: number }[];
  onRefresh: () => void;
  onConcept: (c: string) => void;
  query: string;
  onQuery: (v: string) => void;
  drawer: string;
  onDrawer: (v: string) => void;
  onFind: () => void;
  onStartOver: () => void;
  onOpenDrawer: (d: string) => void;
  searching: boolean;
  loading: boolean;
  filtered: boolean;
  total: number;
  cards: Paged<CortexCard>;
  expanded: Set<string>;
  onExpand: (id: string) => void;
  editingId: string | null;
  editText: string;
  onEditText: (v: string) => void;
  onEdit: (c: CortexCard) => void;
  onEditCancel: () => void;
  onEditSave: (id: string) => void;
  onThrowOut: (id: string) => void;
  receipts: Paged<CortexReceipt>;
  receiptTotal: number;
  walking: boolean;
  onWalk: () => void;
  tools: { name: string; description?: string }[];
  wiring: React.ReactNode;
  /** A save or a throw-out the catalog refused, in plain words. */
  trouble?: string | null;
  onClearTrouble?: () => void;
}

export const CORTEX_TABS: { id: CortexTab; label: string }[] = [
  { id: 'dashboard', label: 'front desk' },
  { id: 'vault', label: 'drawers' },
  { id: 'ledger', label: 'receipts' },
  { id: 'cortex', label: 'wiring' },
];

/** Cortex stores "2026-12-09 15:41:00" in UTC with no zone on it. */
export function cortexWhen(raw: string, long = false): string {
  if (!raw) return '';
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return long
    ? d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** remember_thought → "remember thought": the key tags are for reading, not for typing. */
export const cortexPlain = (s: string) => s.replace(/[_.:]+/g, ' ').trim();

const TINTS = 4;
/** The same name always gets the same colour chip. */
export function cortexTint(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % TINTS;
}

function Pager<T>({ p, total, noun }: { p: Paged<T>; total: number; noun: string }) {
  if (p.pageCount <= 1) return null;
  return (
    <div className="dk-ctg-pager">
      <button type="button" className="dk-ctg-round" aria-label="Earlier" disabled={p.page <= 1} onClick={() => p.setPage(p.page - 1)}>◂</button>
      <span>page {p.page} of {p.pageCount} · {total} {noun}</span>
      <button type="button" className="dk-ctg-round" aria-label="Later" disabled={p.page >= p.pageCount} onClick={() => p.setPage(p.page + 1)}>▸</button>
    </div>
  );
}

function FrontDesk(p: CortexDeskProps) {
  return (
    <>
      <div className="dk-ctg-lampline">
        <i className="dk-ctg-lamp" data-on={p.online || undefined} aria-hidden />
        <span>{p.online ? 'the catalog is awake' : "the catalog isn't answering"}</span>
        <button type="button" className="dk-ctg-round" aria-label="Refresh" onClick={p.onRefresh}><RefreshCw size={16} strokeWidth={2.4} /></button>
      </div>
      {!p.loaded ? <p className="dk-ctg-quiet">{p.online ? 'counting the cards…' : 'Nothing to count while it is asleep. The address and token are under wiring.'}</p> : (
        <>
          <div className="dk-ctg-dials">
            <div className="dk-ctg-dial"><b>{p.kept.toLocaleString()}</b><span>things kept</span></div>
            <div className="dk-ctg-dial"><b>{p.talks.toLocaleString()}</b><span>talks saved</span></div>
          </div>
          {p.concepts.length > 0 && (
            <>
              <p className="dk-ctg-sub">on our minds lately · tap one to look it up</p>
              <div className="dk-ctg-flags">{p.concepts.map((c, i) => <button key={i} type="button" className="dk-ctg-flag" data-tint={i % 3} onClick={() => p.onConcept(c)}>{c}</button>)}</div>
            </>
          )}
          {p.principles.length > 0 && (
            <>
              <p className="dk-ctg-sub">pinned up · the rules we keep</p>
              <div className="dk-ctg-pins">{p.principles.map((r, i) => <div key={i} className="dk-ctg-pin" data-tint={i % 2}><b>{r.name}</b>{r.description}</div>)}</div>
            </>
          )}
          {p.concepts.length === 0 && p.principles.length === 0 && <p className="dk-ctg-quiet">Nothing pinned up yet.</p>}
        </>
      )}
    </>
  );
}

function Card({ c, p }: { c: CortexCard; p: CortexDeskProps; key?: React.Key }) {
  const editing = p.editingId === c.id;
  const long = c.content.length > 200;
  const open = p.expanded.has(c.id);
  return (
    <article className="dk-ctg-card" data-edit={editing || undefined}>
      <span className="dk-ctg-ear">{c.domain || 'general'}</span>
      <span className="dk-ctg-date">{typeof c.similarity === 'number' ? `${Math.round(c.similarity * 100)}% close · ` : ''}{cortexWhen(c.created_at)}</span>
      {editing
        ? <textarea className="dk-ctg-write" aria-label="The card's writing" value={p.editText} onChange={(e) => p.onEditText(e.target.value)} rows={Math.min(14, Math.max(4, Math.ceil(p.editText.length / 34)))} />
        : <p>{open || !long ? c.content : `${c.content.slice(0, 200)}… `}{long && <button type="button" className="dk-ctg-more" onClick={() => p.onExpand(c.id)}>{open ? ' fold up ▴' : 'read on ▾'}</button>}</p>}
      <div className="dk-ctg-ft">
        {editing ? (
          <>
            <button type="button" className="dk-ctg-pill" onClick={p.onEditCancel}>never mind</button>
            <span className="dk-ctg-hole" aria-hidden><i /></span>
            <button type="button" className="dk-ctg-pill" data-go="" onClick={() => p.onEditSave(c.id)}>SAVE CARD</button>
          </>
        ) : (
          <>
            <button type="button" className="dk-ctg-round" aria-label="Edit this card" onClick={() => p.onEdit(c)}><Pencil size={16} strokeWidth={2.4} /></button>
            <span className="dk-ctg-hole" aria-hidden><i /></span>
            <button type="button" className="dk-ctg-round" aria-label="Throw this card out" onClick={() => p.onThrowOut(c.id)}><Trash2 size={16} strokeWidth={2.4} /></button>
          </>
        )}
      </div>
    </article>
  );
}

function Drawers(p: CortexDeskProps) {
  const openDrawer = p.filtered && p.drawer.trim() && !p.query.trim() ? p.drawer.trim() : '';
  return (
    <>
      <form className="dk-ctg-slip" onSubmit={(e) => { e.preventDefault(); p.onFind(); }}>
        <div className="dk-ctg-sliph"><span>CALL SLIP</span><span>{p.searching ? 'looking…' : 'fill me in'}</span></div>
        <label className="dk-ctg-blank"><span>looking for</span><input value={p.query} onChange={(e) => p.onQuery(e.target.value)} placeholder="a thought, a decision, a thing we said" /></label>
        <label className="dk-ctg-blank"><span>in drawer</span><input value={p.drawer} onChange={(e) => p.onDrawer(e.target.value)} placeholder="any drawer" /></label>
        <div className="dk-ctg-slipf">
          {p.filtered && <button type="button" className="dk-ctg-pill" onClick={p.onStartOver}>start over</button>}
          <button type="submit" className="dk-ctg-pill" data-go="" disabled={p.searching || (!p.query.trim() && !p.drawer.trim())}>FIND IT</button>
        </div>
      </form>
      {p.drawers.length > 0 && (
        <>
          <p className="dk-ctg-sub">the cabinet · tap a drawer to pull it open</p>
          <div className="dk-ctg-cab">
            {p.drawers.map((d) => (
              <button key={d.domain} type="button" className="dk-ctg-drw" data-open={openDrawer === d.domain || undefined} onClick={() => p.onOpenDrawer(d.domain)}>
                <span className="dk-ctg-plate">{d.domain}</span><i className="dk-ctg-pull" aria-hidden />{d.count > 0 && <small>{d.count} {d.count === 1 ? 'card' : 'cards'}</small>}
              </button>
            ))}
          </div>
        </>
      )}
      {p.trouble && (
        <section className="dk-win dk-ctg-oops" role="alert">
          <div className="dk-bar"><span className="dk-bar-title">uh_oh.txt</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={p.onClearTrouble}>✕</button></div>
          <p className="dk-ctg-askline">{p.trouble}</p>
        </section>
      )}
      <div className="dk-ctg-count">
        <span>{openDrawer ? `${openDrawer} · ` : p.filtered ? 'found · ' : 'every drawer · '}{p.total.toLocaleString()} {p.total === 1 ? 'card' : 'cards'}</span>
        {openDrawer && <button type="button" className="dk-ctg-pill" onClick={p.onStartOver}>close drawer</button>}
      </div>
      {p.loading || p.searching ? <p className="dk-ctg-quiet">{p.searching ? 'going through the drawers…' : 'fetching the cards…'}</p>
        : p.cards.visible.length === 0 ? <p className="dk-ctg-quiet">{p.filtered ? 'No card matches that slip.' : 'The drawers are empty.'}</p>
        : p.cards.visible.map((c) => <Card key={c.id} c={c} p={p} />)}
      <Pager p={p.cards} total={p.total} noun="cards" />
    </>
  );
}

function Receipts(p: CortexDeskProps) {
  return (
    <>
      <div className="dk-ctg-watch">
        <button type="button" className="dk-ctg-bell" disabled={p.walking} onClick={p.onWalk}><Bell size={22} strokeWidth={2.4} aria-hidden /><span>{p.walking ? 'walking…' : <>walk the<br />rounds</>}</span></button>
        <p><b>night watch</b>One of us walks the cabinet and checks the cards are where they should be.</p>
      </div>
      <div className="dk-ctg-tape">
        <div className="dk-ctg-tapeh">MEMORY RECEIPTS<br />what was touched, never what it said</div>
        {p.receipts.visible.length === 0 ? <p className="dk-ctg-quiet">No receipts yet.</p> : p.receipts.visible.map((r) => (
          <div key={r.id} className="dk-ctg-ent">
            <div><span className="dk-ctg-who" data-tint={cortexTint(r.actor)}>{r.actor}</span><b>{cortexPlain(r.action)}</b><time>{cortexWhen(r.created_at, true)}</time></div>
            {r.detail && <p>{r.detail}</p>}
          </div>
        ))}
      </div>
      <Pager p={p.receipts} total={p.receiptTotal} noun="receipts" />
    </>
  );
}

function Wiring(p: CortexDeskProps) {
  const [key, setKey] = useState<string | null>(null);
  const picked = p.tools.find((t) => t.name === key);
  return (
    <>
      <div className="dk-ctg-three">
        <div data-tint="0"><b>keeping</b>We write things down and find them again by what they mean.</div>
        <div data-tint="1"><b>drawers</b>Each topic remembers where we left off.</div>
        <div data-tint="2"><b>rules</b>What we keep deciding becomes a pinned rule.</div>
      </div>
      <p className="dk-ctg-sub">the key ring · {p.tools.length} things we can do in here · tap a key</p>
      <div className="dk-ctg-ring">
        {p.tools.map((t) => <button key={t.name} type="button" className="dk-ctg-key" data-on={key === t.name || undefined} aria-pressed={key === t.name} onClick={() => setKey(key === t.name ? null : t.name)}>{cortexPlain(t.name)}</button>)}
      </div>
      {picked && <p className="dk-ctg-says" role="status"><b>{cortexPlain(picked.name)}</b> · {picked.description || 'No note on this key.'}</p>}
    </>
  );
}

export function CortexDesk(p: CortexDeskProps) {
  const shell = React.useContext(DeskShellContext);
  const [ask, setAsk] = useState<string | null>(null);
  const withAsk: CortexDeskProps = { ...p, onThrowOut: (id) => setAsk(id) };
  const body = (
    <>
      <div className="dk-qtabs dk-xr-tabs" role="tablist" aria-label="Cortex section">
        {CORTEX_TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={p.tab === t.id} className="dk-thread-tab" data-on={p.tab === t.id} onClick={() => p.onTab(t.id)}>{t.label}</button>)}
      </div>
      <section className="dk-win dk-apps-top dk-ctg" data-desk="">
        <div className="dk-bar">
          {!p.embedded && <button type="button" className="dk-apps-back" aria-label="Back from Cortex" onClick={p.onClose}>◂</button>}
          <span className="dk-bar-title">cortex.exe</span>
          <span className="dk-dots" aria-hidden><i /><i /><i /></span>
        </div>
        <div className="dk-ctg-body">
          {p.tab === 'dashboard' ? <FrontDesk {...withAsk} /> : p.tab === 'vault' ? <Drawers {...withAsk} /> : p.tab === 'ledger' ? <Receipts {...withAsk} /> : <Wiring {...withAsk} />}
        </div>
      </section>
      {p.tab === 'cortex' && (
        <section className="dk-win dk-ctg-cfg" data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">wiring.cfg</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          {p.wiring}
        </section>
      )}
      {ask && (
        <div className="dk-gover dk-mover dk-ctg-over" data-desk="" onClick={() => setAsk(null)}>
          <section className="dk-win dk-ctg-ask" role="alertdialog" aria-label="Throw this card out?" onClick={(e) => e.stopPropagation()}>
            <div className="dk-bar"><span className="dk-bar-title">throw_out.txt</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setAsk(null)}>✕</button></div>
            <p className="dk-ctg-askline">Throw this card out? It can't be brought back.</p>
            <div className="dk-ctg-askf"><button type="button" className="dk-ctg-pill" onClick={() => setAsk(null)}>keep it</button><button type="button" className="dk-ctg-pill" data-go="" onClick={() => { const id = ask; setAsk(null); p.onThrowOut(id); }}>THROW OUT</button></div>
          </section>
        </div>
      )}
    </>
  );
  if (p.embedded || !shell) return <div className="dk-ctg-embed">{body}</div>;
  return (
    <motion.div className="dk dk-quests dk-ctg-room absolute inset-0 z-40 flex flex-col" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}>
      <div className="dk-grid-paper" aria-hidden />
      <div className="dk-apps-scroll bytelight-app-body" data-desk="">{body}</div>
      <DeskTaskbar apps={shell.dockApps.slice(0, 4)} active={shell.active} onOpenApp={shell.onOpenApp} onStart={shell.onStart} onHome={shell.onHome} badge={shell.badge} />
    </motion.div>
  );
}
