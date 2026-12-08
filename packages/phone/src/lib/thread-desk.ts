// The threads drawer in the Desktop look (her design, 2026-12-08).

/** When a thread was last touched, short: "9:08 am" today, "yest", a weekday this week, else "Nov 27". */
export function threadWhen(iso: string | null, now: Date = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  if (days === 1) return 'yest';
  if (days < 7) return d.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export interface PreviewFace { id: string; display_name: string; avatar_url: string | null; color: string | null; emoji: string | null }

/** A preview that opens with a companion's mark gets that companion's face instead of the emoji;
 *  any other leading emoji is dropped, since the drawer draws no stock emoji. */
export function previewSpeaker<T extends PreviewFace>(preview: string, companions: T[] = []): { face: T | null; text: string } {
  const trimmed = preview.trimStart();
  for (const c of companions) {
    if (c.emoji && trimmed.startsWith(c.emoji)) return { face: c, text: trimmed.slice(c.emoji.length).replace(/^️?\s*/, '') };
  }
  return { face: null, text: trimmed.replace(/^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation})️?\s*/u, '') };
}

/** The tile on each thread: its first letter or digit. */
export function threadInitial(name: string): string {
  const m = name.match(/[\p{L}\p{N}]/u);
  return m ? m[0].toUpperCase() : '·';
}
