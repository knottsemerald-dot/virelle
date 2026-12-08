// Small pure helpers for the Desktop look's Letters vault. Tested in letters-desk.test.ts.

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export interface DeskLetter {
  author: string;
  recipients: string[];
  kind: string;
  title: string | null;
  seal: 'open' | 'date' | 'on_open';
  open_at: string | null;
  opened_at: string | null;
  state: 'open' | 'sealed' | 'openable' | 'opened';
}

/** "DEC 25", or "DEC 25 2027" when it is not this year. Empty for a bad date. */
export function stampDay(iso: string | null | undefined, now: Date = new Date()): string {
  const d = iso ? new Date(iso) : null;
  if (!d || !Number.isFinite(d.getTime())) return '';
  const day = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === now.getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

/** The postmark on an envelope: one or two short lines, and whether it is the one waiting on her. */
export function letterStamp(letter: DeskLetter, mine: boolean, now: Date = new Date()): { lines: string[]; tone: 'plain' | 'shut' | 'go' } {
  if (letter.state === 'open') return { lines: ['OPEN'], tone: 'plain' };
  if (letter.state === 'opened') return { lines: ['OPENED', stampDay(letter.opened_at, now)].filter(Boolean), tone: 'plain' };
  if (letter.state === 'openable') {
    if (mine) return { lines: ['YOURS', 'TO OPEN'], tone: 'go' };
    return { lines: letter.seal === 'date' ? ['THE DAY', 'HAS COME'] : ['SEALED'], tone: 'shut' };
  }
  const day = letter.seal === 'date' ? stampDay(letter.open_at, now) : '';
  return { lines: day ? ['SEALED', `TIL ${day}`] : ['SEALED'], tone: 'shut' };
}

/** A letter's window name: its title (or kind, with the writer) as a file, "three_ways_i_m_stealin.ltr". */
export function letterFileName(letter: Pick<DeskLetter, 'title' | 'kind'>, authorName: string): string {
  const slugify = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const base = letter.title?.trim() ? slugify(letter.title) : `${slugify(authorName) || 'someone'}_${slugify(letter.kind) || 'letter'}`;
  return `${(base || 'letter').slice(0, 22).replace(/_+$/, '')}.ltr`;
}

/** Which letters a filter keeps: 'all', 'to' (addressed to her), 'from' (she wrote), 'sealed' (not yet read). */
export function keepLetter(filter: string, letter: DeskLetter, ownerSlug: string): boolean {
  if (filter === 'to') return !!ownerSlug && letter.recipients.includes(ownerSlug);
  if (filter === 'from') return !!ownerSlug && letter.author === ownerSlug;
  if (filter === 'sealed') return letter.state === 'sealed' || letter.state === 'openable';
  return true;
}
