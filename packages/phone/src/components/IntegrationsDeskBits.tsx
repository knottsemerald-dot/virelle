// Pieces the Integrations room shares in the Desktop look: a wall socket, a
// striped pass card, the open/close word, a stepper and a dark strip heading.
// Styles: `.dk-ig-*` at the end of DesktopSkin.css.
import React from 'react';

export type SockState = 'on' | 'warn' | 'off';

/** A two-slot wall socket: lit when something is plugged in, yellow when it needs something, dashed when off. */
export function Sock({ state }: { state: SockState }) {
  return <i className="dk-ig-sock" data-s={state} aria-hidden />;
}

/** One row with a socket, a name, a quiet second line, and whatever sits at the right. */
export function SockRow({ state, name, sub, children }: { state: SockState; name: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="dk-sk-file dk-ig-row">
      <Sock state={state} />
      <span className="dk-sk-name"><b>{name}</b>{sub !== undefined && sub !== null && sub !== '' && <small>{sub}</small>}</span>
      {children}
    </div>
  );
}

/** A pass card: a dark stripe, a lamp, who it is for, and a button if there is one. */
export function Pass({ lamp, title, sub, tone, children }: { lamp: 'on' | 'wait' | 'off'; title: string; sub?: React.ReactNode; tone?: 'lit' | 'plain'; children?: React.ReactNode }) {
  return (
    <div className="dk-ig-pass" data-tone={tone ?? (lamp === 'off' ? 'plain' : 'lit')}>
      <div className="dk-ig-stripe" aria-hidden />
      <div className="dk-ig-passin">
        <i className="dk-lamp dk-ig-lamp" data-on={lamp === 'on' || undefined} data-wait={lamp === 'wait' || undefined} aria-hidden />
        <span className="dk-ig-passname"><b>{title}</b>{sub && <small>{sub}</small>}</span>
        {children}
      </div>
    </div>
  );
}

/** The "open ▾ / close ▴" word at the foot of a row. */
export function Fold({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return <button type="button" className="dk-wk-more" aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'} ${label}`} onClick={onClick}>{open ? 'close ▴' : 'open ▾'}</button>;
}

/** − value + */
export function Step({ value, label, onMinus, onPlus, min }: { value: string; label: string; onMinus: () => void; onPlus: () => void; min?: boolean }) {
  return (
    <span className="dk-wk-step" role="group" aria-label={label}>
      <button type="button" aria-label={`${label}: less`} disabled={min} onClick={onMinus}>−</button>
      <b>{value}</b>
      <button type="button" aria-label={`${label}: more`} onClick={onPlus}>+</button>
    </span>
  );
}

/** A dark strip that names the next few rows. */
export function Strip({ name, note }: { name: string; note?: string }) {
  return <div className="dk-pf-head"><b>{name}</b>{note && <span>{note}</span>}</div>;
}

/** Shown while a tab's first read is still out. */
export function DeskWait({ what }: { what: string }) {
  return <p className="dk-bline dk-ig-wait">Reading {what}…</p>;
}
