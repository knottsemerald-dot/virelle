// Small pure helpers for the Desktop look's Journal. Tested in journal-desk.test.ts.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** An entry's title-bar file name: "ivy_dec_06.txt", or "rook_dream.zzz" for a dream. */
export function journalFileName(who: string, iso: string | null | undefined, dream: boolean): string {
  const slug = (who || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'someone';
  if (dream) return `${slug}_dream.zzz`;
  const d = iso ? new Date(iso) : null;
  if (!d || !Number.isFinite(d.getTime())) return `${slug}.txt`;
  return `${slug}_${MONTHS[d.getMonth()]}_${String(d.getDate()).padStart(2, '0')}.txt`;
}

/** Vividness 0-100 as lit blocks out of five. Anything above zero lights at least one. */
export function vividBlocks(vividness: number | null | undefined): number {
  const v = Math.max(0, Math.min(100, Number(vividness) || 0));
  return v === 0 ? 0 : Math.max(1, Math.round(v / 20));
}

/** Long enough that the entry starts folded. */
export function journalFolds(content: string | null | undefined): boolean {
  const text = content || '';
  return text.length > 280 || text.split('\n').length > 6;
}
