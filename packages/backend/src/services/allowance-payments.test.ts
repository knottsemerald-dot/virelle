import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {initDb} from './db.js';
import {fundAllowance,proposeAllowancePurchase,setGlobalAllowanceFreeze,upsertAllowanceAccount} from './companion-allowance.js';
import {preparePrivacyPayment,reconcilePrivacyPayment} from './allowance-payments.js';

process.env.ALLOWANCE_PRIVACY_API_KEY='test_key_never_real';
initDb(join(mkdtempSync(join(tmpdir(),'allowance-payments-')),'test.db'));
upsertAllowanceAccount({companionSlug:'companion-a',refillCents:2000,refillCadence:'monthly',singlePurchaseLimitCents:2000,frozen:false});
fundAllowance('companion-a',2000);
setGlobalAllowanceFreeze(false);

const token='123e4567-e89b-42d3-a456-426614174000';
const calls:string[]=[];
const fake=async(url:any,init:any={})=>{
  calls.push(`${init.method||'GET'} ${url}`);
  let body:any={};
  if(init.method==='POST') body={token,last_four:'4242',pan:'4111111111114242',cvv:'123',exp_month:'12',exp_year:'2030'};
  else if(String(url).includes('/transactions?')) body={data:[{token:'txn-1',result:'APPROVED',status:'SETTLED',settled_amount:999}]};
  else if(init.method==='PATCH') body={token,state:'CLOSED'};
  return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
};

test('single-use card credentials remain ephemeral while reconciliation releases unused ceiling',async()=>{
  const reservation=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:999,title:'moon pin'});
  const prepared=await preparePrivacyPayment(reservation.id,fake as typeof fetch);
  assert.equal(prepared.ceilingCents,1000);
  assert.equal(prepared.card.pan,'4111111111114242');
  const settled=await reconcilePrivacyPayment(reservation.id,fake as typeof fetch);
  assert.deepEqual(settled,{settled:true,actualCents:999,releasedCents:1});
  assert.ok(calls.some(x=>x.startsWith('PATCH ')));
});

test('repeat reconciliation never releases the ceiling twice',async()=>{
 const {getDb}=await import('./db.js');
 const row=getDb().prepare("SELECT reservation_id FROM companion_allowance_payments WHERE status='closed'").get() as any;
 const before=(getDb().prepare("SELECT balance_cents FROM companion_allowance_accounts WHERE companion_id='companion-a'").get() as any).balance_cents;
 await reconcilePrivacyPayment(row.reservation_id,fake as typeof fetch);
 assert.equal((getDb().prepare("SELECT balance_cents FROM companion_allowance_accounts WHERE companion_id='companion-a'").get() as any).balance_cents,before);
});

test('card closure failure stays charged and can be reconciled without posting money twice',async()=>{
 const {getDb}=await import('./db.js');
 const id=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:100,title:'closure fixture'}).id;
 let failClose=true;
 const provider=async(url:any,init:any={})=>{
  if(init.method==='POST')return new Response(JSON.stringify({token:'223e4567-e89b-42d3-a456-426614174000',pan:'4111111111114242',cvv:'123',exp_month:'12',exp_year:'2030'}));
  if(init.method==='PATCH'&&failClose)return new Response('{}',{status:500});
  if(String(url).includes('/transactions?'))return new Response(JSON.stringify({data:[{token:'tx-closure',result:'APPROVED',status:'SETTLED',settled_amount:100}]}));
  return new Response('{}');
 };
 await preparePrivacyPayment(id,provider as typeof fetch);
 await assert.rejects(()=>reconcilePrivacyPayment(id,provider as typeof fetch));
 assert.equal((getDb().prepare('SELECT status FROM companion_allowance_payments WHERE reservation_id=?').get(id) as any).status,'charged');
 const before=(getDb().prepare("SELECT balance_cents FROM companion_allowance_accounts WHERE companion_id='companion-a'").get() as any).balance_cents;
 failClose=false;await reconcilePrivacyPayment(id,provider as typeof fetch);
 assert.equal((getDb().prepare('SELECT status FROM companion_allowance_payments WHERE reservation_id=?').get(id) as any).status,'closed');
 assert.equal((getDb().prepare("SELECT balance_cents FROM companion_allowance_accounts WHERE companion_id='companion-a'").get() as any).balance_cents,before);
});
