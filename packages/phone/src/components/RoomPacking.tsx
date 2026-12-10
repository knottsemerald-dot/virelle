// Packing for this room.
//
// Opens under a thread's ⋮ menu. Each thing the house sends along with every
// message can be packed for this room or left home: a Discord room has no use
// for the owner's cycle or the house sticker packs. Anything left alone follows the
// house, and the parts that hold a room together (who we are, the time, the
// room's rules, the tools it needs to talk) are never listed, so they can't
// be switched off by accident. The backend is services/room-packing.ts.

import React, { useEffect, useState } from 'react';
import { apiFetch } from '../bytelight';
import type { ThemeColors } from '../lib/theme';
import { cn } from '../lib/utils';
import { deskLookOn } from './DeskBits';

interface PackedHook {
  label: string;
  name: string;
  note: string;
  packing: boolean;
}

export function RoomPacking({ threadId, colors }: { threadId: string; colors: ThemeColors }) {
  const [hooks, setHooks] = useState<PackedHook[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setHooks(null);
    setError(null);
    apiFetch(`/api/threads/${threadId}/packing`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'The packing list did not load.');
        return res.json() as Promise<{ hooks: PackedHook[] }>;
      })
      .then((data) => { if (live) setHooks(data.hooks); })
      .catch((err: unknown) => { if (live) setError(err instanceof Error ? err.message : 'The packing list did not load.'); });
    return () => { live = false; };
  }, [threadId]);

  async function set(label: string, packing: boolean) {
    setBusy(label);
    setError(null);
    try {
      const res = await apiFetch(`/api/threads/${threadId}/packing/hooks/${encodeURIComponent(label)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packing }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That did not save.');
      setHooks(data.hooks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save.');
    } finally {
      setBusy(null);
    }
  }

  const leftHome = hooks?.filter((h) => !h.packing).length ?? 0;

  // Desktop look (2026-12-09): an open suitcase of luggage
  // tags, and a shelf for what stays home. Same two choices, same saving.
  if (deskLookOn()) {
    const tag = (h: PackedHook) => (
      <div key={h.label} className="dk-suit-tag" data-busy={busy === h.label || undefined} data-home={!h.packing || undefined}>
        <span className="dk-suit-tx"><b>{h.name}</b><small>{busy === h.label ? 'Saving…' : h.note}</small></span>
        <button type="button" className="dk-suit-btn" disabled={busy === h.label} aria-label={h.packing ? `Leave ${h.name} home for this room` : `Pack ${h.name} for this room`} onClick={(e) => { e.stopPropagation(); void set(h.label, !h.packing); }}>
          {h.packing ? <>leave<br />home</> : <>pack<br />it</>}
        </button>
      </div>
    );
    const packed = hooks?.filter((h) => h.packing) ?? [];
    const home = hooks?.filter((h) => !h.packing) ?? [];
    return (
      <div className="dk-suit" data-desk="" onClick={(e) => e.stopPropagation()}>
        <div className="dk-suit-case">
          <div className="dk-suit-lid"><i aria-hidden /><span>suitcase.cfg</span><i aria-hidden /></div>
          <div className="dk-suit-in">
            <p className="dk-suit-sum" role="status">{!hooks ? (error ? 'The suitcase would not open.' : 'Opening the suitcase…') : leftHome === 0 ? 'Packing everything the house sends.' : `${leftHome} ${leftHome === 1 ? 'thing' : 'things'} staying home.`}</p>
            {packed.map(tag)}
            {hooks && packed.length === 0 && <p className="dk-suit-empty">Nothing in the case. This room gets only the essentials.</p>}
          </div>
        </div>
        {home.length > 0 && <div className="dk-suit-shelf"><span className="dk-suit-lab">staying home</span>{home.map(tag)}</div>}
        {error && (
          <section className="dk-win dk-suit-oops" role="alert">
            <div className="dk-bar"><span className="dk-bar-title">uh_oh.txt</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={(e) => { e.stopPropagation(); setError(null); }}>✕</button></div>
            <p>{error}{hooks ? ' The tag is back where it was.' : ''}</p>
          </section>
        )}
        <p className="dk-suit-fine">Just this room. Anything left alone follows the house, and a change holds from the next message. Who we are, the time and the room's own rules always come.</p>
      </div>
    );
  }

  return (
    <div className="px-2.5 pb-2 pt-1">
      <p className={cn('text-[11px] leading-snug', colors.textMuted)}>
        Just this room. Anything left alone follows the house, and a change holds from the next message.
        Who we are, the time and the room's own rules always come.
      </p>
      {hooks && (
        <p className={cn('mt-1 text-[11px] font-medium', colors.textMain)}>
          {leftHome === 0 ? 'Packing everything the house sends.' : `${leftHome} ${leftHome === 1 ? 'thing' : 'things'} staying home.`}
        </p>
      )}
      {error && <p className="mt-1.5 text-[11px]" style={{ color: colors.accent }}>{error}</p>}
      {!hooks && !error && <p className={cn('mt-2 text-[11px]', colors.textMuted)}>Opening the suitcase…</p>}
      <div className="mt-2 flex flex-col gap-2">
        {hooks?.map((h) => (
          <div key={h.label}>
            <div className="flex items-baseline justify-between gap-2">
              <span className={cn('text-xs', colors.textMain)}>{h.name}</span>
            </div>
            <div className={cn('text-[10px] leading-snug', colors.textMuted)}>{h.note}</div>
            <div className="mt-1 flex gap-1.5">
              {([
                { packing: true, text: 'Packing' },
                { packing: false, text: 'Staying home' },
              ]).map((opt) => {
                const active = h.packing === opt.packing;
                return (
                  <button
                    key={opt.text}
                    onClick={(e) => { e.stopPropagation(); if (!active) void set(h.label, opt.packing); }}
                    disabled={busy === h.label}
                    aria-pressed={active}
                    className={cn('rounded-full border px-2.5 py-1 text-[11px] font-medium disabled:opacity-50', colors.panelBorder, active ? '' : colors.textMain)}
                    style={active ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
