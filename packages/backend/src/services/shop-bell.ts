import { deleteConfig, getConfig, setConfig } from './db.js';
import { etsyConnected, etsyRecentSales, type EtsySale } from './etsy.js';

// The shop bell. Three times a day (9 in the morning, 2 in the afternoon, 7 in
// the evening, the owner's time) the house looks at the newest paid orders
// and rings the owner's phone once for each one it has not rung for before. It only
// reads. What it says on a lock screen is what was bought and how many: never
// a buyer's name, never an address, never a price.

const SEEN_KEY = 'shopkeeper.bell_seen', FRESH_KEY = 'shopkeeper.bell_fresh';
const SEEN_MAX = 300, FRESH_MAX = 50, RING_ALONE_MAX = 3, TOO_OLD_MS = 7 * 24 * 60 * 60 * 1000;

export interface BellNotice { title: string; body: string; tag: string }
export interface BellDeps {
  connected: () => boolean; sales: () => Promise<EtsySale[]>;
  note: (key: string) => string | null; write: (key: string, value: string) => void; erase: (key: string) => void;
  notify: (notice: BellNotice) => unknown; now: () => number;
}
const ids = (raw: string | null): number[] | null => {
  if (raw === null) return null;
  try { const list = JSON.parse(raw); return Array.isArray(list) ? list.filter(Number.isSafeInteger) : null; } catch { return null; }
};
const short = (title: string) => title.length > 60 ? `${title.slice(0, 59).trimEnd()}…` : title;

/** What her phone says for one sale. */
export function saleNotice(sale: EtsySale): BellNotice {
  const [first, ...rest] = sale.items;
  const what = !first ? 'something from the shop' : `“${short(first.title)}”${first.quantity > 1 ? ` ×${first.quantity}` : ''}${rest.length ? ` and ${rest.length} more thing${rest.length === 1 ? '' : 's'}` : ''}`;
  const kind = sale.items.length && sale.items.every(i => i.digital) ? ' A download, so nothing to ship.' : '';
  return { title: 'Ding. You made a sale', body: `Someone bought ${what}.${kind}`, tag: `shop-bell-${sale.receiptId}` };
}

/**
 * One look. The very first look only learns what is already there and rings
 * for none of it, so connecting the shop never sets off a peal of old orders.
 * What was rung for is written down BEFORE the phone is told: a ping lost is
 * better than a bell that rings for the same order at every look.
 * Returns how many sales it rang for.
 */
export async function ringShopBell(deps: BellDeps): Promise<number> {
  if (!deps.connected()) return 0;
  const sales = await deps.sales();
  const seen = ids(deps.note(SEEN_KEY));
  const known = new Set(seen ?? []);
  const fresh = seen === null ? [] : sales.filter(s => !known.has(s.receiptId) && (s.paidAt === null || deps.now() - s.paidAt < TOO_OLD_MS));
  const unseen = sales.filter(s => !known.has(s.receiptId)).map(s => s.receiptId);
  if (seen === null || unseen.length) deps.write(SEEN_KEY, JSON.stringify([...unseen, ...(seen ?? [])].slice(0, SEEN_MAX)));
  if (!fresh.length) return 0;
  deps.write(FRESH_KEY, JSON.stringify([...fresh.map(s => s.receiptId), ...(ids(deps.note(FRESH_KEY)) ?? [])].slice(0, FRESH_MAX)));
  if (fresh.length <= RING_ALONE_MAX) for (const sale of [...fresh].reverse()) await deps.notify(saleNotice(sale));
  else await deps.notify({ title: 'Ding ding ding', body: `${fresh.length} new sales since the last look. They're on the counter.`, tag: 'shop-bell-many' });
  return fresh.length;
}

const houseBell = (notify: BellDeps['notify']): BellDeps => ({
  connected: () => etsyConnected(), sales: () => etsyRecentSales(),
  note: getConfig, write: setConfig, erase: deleteConfig, notify, now: () => Date.now(),
});
/** Sales the bell rang for that she has not yet looked at in the room. */
export function freshSales(deps: Pick<BellDeps, 'note'> = { note: getConfig }): number[] { return ids(deps.note(FRESH_KEY)) ?? []; }
/** She has looked: nothing on the counter is new any more. */
export function salesSeen(deps: Pick<BellDeps, 'erase'> = { erase: deleteConfig }): void { deps.erase(FRESH_KEY); }

/** The hours of her day the bell looks at the shop, on the clock in her own timezone. */
export const BELL_HOURS = [9, 14, 19];
const BELL_ZONE = 'America/Los_Angeles';
const clock = new Intl.DateTimeFormat('en-US', { timeZone: BELL_ZONE, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

/**
 * Is a look owed? True when one of the bell's hours has come round since the
 * last look, so an hour missed while the house was down is caught up once.
 */
export function bellDue(lastLookAt: number, now: number, hours: number[] = BELL_HOURS): boolean {
  const parts = clock.formatToParts(new Date(now));
  const at = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  const minutes = at('hour') * 60 + at('minute');
  const marks = hours.map(h => h * 60).sort((a, b) => a - b);
  if (!marks.length) return false;
  const passed = marks.filter(m => m <= minutes).pop();
  const since = passed === undefined ? minutes + 1440 - marks[marks.length - 1] : minutes - passed;
  return lastLookAt < now - since * 60_000;
}

/**
 * Start the bell. Returns a function that stops it. It looks once shortly after the house starts, then
 * only when one of its hours comes round; the clock is checked every few minutes, Etsy is not asked.
 * A look that fails is logged and waits for the next hour.
 */
export function startShopBell(options: { notify: BellDeps['notify']; checkMs?: number; firstMs?: number; hours?: number[]; deps?: BellDeps }): () => void {
  const deps = options.deps ?? houseBell(options.notify);
  let looking = false, lastLookAt = deps.now();
  const look = async () => {
    if (looking) return;
    looking = true; lastLookAt = deps.now();
    try { await ringShopBell(deps); } catch (error) { console.error('[shopkeeper] the bell could not look:', error instanceof Error ? error.message : error); }
    finally { looking = false; }
  };
  const first = setTimeout(() => { void look(); }, options.firstMs ?? 45_000);
  const timer = setInterval(() => { if (bellDue(lastLookAt, deps.now(), options.hours)) void look(); }, options.checkMs ?? 5 * 60_000);
  first.unref?.(); timer.unref?.();
  return () => { clearTimeout(first); clearInterval(timer); };
}
