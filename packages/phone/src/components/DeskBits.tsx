// Small shared pieces for rooms drawn in the Desktop look: a titled window,
// a name/value row, and a block meter. Styles live at the end of DesktopSkin.css.
import React from 'react';

/** True when the Desktop look is on. For pieces that cannot reach DeskShellContext (and false wherever there is no page, as in tests). */
export const deskLookOn = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('dk-on');

/** Bar colours from the dealt palette, by slot (0-7). */
export function deskBar(slot: number): React.CSSProperties {
  const n = ((slot % 8) + 8) % 8;
  return { ['--dk-bar' as string]: `var(--dk-bar-${n})`, ['--dk-on-bar' as string]: `var(--dk-on-bar-${n})` };
}

export function DeskWin({ title, right, slot, tilt, className, style, children, dots, lamp }: {
  title: string;
  /** Small text or a control at the right end of the title bar. */
  right?: React.ReactNode;
  slot?: number;
  /** 0-2 sets the window a little crooked (follows the crooked-popups switch). */
  tilt?: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  /** The three little title-bar buttons. Default: shown unless `right` holds a control (a button, a close ✕). */
  dots?: boolean;
  /** A status lamp before the name: true = lit green, false = unlit. Omit for no lamp. */
  lamp?: boolean;
}) {
  const plainRight = right === undefined || right === null || right === false || typeof right === 'string' || typeof right === 'number';
  const showDots = dots ?? plainRight;
  return (
    <section className={`dk-win dk-bwin${className ? ` ${className}` : ''}`} data-tilt={tilt === undefined ? undefined : tilt % 3} style={{ ...(slot === undefined ? null : deskBar(slot)), ...style }}>
      <div className="dk-bar">{lamp !== undefined && <i className="dk-lamp" data-on={lamp || undefined} aria-hidden />}<span className="dk-bar-title">{title}</span>{right !== undefined && right !== null && right !== false && <span className="dk-apps-count">{right}</span>}{showDots && <span className="dk-dots" aria-hidden><i /><i /><i /></span>}</div>
      {children}
    </section>
  );
}

export function DeskKV({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="dk-kv"><span>{k}</span><span>{children}</span></div>;
}

/** A row of blocks, `lit` of them filled. */
export function DeskMeter({ percent, blocks = 10, small = false, label }: { percent: number; blocks?: number; small?: boolean; label?: string }) {
  const lit = meterBlocks(percent, blocks);
  return <div className="dk-bmeter" data-small={small || undefined} role="img" aria-label={label ?? `${Math.round(percent)} percent`}>{Array.from({ length: blocks }, (_, i) => <i key={i} data-on={i < lit || undefined} />)}</div>;
}

/** How many of `blocks` a percentage lights. Anything above zero lights one. */
export function meterBlocks(percent: number, blocks = 10): number {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  return p === 0 ? 0 : Math.max(1, Math.round((p / 100) * blocks));
}

/** Text as a file name: "Night Watch: Settings held" -> "night_watch_settings_held". */
export function deskSlug(text: string, max = 24): string {
  return (text || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, max).replace(/_+$/, '');
}
