/**
 * Has a bird landed that this phone has not greeted yet?
 * `seen` is the phone's own note of the newest landing it already announced.
 */
export function landingNews(seen: string | null, newest: number): { play: boolean; remember: boolean } {
  const known = seen === null ? NaN : Number(seen);
  // No note yet (or a damaged one) means nothing has been greeted: any landing at all is news.
  const news = newest > (Number.isFinite(known) ? known : 0);
  return { play: news, remember: news };
}
