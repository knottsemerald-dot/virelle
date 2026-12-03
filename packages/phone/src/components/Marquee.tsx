// A one-line label that, when it is too long for its row, waits, slides to
// its end, and holds there; onNeed reports how long that takes so a rotating
// slide can stay up until it has been read. Moved out of HomeWidgets so the
// chat-header status strip can use it too.
import React, { useEffect, useRef, useState } from 'react';

export function Marquee({ children, className, style, onNeed }: { children: React.ReactNode; className?: string; style?: React.CSSProperties; onNeed?: (ms: number) => void }) {
  const outer = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const over = i.scrollWidth - o.clientWidth;
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (over <= 2 || still || typeof i.animate !== 'function') { setScrolls(false); onNeed?.(0); return; }
    setScrolls(true);
    const wait = 1200;
    const travel = Math.max(1500, over * 28);
    const hold = 1000;
    const total = wait + travel + hold;
    onNeed?.(total);
    const run = i.animate(
      [
        { transform: 'translateX(0)', offset: 0 },
        { transform: 'translateX(0)', offset: wait / total },
        { transform: `translateX(-${over}px)`, offset: (wait + travel) / total },
        { transform: `translateX(-${over}px)`, offset: 1 },
      ],
      { duration: total, easing: 'linear', fill: 'forwards' },
    );
    return () => run.cancel();
  }, [children]);
  return (
    <span ref={outer} className={`block overflow-hidden whitespace-nowrap ${scrolls ? '' : 'truncate'} ${className || ''}`} style={style}>
      <span ref={inner} className="inline-block">{children}</span>
    </span>
  );
}
