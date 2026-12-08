// Small pure helpers for the Command Center in the Desktop look (her approved drawing, 2026-12-07).
import { addDays, parseYmd } from './local-date';

const pad = (n: number) => String(n).padStart(2, '0');
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export interface CalCell { date: string; day: number; out: boolean }

/** A month as whole weeks, Sunday first, with the neighbouring months' days filling the corners. */
export function monthCells(year: number, month: number): CalCell[] {
  const first = `${year}-${pad(month + 1)}-01`;
  const lead = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((lead + count) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const date = addDays(first, i - lead);
    const d = parseYmd(date);
    return { date, day: d.getDate(), out: d.getMonth() !== month };
  });
}

export const dayName = (date: string): string => DAYS[parseYmd(date).getDay()];
export const monthName = (date: string): string => MONTHS[parseYmd(date).getMonth()];

/** "2026-12-10" -> "thu_dec_10.day" */
export function dayFile(date: string): string {
  const d = parseYmd(date);
  return `${DAYS[d.getDay()].slice(0, 3)}_${MONTHS[d.getMonth()].slice(0, 3)}_${pad(d.getDate())}.day`;
}

/** "2026-12-21" -> "dec 21". Anything unreadable comes back as it was. */
export function shortDay(date: unknown): string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(date)) return typeof date === 'string' && date ? date : '—';
  const d = parseYmd(date.slice(0, 10));
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}

/** A ticket's time stub: "14:00" -> 2:00 / pm; no time -> all / day. */
export function ticketTime(time: string | null | undefined): { big: string; small: string } {
  const m = /^(\d{1,2}):(\d{2})/.exec(time || '');
  if (!m) return { big: 'all', small: 'day' };
  const h = Number(m[1]);
  return { big: `${h % 12 === 0 ? 12 : h % 12}:${m[2]}`, small: h < 12 ? 'am' : 'pm' };
}

/** Which palette spot a kind of event wears. */
export const EVENT_KINDS: Array<{ id: string; label: string; tone: string }> = [
  { id: 'default', label: 'general', tone: '3' },
  { id: 'health', label: 'health', tone: 'hi' },
  { id: 'home', label: 'home', tone: '2' },
  { id: 'personal', label: 'personal', tone: '1' },
  { id: 'work', label: 'work', tone: '0' },
];
export const eventTone = (category: string | null | undefined): string => EVENT_KINDS.find((k) => k.id === category)?.tone ?? '3';

/** Flip-clock digits for a countdown: 7 -> ['0','7'], 120 -> ['1','2','0']. */
export function flipDigits(days: number): string[] {
  const n = Math.max(0, Math.round(Number(days) || 0));
  return String(n).padStart(2, '0').split('');
}

/** How full the wins jar is, 0-100. Five wins fill it. */
export function jarFill(wins: number): number {
  return Math.max(0, Math.min(100, Math.round((Number(wins) || 0) * 20)));
}

/** A notepad's small line. */
export function padLine(itemCount: number, uncheckedCount: number): string {
  const total = Number(itemCount) || 0;
  const left = Number(uncheckedCount) || 0;
  if (total === 0) return 'empty';
  if (left === 0) return 'all done';
  return `${total - left} of ${total} done`;
}

/** The days a period is likely, from its predicted first day. */
export function likelyPeriodDays(nextPeriod: unknown, periodLength: unknown): Set<string> {
  const out = new Set<string>();
  if (typeof nextPeriod !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(nextPeriod)) return out;
  const n = Math.max(1, Math.min(10, Math.round(Number(periodLength) || 5)));
  for (let i = 0; i < n; i++) out.add(addDays(nextPeriod, i));
  return out;
}

export interface CycleRing { stops: [number, number, number]; pin: number; length: number }

/** The dial: where period, follicular and ovulation end (percent of the ring) and where today's pin sits (degrees). */
export function cycleRing(cycleDay: unknown, cycleLength: unknown, periodLength: unknown): CycleRing {
  const length = Math.max(20, Math.min(60, Math.round(Number(cycleLength) || 28)));
  const period = Math.max(1, Math.min(12, Math.round(Number(periodLength) || 5)));
  const pct = (d: number) => Math.round((Math.min(d, length) / length) * 1000) / 10;
  const day = Math.max(1, Math.round(Number(cycleDay) || 1));
  const at = Math.min(day, length) - 0.5;
  return { stops: [pct(period), pct(13), pct(16)], pin: Math.round((at / length) * 3600) / 10, length };
}

/** Whole cycles (first day to the next first day), oldest first, from the period history. */
export function cycleLengths(cycles: Array<{ start_date?: string }>, max = 6): Array<{ from: string; days: number }> {
  const starts = cycles.map((c) => c.start_date).filter((s): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s)).map((s) => s.slice(0, 10)).sort();
  const out: Array<{ from: string; days: number }> = [];
  for (let i = 1; i < starts.length; i++) {
    const days = Math.round((parseYmd(starts[i]).getTime() - parseYmd(starts[i - 1]).getTime()) / 86400000);
    if (days > 0) out.push({ from: starts[i - 1], days });
  }
  return out.slice(-max);
}

/** How many days a logged period ran, first and last day included. */
export function periodDays(start: string, end: string | null | undefined): number | null {
  if (!end) return null;
  return Math.round((parseYmd(end.slice(0, 10)).getTime() - parseYmd(start.slice(0, 10)).getTime()) / 86400000) + 1;
}

export const FLOW_DROPS = ['spotting', 'light', 'medium', 'heavy'];
/** How many of the four drops a flow word lights. */
export const flowLit = (flow: string | null | undefined): number => FLOW_DROPS.indexOf(flow || '') + 1;
