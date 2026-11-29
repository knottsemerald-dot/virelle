import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initDb,getDb} from './db.js';
import {fundAllowance,upsertAllowanceAccount,setGlobalAllowanceFreeze,proposeAllowancePurchase,listAllowanceState,completeAllowancePurchase,cancelAllowancePurchase} from './companion-allowance.js';
initDb(join(mkdtempSync(join(tmpdir(),'allowance-upgrade-')),'test.db'));
upsertAllowanceAccount({companionSlug:'companion-a',refillCents:2000,refillCadence:'monthly',singlePurchaseLimitCents:2000,frozen:false});
fundAllowance('companion-a',10000);setGlobalAllowanceFreeze(false);
test('owner API never reveals a concealed gift even after purchase',()=>{
 const p=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:100,title:'SECRET_GIFT',merchant:'SECRET_STORE',itemUrl:'https://secret.example/item',giftHidden:true});
 completeAllowancePurchase(p.id);
 const owner=listAllowanceState();
 assert.doesNotMatch(JSON.stringify(owner),/SECRET_GIFT|SECRET_STORE|secret.example/);
});
test('cancel release inherits gift concealment',()=>{
 const p=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:100,title:'SECRET_CANCEL',giftHidden:true});
 cancelAllowancePurchase(p.id);
 assert.doesNotMatch(JSON.stringify(listAllowanceState()),/SECRET_CANCEL/);
});

const {enqueueAllowancePurchase,allowanceJob,runNextAllowanceJob,recoverAllowanceJobs,updateAllowanceJob}=await import('./allowance-jobs.js');
const {saveAllowanceIdea,privateAllowanceIdeas,revealAllowanceGift,quoteAllowancePurchase,compareAllowanceQuotes}=await import('./allowance-planning.js');
const {executeAutonomousAllowancePurchase}=await import('./allowance-autonomous-purchase.js');
function reserved(amount=100){
 setGlobalAllowanceFreeze(false);
 const p=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:amount,title:'SECRET_JOB',itemUrl:'https://fixture.myshopify.com/checkout',giftHidden:true,note:'Autonomously selected through Shopify Catalog'});
 return p.id;
}
async function quoted(id:string,total=100){
 return quoteAllowancePurchase(id,async()=>({ok:true,status:'ready',totalCents:total}),()=>({}));
}
test('delivered quote is required and duplicate submissions reuse exactly one job',async()=>{
 const id=reserved();assert.throws(()=>enqueueAllowancePurchase(id),/quote first/);
 await quoted(id);
 const first=enqueueAllowancePurchase(id),again=enqueueAllowancePurchase(id);
 assert.equal(first.job.reservation_id,again.job.reservation_id);assert.equal(again.reused,true);
 assert.equal((getDb().prepare('SELECT COUNT(*) AS n FROM allowance_jobs WHERE reservation_id=?').get(id) as any).n,1);
 assert.throws(()=>cancelAllowancePurchase(id),/Managed purchase/);
 assert.throws(()=>completeAllowancePurchase(id),/Managed purchase/);
});
test('only one execution can claim a queued purchase, even across concurrent polls',async()=>{
 let count=0;
 const exec=async(id:string,_total:number,progress:any)=>{count++;await new Promise(r=>setTimeout(r,15));progress('confirmed','Fixture confirmed');};
 await Promise.all([runNextAllowanceJob(exec),runNextAllowanceJob(exec)]);
 assert.equal(count,1);
 await runNextAllowanceJob(exec);assert.equal(count,1);
});
test('unresolved payment records cannot be submitted again',async()=>{
 const id=reserved();await quoted(id);
 getDb().prepare("INSERT INTO companion_allowance_payments(reservation_id,provider,ceiling_cents,status,created_at,updated_at) VALUES(?,'privacy',100,'failed','x','x')").run(id);
 assert.throws(()=>enqueueAllowancePurchase(id),/payment already exists/);
});
test('high checkout additions require a deliberate companion decision; quote comparison sorts delivered totals',async()=>{
 const a=reserved(),b=reserved();await quoted(a,180);await quoted(b,120);
 assert.throws(()=>enqueueAllowancePurchase(a),/additions are high/);
 assert.equal(compareAllowanceQuotes([a,b])[0].reservation_id,b);
 enqueueAllowancePurchase(a,'Compared alternatives; this is worth the delivered price');
 updateAllowanceJob(a,'failed','Fixture ended');
});
test('expired quotes cannot authorize a new purchase',async()=>{
 const id=reserved();await quoted(id);
 getDb().prepare("UPDATE allowance_quotes SET expires_at='2000-01-01T00:00:00Z' WHERE reservation_id=?").run(id);
 assert.throws(()=>enqueueAllowancePurchase(id),/quote first/);
});
test('restart recovery preserves uncertain jobs, freezes spending and never requeues them',async()=>{
 const id=reserved();await quoted(id);enqueueAllowancePurchase(id);updateAllowanceJob(id,'paying','Fixture submit started');
 assert.equal(recoverAllowanceJobs(),1);
 assert.equal(allowanceJob(id).phase,'review');
 assert.equal(listAllowanceState().globalFrozen,true);
 assert.equal(enqueueAllowancePurchase(id).reused,true);
 let count=0;await runNextAllowanceJob(async()=>{count++;});assert.equal(count,0);
 updateAllowanceJob(id,'failed','Fixture cleaned');
});
test('saving ideas changes no money and owner view cannot expose private titles',()=>{
 setGlobalAllowanceFreeze(false);
 const before=listAllowanceState().accounts[0].balanceCents;
 const idea=saveAllowanceIdea({companion:'companion-a',title:'SECRET_IDEA',targetCents:20000,itemUrl:'https://secret-idea.example/'});
 assert.ok(idea.id);
 assert.equal(listAllowanceState().accounts[0].balanceCents,before);
 assert.doesNotMatch(JSON.stringify(listAllowanceState().ideas),/SECRET_IDEA|secret-idea.example/);
 assert.match(JSON.stringify(privateAllowanceIdeas('companion-a')),/SECRET_IDEA/);
});
test('explicit reveal exposes only the selected purchased gift',()=>{
 const p=proposeAllowancePurchase({companionSlug:'companion-a',amountCents:100,title:'REVEALED_GIFT',giftHidden:true});
 completeAllowancePurchase(p.id);revealAllowanceGift(p.id);
 assert.equal(listAllowanceState().ledger.find((x:any)=>x.id===p.id)?.title,'REVEALED_GIFT');
});
test('changed final price releases reservation before any card is created',async()=>{
 const id=reserved();await quoted(id);enqueueAllowancePurchase(id);
 let cards=0;
 const deps:any={profile:()=>({}),worker:async()=>({ok:true,totalCents:101}),prepare:async()=>{cards++;},sleep:async()=>{},reconcile:async()=>({settled:false})};
 await executeAutonomousAllowancePurchase(id,100,(p,m,f)=>updateAllowanceJob(id,p,m,f),deps);
 assert.equal(cards,0);assert.equal(allowanceJob(id).phase,'failed');
 assert.equal((getDb().prepare('SELECT status FROM companion_allowance_ledger WHERE id=?').get(id) as any).status,'cancelled');
});
test('payment alone never counts as merchant confirmation',async()=>{
 const id=reserved();await quoted(id);enqueueAllowancePurchase(id);
 let calls=0;
 const deps:any={profile:()=>({}),worker:async()=>++calls===1?{ok:true,totalCents:100}:{ok:false,status:'uncertain'},prepare:async()=>({card:{}}),sleep:async()=>{},reconcile:async()=>({settled:true})};
 await executeAutonomousAllowancePurchase(id,100,(p,m,f)=>updateAllowanceJob(id,p,m,f),deps);
 assert.equal(allowanceJob(id).phase,'review');
 assert.equal(allowanceJob(id).payment_accepted,1);
 assert.equal(allowanceJob(id).merchant_confirmed,0);
 assert.equal(listAllowanceState().globalFrozen,true);
 updateAllowanceJob(id,'failed','Fixture cleaned');
});
test('freshly frozen account cannot create a card',async()=>{
 const id=reserved();await quoted(id);enqueueAllowancePurchase(id);setGlobalAllowanceFreeze(true);
 let cards=0;
 const deps:any={profile:()=>({}),worker:async()=>({ok:true,totalCents:100}),prepare:async()=>{cards++;},sleep:async()=>{},reconcile:async()=>({settled:false})};
 await executeAutonomousAllowancePurchase(id,100,(p,m,f)=>updateAllowanceJob(id,p,m,f),deps);
 assert.equal(cards,0);
});
