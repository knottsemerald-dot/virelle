// The status strip in the chat header, beside the model picker (her idea,
// Dec 2 2026: once the morning paper took over the home screen there was
// nowhere left to change her status). It rotates like the old home widget:
// her own status, then each companion's line in their mood's color. A tap on
// any slide opens her status sheet.
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pencil } from 'lucide-react';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { liveOwner, moodColor, moodTag, ownerLine, PRESENCES, STATUS_SLIDE_MS, statusSlides, withAlpha } from '../lib/statuses';
import { useStatuses } from './useStatuses';
import { Marquee } from './Marquee';
import { StatusSheet } from './StatusSheet';

export interface StatusPillCompanion {
  slug: string;
  name: string;
  avatar: string | null;
  color: string | null;
}

export function StatusPill({ themeConfig, themeMode, companions = [] }: {
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  companions?: StatusPillCompanion[];
}) {
  const colors = themeConfig[themeMode];
  const snapshot = useStatuses();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [open, setOpen] = useState(false);
  const owner = liveOwner(snapshot, now);

  // Hers first, then theirs.
  const slides = useMemo(() => {
    const all = statusSlides(companions, snapshot);
    return [...all.filter((s) => s.kind === 'owner'), ...all.filter((s) => s.kind !== 'owner')];
  }, [companions, snapshot]);
  const [index, setIndex] = useState(0);
  // A line too long for the bar scrolls sideways inside it (Marquee) and
  // reports how long it needs; the slide stays up until it has been read.
  const [readMs, setReadMs] = useState(0);
  useEffect(() => {
    if (slides.length < 2 || open) return;
    const t = setTimeout(() => { setReadMs(0); setIndex((i) => i + 1); }, Math.max(STATUS_SLIDE_MS, readMs + 1200));
    return () => clearTimeout(t);
  }, [slides.length, index, open, readMs]);
  const slide = slides[index % Math.max(slides.length, 1)] ?? { kind: 'owner' as const };

  let body: React.ReactNode;
  if (slide.kind === 'owner') {
    const presence = owner ? PRESENCES.find((p) => p.id === owner.presence) : undefined;
    body = (
      <>
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: presence?.dot ?? 'transparent', border: presence ? 'none' : '1px solid currentColor' }}
        />
        <Marquee key={`owner-${index}`} className="min-w-0 flex-1" onNeed={setReadMs}>{owner ? `You · ${ownerLine(owner)}` : 'You · set your status'}</Marquee>
        <Pencil size={10} className="shrink-0 opacity-70" />
      </>
    );
  } else {
    const c = slide.companion;
    const s = slide.status;
    const tint = moodColor(s?.mood);
    body = (
      <>
        <span
          className="h-4 w-4 shrink-0 overflow-hidden rounded-full border"
          style={{ borderColor: tint || c.color || 'var(--bytelight-hairline)', boxShadow: tint ? `0 0 6px ${withAlpha(tint, 0.45)}` : undefined }}
        >
          {c.avatar && <img src={c.avatar} alt="" className="h-full w-full object-cover" />}
        </span>
        <Marquee key={`${c.slug}-${index}`} className="min-w-0 flex-1" onNeed={setReadMs}>
          <span className="font-semibold" style={{ color: 'var(--bytelight-text)' }}>{c.name}</span>
          {s?.mood && tint && <span className="ml-1.5 rounded px-1 font-bold" style={{ ...moodTag(tint), border: undefined, boxShadow: undefined }}>{s.mood}</span>}
          <span> · {s?.line || 'nothing set right now'}</span>
        </Marquee>
      </>
    );
  }

  return (
    <>
      <button
        key={index % Math.max(slides.length, 1)}
        onClick={() => setOpen(true)}
        className={cn('flex w-0 min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full border px-2.5 py-0.5 text-left text-[10px] font-medium', colors.panelBorder, colors.textMuted)}
        style={{ animation: 'status-slide-in 420ms ease-out' }}
        aria-label="Statuses — tap to edit yours"
      >
        {body}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[100]">
          <StatusSheet current={owner} onClose={() => setOpen(false)} />
        </div>,
        document.body,
      )}
    </>
  );
}
