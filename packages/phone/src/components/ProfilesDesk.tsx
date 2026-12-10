// Settings → profiles in the Desktop look (2026-12-09):
// one lanyard ID badge per identity. This file only draws; ProfilesPanel keeps
// the state, the uploads and the save.
import React, { useState } from 'react';
import type { Profiles } from '../bytelight';
import { deskSlug } from './DeskBits';
import { COMPANION_MARKS } from '../lib/companion-marks';

export interface ProfilesDeskProps {
  keys: string[];
  draft: Profiles;
  /** How many badges differ from what is saved. */
  changed: number;
  uploading: string | null;
  saving: boolean;
  saved: boolean;
  /** A failure worth its own window (upload or save), or null. */
  trouble: string | null;
  clearTrouble: () => void;
  setName: (key: string, name: string) => void;
  setMark: (key: string, mark: string) => void;
  pickPhoto: (key: string, file: File) => void;
  removePhoto: (key: string) => void;
  undo: () => void;
  save: () => void;
  /** She is walking away with unsaved badges. */
  leaving: boolean;
  keepEditing: () => void;
  discardAndGo: () => void;
  saveAndGo: () => void;
  /** For the checks: open one of the little windows from the start. */
  startLittle?: { kind: 'mark' | 'remove'; key: string };
}

/** The file name on a badge's bar. */
export function badgeFile(key: string, name: string): string {
  if (key === 'user') return 'you.badge';
  if (key === 'fallback') return 'narrator.badge';
  return `${deskSlug(name, 16) || deskSlug(key, 16) || 'someone'}.badge`;
}
/** The little word that says whose badge this is. */
export function badgeRole(key: string): string {
  return key === 'user' ? 'you' : key === 'fallback' ? 'narration' : 'lives here';
}

function Over({ file, label, onClose, children }: { file: string; label: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="dk-gover dk-mover dk-lb-over dk-pk-ask dk-co-over" data-desk="" onClick={onClose}>
      <section className="dk-win dk-bwin dk-lb-sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
        <div className="dk-bar"><span className="dk-bar-title">{file}</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={onClose}>✕</button></div>
        {children}
      </section>
    </div>
  );
}

export function ProfilesDesk(p: ProfilesDeskProps) {
  const [little, setLittle] = useState<{ kind: 'mark' | 'remove'; key: string } | null>(p.startLittle ?? null);
  const [typed, setTyped] = useState('');
  const who = (key: string) => (key === 'user' ? 'your' : key === 'fallback' ? "the narrator's" : `${p.draft[key]?.name || key}'s`);
  const target = little ? p.draft[little.key] : null;
  return (
    <div className="dk-pb-room" data-desk="">
      <section className="dk-win dk-bwin dk-pb-top" style={{ ['--dk-bar' as string]: 'var(--dk-bar-3)', ['--dk-on-bar' as string]: 'var(--dk-on-bar-3)' }}>
        <div className="dk-bar"><span className="dk-bar-title">badges/</span><span className="dk-apps-count">{p.keys.length} {p.keys.length === 1 ? 'badge' : 'badges'}</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
        <p className="dk-bline">A name, a photo and a mark for each of us and for you. The photo shows on chat bubbles. The mark stands in when there is no photo.</p>
      </section>

      {p.keys.map((key, i) => {
        const e = p.draft[key];
        const file = badgeFile(key, e.name);
        const busy = p.uploading === key;
        const slot = (i % 5) + 1;
        return (
          <section key={key} className="dk-win dk-bwin dk-pb" data-tilt={i % 2} style={{ ['--dk-bar' as string]: `var(--dk-bar-${slot})`, ['--dk-on-bar' as string]: `var(--dk-on-bar-${slot})` }}>
            <i className="dk-pb-hole" aria-hidden />
            <div className="dk-bar"><span className="dk-bar-title">{file}</span><span className="dk-pill">{badgeRole(key)}</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
            <div className="dk-pb-body">
              <label className="dk-pb-snap" data-busy={busy || undefined}>
                <span className="dk-pb-ph" data-empty={!e.image || undefined}>
                  {busy ? <em>developing…</em> : e.image ? <img src={e.image} alt="" /> : <b aria-hidden>{e.emoji || '•'}</b>}
                </span>
                <span className="dk-pb-cap">{busy ? 'one moment' : e.image ? 'replace photo ▸' : 'add a photo ▸'}</span>
                <input type="file" accept="image/*" hidden disabled={busy} aria-label={`${e.image ? 'Replace' : 'Add'} ${who(key)} photo`} onChange={(ev) => { const f = ev.target.files?.[0]; if (f) p.pickPhoto(key, f); ev.target.value = ''; }} />
              </label>
              <div className="dk-pb-side">
                <label className="dk-pb-name"><small>name</small><input value={e.name} maxLength={60} aria-label={`${who(key)} name`} onChange={(ev) => p.setName(key, ev.target.value)} /></label>
                <div className="dk-pb-mark"><span className="dk-pb-tile" aria-hidden>{e.emoji || '•'}</span><span><small>mark</small><button type="button" className="dk-rbtn" aria-label={`Change ${who(key)} mark`} onClick={() => { setTyped(''); setLittle({ kind: 'mark', key }); }}>change ▸</button></span></div>
                {e.image && !busy && <button type="button" className="dk-rbtn dk-pb-rm" onClick={() => setLittle({ kind: 'remove', key })}>remove photo</button>}
                {key === 'fallback' && <small className="dk-pb-note">The voice for lines nobody in particular says.</small>}
                {!e.image && key !== 'fallback' && <small className="dk-pb-note">No photo yet, so the mark shows in chat.</small>}
              </div>
            </div>
          </section>
        );
      })}

      <div className="dk-pb-save">
        {p.saved && !p.changed && <span className="dk-pill" data-on="" role="status">saved ✓</span>}
        {p.changed > 0 && <span className="dk-pill" data-warn="">{p.changed} unsaved</span>}
        <button type="button" className="dk-rbtn" disabled={!p.changed || p.saving} onClick={p.undo}>undo changes</button>
        <button type="button" className="dk-lbig" disabled={!p.changed || p.saving} onClick={p.save}>{p.saving ? 'SAVING…' : 'SAVE BADGES ▸'}</button>
      </div>

      {little?.kind === 'mark' && target && (
        <Over file="pick_a_mark.txt" label="Pick a mark" onClose={() => setLittle(null)}>
          <div className="dk-co-marks">{COMPANION_MARKS.map((m) => <button key={m} type="button" aria-pressed={m === target.emoji} data-on={m === target.emoji || undefined} onClick={() => { p.setMark(little.key, m); setLittle(null); }}>{m}</button>)}</div>
          <div className="dk-pb-type"><small>or type one</small><input value={typed} maxLength={6} aria-label="Type a mark" placeholder="any mark you like" onChange={(ev) => setTyped(ev.target.value)} /></div>
          <div className="dk-ltools dk-ltools-top"><button type="button" className="dk-jbtn" onClick={() => setLittle(null)}>cancel</button><button type="button" className="dk-lbig" disabled={!typed.trim()} onClick={() => { p.setMark(little.key, typed.trim()); setLittle(null); }}>DONE</button></div>
        </Over>
      )}
      {little?.kind === 'remove' && target && (
        <Over file="remove_photo.txt" label="Remove this photo?" onClose={() => setLittle(null)}>
          <p className="dk-bline">Take this photo off the badge? The mark will show in chat until you add another.</p>
          <div className="dk-ltools dk-ltools-top"><button type="button" className="dk-lbig" onClick={() => setLittle(null)}>KEEP IT</button><button type="button" className="dk-jbtn" onClick={() => { p.removePhoto(little.key); setLittle(null); }}>remove</button></div>
        </Over>
      )}
      {p.trouble && (
        <Over file="uh_oh.txt" label="Something went wrong" onClose={p.clearTrouble}>
          <p className="dk-bline" role="alert">{p.trouble}</p>
        </Over>
      )}
      {p.leaving && (
        <Over file="unsaved.txt" label="Unsaved badges" onClose={p.keepEditing}>
          <p className="dk-bline">You changed {p.changed} {p.changed === 1 ? 'badge' : 'badges'} and haven't saved. Leave anyway?</p>
          <div className="dk-ltools dk-ltools-top"><button type="button" className="dk-jbtn" onClick={p.keepEditing}>keep editing</button><button type="button" className="dk-jbtn" onClick={p.discardAndGo}>discard</button><button type="button" className="dk-lbig" disabled={p.saving} onClick={p.saveAndGo}>{p.saving ? 'SAVING…' : 'SAVE ▸'}</button></div>
        </Over>
      )}
    </div>
  );
}
