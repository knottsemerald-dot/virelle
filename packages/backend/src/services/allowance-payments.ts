import {getDb,getConfig,setConfig} from './db.js';
import {closePrivacyCard,createPrivacySingleUseCard,listPrivacyTransactions,privacyCardCeiling} from './privacy-allowance.js';

const now=()=>new Date().toISOString();

export async function preparePrivacyPayment(reservationId:string,fetcher:typeof fetch=fetch){
  if(getConfig('allowance.global_frozen')!=='false') throw new Error('Companion spending is globally frozen');
  const db=getDb();
  const row=db.prepare(`SELECT l.*,a.balance_cents,a.frozen FROM companion_allowance_ledger l JOIN companion_allowance_accounts a ON a.companion_id=l.companion_id WHERE l.id=? AND l.kind='reserve' AND l.status='ready'`).get(reservationId) as any;
  if(!row) throw new Error('Ready purchase not found');
  if(row.frozen) throw new Error('This companion allowance is frozen');
  if(db.prepare('SELECT 1 FROM companion_allowance_payments WHERE reservation_id=?').get(reservationId)) throw new Error('Payment already prepared');
  const original=Math.abs(Number(row.amount_cents)),ceiling=privacyCardCeiling(original),extra=ceiling-original,stamp=now();
  if(extra>Number(row.balance_cents)) throw new Error('Insufficient balance for the card ceiling');
  db.transaction(()=>{
    if(extra) db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents-?,updated_at=? WHERE companion_id=?').run(extra,stamp,row.companion_id);
    db.prepare('UPDATE companion_allowance_ledger SET amount_cents=?,updated_at=? WHERE id=?').run(-ceiling,stamp,reservationId);
    db.prepare(`INSERT INTO companion_allowance_payments(reservation_id,provider,ceiling_cents,status,created_at,updated_at) VALUES(?,'privacy',?,'creating',?,?)`).run(reservationId,ceiling,stamp,stamp);
  })();
  try{
    const made=await createPrivacySingleUseCard({amountCents:ceiling,memo:`Virelle ${row.companion_id}: ${row.title}`},fetcher);
    const card=made.card;
    if(typeof card?.token!=='string'||typeof card?.pan!=='string'||typeof card?.cvv!=='string'||!card?.exp_month||!card?.exp_year) throw new Error('Privacy did not return complete card credentials');
    db.prepare("UPDATE companion_allowance_payments SET card_token=?,card_last_four=?,status='ready',updated_at=? WHERE reservation_id=?").run(card.token,card.last_four||card.pan.slice(-4),now(),reservationId);
    return {reservationId,ceilingCents:ceiling,card:{pan:card.pan,cvv:card.cvv,expMonth:String(card.exp_month),expYear:String(card.exp_year)}};
  }catch(error){
    db.transaction(()=>{
      if(extra) db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents+?,updated_at=? WHERE companion_id=?').run(extra,now(),row.companion_id);
      db.prepare('UPDATE companion_allowance_ledger SET amount_cents=?,updated_at=? WHERE id=?').run(-original,now(),reservationId);
      db.prepare("UPDATE companion_allowance_payments SET status='failed',error_code='provider_error',updated_at=? WHERE reservation_id=?").run(now(),reservationId);
    })();
    throw error;
  }
}

export async function reconcilePrivacyPayment(reservationId:string,fetcher:typeof fetch=fetch){
  const db=getDb(),payment=db.prepare("SELECT * FROM companion_allowance_payments WHERE reservation_id=? AND status IN ('ready','charged','closed')").get(reservationId) as any;
  if(!payment?.card_token) throw new Error('Prepared Privacy payment not found');
  if(payment.status==='charged' || payment.status==='closed'){
    // Financial posting already happened. A repeat reconciliation may only
    // finish card closure, never release funds a second time.
    if(payment.status==='charged'){
      await closePrivacyCard(payment.card_token,fetcher);
      db.prepare("UPDATE companion_allowance_payments SET status='closed',updated_at=? WHERE reservation_id=?").run(now(),reservationId);
    }
    return {settled:true,actualCents:payment.actual_cents,releasedCents:payment.ceiling_cents-payment.actual_cents};
  }
  const transactions=await listPrivacyTransactions(payment.card_token,fetcher);
  const tx=transactions.find((x:any)=>x?.result==='APPROVED'&&['PENDING','SETTLING','SETTLED'].includes(x?.status));
  if(!tx) return {settled:false};
  const actual=Math.abs(Number(tx.settled_amount||tx.amount||tx.authorization_amount));
  if(!Number.isInteger(actual)||actual<0||actual>payment.ceiling_cents){setConfig('allowance.global_frozen','true');throw new Error('Transaction exceeded its reserved ceiling; spending frozen');}
  const reservation=db.prepare("SELECT * FROM companion_allowance_ledger WHERE id=? AND status='ready'").get(reservationId) as any;
  if(!reservation) throw new Error('Reservation is no longer ready');
  const release=payment.ceiling_cents-actual,stamp=now();
  db.transaction(()=>{
    db.prepare("UPDATE companion_allowance_ledger SET amount_cents=?,status='purchased',updated_at=? WHERE id=?").run(-actual,stamp,reservationId);
    if(release){db.prepare('UPDATE companion_allowance_accounts SET balance_cents=balance_cents+?,updated_at=? WHERE companion_id=?').run(release,stamp,reservation.companion_id);db.prepare(`INSERT INTO companion_allowance_ledger(id,companion_id,kind,amount_cents,title,status,gift_hidden,created_at,updated_at) VALUES(lower(hex(randomblob(16))),?,'release',?,?,'posted',?,?,?)`).run(reservation.companion_id,release,`Unused card ceiling: ${reservation.title}`,reservation.gift_hidden?1:0,stamp,stamp);}
    db.prepare("UPDATE companion_allowance_payments SET actual_cents=?,transaction_token=?,status='charged',updated_at=? WHERE reservation_id=?").run(actual,String(tx.token||''),stamp,reservationId);
  })();
  await closePrivacyCard(payment.card_token,fetcher);
  db.prepare("UPDATE companion_allowance_payments SET status='closed',updated_at=? WHERE reservation_id=?").run(now(),reservationId);
  return {settled:true,actualCents:actual,releasedCents:release};
}

export async function abortPreparedPrivacyPayment(reservationId:string,reason='checkout_failed',fetcher:typeof fetch=fetch){
  const db=getDb(),payment=db.prepare("SELECT * FROM companion_allowance_payments WHERE reservation_id=? AND status='ready'").get(reservationId) as any;
  if(!payment?.card_token) return {ok:false};
  await closePrivacyCard(payment.card_token,fetcher);
  db.prepare("UPDATE companion_allowance_payments SET status='failed',error_code=?,updated_at=? WHERE reservation_id=?").run(reason.slice(0,80),now(),reservationId);
  return {ok:true};
}
