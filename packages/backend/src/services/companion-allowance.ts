import crypto from 'crypto';
import { getDb, getConfig, setConfig } from './db.js';

export type AllowanceCadence = 'none' | 'weekly' | 'monthly';
export type AllowanceAccount = {
  companionSlug: string; balanceCents: number; refillCents: number; refillCadence: AllowanceCadence;
  nextRefillAt: string | null; singlePurchaseLimitCents: number; frozen: boolean; updatedAt: string;
};

type AccountRow = { companion_id:string; balance_cents:number; refill_cents:number; refill_cadence:AllowanceCadence; next_refill_at:string|null; single_purchase_limit_cents:number; frozen:number; updated_at:string };
const now = () => new Date().toISOString();
const globalFrozen = () => getConfig('allowance.global_frozen') !== 'false';

function account(row: AccountRow): AllowanceAccount { return { companionSlug:row.companion_id,balanceCents:row.balance_cents,refillCents:row.refill_cents,refillCadence:row.refill_cadence,nextRefillAt:row.next_refill_at,singlePurchaseLimitCents:row.single_purchase_limit_cents,frozen:!!row.frozen,updatedAt:row.updated_at }; }
function assertCents(value:number,name:string,allowZero=true){ if(!Number.isInteger(value)||value<0||(!allowZero&&value===0)) throw new Error(`${name} must be ${allowZero?'a non-negative':'a positive'} whole number of cents`); }
function companionExists(slug:string){ return !!getDb().prepare('SELECT 1 FROM companions WHERE id=?').get(slug); }

export function listAllowanceState(privateView=false){
  applyDueRefills();
  const rows=getDb().prepare('SELECT * FROM companion_allowance_accounts ORDER BY companion_id').all() as AccountRow[];
  const db=getDb();
  const ledger=(db.prepare('SELECT l.*,r.revealed_at FROM companion_allowance_ledger l LEFT JOIN allowance_gift_reveals r ON r.reservation_id=l.id ORDER BY l.created_at DESC LIMIT 200').all() as any[]).map(row=>{
    const concealed=Boolean(row.gift_hidden && !row.revealed_at);
    const job=db.prepare('SELECT phase FROM allowance_jobs WHERE reservation_id=?').get(row.id) as any;
    const payment=db.prepare('SELECT status FROM companion_allowance_payments WHERE reservation_id=?').get(row.id) as any;
    return {...row,managed:Boolean(job||payment),concealed,...(!privateView && concealed?{title:'Concealed gift',merchant:null,item_url:null,note:null}:{})};
  });
  const jobs=(db.prepare('SELECT j.*,l.companion_id FROM allowance_jobs j JOIN companion_allowance_ledger l ON l.id=j.reservation_id ORDER BY j.created_at DESC LIMIT 100').all() as any[]).map(({decision,...j})=>({...j,events:db.prepare('SELECT phase,message,created_at FROM allowance_job_events WHERE reservation_id=? ORDER BY id').all(j.reservation_id)}));
  const ideas=(db.prepare("SELECT i.*,a.balance_cents FROM allowance_ideas i JOIN companion_allowance_accounts a ON a.companion_id=i.companion_id WHERE i.status!='archived' ORDER BY i.created_at DESC LIMIT 100").all() as any[]).map(i=>({...i,progressCents:Math.min(i.target_cents,i.balance_cents),...(!privateView && i.gift_hidden?{title:'Concealed savings idea',item_url:null}:{})}));
  return { globalFrozen:globalFrozen(), checkoutMode:'autonomous_jobs' as const, accounts:rows.map(account), ledger,jobs,ideas };
}
function assertManualPurchaseAllowed(id:string) {
  const db=getDb();
  if(db.prepare('SELECT 1 FROM allowance_jobs WHERE reservation_id=?').get(id) || db.prepare('SELECT 1 FROM companion_allowance_payments WHERE reservation_id=?').get(id)) throw new Error('Managed purchase: use verified payment/order review, never manual completion or release');

}
export function setGlobalAllowanceFreeze(frozen:boolean){ setConfig('allowance.global_frozen',String(frozen)); return listAllowanceState(); }
export function upsertAllowanceAccount(input:{companionSlug:string;refillCents:number;refillCadence:AllowanceCadence;nextRefillAt?:string|null;singlePurchaseLimitCents:number;frozen:boolean}){
  if(!companionExists(input.companionSlug)) throw new Error('Unknown companion');
  assertCents(input.refillCents,'refillCents'); assertCents(input.singlePurchaseLimitCents,'singlePurchaseLimitCents');
  if(!['none','weekly','monthly'].includes(input.refillCadence)) throw new Error('Invalid refill cadence');
  const stamp=now();
  getDb().prepare(`INSERT INTO companion_allowance_accounts(companion_id,refill_cents,refill_cadence,next_refill_at,single_purchase_limit_cents,frozen,updated_at)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(companion_id) DO UPDATE SET refill_cents=excluded.refill_cents,refill_cadence=excluded.refill_cadence,next_refill_at=excluded.next_refill_at,single_purchase_limit_cents=excluded.single_purchase_limit_cents,frozen=excluded.frozen,updated_at=excluded.updated_at`)
    .run(input.companionSlug,input.refillCents,input.refillCadence,input.nextRefillAt||null,input.singlePurchaseLimitCents,input.frozen?1:0,stamp);
  return listAllowanceState();
}
function ledger(slug:string,kind:string,amount:number,title:string,status='posted',extra:{merchant?:string;itemUrl?:string;giftHidden?:boolean;note?:string}={}){
  const stamp=now(),id=crypto.randomUUID();
  getDb().prepare(`INSERT INTO companion_allowance_ledger(id,companion_id,kind,amount_cents,title,merchant,item_url,status,gift_hidden,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id,slug,kind,amount,title,extra.merchant||null,extra.itemUrl||null,status,extra.giftHidden?1:0,extra.note||null,stamp,stamp);
  return id;
}
export function fundAllowance(slug:string,cents:number,note='Allowance funding'){
  assertCents(cents,'cents',false); if(!companionExists(slug)) throw new Error('Unknown companion');
  const db=getDb(),stamp=now(); db.transaction(()=>{db.prepare(`INSERT INTO companion_allowance_accounts(companion_id,balance_cents,updated_at) VALUES(?,?,?) ON CONFLICT(companion_id) DO UPDATE SET balance_cents=balance_cents+excluded.balance_cents,updated_at=excluded.updated_at`).run(slug,cents,stamp);ledger(slug,'fund',cents,note);})(); return listAllowanceState();
}
export function proposeAllowancePurchase(input:{companionSlug:string;amountCents:number;title:string;merchant?:string;itemUrl?:string;giftHidden?:boolean;note?:string}){
  assertCents(input.amountCents,'amountCents',false);
  input.title = input.title.trim();
  if (!input.title) throw new Error('Purchase title is required');
  if (input.itemUrl && !/^https:\/\//i.test(input.itemUrl)) throw new Error('Item URL must use HTTPS');
  if(globalFrozen()) throw new Error('Companion spending is globally frozen');
  const db=getDb(),row=db.prepare('SELECT * FROM companion_allowance_accounts WHERE companion_id=?').get(input.companionSlug) as AccountRow|undefined;
  if(!row) throw new Error('Allowance account is not configured'); if(row.frozen) throw new Error('This companion allowance is frozen');
  if(row.single_purchase_limit_cents>0&&input.amountCents>row.single_purchase_limit_cents) throw new Error('Purchase exceeds the single-purchase limit');
  if(input.amountCents>row.balance_cents) throw new Error('Insufficient allowance balance');
  let id=''; db.transaction(()=>{db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents-?,updated_at=? WHERE companion_id=?').run(input.amountCents,now(),input.companionSlug);id=ledger(input.companionSlug,'reserve',-input.amountCents,input.title,'ready',input);})(); return {id,state:listAllowanceState()};
}
export function cancelAllowancePurchase(id:string,fromJob=false){ if(!fromJob)assertManualPurchaseAllowed(id); const db=getDb(),row=db.prepare("SELECT * FROM companion_allowance_ledger WHERE id=? AND kind='reserve' AND status='ready'").get(id) as any;if(!row) throw new Error('Ready purchase not found');db.transaction(()=>{db.prepare("UPDATE companion_allowance_ledger SET status='cancelled',updated_at=? WHERE id=?").run(now(),id);db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents+?,updated_at=? WHERE companion_id=?').run(-row.amount_cents,now(),row.companion_id);ledger(row.companion_id,'release',-row.amount_cents,`Released: ${row.title}`,'posted',{giftHidden:!!row.gift_hidden});})();return listAllowanceState(); }
export function adjustAllowanceReservation(id:string,totalCents:number){assertCents(totalCents,'totalCents',false);const db=getDb(),row=db.prepare("SELECT l.*,a.balance_cents,a.single_purchase_limit_cents FROM companion_allowance_ledger l JOIN companion_allowance_accounts a ON a.companion_id=l.companion_id WHERE l.id=? AND l.kind='reserve' AND l.status='ready'").get(id) as any;if(!row)throw new Error('Ready purchase not found');if(row.single_purchase_limit_cents>0&&totalCents>row.single_purchase_limit_cents)throw new Error('Final checkout total exceeds the single-purchase limit');const current=Math.abs(Number(row.amount_cents)),delta=totalCents-current;if(delta>Number(row.balance_cents))throw new Error('Final checkout total exceeds the remaining allowance balance');db.transaction(()=>{db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents-?,updated_at=? WHERE companion_id=?').run(delta,now(),row.companion_id);db.prepare('UPDATE companion_allowance_ledger SET amount_cents=?,updated_at=? WHERE id=?').run(-totalCents,now(),id);})();return {totalCents};}
export function completeAllowancePurchase(id:string,note?:string){
  assertManualPurchaseAllowed(id);
  const db=getDb(),row=db.prepare("SELECT * FROM companion_allowance_ledger WHERE id=? AND kind='reserve' AND status='ready'").get(id) as any;
  if(!row) throw new Error('Ready purchase not found');
  db.prepare("UPDATE companion_allowance_ledger SET status='purchased',note=COALESCE(?,note),updated_at=? WHERE id=?").run(note?.trim()||null,now(),id);
  return listAllowanceState();
}
export function refundAllowancePurchase(id:string,note='Purchase refunded'){
  // This remains an explicit owner attestation of a received refund, not
  // an attempt to cancel an in-flight charge.
  const job=getDb().prepare('SELECT phase FROM allowance_jobs WHERE reservation_id=?').get(id) as any;
  const payment=getDb().prepare('SELECT status FROM companion_allowance_payments WHERE reservation_id=?').get(id) as any;
  if((job && job.phase!=='confirmed') || (payment && payment.status!=='closed')) throw new Error('Resolve the existing purchase before recording a refund');
  const db=getDb(),row=db.prepare("SELECT * FROM companion_allowance_ledger WHERE id=? AND kind='reserve' AND status='purchased'").get(id) as any;
  if(!row) throw new Error('Purchased allowance item not found');
  db.transaction(()=>{
    db.prepare("UPDATE companion_allowance_ledger SET status='refunded',updated_at=? WHERE id=?").run(now(),id);
    db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents+?,updated_at=? WHERE companion_id=?').run(-row.amount_cents,now(),row.companion_id);
    ledger(row.companion_id,'refund',-row.amount_cents,`Refunded: ${row.title}`,'posted',{merchant:row.merchant||undefined,itemUrl:row.item_url||undefined,note,giftHidden:!!row.gift_hidden});
  })();
  return listAllowanceState();
}
export function applyDueRefills(at=new Date()) { const db=getDb(),due=db.prepare("SELECT * FROM companion_allowance_accounts WHERE refill_cadence!='none' AND refill_cents>0 AND next_refill_at IS NOT NULL AND next_refill_at<=?").all(at.toISOString()) as AccountRow[]; for(const row of due){let next=new Date(row.next_refill_at!);while(next<=at){db.transaction(()=>{db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents+?,next_refill_at=?,updated_at=? WHERE companion_id=?').run(row.refill_cents,advance(next,row.refill_cadence).toISOString(),now(),row.companion_id);ledger(row.companion_id,'refill',row.refill_cents,'Scheduled allowance refill');})();next=advance(next,row.refill_cadence);}} }
function advance(date:Date,cadence:AllowanceCadence){const d=new Date(date);if(cadence==='weekly')d.setUTCDate(d.getUTCDate()+7);else if(cadence==='monthly')d.setUTCMonth(d.getUTCMonth()+1);return d;}
