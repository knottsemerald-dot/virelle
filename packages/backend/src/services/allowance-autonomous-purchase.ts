import {getDb,getConfig,setConfig} from './db.js';
import {preparePrivacyPayment,reconcilePrivacyPayment} from './allowance-payments.js';
import {adjustAllowanceReservation,cancelAllowancePurchase} from './companion-allowance.js';
import {getCheckoutProfile,runAllowanceCheckoutWorker} from './allowance-checkout-executor.js';

type Progress=(phase:string,message:string,flags?:{paymentAccepted?:boolean;merchantConfirmed?:boolean})=>void;
const defaults={worker:runAllowanceCheckoutWorker,profile:getCheckoutProfile,prepare:preparePrivacyPayment,reconcile:reconcilePrivacyPayment,sleep:(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))};
export async function executeAutonomousAllowancePurchase(reservationId:string,approvedTotal:number,progress:Progress,deps=defaults){
  const row=getDb().prepare("SELECT l.*,a.frozen FROM companion_allowance_ledger l JOIN companion_allowance_accounts a ON a.companion_id=l.companion_id WHERE l.id=? AND l.kind='reserve' AND l.status='ready'").get(reservationId) as any;
  if(!row?.item_url || row.note!=='Autonomously selected through Shopify Catalog') throw new Error('Ready Shopify reservation required');
  const assertLive=()=>{const a=getDb().prepare('SELECT frozen FROM companion_allowance_accounts WHERE companion_id=?').get(row.companion_id) as any;if(a?.frozen || getConfig('allowance.global_frozen')!=='false')throw new Error('Spending is frozen');};
  const url=new URL(row.item_url),profile=deps.profile();
  progress('checking','Checking one-time delivered total');
  let probe;
  try {
    assertLive();
    probe=await deps.worker({checkoutUrl:row.item_url,profile,dryRun:true,allowedHosts:[url.hostname]});
    if(!probe.ok || probe.totalCents!==approvedTotal)throw new Error('Delivered total changed or checkout unsupported');
    assertLive();
    adjustAllowanceReservation(reservationId,approvedTotal);
  } catch {
    cancelAllowancePurchase(reservationId,true);
    progress('failed','Checkout stopped before card creation; reservation released. Compare a fresh quote before another purchase.');
    return;
  }
  // Once card creation begins, every unknown outcome is review-only.
  progress('preparing','Preparing a single-use payment card');
  const prepared=await deps.prepare(reservationId);
  assertLive();
  progress('paying','Submitting once; do not repeat checkout');
  const result=await deps.worker({checkoutUrl:row.item_url,card:prepared.card,profile,confirmed:true,expectedAmountCents:approvedTotal,allowedHosts:[url.hostname]});
  const merchantConfirmed=result.ok && result.status==='submitted';
  progress('reconciling',merchantConfirmed?'Merchant confirmation received; checking payment':'Checking payment; merchant confirmation is not yet verified',{merchantConfirmed});
  for(let i=0;i<5;i++){
    const settled=await deps.reconcile(reservationId);
    if(settled.settled){
      const payment=getDb().prepare('SELECT status FROM companion_allowance_payments WHERE reservation_id=?').get(reservationId) as any;
      const confirmed=merchantConfirmed && payment?.status==='closed';
      progress(confirmed?'confirmed':'review',confirmed?'Payment accepted, merchant confirmed, and card closed':'Payment accepted; merchant confirmation or card closure still needs review',{paymentAccepted:true,merchantConfirmed});
      if(!confirmed)setConfig('allowance.global_frozen','true');
      return;
    }
    await deps.sleep(2000);
  }
  setConfig('allowance.global_frozen','true');
  progress('review','Payment or order outcome uncertain. Spending frozen; no automatic retry.',{merchantConfirmed});
}
