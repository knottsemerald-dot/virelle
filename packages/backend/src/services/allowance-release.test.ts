import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {initDb,getDb,getConfig} from './db.js';
import {fundAllowance,proposeAllowancePurchase,setGlobalAllowanceFreeze,upsertAllowanceAccount} from './companion-allowance.js';
import {preparePrivacyPayment} from './allowance-payments.js';
import {allowanceJob,releaseUnchargedAllowanceJob,RELEASE_QUIET_MS} from './allowance-jobs.js';

process.env.ALLOWANCE_PRIVACY_API_KEY='test_key_never_real';
initDb(join(mkdtempSync(join(tmpdir(),'allowance-release-')),'test.db'));
upsertAllowanceAccount({companionSlug:'companion-b',refillCents:1000,refillCadence:'monthly',singlePurchaseLimitCents:0,frozen:false});
fundAllowance('companion-b',3000);

const balance=()=>(getDb().prepare("SELECT balance_cents FROM companion_allowance_accounts WHERE companion_id='companion-b'").get() as any).balance_cents;
let n=0;
// A review job exactly as the runner leaves one: card made, pay never clicked.
async function stuckJob(transactions:any[]=[]){
  setGlobalAllowanceFreeze(false);
  const token=`${String(++n).padStart(8,'0')}-e89b-42d3-a456-426614174000`,calls:string[]=[];
  const state={transactions};
  const provider=(async(url:any,init:any={})=>{
    calls.push(`${init.method||'GET'} ${String(url).replace(/^.*\/v1/,'')}`);
    if(init.method==='POST')return new Response(JSON.stringify({token,last_four:'4242',pan:'4111111111114242',cvv:'123',exp_month:'12',exp_year:'2030'}));
    if(String(url).includes('/transactions?'))return new Response(JSON.stringify({data:state.transactions}));
    return new Response(JSON.stringify({token,state:'CLOSED'}));
  }) as typeof fetch;
  const id=proposeAllowancePurchase({companionSlug:'companion-b',amountCents:640,title:'stuck fixture'}).id;
  await preparePrivacyPayment(id,provider);
  const old=new Date(Date.now()-RELEASE_QUIET_MS-60_000).toISOString();
  getDb().prepare("INSERT INTO allowance_jobs(reservation_id,phase,approved_total_cents,decision,message,created_at,updated_at) VALUES(?,'review',640,'','Payment or order outcome uncertain.',?,?)").run(id,old,old);
  setGlobalAllowanceFreeze(true);
  return {id,provider,calls,state};
}

test('a never-charged review job closes its card, returns the money, and leaves the freeze on',async()=>{
  const before=balance();
  const {id,provider,calls}=await stuckJob();
  assert.equal(balance(),before-700);
  const out=await releaseUnchargedAllowanceJob(id,provider);
  assert.equal(out.job.phase,'failed');
  assert.equal(balance(),before);
  assert.equal((getDb().prepare('SELECT status FROM companion_allowance_payments WHERE reservation_id=?').get(id) as any).status,'failed');
  assert.equal((getDb().prepare('SELECT status FROM companion_allowance_ledger WHERE id=?').get(id) as any).status,'cancelled');
  assert.ok(calls.some(x=>x.startsWith('PATCH ')),'card was closed');
  assert.ok(calls.findIndex(x=>x.startsWith('PATCH '))>calls.findIndex(x=>x.includes('/transactions?')),'activity is checked before closing');
  assert.notEqual(getConfig('allowance.global_frozen'),'false');
  await assert.rejects(()=>releaseUnchargedAllowanceJob(id,provider),/review job/);
  assert.equal(balance(),before,'a second release returns nothing');
});

test('a card with any activity is never released',async()=>{
  const {id,provider,calls}=await stuckJob([{token:'tx',result:'APPROVED',status:'PENDING',amount:640}]);
  const held=balance();
  await assert.rejects(()=>releaseUnchargedAllowanceJob(id,provider),/activity/);
  assert.equal(balance(),held);
  assert.equal(allowanceJob(id).phase,'review');
  assert.ok(!calls.some(x=>x.startsWith('PATCH ')),'card left alone for reconciliation');
});

test('activity that lands while the card is closing keeps the money held',async()=>{
  const {id,provider,state}=await stuckJob();
  const held=balance();
  const racing=(async(url:any,init:any={})=>{const r=await provider(url,init);if(init.method==='PATCH')state.transactions=[{token:'late',result:'APPROVED',status:'PENDING',amount:640}];return r;}) as typeof fetch;
  await assert.rejects(()=>releaseUnchargedAllowanceJob(id,racing),/activity/);
  assert.equal(balance(),held);
  assert.equal(allowanceJob(id).phase,'review');
});

test('a fresh review job must sit quiet for ten minutes first',async()=>{
  const {id,provider}=await stuckJob();
  getDb().prepare('UPDATE allowance_jobs SET updated_at=? WHERE reservation_id=?').run(new Date().toISOString(),id);
  const held=balance();
  await assert.rejects(()=>releaseUnchargedAllowanceJob(id,provider),/ten minutes/);
  assert.equal(balance(),held);
});
