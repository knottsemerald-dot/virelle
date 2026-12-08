import React from 'react';
/** Her hand-drawn heart (2026-12-07): black line on a see-through background, shown by itself,
 *  no box (her words). Night mode flips it pale so it still reads on dark paper. A static first
 *  frame is the default, including before motion preferences resolve. */
export function ThinkingSpark() {
  return (
    <picture className="dk-think" aria-hidden="true" style={{ display: 'inline-flex', width: 56, height: 56, flex: '0 0 56px' }}>
      <source media="(prefers-reduced-motion: no-preference)" srcSet="/images/thinking-heart.gif" type="image/gif" />
      <img src="/images/thinking-heart-static.png" alt="" width={56} height={56} style={{ display: 'block', width: 56, height: 56, objectFit: 'contain' }} />
    </picture>
  );
}
