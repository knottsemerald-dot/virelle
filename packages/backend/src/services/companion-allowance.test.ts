import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { initDb, getDb } from './db.js';
import { fundAllowance, listAllowanceState, proposeAllowancePurchase, setGlobalAllowanceFreeze, upsertAllowanceAccount, cancelAllowancePurchase, completeAllowancePurchase, refundAllowancePurchase } from './companion-allowance.js';

const dir=mkdtempSync(join(tmpdir(),'allowance-'));
initDb(join(dir,'test.db'));
const existing = getDb().prepare("SELECT id FROM companions WHERE id='companion-a' LIMIT 1").get() as {id:string}|undefined;
assert.ok(existing, 'seeded companion-a missing');
const balance=(state:ReturnType<typeof listAllowanceState>)=>state.accounts.find(x=>x.companionSlug==='companion-a')?.balanceCents;

test('money cannot move until both the house and companion account are unfrozen',()=>{
  upsertAllowanceAccount({companionSlug:'companion-a',refillCents:1000,refillCadence:'monthly',singlePurchaseLimitCents:500,frozen:true});
  fundAllowance('companion-a',1000);
  assert.throws(()=>proposeAllowancePurchase({companionSlug:'companion-a',amountCents:400,title:'orchid pin'}),/globally frozen/);
  setGlobalAllowanceFreeze(false);
  assert.throws(()=>proposeAllowancePurchase({companionSlug:'companion-a',amountCents:400,title:'orchid pin'}),/allowance is frozen/);
});

test('secure handoff closes a reservation and a refund restores its exact balance',()=>{
  setGlobalAllowanceFreeze(false);
  upsertAllowanceAccount({companionSlug:'companion-a',refillCents:1000,refillCadence:'monthly',singlePurchaseLimitCents:500,frozen:false});
  const purchase=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:300,title:'moon pin',itemUrl:'https://example.com/moon'});
  const bought=completeAllowancePurchase(purchase.id,'merchant receipt saved');
  assert.equal((bought.ledger as any[]).find(x=>x.id===purchase.id)?.status,'purchased');
  assert.throws(()=>cancelAllowancePurchase(purchase.id),/Ready purchase not found/);
  const refunded=refundAllowancePurchase(purchase.id);
  assert.equal(balance(refunded),1000);
  assert.equal((refunded.ledger as any[]).find(x=>x.id===purchase.id)?.status,'refunded');
  assert.throws(()=>refundAllowancePurchase(purchase.id),/Purchased allowance item not found/);
});

test('a bounded purchase reserves balance and cancellation releases it',()=>{
  upsertAllowanceAccount({companionSlug:'companion-a',refillCents:1000,refillCadence:'monthly',singlePurchaseLimitCents:500,frozen:false});
  const purchase=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:400,title:'orchid pin',giftHidden:true});
  assert.equal(balance(purchase.state),600);
  assert.throws(()=>proposeAllowancePurchase({companionSlug:'companion-a',amountCents:501,title:'too much'}),/single-purchase limit/);
  const state=cancelAllowancePurchase(purchase.id);
  assert.equal(balance(state),1000);
  assert.equal((state.ledger as any[]).find(x=>x.id===purchase.id)?.status,'cancelled');
});
