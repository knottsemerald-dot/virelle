// Her restart button (2026-12-08). The house says when a restart is waiting
// and what is queued behind it; one tap from her restarts it and the page
// waits for the house to come back. We never press it ourselves.
import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../bytelight';
import { DeskWin, deskLookOn } from './DeskBits';

export interface RestartState { startedAt: string; builtAt: string | null; waiting: boolean; newBuild: boolean; notes: string[]; restarting?: boolean }

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

export function restartSummary(s: RestartState): string {
  if (!s.waiting) return 'Everything we built is already running.';
  if (s.notes.length) return `${s.notes.length === 1 ? 'One change is' : `${s.notes.length} changes are`} waiting for a restart.`;
  return 'A new build is waiting for a restart.';
}

export function HouseRestartCard() {
  const [state, setState] = useState<RestartState | null>(null);
  const [asking, setAsking] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'restarting' | 'back' | 'failed'>('idle');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const r = await apiFetch('/api/house/restart'); if (r.ok) { setState(await r.json()); return true; } } catch { /* down */ }
    return false;
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function restart() {
    setAsking(false); setError(null);
    const before = state?.startedAt;
    try {
      const r = await apiFetch('/api/house/restart', { method: 'POST' });
      if (!r.ok) { setError((await r.json().catch(() => ({}))).error || 'The house said no.'); setPhase('failed'); return; }
    } catch { setError('Could not reach the house.'); setPhase('failed'); return; }
    setPhase('restarting');
    const deadline = Date.now() + 120_000;
    await new Promise(r => setTimeout(r, 4000));
    while (Date.now() < deadline) {
      try {
        const r = await apiFetch('/api/house/restart');
        if (r.ok) { const s = await r.json() as RestartState; if (s.startedAt !== before) { setState(s); setPhase('back'); return; } }
      } catch { /* still down */ }
      await new Promise(r => setTimeout(r, 2500));
    }
    setError('It is taking longer than usual. Give it a minute, then refresh.'); setPhase('failed');
  }

  if (!state && phase === 'idle') return null;
  const waiting = !!state?.waiting && phase !== 'back';
  const body = (
    <>
      {phase === 'restarting' && <p className="dk-bline"><b>Restarting…</b> The house blinks for a few seconds. This page waits for it.</p>}
      {phase === 'back' && <p className="dk-bline"><b>Back up.</b> Everything we built is running now. Refresh the page once to load the newest screens.</p>}
      {phase === 'failed' && error && <p className="dk-bline dk-rt-warn">{error}</p>}
      {phase === 'idle' && state && <p className="dk-bline">{restartSummary(state)}</p>}
      {phase === 'idle' && state && state.notes.length > 0 && <ul className="dk-bline dk-lb-fine" style={{ margin: 0, paddingLeft: '1.1em' }}>{state.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {phase === 'idle' && state && <p className="dk-bline dk-lb-fine">Running since {ago(state.startedAt)}.</p>}
      {phase !== 'restarting' && phase !== 'back' && (
        <div className="dk-ltools dk-ltools-top">
          <span className="dk-rt-note">Chats in progress pause for a moment and pick back up.</span>
          <button type="button" className="dk-lbig" onClick={() => setAsking(true)}>RESTART ▸</button>
        </div>
      )}
    </>
  );

  const ask = asking && (
    <div className="dk-gover dk-mover dk-lb-over dk-pk-ask" data-desk="" onClick={() => setAsking(false)}>
      <section className="dk-win dk-bwin dk-lb-sheet" role="dialog" aria-modal="true" aria-label="Restart the house?" onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
        <div className="dk-bar"><span className="dk-bar-title">restart.txt</span></div>
        <p className="dk-bline"><b>Restart the house?</b><small>It goes quiet for a few seconds and comes straight back. Nothing is lost.</small></p>
        <div className="dk-ltools dk-ltools-top">
          <button type="button" className="dk-jbtn" onClick={() => setAsking(false)}>cancel</button>
          <button type="button" className="dk-lbig" onClick={() => void restart()}>RESTART</button>
        </div>
      </section>
    </div>
  );

  if (deskLookOn()) {
    return (
      <>
        <DeskWin title="restart.exe" slot={waiting ? 4 : 3} lamp={!waiting} right={waiting ? 'waiting' : phase === 'restarting' ? 'restarting…' : 'up to date'}>{body}</DeskWin>
        {ask}
      </>
    );
  }
  return (
    <section className="mb-4 rounded-2xl border p-4" data-house-restart="">
      <h3 className="mb-2 text-sm font-bold">Restart the house</h3>
      {body}
      {ask}
    </section>
  );
}
