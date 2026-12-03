export function geminiAllowanceStatus(
  buckets: readonly { remainingPercent: number; resetsAt: string | null }[],
  now = Date.now(),
): { state: 'available' | 'limited' | 'unknown'; resetsAt: string | null } {
  const known = buckets.filter((bucket) => Number.isFinite(bucket.remainingPercent));
  const blocked = known.filter((bucket) => bucket.remainingPercent <= 0);
  if (!blocked.length) {
    return { state: known.length && known.length === buckets.length ? 'available' : 'unknown', resetsAt: null };
  }
  const times = blocked.map((bucket) => Date.parse(bucket.resetsAt ?? ''));
  // Every exhausted window needs to reopen. An unknown or overdue
  // window needs a fresh provider reading, not a local prediction.
  const valid = times.every((time) => Number.isFinite(time) && time > 0);
  const latest = valid ? Math.max(...times) : 0;
  return { state: 'limited', resetsAt: latest > now ? new Date(latest).toISOString() : null };
}
