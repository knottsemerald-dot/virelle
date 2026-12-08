// Small pure helpers for the wakes tab in the Desktop look (Agent > wakes).

/** A new time for a bell that keeps the days it already rings on.
 *  "03:00" onto "30 2 * * 3" gives "0 3 * * 3", not an every-day bell. */
export function keepDaysCron(time: string, oldCron: string | null | undefined): string {
  const [h, m] = time.split(':');
  const hour = Number.parseInt(h, 10), min = Number.parseInt(m, 10);
  const parts = (oldCron ?? '').trim().split(/\s+/);
  const days = parts.length === 5 ? parts.slice(2) : ['*', '*', '*'];
  return [Number.isFinite(min) ? min : 0, Number.isFinite(hour) ? hour : 0, ...days].join(' ');
}

/** The bell's clock face: "5:00" + "am". A cron this cannot read shows as written. */
export function bellClock(cron: string | null | undefined): { time: string; half: string } {
  const parts = (cron ?? '').trim().split(/\s+/);
  const min = Number(parts[0]), hour = Number(parts[1]);
  if (parts.length < 2 || !Number.isInteger(min) || !Number.isInteger(hour)) return { time: cron || '—', half: '' };
  return { time: `${hour % 12 === 0 ? 12 : hour % 12}:${String(min).padStart(2, '0')}`, half: hour < 12 ? 'am' : 'pm' };
}

const DAY_NAMES = ['sundays', 'mondays', 'tuesdays', 'wednesdays', 'thursdays', 'fridays', 'saturdays'];

/** Which days a bell rings, in plain words; null when it rings every day. */
export function bellDays(cron: string | null | undefined): string | null {
  const parts = (cron ?? '').trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [, , dom, month, dow] = parts;
  if (dom === '*' && month === '*' && dow === '*') return null;
  if (month === '*' && dow === '*') {
    if (dom === '*/2') return 'every other night';
    const step = /^\*\/(\d+)$/.exec(dom);
    if (step) return `every ${step[1]} days`;
    if (/^\d+$/.test(dom)) return `day ${dom} of the month`;
  }
  if (dom === '*' && month === '*') {
    if (dow === '1-5') return 'weekdays';
    if (dow === '0,6' || dow === '6,0') return 'weekends';
    const list = dow.split(',');
    if (list.every((d) => /^[0-7]$/.test(d))) return list.map((d) => DAY_NAMES[Number(d) % 7]).join(' and ');
  }
  return 'certain days';
}

/** An hour on the spontaneous window: 9 -> "9 am", 22 -> "10 pm", 24 -> "midnight", 26 -> "2 am, next day". */
export function hourLabel(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  const base = h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}`;
  return hour > 24 ? `${base}, next day` : base;
}

/** Is this hour of the day (0-23) inside a window that may run past midnight (end up to 30)? */
export function hourLit(hour: number, start: number, end: number): boolean {
  return (hour >= start && hour < end) || (hour + 24 >= start && hour + 24 < end);
}

function clockWords(hhmm: unknown): string {
  const [h, m] = String(hhmm ?? '').split(':').map((x) => Number.parseInt(x, 10));
  if (!Number.isFinite(h)) return String(hhmm ?? '');
  return `${h % 12 === 0 ? 12 : h % 12}:${String(Number.isFinite(m) ? m : 0).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** What sets a trigger off, in plain words. */
export function plainConditions(json: string): string {
  try {
    const list = JSON.parse(json) as Array<Record<string, unknown>>;
    if (!Array.isArray(list) || list.length === 0) return 'no condition';
    return list.map((c) => {
      switch (c.type) {
        case 'presence_state': return `while you're ${String(c.state)}`;
        case 'presence_transition': return `when you go from ${String(c.from)} to ${String(c.to)}`;
        case 'agent_free': return "when we're free";
        case 'time_window': return c.before ? `between ${clockWords(c.after)} and ${clockWords(c.before)}` : `after ${clockWords(c.after)}`;
        case 'routine_missing': return `if ${String(c.routine)} isn't done by ${clockWords(`${String(c.after_hour)}:00`)}`;
        default: return JSON.stringify(c);
      }
    }).join(', ');
  } catch {
    return json;
  }
}
