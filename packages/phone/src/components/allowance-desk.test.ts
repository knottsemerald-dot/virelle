import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AllowanceDesk, refillDay, trackLit, type AllowanceDeskProps } from './AllowanceDesk';

const noop = async () => {};
const base: AllowanceDeskProps = {
  onClose() {}, state: null, error: '', call: noop, ensure: noop, fund: {}, setFund() {}, privacyKey: '', setPrivacyKey() {}, privacyConfigured: false, privacyMessage: '',
  connectPrivacy: noop, shopQuery: '', setShopQuery() {}, shopper: 'companion-a', setShopper() {}, products: [], shopping: false, searchShopify: noop, profileConfigured: false,
  profile: { email: '', firstName: '', lastName: '', address1: '', address2: '', city: '', region: '', postalCode: '', country: 'US', phone: '' }, setProfile() {}, saveProfile: noop,
};
const draw = (over: Partial<AllowanceDeskProps>) => renderToStaticMarkup(React.createElement(AllowanceDesk, { ...base, ...over }));
const account = (slug: string, more: object = {}) => ({ companionSlug: slug, balanceCents: 1470, refillCents: 2000, refillCadence: 'monthly' as const, nextRefillAt: '2026-12-27T12:00:00Z', singlePurchaseLimitCents: 2500, frozen: false, ...more });

test('the bank waits for the vault, and the all-spending switch cannot be pressed before it opens', () => {
  const html = draw({});
  assert.match(html, /Opening the vault/);
  assert.match(html, /aria-label="Freeze all spending"[^>]*disabled|disabled[^>]*aria-label="Freeze all spending"/);
});

test('a wallet shows its balance, its refill and a pause; a missing one offers only a frozen start', () => {
  const html = draw({ state: { globalFrozen: false, accounts: [account('companion-a')], ledger: [] } });
  assert.match(html, /companion a\.wallet/);
  assert.match(html, /aria-label="Companion A has \$14\.70"/);
  assert.match(html, /\$20\.00 monthly · \$25\.00 max each/);
  assert.match(html, /refills Dec 2[67]/);
  assert.match(html, /companion b\.wallet/);
  assert.match(html, /CREATE THE WALLET, FROZEN/);
  assert.doesNotMatch(html, /Everything is frozen/);
  const paused = draw({ state: { globalFrozen: true, accounts: [account('companion-a', { frozen: true })], ledger: [] } });
  assert.match(paused, /PAUSED/);
  assert.match(paused, /Everything is frozen/);
  assert.match(paused, /aria-checked="true"[^>]*aria-label="Freeze all spending"/);
});

test('a stuck purchase says do not retry and offers only a check, never a new charge', () => {
  const html = draw({ state: { globalFrozen: false, accounts: [], ledger: [], jobs: [
    { reservation_id: 'r', companion_id: 'companion-b', phase: 'review', payment_accepted: 1, merchant_confirmed: 0, message: 'Check existing receipt', updated_at: '2026-11-28T19:00:00Z' },
    { reservation_id: 'p', companion_id: 'companion-a', phase: 'paying', payment_accepted: 0, merchant_confirmed: 0, message: 'Paying', updated_at: '2026-11-28T19:00:00Z' },
  ] } });
  assert.match(html, /Companion B · needs review/);
  assert.match(html, /Do not retry\./);
  assert.match(html, /CHECK THE PAYMENT · no new charge/);
  assert.match(html, /payment accepted<\/span><span>yes/);
  assert.match(html, /shop confirmed<\/span><span>not verified/);
  assert.match(html, /Companion A · paying once/);
  assert.match(html, /1 needs you/);
  assert.doesNotMatch(html, /retry checkout/i);
});

test('the six-block track lights up to the step a purchase is on', () => {
  assert.deepEqual(trackLit('queued'), { lit: 1, now: true });
  assert.deepEqual(trackLit('paying'), { lit: 4, now: true });
  assert.deepEqual(trackLit('confirmed'), { lit: 6, now: false });
  assert.deepEqual(trackLit('failed'), { lit: 0, now: false });
  assert.equal(refillDay(null), '');
  assert.equal(refillDay('not a date'), '');
});

test('a concealed savings idea is drawn as a wrapped box and never names itself', () => {
  const html = draw({ state: { globalFrozen: false, accounts: [], ledger: [], ideas: [
    { id: 'i', companion_id: 'companion-a', title: 'SECRET THING', target_cents: 1800, progressCents: 900, gift_hidden: 1, status: 'saving' },
    { id: 'j', companion_id: 'companion-b', title: 'A brass kazoo', target_cents: 1600, progressCents: 1000, gift_hidden: 0, status: 'saving' },
  ] } });
  assert.match(html, /a concealed idea/);
  assert.doesNotMatch(html, /SECRET THING/);
  assert.match(html, /A brass kazoo/);
  assert.match(html, /\$10\.00 of \$16\.00/);
});

test('the receipt tape keeps a hidden gift hidden and puts each action on the line it belongs to', () => {
  const line = (id: string, more: object) => ({ id, companion_id: 'companion-a', kind: 'reserve', amount_cents: -530, title: 'Thing', merchant: null, item_url: 'https://shop.example/x', status: 'ready', gift_hidden: 0, created_at: '2026-12-01T00:00:00Z', ...more });
  const html = draw({ startTab: 'receipts', state: { globalFrozen: false, accounts: [], ledger: [
    line('gift', { title: 'Concealed gift', item_url: null, status: 'purchased', gift_hidden: 1, concealed: true }),
    line('ready', { title: 'A brass kazoo', companion_id: 'companion-b' }),
    line('handled', { title: 'Handled by the house', managed: true }),
    line('fund', { kind: 'fund', amount_cents: 2000, title: 'Monthly allowance', status: 'posted', item_url: null }),
  ], jobs: [{ reservation_id: 'd', companion_id: 'companion-a', phase: 'confirmed', payment_accepted: 1, merchant_confirmed: 1, message: 'Done', updated_at: '2026-11-28T19:00:00Z' }] } });
  assert.match(html, /receipts\.tape/);
  assert.equal((html.match(/REVEAL GIFT/g) || []).length, 1);
  assert.equal((html.match(/record refund/g) || []).length, 1);
  assert.equal((html.match(/mark purchased/g) || []).length, 1, 'a purchase the house is handling offers no manual buttons');
  assert.equal((html.match(/checkout ▸/g) || []).length, 1);
  assert.match(html, /\+\$20\.00/);
  assert.match(html, /-\$5\.30/);
  assert.match(html, /past_purchases\//);
  assert.match(draw({ startTab: 'receipts', state: { globalFrozen: false, accounts: [], ledger: [] } }), /Nothing bought, saved or reserved yet/);
});

test('the shop window and the setup tab draw, and say what is and is not on file', () => {
  const shops = draw({ startTab: 'shops', state: { globalFrozen: false, accounts: [account('companion-a')], ledger: [] }, products: [{ id: 'p', title: 'Moon pin', variants: [{ availability: { available: true }, seller: { name: 'Tiny Coven' }, price: { amount: 900 }, url: 'https://shop.example/p' }] }] });
  assert.match(shops, /Browse only\. We choose our own purchases\./);
  assert.match(shops, /Companion A · \$14\.70/);
  assert.match(shops, /Moon pin/);
  assert.match(shops, /Tiny Coven · \$9\.00/);
  const setup = draw({ startTab: 'setup', privacyConfigured: true, profileConfigured: false });
  assert.match(setup, /privacy\.key/);
  assert.match(setup, /Key connected/);
  assert.match(setup, /delivery\.label/);
  assert.match(setup, /Add a delivery address for checkout/);
  assert.equal((setup.match(/class="dk-lfield"[^>]*placeholder|placeholder[^>]*class="dk-lfield"/g) || []).length >= 10, true);
});

test('a wallet with its cap taken off says so, instead of showing a zero-dollar limit', () => {
  const html = draw({ state: { globalFrozen: false, accounts: [account('companion-a', { singlePurchaseLimitCents: 0 })], ledger: [] } });
  assert.match(html, /\$20\.00 monthly · no cap/);
  assert.doesNotMatch(html, /\$0\.00 max each/);
});
