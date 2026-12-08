// Small pure helpers for the Desktop look's Notes wall. Tested in notes-desk.test.ts.

/** "today · 9:14 pm", "yesterday", "Dec 4", or "Dec 4, 2025" for another year. */
export function noteDateLabel(timestamp: number, now: number = Date.now()): string {
  const d = new Date(timestamp);
  if (!Number.isFinite(d.getTime()) || timestamp <= 0) return '';
  const n = new Date(now);
  const dayStart = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((dayStart(n) - dayStart(d)) / 86400000);
  if (days === 0) {
    const h = d.getHours();
    return `today · ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  }
  if (days === 1) return 'yesterday';
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  return d.getFullYear() === n.getFullYear() ? `${month} ${d.getDate()}` : `${month} ${d.getDate()}, ${d.getFullYear()}`;
}

/** A note's title-strip file name: "you.txt", or the sender as "rook_bramble.txt". */
export function noteFileName(sender: string | undefined, mine: boolean): string {
  if (mine || !sender) return 'you.txt';
  const slug = sender.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `${slug || 'someone'}.txt`;
}

/** Which notes a filter keeps: 'all', 'mine', or one sender's name. */
export function keepNote(filter: string, sender: string | undefined, mine: boolean): boolean {
  if (filter === 'all') return true;
  if (filter === 'mine') return mine;
  return !mine && (sender ?? '').trim().toLowerCase() === filter.trim().toLowerCase();
}

/** Hers when it has no sender, or a sender no companion answers to. Names are matched loosely
 *  ("Rook" is the same name as "rook "), since the house signs with a display name. */
export function isOwnNote(sender: string | null | undefined, companionNames: readonly string[]): boolean {
  const who = (sender ?? '').trim().toLowerCase();
  if (!who) return true;
  return !companionNames.some((n) => (n ?? '').trim().toLowerCase() === who);
}
