// Small pure helper for the Desktop look's Studio. Tested in studio-desk.test.ts.

/** A tiny outline of a picture shape for its chip, from dims like "1024×1536". Longest side is 14px. */
export function shapeOutline(dims: string | undefined): { width: number; height: number } | null {
  const m = /^(\d+)\s*[×x]\s*(\d+)$/.exec((dims || '').trim());
  if (!m) return null;
  const w = Number(m[1]), h = Number(m[2]);
  if (!(w > 0 && h > 0)) return null;
  const k = 14 / Math.max(w, h);
  return { width: Math.max(5, Math.round(w * k)), height: Math.max(5, Math.round(h * k)) };
}
