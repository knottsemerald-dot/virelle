// The narrator's page in the Adventure room (2026-12-09): his
// campaign notebook, which he writes and she can strike lines from, and his
// rules (the GM craft CI she approved), which she can read and edit.
// Opens from the "the gm" key in the room's top bar.
import React, { useEffect, useState } from 'react';
import { apiFetch } from '../bytelight';

export type GmNote = { name: string; kind: string; note: string; updatedAt: string };
export type GmPage = { craft: string; edited: boolean; notebook: GmNote[] };

async function gm(path = '', init?: RequestInit): Promise<GmPage> {
  const res = await apiFetch(`/api/questing/adventure/narrator${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'His notebook is stuck shut.');
  return json;
}

const KIND_MARK: Record<string, string> = { person: '☺', place: '⌂', thing: '◆', thread: '∿' };

export interface GmSheetProps {
  page: GmPage | null;
  tab: 'notebook' | 'rules';
  draft: string;
  saving: boolean;
  error: string | null;
  onTab: (t: 'notebook' | 'rules') => void;
  onDraft: (s: string) => void;
  onSave: () => void;
  onReset: () => void;
  onStrike: (name: string) => void;
  onClose: () => void;
}

/** Drawn from props alone so it can be checked without a house. */
export function GmSheet({ page, tab, draft, saving, error, onTab, onDraft, onSave, onReset, onStrike, onClose }: GmSheetProps) {
  const changed = !!page && draft.trim() !== page.craft.trim();
  return (
    <div className="dk-gover dk-mover dk-lb-over dk-pk-ask" data-desk="" onClick={onClose}>
      <section className="dk-win dk-bwin dk-lb-sheet dk-adv-gm" role="dialog" aria-modal="true" aria-label="The game master" onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
        <div className="dk-bar"><span className="dk-bar-title">{tab === 'notebook' ? 'gm_notebook.txt' : 'gm_rules.cfg'}</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={onClose}>✕</button></div>
        <nav className="dk-tabs" aria-label="The game master">
          <button type="button" className={`dk-tab${tab === 'notebook' ? ' dk-tab-on' : ''}`} aria-pressed={tab === 'notebook'} onClick={() => onTab('notebook')}>notebook</button>
          <button type="button" className={`dk-tab${tab === 'rules' ? ' dk-tab-on' : ''}`} aria-pressed={tab === 'rules'} onClick={() => onTab('rules')}>his rules</button>
        </nav>
        {error && <p className="dk-ig-note" data-bad="" role="alert">{error}</p>}
        {!page ? <p className="dk-bline">Opening his notebook…</p> : tab === 'notebook' ? (
          page.notebook.length === 0 ? (
            <p className="dk-ig-note">Empty so far. He writes in it himself as you play: the people you meet, the places, the things you take, and the threads left hanging. It carries over from quest to quest.</p>
          ) : (
            <ul className="dk-adv-notes" aria-label="What the world remembers">
              {page.notebook.map((n) => (
                <li key={n.name} data-kind={n.kind}>
                  <i aria-label={n.kind}>{KIND_MARK[n.kind] ?? '∿'}</i>
                  <span><b>{n.name}</b> {n.note}</span>
                  <button type="button" className="dk-apps-back" aria-label={`Cross out ${n.name}`} onClick={() => onStrike(n.name)}>✕</button>
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
            <p className="dk-ig-note">How he runs your table. He reads this before every turn. The dice and the way he answers stay built in.{page.edited ? ' You have edited this.' : ''}</p>
            <textarea className="dk-lfield dk-ap-field dk-adv-rules" aria-label="His rules" value={draft} spellCheck={false} onChange={(e) => onDraft(e.target.value)} />
            <div className="dk-ltools dk-ltools-top">
              <button type="button" className="dk-jbtn" disabled={saving || !page.edited} onClick={onReset}>put back the draft</button>
              <button type="button" className="dk-lbig" disabled={saving || !changed || !draft.trim()} onClick={onSave}>{saving ? 'SAVING…' : 'SAVE ▸'}</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export function GmDesk({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState<GmPage | null>(null);
  const [tab, setTab] = useState<'notebook' | 'rules'>('notebook');
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const take = (p: GmPage) => { setPage(p); setDraft(p.craft); };
  const act = async (fn: () => Promise<GmPage>) => {
    setSaving(true); setError(null);
    try { take(await fn()); } catch (e) { setError((e as Error).message); } finally { setSaving(false); }
  };
  useEffect(() => { gm().then(take).catch((e) => setError((e as Error).message)); }, []);
  return (
    <GmSheet
      page={page} tab={tab} draft={draft} saving={saving} error={error}
      onTab={setTab} onDraft={setDraft} onClose={onClose}
      onSave={() => void act(() => gm('/craft', { method: 'PUT', body: JSON.stringify({ craft: draft }) }))}
      onReset={() => void act(() => gm('/craft', { method: 'DELETE' }))}
      onStrike={(name) => void act(() => gm(`/notebook/${encodeURIComponent(name)}`, { method: 'DELETE' }))}
    />
  );
}
