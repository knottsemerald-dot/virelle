import {getDb,getConfig,setConfig} from './db.js';
import {executeAutonomousAllowancePurchase} from './allowance-autonomous-purchase.js';
import {reconcilePrivacyPayment,abortPreparedPrivacyPayment} from './allowance-payments.js';
import {listPrivacyTransactions} from './privacy-allowance.js';
import {cancelAllowancePurchase} from './companion-allowance.js';
import {quoteSummary} from './allowance-planning.js';

export function allowanceJob(id:string) {return getDb().prepare('SELECT * FROM allowance_jobs WHERE reservation_id=?').get(id) as any;}
export function updateAllowanceJob(id:string,phase:string,message:string,flags:{paymentAccepted?:boolean;merchantConfirmed?:boolean}={}) {
  const db=getDb(),stamp=new Date().toISOString();
  db.transaction(()=>{
    db.prepare('UPDATE allowance_jobs SET phase=?,message=?,payment_accepted=MAX(payment_accepted,?),merchant_confirmed=MAX(merchant_confirmed,?),updated_at=? WHERE reservation_id=?')
      .run(phase,message,flags.paymentAccepted?1:0,flags.merchantConfirmed?1:0,stamp,id);
    db.prepare('INSERT INTO allowance_job_events(reservation_id,phase,message,created_at) VALUES(?,?,?,?)').run(id,phase,message,stamp);
  })();
}
export function enqueueAllowancePurchase(id:string,decision='') {
  const db=getDb();
  return db.transaction(()=>{
    const existing=allowanceJob(id); if(existing) return {ok:true,job:existing,reused:true};
    const row=db.prepare("SELECT l.*,a.frozen FROM companion_allowance_ledger l JOIN companion_allowance_accounts a ON a.companion_id=l.companion_id WHERE l.id=? AND l.kind='reserve'").get(id) as any;
    if(row?.status==='purchased') return {ok:true,status:'already_purchased',reservationId:id};
    if(!row || row.status!=='ready' || row.note!=='Autonomously selected through Shopify Catalog') throw new Error('A ready Shopify reservation is required');
    if(row.frozen || getConfig('allowance.global_frozen')!=='false') throw new Error('Spending is frozen');
    if(db.prepare('SELECT 1 FROM companion_allowance_payments WHERE reservation_id=?').get(id)) throw new Error('A payment already exists; reconcile it, never start another checkout');
    const unfinished=db.prepare("SELECT 1 FROM allowance_jobs j JOIN companion_allowance_ledger l ON l.id=j.reservation_id WHERE l.companion_id=? AND j.phase NOT IN ('confirmed','failed')").get(row.companion_id);
    if(unfinished)throw new Error('This companion already has an unfinished purchase; inspect that job before starting another');
    const q=db.prepare('SELECT * FROM allowance_quotes WHERE reservation_id=?').get(id) as any;
    if(!q || quoteSummary(q).expired) throw new Error('Check the delivered-price quote first (valid for 15 minutes)');
    if(quoteSummary(q).highExtras && decision.trim().length<12) throw new Error('Checkout additions are high; compare alternatives or explain your decision before buying');
    const stamp=new Date().toISOString();
    db.prepare("INSERT INTO allowance_jobs(reservation_id,phase,approved_total_cents,decision,message,created_at,updated_at) VALUES(?,'queued',?,?,'Purchase queued; do not repeat checkout',?,?)")
      .run(id,q.total_cents,decision.slice(0,1000),stamp,stamp);
    return {ok:true,job:allowanceJob(id),reused:false};
  })();
}
// On process restart, never replay a job which might have touched a card or
// submit button. Queued jobs were not claimed and can safely proceed.
export function recoverAllowanceJobs() {
  const interrupted=getDb().prepare("SELECT reservation_id FROM allowance_jobs WHERE phase IN ('checking','preparing','paying','reconciling')").all() as any[];
  for(const row of interrupted) updateAllowanceJob(row.reservation_id,'review','Backend restarted during checkout. Review payment and merchant records; no automatic retry.');
  if(interrupted.length) setConfig('allowance.global_frozen','true');
  return interrupted.length;
}
let running=false;
export async function runNextAllowanceJob(execute=executeAutonomousAllowancePurchase) {
  if(running || getConfig('allowance.global_frozen')!=='false') return;
  const db=getDb();
  const job=db.transaction(()=>{
    const next=db.prepare("SELECT j.* FROM allowance_jobs j JOIN companion_allowance_ledger l ON l.id=j.reservation_id JOIN companion_allowance_accounts a ON a.companion_id=l.companion_id WHERE j.phase='queued' AND a.frozen=0 ORDER BY j.created_at LIMIT 1").get() as any;
    if(!next) return;
    if(!db.prepare("UPDATE allowance_jobs SET phase='checking',updated_at=? WHERE reservation_id=? AND phase='queued'").run(new Date().toISOString(),next.reservation_id).changes)return;
    return next;
  })();
  if(!job)return;
  running=true;
  try {
    await execute(job.reservation_id,job.approved_total_cents,(phase,message,flags)=>updateAllowanceJob(job.reservation_id,phase,message,flags));
  } catch {
    // Never persist arbitrary browser/provider errors: they can contain
    // delivery details, checkout URLs or payment fields.
    updateAllowanceJob(job.reservation_id,'review','Checkout interrupted. Review payment and merchant records; no automatic retry.');
    setConfig('allowance.global_frozen','true');
  } finally {running=false;}
}
export function startAllowanceJobs() {
  recoverAllowanceJobs();
  const timer=setInterval(()=>{void runNextAllowanceJob().catch(()=>{setConfig('allowance.global_frozen','true');});},1500);
  timer.unref();
  return ()=>clearInterval(timer);
}

// Reconciliation checks the existing card only. It never launches checkout.
export async function refreshAllowancePayment(id:string){
  const job=allowanceJob(id);
  if(!job || !['review','confirmed'].includes(job.phase))throw new Error('Only a completed or review job can be checked');
  const payment=await reconcilePrivacyPayment(id);
  if(payment.settled){
    updateAllowanceJob(id,job.merchant_confirmed?'confirmed':'review',job.merchant_confirmed?'Payment accepted, merchant confirmed, and card closed':'Payment accepted and card closed; merchant confirmation still needs review',{paymentAccepted:true});
  }
  return {job:allowanceJob(id),message:'No checkout retried. The global freeze is never lifted automatically.'};
}

// A review job whose checkout stopped before any pay button leaves an open,
// unused card and a held reservation. This closes that card first, confirms
// the card stayed silent, and only then hands the money back. It never
// retries checkout and never lifts the freeze.
export const RELEASE_QUIET_MS=10*60_000;
export async function releaseUnchargedAllowanceJob(id:string,fetcher:typeof fetch=fetch,nowMs=Date.now()){
  const db=getDb(),job=allowanceJob(id);
  if(!job || job.phase!=='review' || job.payment_accepted || job.merchant_confirmed)throw new Error('Only a review job with no accepted payment and no merchant confirmation can be released');
  if(nowMs-Date.parse(job.updated_at)<RELEASE_QUIET_MS)throw new Error('Wait ten minutes after checkout stopped before releasing');
  const payment=db.prepare('SELECT * FROM companion_allowance_payments WHERE reservation_id=?').get(id) as any;
  if(!payment?.card_token || payment.status!=='ready')throw new Error('This job has no open unused card');
  if((await listPrivacyTransactions(payment.card_token,fetcher)).length)throw new Error('The card shows activity; it needs review, not release');
  const closed=await abortPreparedPrivacyPayment(id,'checkout_not_submitted',fetcher);
  if(!closed.ok)throw new Error('The card could not be closed; nothing was released');
  // The card is shut now. If anything landed in the gap, keep the money held.
  if((await listPrivacyTransactions(payment.card_token,fetcher)).length){
    updateAllowanceJob(id,'review','Card closed, but activity appeared on it. Reservation kept for review.');
    throw new Error('Card closed, but it shows activity; reservation kept for review');
  }
  cancelAllowancePurchase(id,true);
  updateAllowanceJob(id,'failed','Checkout was never submitted. Unused card closed and reservation released.');
  return {job:allowanceJob(id),message:'Card closed and money returned. The global freeze is never lifted automatically.'};
}
