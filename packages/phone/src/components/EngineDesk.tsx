// engine.exe — the Desktop look's "model for this thread" sheet. Draw-only: ModelPill keeps every
// piece of state and every handler; this file just lays them out as desk
// pieces — round who-stickers, lane cartridges, a thinking fader, a model
// drawer grouped starred-first then by family, and a washi-tape reset.
import React, { useEffect, useRef } from 'react';
import { Star, Loader2 } from 'lucide-react';
import type { ThinkingEffort } from '@bytelight/shared';

export interface EngineDeskModel { key: string; id: string; name: string; fav: boolean; current: boolean }
export interface EngineDeskProps {
  title: string;
  subtitle: string;
  targets: Array<{ id: string; label: string }>;
  target: string;
  onTarget: (id: string) => void;
  note?: string | null;
  lanes: Array<{ id: string; label: string; enabled: boolean; hint?: string }>;
  lane: string;
  onLane: (id: string) => void;
  efforts: ThinkingEffort[];
  effort: ThinkingEffort;
  onEffort: (e: ThinkingEffort, commit: boolean) => void;
  models: EngineDeskModel[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  onPick: (id: string) => void;
  onFav: (key: string) => void;
  busy: boolean;
  error: string | null;
  resetLabel: string | null;
  onReset: () => void;
  onClose: () => void;
}

const TICK: Record<string, string> = { auto: 'auto', none: 'none', minimal: 'min', low: 'low', medium: 'med', high: 'high', xhigh: 'x-high', max: 'max' };

/** Initials for a who-sticker: "Ivy & Rook" → "I&R", "Ivy" → "I". */
export function stickerInitials(label: string): string {
  const parts = label.split('&').map((p) => p.trim()).filter(Boolean);
  return parts.map((p) => p.charAt(0).toUpperCase()).join('&') || '?';
}

/** Drawer groups: starred first, then by the first word of the name (Fable, Opus…). */
export function groupModels(models: EngineDeskModel[]): Array<{ name: string; rows: EngineDeskModel[] }> {
  const starred = models.filter((m) => m.fav);
  const fams = new Map<string, EngineDeskModel[]>();
  for (const m of models) {
    if (m.fav) continue;
    const fam = (m.name.split(/[\s-]/)[0] || 'other').toLowerCase();
    fams.set(fam, [...(fams.get(fam) || []), m]);
  }
  const out = starred.length ? [{ name: 'starred', rows: starred }] : [];
  for (const [name, rows] of fams) out.push({ name, rows });
  return out;
}

export function EngineDesk(p: EngineDeskProps) {
  const idx = Math.max(0, p.efforts.indexOf(p.effort));
  const pct = p.efforts.length > 1 ? (idx / (p.efforts.length - 1)) * 100 : 0;
  const onLaneRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { onLaneRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); }, [p.lane]);

  return (
    <div className="dk-eng" data-desk>
      <div className="dk-bar dk-eng-bar">
        <span className="dk-eng-title">{p.title}</span>
        <button type="button" className="dk-eng-x" onClick={p.onClose} aria-label="Close">✕</button>
      </div>
      <div className="dk-eng-body">
        <div className="dk-eng-sub">{p.subtitle}</div>

        {p.targets.length > 1 && (
          <section className="dk-eng-sec">
            <div className="dk-eng-lab">who's wired in</div>
            <div className="dk-eng-who">
              {p.targets.map((t) => (
                <button key={t.id} type="button" className="dk-eng-stk" data-on={p.target === t.id || undefined} onClick={() => p.onTarget(t.id)}>
                  <span className="dk-eng-face" data-two={t.label.includes('&') || undefined}>{stickerInitials(t.label)}</span>
                  <span className="dk-eng-name">{t.label.includes('&') ? 'both' : t.label}</span>
                </button>
              ))}
            </div>
            {p.note && <p className="dk-eng-note">{p.note}</p>}
          </section>
        )}

        <section className="dk-eng-sec">
          <div className="dk-eng-lab">cartridge</div>
          <div className="dk-eng-carts">
            {p.lanes.map((l, i) => (
              <button
                key={l.id}
                ref={p.lane === l.id ? onLaneRef : undefined}
                type="button"
                className="dk-eng-cart"
                data-tone={i % 4}
                data-on={p.lane === l.id || undefined}
                disabled={!l.enabled}
                title={l.hint}
                onClick={() => p.onLane(l.id)}
              >
                <span className="dk-eng-label" />
                <span className="dk-eng-cname">{l.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="dk-eng-sec">
          <div className="dk-eng-lab">thinking</div>
          <div className="dk-eng-fader">
            <div className="dk-eng-track" />
            <div className="dk-eng-knob" style={{ left: `${pct}%` }} />
            <input
              type="range"
              min={0}
              max={p.efforts.length - 1}
              step={1}
              value={idx}
              aria-label="Thinking"
              aria-valuetext={TICK[p.effort] ?? p.effort}
              onChange={(e) => p.onEffort(p.efforts[Number(e.target.value)], false)}
              onPointerUp={(e) => p.onEffort(p.efforts[Number((e.target as HTMLInputElement).value)], true)}
              onKeyUp={(e) => p.onEffort(p.efforts[Number((e.target as HTMLInputElement).value)], true)}
            />
          </div>
          <div className="dk-eng-ticks">
            {p.efforts.map((e) => (
              <button key={e} type="button" data-on={e === p.effort || undefined} onClick={() => p.onEffort(e, true)}>{TICK[e] ?? e}</button>
            ))}
          </div>
        </section>

        {p.error && <div className="dk-eng-err">{p.error}</div>}

        <div className="dk-eng-drawer">
          {p.loading && <div className="dk-eng-empty"><Loader2 size={14} className="animate-spin" /> loading models…</div>}
          {p.failed && !p.loading && <button type="button" className="dk-eng-empty" onClick={p.onRetry}>couldn't load models. tap to retry</button>}
          {!p.loading && !p.failed && p.models.length === 0 && <div className="dk-eng-empty">no models in this cartridge</div>}
          {groupModels(p.models).map((g) => (
            <React.Fragment key={g.name}>
              <div className="dk-eng-group">{g.name}</div>
              {g.rows.map((m) => (
                <div key={m.key} className="dk-eng-row" data-on={m.current || undefined}>
                  <button type="button" className="dk-eng-star" onClick={() => p.onFav(m.key)} aria-label={m.fav ? 'Unstar' : 'Star'}>
                    <Star size={17} strokeWidth={2.2} fill={m.fav ? 'currentColor' : 'none'} />
                  </button>
                  <button type="button" className="dk-eng-pick" disabled={p.busy} onClick={() => p.onPick(m.id)}>
                    <span className="dk-eng-mname">{m.name}</span>
                    {m.current && <span className="dk-eng-tag">running</span>}
                  </button>
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>

        {p.resetLabel && (
          <button type="button" className="dk-eng-tape" disabled={p.busy} onClick={p.onReset}>↻ {p.resetLabel}</button>
        )}
      </div>
    </div>
  );
}
