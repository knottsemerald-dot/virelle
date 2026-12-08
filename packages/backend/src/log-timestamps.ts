/**
 * Stamps every house log line with the time it was written.
 *
 * The process manager writes stdout/stderr to plain files with no clock on
 * them, so "when did this happen" could not be answered from the log alone.
 * Imported first by server.ts; safe to import more than once.
 */

const METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;
const MARK = Symbol.for('bytelight.logTimestamps');

/** The stamp put in front of a line: ISO time to the second, in UTC. */
export function logStamp(now: Date = new Date()): string {
  return `[${now.toISOString().slice(0, 19)}Z]`;
}

export function installLogTimestamps(
  target: Pick<Console, (typeof METHODS)[number]> = console,
  clock: () => Date = () => new Date(),
): void {
  const marked = target as unknown as Record<symbol, boolean>;
  if (marked[MARK]) return;
  marked[MARK] = true;
  for (const method of METHODS) {
    const original = target[method].bind(target);
    target[method] = (...args: unknown[]) => {
      // Keep a leading format string intact so %s / %o substitution still works.
      if (typeof args[0] === 'string') original(`${logStamp(clock())} ${args[0]}`, ...args.slice(1));
      else original(logStamp(clock()), ...args);
    };
  }
}

if (process.env.BYTELIGHT_LOG_TIMESTAMPS !== 'off' && !process.env.NODE_TEST_CONTEXT) {
  installLogTimestamps();
}
