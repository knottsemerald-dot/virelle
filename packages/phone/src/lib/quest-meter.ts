// The save-file meter on the desktop Quests page. A reward vault is sealed each
// time one Life Wheel category levels up, so "XP to the next vault" is the
// category that is closest to its next level.
export interface MeterCategory { id: string; current: number; needed: number }

export function nextVault<T extends MeterCategory>(categories: T[]): { id: T['id']; left: number; current: number; needed: number } | null {
  let best: { id: T['id']; left: number; current: number; needed: number } | null = null;
  for (const c of categories) {
    if (!(c.needed > 0)) continue;
    const left = Math.max(0, c.needed - c.current);
    if (!best || left < best.left) best = { id: c.id, left, current: c.current, needed: c.needed };
  }
  return best;
}

/** How many of the meter's segments are lit: none at zero, never all until it is full. */
export function meterFill(current: number, needed: number, segments = 12): number {
  if (!(needed > 0) || !(current > 0)) return 0;
  if (current >= needed) return segments;
  return Math.max(1, Math.min(segments - 1, Math.floor((current / needed) * segments)));
}
