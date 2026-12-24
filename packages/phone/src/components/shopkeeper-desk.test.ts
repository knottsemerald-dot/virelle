import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShopkeeperDesk, type ShopkeeperDeskProps } from './ShopkeeperDesk';
import { shopArtTooBig } from './ShopkeeperApp';
import { SHOP_DEFAULT_LIMITS, SHOP_NO_ETSY, shelfCheckLine, slipFacts, type ShelfSlip, counterLine, orderFootLine, orderUrl, shipByTag, type ShopCounter, draftPictureLine, shelfLine, shopCount, shopDoor, shopNeedle, shopPrice, shopQuantity, shopTag, numbersDial, shopSearches, tagHeat, tagHeatWord, type TagNumbers, type ListingDraft, type ShelfItem, type ShopEtsy } from '../bytelight/shopkeeper';
import { BOOTH_KINDS, BOOTH_SCENES, boothFileName, boothHangLine, takeBoothShot, type BoothProgress, type BoothShot } from '../bytelight/shopkeeper';

const noop = () => {};
const listing: ListingDraft = { title: 'Moth Sticker Sheet, Holographic Vinyl Stickers', tags: ['moth stickers', 'holo sticker sheet', 'journal stickers'], description: 'Six moths.\nWaterproof vinyl.', strength: 'strong', nudge: 'Add the sheet size.' };
const base: ShopkeeperDeskProps = {
  onClose: noop, limits: SHOP_DEFAULT_LIMITS, quiet: null, artUrl: null, onArt: noop, words: '', onWords: noop,
  writing: false, onWrite: noop, trouble: null, onClearTrouble: noop, draft: null, onDraft: noop, copied: null, onCopy: noop,
  etsy: SHOP_NO_ETSY, allowUrl: null, doorBusy: false, onAllowPage: noop, onDisconnect: noop,
  shelf: null, shelfNote: null, likeId: null, onLike: noop, price: '', onPrice: noop, quantity: '', onQuantity: noop, saving: false, saved: null, onSave: noop,
  hasArt: false, withPicture: true, onWithPicture: noop, picture: 'none', pictureWhy: null,
};
const held: ShopEtsy = { ...SHOP_NO_ETSY, keystring: true, sharedSecret: true, callback: 'https://house.example/api/auth/etsy/callback' };
const draw = (over: Partial<ShopkeeperDeskProps> = {}) => renderToStaticMarkup(React.createElement(ShopkeeperDesk, { ...base, ...over }));

test('the shop front has its awning, its dots and only the sign that works', () => {
  const html = draw();
  assert.match(html, /shopkeeper\.exe/); assert.match(html, /dk-shop-awning/); assert.match(html, /dk-dots/);
  assert.match(html, />writer</); assert.match(html, />booth</);
  assert.doesNotMatch(html, /counter|shelf check/);
});

test('the write key waits for art or words', () => {
  assert.match(draw(), /<button type="button" class="dk-shop-go" disabled="">write it for me ▸/);
  assert.match(draw({ words: 'a mug' }), /<button type="button" class="dk-shop-go">write it for me ▸/);
  assert.match(draw({ artUrl: 'blob:x' }), /Take the art back/);
  assert.match(draw({ words: 'a mug', writing: true }), /disabled="">writing it… up to a minute/);
});

test('a draft shows the title count, each tag, the paper and the dial', () => {
  const html = draw({ words: 'x', draft: listing });
  assert.match(html, />46 of 140 letters</);
  assert.match(html, />3 of 13 tags</);
  assert.match(html, /Remove tag moth stickers/);
  assert.match(html, /Six moths\.\nWaterproof vinyl\./);
  assert.match(html, /rotate\(55deg\)/); assert.match(html, /<b>Strong\.<\/b><br\/>Add the sheet size\./);
  assert.match(html, /copy title/); assert.match(html, /copy tags/); assert.match(html, /copy description/);
  assert.match(html, /write it again ▸/);
  assert.match(html, /not Etsy&#x27;s numbers/);
  assert.match(draw({ draft: listing, copied: 'tags' }), /data-done="">.*copied/);
});

test('a full set of tags hides the add box', () => {
  const full = { ...listing, tags: Array.from({ length: 13 }, (_v, i) => `tag ${i}`) };
  assert.doesNotMatch(draw({ draft: full }), /Add a tag/);
  assert.match(draw({ draft: listing }), /Add a tag/);
});

test('quiet and trouble are said plainly', () => {
  const quiet = draw({ quiet: 'Tap restart.exe, then come back.' });
  assert.match(quiet, /Tap restart\.exe/); assert.doesNotMatch(quiet, /dk-shop-go/);
  assert.match(draw({ trouble: 'Nothing was saved.' }), /role="alert"/);
});

test('helpers keep to Etsy limits', () => {
  assert.equal(shopTag('  Moth   Stickers '), 'moth stickers');
  assert.equal(shopTag('this tag is far too long for etsy'), null);
  assert.equal(shopTag('   '), null);
  assert.equal(shopCount(96, 140), '96 of 140 letters');
  assert.deepEqual([shopNeedle('weak'), shopNeedle('fair'), shopNeedle('strong')], [-55, 0, 55]);
  assert.equal(shopArtTooBig({ name: 'a.png', size: 10 }, 20), null);
  assert.match(shopArtTooBig({ name: 'big.png', size: 30 * 1024 * 1024 }, 25 * 1024 * 1024)!, /big\.png is over 25 MB/);
});

test('her rules: no capsule shapes, no emoji, no stock corners in the shop styles', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  const shop = css.slice(css.indexOf('shopkeeper.exe: her Etsy back room'));
  assert.ok(shop.length > 2000);
  assert.doesNotMatch(shop, /border-radius:\s*(999|99|50)px/);
  assert.doesNotMatch(draw({ draft: listing, words: 'x' }), /\p{Extended_Pictographic}/u);
});

test('the Etsy door says plainly where she stands', () => {
  assert.equal(shopDoor(SHOP_NO_ETSY), 'no-keys'); assert.equal(shopDoor(held), 'ready');
  assert.equal(shopDoor({ ...held, sameInBoth: true }), 'same-keys'); assert.equal(shopDoor({ ...held, connected: true, sameInBoth: true }), 'connected');
  assert.match(draw(), /Neither half is in yet/);
  assert.match(draw({ etsy: { ...SHOP_NO_ETSY, keystring: true } }), /The shared secret is not/);
  assert.match(draw({ etsy: { ...held, sameInBoth: true } }), /The same thing is in both slots/);
  assert.doesNotMatch(draw({ quiet: 'not answering' }), /etsy\.key/);
});

test('with both halves in, it shows the callback address and waits for a tap before any link exists', () => {
  const html = draw({ etsy: held });
  assert.match(html, />https:\/\/house\.example\/api\/auth\/etsy\/callback</); assert.match(html, /copy address/);
  assert.match(html, /get the door ready ▸/); assert.doesNotMatch(html, /<a /);
  const out = draw({ etsy: held, allowUrl: 'https://www.etsy.com/oauth/connect?x=1' });
  assert.match(out, /<a class="dk-shop-go dk-shop-go-link" href="https:\/\/www\.etsy\.com\/oauth\/connect\?x=1" target="_blank" rel="noopener noreferrer">/);
  assert.match(out, /good for ten minutes/);
});

test('connected names the shop and offers only a way out', () => {
  const html = draw({ etsy: { ...held, connected: true, shopName: 'HouseOfVirelle' } });
  assert.match(html, /Connected to HouseOfVirelle\./); assert.match(html, />disconnect</);
  assert.doesNotMatch(html, /get the door ready|copy address/);
});

test('the glance reads as one plain line', async () => {
  const { glanceLine } = await import('../bytelight/shopkeeper');
  assert.equal(glanceLine({ ordersToShip: 0, activeListings: 41 }), 'no orders waiting to ship · 41 listings up');
  assert.equal(glanceLine({ ordersToShip: 1, activeListings: 1 }), '1 order waiting to ship · 1 listing up');
  assert.equal(glanceLine({ ordersToShip: null, activeListings: 7 }), '7 listings up');
  assert.equal(glanceLine({ ordersToShip: null, activeListings: null }), 'Etsy would not say just now');
});

const linked: ShopEtsy = { ...held, connected: true, shopName: 'HouseOfVirelle' };
const shelf: ShelfItem[] = [
  { listingId: 900, title: 'Moth Sticker', kind: 'physical', price: 4.5, currency: 'USD', quantity: 20 },
  { listingId: 901, title: 'Moon Clipart Bundle With A Very Long Name That Runs On And On', kind: 'download', price: 3, currency: 'USD', quantity: 999 },
];
test('the save stamp only exists once the shop is connected, and the room says what it can touch', () => {
  const loose = draw({ words: 'x', draft: listing });
  assert.doesNotMatch(loose, /save as draft/); assert.match(loose, /Nothing here touches your shop/);
  const html = draw({ words: 'x', draft: listing, etsy: linked, shelf });
  assert.match(html, /put it in your shop, as a draft/); assert.match(html, /Moth Sticker · 4\.50/);
  assert.match(html, /all it can do is add a draft\. Publishing stays yours\./); assert.doesNotMatch(html, /Nothing here touches your shop/);
});
test('the stamp waits for a listing to copy, a price and a count, and says which is missing', () => {
  const at = (over: Partial<ShopkeeperDeskProps>) => draw({ words: 'x', draft: listing, etsy: linked, shelf, ...over });
  assert.match(at({}), /pick a listing to copy from<\/span><button type="button" class="dk-shop-bigstamp" disabled=""/);
  assert.match(at({ likeId: 900 }), /give it a price/); assert.match(at({ likeId: 900 }), /It ships in the mail\./);
  assert.match(at({ likeId: 901, price: '3' }), /say how many you have/); assert.match(at({ likeId: 901, price: '3' }), /It is a digital download\./);
  assert.match(at({ likeId: 900, price: '4.50', quantity: '12' }), /a draft only\. not public\.<\/span><button type="button" class="dk-shop-bigstamp">/);
  assert.match(at({ likeId: 900, price: '4.50', quantity: '12', saving: true }), /class="dk-shop-bigstamp" disabled=""/);
  assert.match(at({ likeId: 900, price: 'lots', quantity: '12' }), /data-bad=""/);
});
test('a saved draft says it is not public, links to Etsy, and puts the stamp away', () => {
  const html = draw({ words: 'x', draft: listing, etsy: linked, shelf, likeId: 900, price: '4.50', quantity: '12',
    saved: { listingId: 4242, editUrl: 'https://www.etsy.com/your/shops/me/listing-editor/edit/4242', kind: 'physical', likeTitle: 'Moth Sticker' } });
  assert.match(html, /saved as a draft/); assert.match(html, /nobody can see it/); assert.match(html, /href="https:\/\/www\.etsy\.com\/your\/shops\/me\/listing-editor\/edit\/4242"/);
  assert.doesNotMatch(html, /<button type="button" class="dk-shop-bigstamp"/);
});
test('when her listings cannot be read the room says why and draws no stamp', () => {
  const html = draw({ words: 'x', draft: listing, etsy: linked, shelfNote: 'Saving drafts arrives after the next restart.' });
  assert.match(html, /Saving drafts arrives after the next restart\./); assert.doesNotMatch(html, /dk-shop-bigstamp/);
});
test('prices and counts are read the way she types them', () => {
  assert.equal(shopPrice('4.5'), 4.5); assert.equal(shopPrice(' $12.00 '), 12); assert.equal(shopPrice('4,50'), 4.5);
  for (const bad of ['', 'free', '0', '0.1', '4.555', '-3', '1e3']) assert.equal(shopPrice(bad), null, bad);
  assert.equal(shopQuantity('12'), 12); assert.equal(shopQuantity('0'), null); assert.equal(shopQuantity('1.5'), null); assert.equal(shopQuantity('1000'), null);
  assert.match(shelfLine(shelf[1]), /^Moon Clipart Bundle.{0,30}… · 3\.00$/);
});
test('nothing in the save form is a capsule', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  for (const rule of css.split('\n').filter(line => /^\.dk-shop-(save|like|till|coin|bigstamp|saved)/.test(line))) assert.doesNotMatch(rule, /border-radius:\s*(999|9999|50%|100px)/, rule);
});

test('the picture tick shows only when she set art down, and the saved line tells the truth about the picture', () => {
  const linked: ShopEtsy = { ...held, connected: true, shopName: 'HouseOfVirelle' };
  const shelf: ShelfItem[] = [{ listingId: 900, title: 'Moth Sticker', kind: 'download', price: 4.5, currency: 'USD', quantity: 20 }];
  const ready = { etsy: linked, draft: listing, shelf, likeId: 900, price: '4.50', quantity: '2' };
  assert.doesNotMatch(draw(ready), /dk-shop-tick/);
  const ticked = draw({ ...ready, hasArt: true });
  assert.match(ticked, /dk-shop-tick/); assert.match(ticked, /checked=""/); assert.match(ticked, /untick it if the picture is the thing you sell/);
  assert.doesNotMatch(draw({ ...ready, hasArt: true, shelf: [{ ...shelf[0], kind: 'physical' }] }), /untick it/);
  const saved = { listingId: 4242, editUrl: 'https://www.etsy.com/your/shops/me/listing-editor/edit/4242', kind: 'physical' as const, likeTitle: 'Moth Sticker' };
  assert.doesNotMatch(draw({ ...ready, hasArt: true, saved }), /dk-shop-tick/);
  assert.match(draw({ ...ready, saved, picture: 'on' }), /with your picture on it as the first photo/);
  assert.match(draw({ ...ready, saved, picture: 'failed', pictureWhy: 'Etsy said no: too small' }), /the picture did not go on: Etsy said no: too small/);
  assert.match(draftPictureLine('none', 'download'), /still needs its pictures and its download file/);
  assert.match(draftPictureLine('failed', 'download'), /Add it on Etsy, with its download file/);
});

const linkedShop: ShopEtsy = { ...held, connected: true, shopName: 'HouseOfVirelle' };
const NOON = new Date(2026, 11, 16, 12).getTime(), DAYS = 24 * 60 * 60 * 1000;
const onCounter: ShopCounter = { fresh: [2], orders: [
  { receiptId: 1, buyer: 'Sam', paidAt: NOON - 2 * DAYS, shipBy: NOON - DAYS, items: [{ title: "Feyre's Shitty Painting", quantity: 2, digital: false }], total: 12.5, currency: 'USD' },
  { receiptId: 2, buyer: null, paidAt: null, shipBy: NOON + 3 * DAYS, items: [{ title: 'Moth Sticker', quantity: 1, digital: false }, { title: 'Wallpaper', quantity: 1, digital: true }], total: null, currency: null },
] };

test('the counter sign is only hung once the shop is connected, and the writer stays the default', () => {
  assert.doesNotMatch(draw({ etsy: held, tab: 'counter' }), /orders\.tkt|>counter/);
  const html = draw({ etsy: linkedShop });
  assert.match(html, /aria-pressed="true"[^>]*>.*?writer<\/button>/s); assert.match(html, /counter<\/button>/);
  assert.match(html, /new_listing\.doc/); assert.doesNotMatch(html, /orders\.tkt/);
  assert.doesNotMatch(html, /shelf check/);
});

test('the counter shows each order as a ticket with its ship-by tag, marks the new one, and links to Etsy without touching it', () => {
  const html = draw({ etsy: linkedShop, tab: 'counter', counter: onCounter, now: NOON });
  assert.match(html, /orders\.tkt/); assert.doesNotMatch(html, /new_listing\.doc/);
  assert.match(html, /Ring the shop bell/);
  assert.match(html, /<b>2 orders waiting on you, one of them new\.<\/b>/);
  assert.match(html, /data-urgency="late">late · was due Tue, Dec 15</);
  assert.match(html, /data-urgency="fine">ship by Sat, Dec 19</);
  assert.match(html, /<b>2 ×<\/b> Feyre&#x27;s Shitty Painting/); assert.match(html, /download, already sent/);
  assert.match(html, />for Sam · paid Dec 14 · 12\.50 USD</);
  assert.equal((html.match(/data-new=""/g) ?? []).length, 1); assert.match(html, /dk-shop-sign-new">1</);
  assert.match(html, /href="https:\/\/www\.etsy\.com\/your\/orders\/sold\?order_id=1"/);
  assert.match(html, /It only looks\./);
  assert.doesNotMatch(html, /<form|mark as shipped<\/button>/);
});

test('an empty counter, a counter still asking, and one Etsy refused all say so plainly', () => {
  assert.match(draw({ etsy: linkedShop, tab: 'counter', counter: { orders: [], fresh: [] } }), /Nothing waiting on you\. The counter is clear\./);
  assert.match(draw({ etsy: linkedShop, tab: 'counter' }), /asking Etsy for your orders…/);
  assert.match(draw({ etsy: linkedShop, tab: 'counter', counterNote: 'Etsy said no.' }), /Etsy said no\./);
  assert.match(draw({ etsy: linkedShop, tab: 'counter', counter: { orders: [], fresh: [] }, counterBusy: true }), /disabled="">looking…/);
});

test('ship-by tags count whole days on her clock', () => {
  assert.deepEqual(shipByTag(null, NOON), { word: 'no ship-by date', urgency: 'none' });
  assert.equal(shipByTag(NOON + 60_000, NOON).word, 'ship today');
  assert.equal(shipByTag(new Date(2026, 11, 17, 1).getTime(), new Date(2026, 11, 16, 23).getTime()).word, 'ship by tomorrow');
  assert.equal(shipByTag(NOON + 2 * DAYS, NOON).urgency, 'soon');
  assert.equal(orderFootLine(onCounter.orders[1]), ''); assert.equal(orderUrl(42), 'https://www.etsy.com/your/orders/sold?order_id=42');
  assert.equal(counterLine({ orders: [onCounter.orders[0]], fresh: [] }), '1 order waiting on you.');
});

test('the counter styles draw no capsules', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  const shop = css.split('\n').filter(line => line.includes('.dk-shop-'));
  assert.ok(shop.some(line => line.startsWith('.dk-shop-ticket{')));
  for (const line of shop) assert.doesNotMatch(line, /border-radius:\s*(999|9999|100)px/);
});

test('a typed count is read the way she would type it, and nonsense is refused', () => {
  assert.equal(shopSearches('1,240'), 1240); assert.equal(shopSearches(' 1240 '), 1240); assert.equal(shopSearches('1.2k'), 1200); assert.equal(shopSearches('3M'), 3_000_000); assert.equal(shopSearches('0'), 0);
  assert.equal(shopSearches(''), null); assert.equal(shopSearches('   '), null);
  for (const bad of ['lots', '-4', '1.5', '12 searches', '1e9', '999999999']) assert.equal(shopSearches(bad), undefined, bad);
});
const at = 1;
const book: TagNumbers = { 'moth stickers': { searches: 4200, listings: 21000, at }, 'holo sticker sheet': { searches: 310, listings: null, at }, 'journal stickers': { searches: 12, listings: 900, at } };
test('the dial stays a guess until three tags are looked up, then runs on real numbers', () => {
  const tags = listing.tags;
  assert.equal(numbersDial(tags, {}), null);
  assert.equal(numbersDial(tags, { 'moth stickers': book['moth stickers'], 'holo sticker sheet': book['holo sticker sheet'] }), null);
  const fair = numbersDial(tags, book)!;
  assert.equal(fair.strength, 'fair'); assert.match(fair.word, /2 of the 3 tags you looked up get searched/); assert.match(fair.nudge, /"journal stickers" got 12 searches/);
  assert.equal(numbersDial(tags, { ...book, 'journal stickers': { searches: 150, listings: null, at } })!.strength, 'strong');
  const weak = numbersDial(tags, { ...book, 'holo sticker sheet': { searches: 0, listings: null, at } })!;
  assert.equal(weak.strength, 'weak'); assert.match(weak.nudge, /"holo sticker sheet" got no searches/);
  assert.match(numbersDial([...tags, 'bug art'], { ...book, 'journal stickers': { searches: 150, listings: null, at } })!.nudge, /1 tag still has no number/);
  // A number for a tag that is not on this listing never moves its dial.
  assert.equal(numbersDial(['a', 'b', 'c'], book), null);
  assert.equal(tagHeat(99), 'quiet'); assert.equal(tagHeat(100), 'some'); assert.equal(tagHeat(1000), 'busy');
  assert.equal(tagHeatWord(book['moth stickers']), 'searched a lot · 5 listings per search');
  assert.equal(tagHeatWord({ searches: 500, listings: 100, at }), 'searched · more searches than listings');
  assert.equal(tagHeatWord({ searches: 0, listings: 100, at }), 'nobody searched it');
});
test('the notebook is drawn as a ledger with her numbers in it, and says whose dial it is', () => {
  const blank = draw({ draft: listing });
  assert.match(blank, /the real numbers/); assert.match(blank, /Marketplace Insights/); assert.match(blank, /0 of 3 looked up · the dial moves at 3/);
  assert.equal((blank.match(/dk-shop-ledger-row/g) ?? []).length, 3); assert.match(blank, /aria-label="Searches for moth stickers"/); assert.match(blank, /aria-label="Listings for moth stickers"/);
  assert.doesNotMatch(blank, /from your numbers/); assert.match(blank, /not Etsy(&#x27;|')s numbers/);
  const full = draw({ draft: listing, numbers: book });
  assert.match(full, /value="4,200"/); assert.match(full, /value="21,000"/); assert.match(full, /data-heat="busy"/); assert.match(full, /data-heat="quiet"/);
  assert.match(full, /from your numbers/); assert.match(full, /3 of 3 looked up/); assert.match(full, /running on the numbers you typed in/);
  // The needle follows her numbers (fair = straight up), not the writer's "strong".
  assert.match(full, /rotate\(0deg\)/); assert.doesNotMatch(full, /rotate\(55deg\)/);
  assert.match(draw({ draft: listing, numbersNote: 'The notebook arrives after the next restart.' }), /arrives after the next restart/);
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  for (const rule of ['.dk-shop-ledger{', '.dk-shop-ledger-row input{', '.dk-shop-realmark{']) assert.ok(css.includes(rule), rule);
  // No capsules in this room.
  assert.doesNotMatch(css.slice(css.indexOf('.dk-shop-realmark{'), css.indexOf('.dk-shop-foot{')), /border-radius:\s*(999|9999|50)/);
});

const slip = (over: Partial<ShelfSlip> = {}): ShelfSlip => ({ listingId: 900, title: 'Moth Sticker Sheet', kind: 'physical', score: 62, grade: 'weak', fix: 'It has 9 of 13 tags. Add 4 more.', also: ['It has no video.', 'It has 2 photos.'], tags: 9, photos: 2, views: 1240, favorites: 1, thumb: 'https://i.etsystatic.com/a.jpg', editUrl: 'https://www.etsy.com/your/shops/me/listing-editor/edit/900', ...over });

test('the shelf sign hangs only once the shop is connected, and its window waits for Etsy', () => {
  assert.doesNotMatch(draw({ etsy: held, tab: 'shelf' }), /dk-shop-sign-c|shelf_check/);
  const html = draw({ etsy: linked, tab: 'shelf' });
  assert.match(html, /dk-shop-sign-c" data-on="" aria-pressed="true"/); assert.match(html, /shelf_check\.txt/);
  assert.match(html, /reading your whole shelf…/); assert.doesNotMatch(html, /new_listing\.doc|orders\.tkt/);
  assert.match(draw({ etsy: linked, tab: 'shelf', slipsNote: 'The shelf check arrives after the next restart.' }), /arrives after the next restart/);
  assert.match(draw({ etsy: linked, tab: 'shelf', slips: [], slipsBusy: true }), /disabled="">checking…/);
});

test('a grade slip shows its mark, the one fix, the count of smaller things, and a way to Etsy', () => {
  const html = draw({ etsy: linked, tab: 'shelf', slips: [slip(), slip({ listingId: 901, title: 'Moon Clipart', score: 100, grade: 'strong', fix: null, also: [], thumb: null, photos: null, views: null })] });
  assert.match(html, /<b>2 listings checked\. 1 needs work, 1 is strong\. Worst first\.<\/b>/);
  assert.match(html, /class="dk-shop-mark" data-grade="weak" aria-label="62 out of 100, weak"><b>62<\/b><i>weak<\/i>/);
  assert.match(html, /<i>fix this first<\/i>It has 9 of 13 tags\. Add 4 more\./);
  assert.match(html, /aria-expanded="false">▸ and 2 smaller things</); assert.doesNotMatch(html, /It has no video/, 'the smaller things stay folded until she asks');
  assert.match(html, /src="https:\/\/i\.etsystatic\.com\/a\.jpg" alt="" loading="lazy" referrerPolicy="no-referrer"/i);
  assert.match(html, />9 of 13 tags · 2 photos · seen 1,240 times · 1 favorite</);
  assert.match(html, /href="https:\/\/www\.etsy\.com\/your\/shops\/me\/listing-editor\/edit\/900" target="_blank" rel="noopener noreferrer">fix it on Etsy</);
  assert.match(html, /data-clean=""><i>nothing to fix<\/i>/);
  assert.equal(html.match(/dk-shop-slip-pic/g)?.length, 1, 'no picture frame when Etsy sent none');
  assert.equal(html.match(/>ask Etsy for a title</g)?.length, 2);
  assert.doesNotMatch(html, /rounded-full|border-radius:999/);
});

test('Etsy\'s title idea shows as asked, found, missing or failed', () => {
  const at = (titleIdeas: ShopkeeperDeskProps['titleIdeas']) => draw({ etsy: linked, tab: 'shelf', slips: [slip()], titleIdeas });
  assert.match(at({ 900: { state: 'asking' } }), /disabled="">asking Etsy…/);
  const got = at({ 900: { state: 'got', text: 'Luna Moth Sticker Sheet' } });
  assert.match(got, /<i>Etsy&#x27;s own title idea<\/i><p>Luna Moth Sticker Sheet<\/p>/); assert.match(got, />copy it</); assert.doesNotMatch(got, /ask Etsy for a title/);
  assert.match(at({ 900: { state: 'none' } }), /Etsy has no title idea for this one\./);
  const failed = at({ 900: { state: 'failed', why: 'Etsy did not answer.' } });
  assert.match(failed, /Etsy did not answer\./); assert.match(failed, />ask Etsy for a title</, 'she can ask again');
});

test('the shelf check counts its grades in plain words and lists only what Etsy said', () => {
  assert.equal(shelfCheckLine([]), 'You have no listings up to check.');
  assert.equal(shelfCheckLine([slip()]), '1 listing checked. 1 needs work.');
  assert.equal(shelfCheckLine([slip(), slip({ grade: 'weak' }), slip({ grade: 'fair' }), slip({ grade: 'fair' }), slip({ grade: 'strong' })]), '5 listings checked. 2 need work, 2 are fair, 1 is strong. Worst first.');
  assert.equal(slipFacts(slip({ photos: null, views: null, favorites: null, tags: 13 })), '13 of 13 tags');
  assert.equal(slipFacts(slip({ photos: 1, views: 1, favorites: 0 })), '9 of 13 tags · 1 photo · seen 1 time · 0 favorites');
});

test('the shelf check has its styles, and no capsule in them', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  for (const name of ['.dk-shop-sign-c', '.dk-shop-mark', '.dk-shop-fix', '.dk-shop-more', '.dk-shop-idea', '.dk-shop-slip-pic']) assert.ok(css.includes(`${name}{`) || css.includes(`${name}[`), name);
  // The shop's styles end where the next room's begin.
  const mine = css.slice(css.indexOf('/* The shelf check'), css.indexOf('/* ── tarot.exe'));
  assert.doesNotMatch(mine, /border-radius:\s*(999|50%|\d{2,}px\))/);
});

test('the booth needs no Etsy: what it is, where to photograph it, her own words, and a camera that waits for art', () => {
  const html = draw({ tab: 'booth' });
  assert.match(html, /mockup_booth\.png/); assert.doesNotMatch(html, /new_listing\.doc/);
  for (const word of ['plain paper', 'on a laptop', 'desk mat', 'linen cloth', 'surprise me']) assert.match(html, new RegExp(`</svg>${word}</button>`));
  for (const word of ['sticker', 'holo sticker', 'art print', 'bookmark']) assert.match(html, new RegExp(`class="dk-shop-kind"[^>]*>${word}</button>`));
  assert.equal((html.match(/class="dk-shop-scene"/g) ?? []).length, BOOTH_SCENES.length);
  assert.equal((html.match(/class="dk-shop-kind"/g) ?? []).length, BOOTH_KINDS.length);
  assert.doesNotMatch(html, />mug<|>desk<|wall frame|in a book|dk-shop-chip/, 'the drawn scenes are gone');
  assert.match(html, /class="dk-shop-go" disabled=""><svg[^>]*>.*?<\/svg>take the picture ▸/);
  assert.match(html, /real-looking photo/); assert.match(html, /one real, untouched photo/); assert.match(html, /never the same twice/);
  assert.match(html, /maxLength="200"/); assert.match(html, /you can leave this empty/);
  assert.doesNotMatch(html, /your strip|dk-shop-print/);
  const ready = draw({ tab: 'booth', artUrl: 'blob:x', scene: 'laptop', kind: 'holo', boothNote: 'extra sparkly' });
  assert.doesNotMatch(ready, /class="dk-shop-go" disabled/);
  assert.match(ready, /data-scene="laptop" data-on="" aria-pressed="true"/); assert.match(ready, /class="dk-shop-kind" data-on="" aria-pressed="true">holo sticker</);
  assert.match(ready, />extra sparkly<\/textarea>/);
  assert.match(draw({ tab: 'booth', artUrl: 'blob:x', shooting: true }), /disabled=""><svg[^>]*>.*?<\/svg>in line for the camera…/);
  const developing = draw({ tab: 'booth', artUrl: 'blob:x', shooting: true, shootWait: 'developing' });
  assert.match(developing, /developing… a minute or two/); assert.match(developing, /still lands in your Studio gallery/);
  assert.match(draw({ tab: 'booth', quiet: 'The shop is not answering.' }), /dk-shop-quiet/);
});

test('the strip holds her shots, and one held up can be saved, taken off, or hung on a saved draft', () => {
  const file = { name: 'moth-mat.jpg' } as File;
  const shots: BoothShot[] = [{ id: 2, scene: 'mat', kind: 'holo', file, url: 'blob:two' }, { id: 1, scene: 'paper', kind: 'sticker', file, url: 'blob:one' }];
  const strip = draw({ tab: 'booth', artUrl: 'blob:x', shots });
  assert.match(strip, /your strip/); assert.equal((strip.match(/class="dk-shop-shot"/g) ?? []).length, 2);
  assert.match(strip, />take another ▸</, 'once there is a shot, the camera offers another');
  assert.doesNotMatch(strip, /dk-shop-print/, 'nothing is held up until she taps one');
  const up = draw({ tab: 'booth', artUrl: 'blob:x', shots, openShot: 2 });
  assert.match(up, /<div class="dk-shop-print"><img src="blob:two" alt="Your holo sticker, desk mat"/);
  assert.match(up, /Check the lettering and the little details against your file/);
  assert.match(up, />off the strip</); assert.match(up, />save to my phone</);
  assert.doesNotMatch(up, /hang it on the draft/); assert.match(up, /Save a draft under the writer sign/);
  const saved = { listingId: 4242, editUrl: 'https://www.etsy.com/your/shops/me/listing-editor/edit/4242', kind: 'physical' as const, likeTitle: 'Moth' };
  const linked = { ...held, connected: true, shopName: 'HouseOfVirelle' };
  const can = draw({ tab: 'booth', artUrl: 'blob:x', shots, openShot: 2, saved, etsy: linked });
  assert.match(can, /hang it on the draft/); assert.match(can, /after the photos already there/);
  assert.match(draw({ tab: 'booth', shots, openShot: 2, saved, etsy: linked, hangs: { 2: 'hanging' } }), /disabled="">.*?hang it on the draft/);
  const on = draw({ tab: 'booth', shots, openShot: 2, saved, etsy: linked, hangs: { 2: 'on' } });
  assert.doesNotMatch(on, /hang it on the draft/); assert.match(on, /It is on the draft/); assert.match(on, /desk mat ✓/);
  assert.doesNotMatch(draw({ tab: 'booth', shots, openShot: 2, saved, etsy: held }), /hang it on the draft/, 'no hanging while the shop is not connected');
});

test('a shot is named after her file and its scene, and says where it stands with the draft', () => {
  assert.equal(boothFileName('Luna Moth (final).PNG', 'mat'), 'luna-moth-final-mat.jpg');
  assert.equal(boothFileName('.png', 'linen'), 'mockup-linen.jpg');
  assert.match(boothHangLine(undefined, false), /Save a draft/); assert.match(boothHangLine(undefined, true), /can go on the draft/);
  assert.match(boothHangLine('failed', true), /The draft itself is fine/); assert.match(boothHangLine('hanging', true), /Etsy…/);
});

test('taking a picture asks, waits and fetches: it shrugs off a dropped connection, and says why when the maker fails', async () => {
  const art = new File([new Uint8Array([1])], 'Luna Moth.png', { type: 'image/png' }), calls: string[] = [];
  const start = async (_art: File, scene: string, kind: string, note: string) => { calls.push(`start ${scene} ${kind} "${note}"`); return 'job_7'; };
  const picture = async (filename: string, name: string) => { calls.push(`fetch ${filename} as ${name}`); return new File([new Uint8Array([9, 9])], name, { type: 'image/jpeg' }); };
  const quick = { start, picture, sleep: async () => {}, now: () => 0 };
  const answers: (BoothProgress | Error)[] = [{ state: 'waiting' }, new Error('dropped'), { state: 'developing' }, { state: 'ready', filename: 'img_1.png' }];
  const heard: string[] = [];
  const file = await takeBoothShot(art, 'mat', 'holo', 'extra sparkly', (wait) => heard.push(wait), { ...quick, ask: async () => { const next = answers.shift()!; if (next instanceof Error) throw next; return next; } });
  assert.equal(file.name, 'luna-moth-mat.jpg'); assert.equal(file.size, 2);
  assert.deepEqual(heard, ['waiting', 'developing']);
  assert.deepEqual(calls, ['start mat holo "extra sparkly"', 'fetch img_1.png as luna-moth-mat.jpg']);
  await assert.rejects(takeBoothShot(art, 'mat', 'holo', '', undefined, { ...quick, ask: async () => ({ state: 'failed', why: 'The picture maker refused this one.' }) }), /refused this one/);
  let clock = 0;
  await assert.rejects(takeBoothShot(art, 'mat', 'holo', '', undefined, { ...quick, now: () => (clock += 5 * 60_000), ask: async () => ({ state: 'developing' }) }), /taking too long/);
  let asked = 0;
  await assert.rejects(takeBoothShot(art, 'mat', 'holo', '', undefined, { ...quick, ask: async () => { asked++; throw new Error('offline'); } }), /offline/);
  assert.equal(asked, 6, 'six stumbles in a row and it stops asking');
});

test('the booth draws no capsules', () => {
  const css = readFileSync(new URL('./DesktopSkin.css', import.meta.url), 'utf8');
  const booth = css.slice(css.indexOf('/* Shopkeeper: the mockup booth'), css.indexOf('/* ── tarot.exe'));
  assert.ok(booth.length > 400); assert.doesNotMatch(booth, /border-radius:\s*(999|9999|50%|100px)/);
});
