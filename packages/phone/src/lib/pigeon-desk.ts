// Small pure helpers for the Desktop look's Pigeon Post. Tested in pigeon-desk.test.ts.

/** A bird or loft name as a file: "Nuts" -> "nuts.brd", "The Rookery" -> "the_rookery.png". */
export function birdFileName(name: string, ext: string): string {
  const slug = (name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24).replace(/_+$/, '');
  return `${slug || 'bird'}.${ext}`;
}

/** The postmark on a letter the bird has an opinion about: its verdict on the snack, and the days home. */
export function tasteStamp(taste: { days: number; verdict: 'loved' | 'fine' | 'hated' } | null | undefined): { lines: string[]; tone: 'go' | 'plain' | 'shut' } | null {
  if (!taste) return null;
  const days = `${taste.days} DAY${taste.days === 1 ? '' : 'S'}`;
  if (taste.verdict === 'loved') return { lines: ['LOVED IT', days], tone: 'go' };
  if (taste.verdict === 'hated') return { lines: ['OFFENDED', days], tone: 'shut' };
  return { lines: ['FINE', days], tone: 'plain' };
}
