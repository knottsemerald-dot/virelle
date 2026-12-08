// Helpers for the Library's desktop-look front page.
import { meterFill } from './quest-meter';

export interface DeskShelfBook {
  id: number;
  chapterCount: number;
  progress: { chapter: number; fraction: number; updatedAt: string } | null;
  shelf?: string;
  source?: string;
}

/** The book to hand her at the door: the one on Reading she touched most recently. Kindle notebook cards never qualify. */
export function currentRead<T extends DeskShelfBook>(books: T[] | null | undefined): T | null {
  let best: T | null = null;
  for (const b of books ?? []) {
    if (b.source === 'kindle' || !b.progress) continue;
    if ((b.shelf ?? 'reading') !== 'reading') continue;
    if (!best || b.progress.updatedAt > best.progress!.updatedAt) best = b;
  }
  return best;
}

/** Lit segments for how far through the whole book she is. */
export function bookMeter(b: DeskShelfBook, segments = 12): number {
  if (!b.progress || !(b.chapterCount > 0)) return 0;
  const done = b.progress.chapter + Math.min(1, Math.max(0, b.progress.fraction || 0));
  return meterFill(done, b.chapterCount, segments);
}

/** "Nov 28" from an ISO stamp, in her own timezone; empty when the stamp is bad. */
export function lastReadLabel(iso: string | null | undefined, locale?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(d);
}
