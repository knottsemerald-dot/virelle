import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { freshSales, ringShopBell, saleNotice, salesSeen, type BellDeps, type BellNotice } from './shop-bell.js';
import type { EtsySale } from './etsy.js';

const NOW = 1_800_000_000_000;
const sale = (receiptId: number, title = 'Moth Sticker', quantity = 1, digital = false, paidAt: number | null = NOW - 60_000): EtsySale => ({ receiptId, paidAt, items: [{ title, quantity, digital }] });
let notes: Record<string, string>, rung: BellNotice[], onShelf: EtsySale[], linked: boolean;
const deps: BellDeps = {
  connected: () => linked, sales: async () => onShelf,
  note: key => notes[key] ?? null, write: (key, value) => { notes[key] = value; }, erase: key => { delete notes[key]; },
  notify: notice => { rung.push(notice); }, now: () => NOW,
};
beforeEach(() => { notes = {}; rung = []; onShelf = []; linked = true; });

describe('the shop bell', () => {
  it('learns what is already there on its first look and rings for none of it', async () => {
    onShelf = [sale(3), sale(2), sale(1)];
    assert.equal(await ringShopBell(deps), 0);
    assert.deepEqual(rung, []); assert.deepEqual(freshSales(deps), []);
    assert.deepEqual(JSON.parse(notes['shopkeeper.bell_seen']), [3, 2, 1]);
  });
  it('rings once for a new sale and never again for the same one', async () => {
    onShelf = [sale(1)]; await ringShopBell(deps);
    onShelf = [sale(2, "Feyre's Shitty Painting", 2), sale(1)];
    assert.equal(await ringShopBell(deps), 1);
    assert.equal(rung.length, 1);
    assert.equal(rung[0].body, 'Someone bought “Feyre\'s Shitty Painting” ×2.'); assert.equal(rung[0].tag, 'shop-bell-2');
    assert.deepEqual(freshSales(deps), [2]);
    assert.equal(await ringShopBell(deps), 0); assert.equal(rung.length, 1);
    salesSeen(deps); assert.deepEqual(freshSales(deps), []);
  });
  it('rings on an empty shop\'s very first sale', async () => {
    await ringShopBell(deps);
    assert.equal(notes['shopkeeper.bell_seen'], '[]');
    onShelf = [sale(9)];
    assert.equal(await ringShopBell(deps), 1);
  });
  it('writes the sale down before telling the phone, so a failed ping cannot ring forever', async () => {
    onShelf = []; await ringShopBell(deps);
    onShelf = [sale(5)];
    await assert.rejects(ringShopBell({ ...deps, notify: () => { throw new Error('push is down'); } }));
    assert.equal(await ringShopBell(deps), 0); assert.deepEqual(rung, []);
  });
  it('says a download needs no shipping, and never names a buyer or a price', () => {
    const notice = saleNotice({ receiptId: 4, paidAt: NOW, items: [{ title: 'Printable Bookmark', quantity: 1, digital: true }, { title: 'Wallpaper', quantity: 1, digital: true }] });
    assert.equal(notice.body, 'Someone bought “Printable Bookmark” and 1 more thing. A download, so nothing to ship.');
    assert.equal(saleNotice({ receiptId: 5, paidAt: null, items: [] }).body, 'Someone bought something from the shop.');
  });
  it('sends one line for a pile of sales, skips week-old ones, and stays quiet while disconnected', async () => {
    await ringShopBell(deps);
    onShelf = [sale(14), sale(13), sale(12), sale(11), sale(10, 'Old', 1, false, NOW - 8 * 24 * 60 * 60 * 1000)];
    assert.equal(await ringShopBell(deps), 4);
    assert.equal(rung.length, 1); assert.match(rung[0].body, /^4 new sales/);
    assert.ok(JSON.parse(notes['shopkeeper.bell_seen']).includes(10));
    linked = false; onShelf = [sale(20), ...onShelf];
    assert.equal(await ringShopBell(deps), 0);
  });
});

it('the bell looks three times a day, on her clock, and catches up a missed hour once', async () => {
  const { bellDue, BELL_HOURS } = await import('./shop-bell.js');
  assert.deepEqual(BELL_HOURS, [9, 14, 19]);
  const la = (iso: string) => Date.parse(iso); // December: Los Angeles is UTC-8
  const nine = la('2026-12-16T17:00:00Z'), two = la('2026-12-16T22:00:00Z'), seven = la('2026-12-17T03:00:00Z');
  // Looked at 8:58, now 9:03: the nine o'clock look is owed.
  assert.equal(bellDue(nine - 2 * 60_000, nine + 3 * 60_000), true);
  // Looked at 9:03, now 9:08 and 1:55: nothing owed, so Etsy is not asked every five minutes.
  assert.equal(bellDue(nine + 3 * 60_000, nine + 8 * 60_000), false);
  assert.equal(bellDue(nine + 3 * 60_000, two - 5 * 60_000), false);
  assert.equal(bellDue(nine + 3 * 60_000, two + 60_000), true);
  // Looked at 7:02 in the evening: quiet all night, owed again at nine.
  assert.equal(bellDue(seven + 2 * 60_000, seven + 6 * 3600_000), false);
  assert.equal(bellDue(seven + 2 * 60_000, nine + 24 * 3600_000 - 60_000), false);
  assert.equal(bellDue(seven + 2 * 60_000, nine + 24 * 3600_000 + 60_000), true);
  // The house was down over two o'clock: one look when it is back, not two.
  assert.equal(bellDue(nine + 3 * 60_000, two + 90 * 60_000), true);
  assert.equal(bellDue(two + 90 * 60_000, two + 95 * 60_000), false);
});
