/** One request at a time; background tabs do no polling. A return to the
 * foreground refreshes immediately, including when an old request is pending. */
export function startVisiblePolling(
  task: () => Promise<unknown>,
  delay: () => number,
  visibility: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> = document,
  timers: Pick<typeof globalThis, 'setTimeout' | 'clearTimeout'> = globalThis,
): () => void {
  let stopped = false, busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => { if (timer !== undefined) timers.clearTimeout(timer); timer = undefined; };
  const run = async () => {
    if (stopped || visibility.hidden || busy) return;
    clear(); busy = true;
    try { await task(); } catch { /* callers own error presentation */ }
    finally {
      busy = false;
      if (!stopped && !visibility.hidden) timer = timers.setTimeout(() => { void run(); }, delay());
    }
  };
  const onVisibility = () => { clear(); if (!visibility.hidden) void run(); };
  visibility.addEventListener('visibilitychange', onVisibility);
  void run();
  return () => { stopped = true; clear(); visibility.removeEventListener('visibilitychange', onVisibility); };
}
