import { randomUUID } from 'node:crypto';
import { getDb } from './db.js';
import { getCheckoutProfile, runAllowanceCheckoutWorker } from './allowance-checkout-executor.js';

export function privateAllowanceIdeas(companion?: string) {
  return getDb().prepare('SELECT * FROM allowance_ideas WHERE (? IS NULL OR companion_id=?) ORDER BY created_at DESC LIMIT 100').all(companion || null, companion || null);
}
export function saveAllowanceIdea(input: { companion: string; title: string; targetCents: number; itemUrl?: string; giftHidden?: boolean; status?: string }) {
  if (!input.title?.trim() || !Number.isInteger(input.targetCents) || input.targetCents <= 0) throw new Error('A title and positive savings target in cents are required');
  if (!['saving','saved'].includes(input.status || 'saving')) throw new Error('Invalid idea status');
  if (input.itemUrl && !/^https:\/\//i.test(input.itemUrl)) throw new Error('Use an HTTPS item URL');
  const id=randomUUID(), stamp=new Date().toISOString();
  getDb().prepare('INSERT INTO allowance_ideas(id,companion_id,title,item_url,target_cents,gift_hidden,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id,input.companion,input.title.trim().slice(0,300),input.itemUrl || null,input.targetCents,input.giftHidden === false ? 0 : 1,input.status || 'saving',stamp,stamp);
  return { id, message:'Idea saved without reserving or spending money. Savings targets do not lock the balance.' };
}
export function archiveAllowanceIdea(id: string, companion: string) {
  if (!getDb().prepare("UPDATE allowance_ideas SET status='archived',updated_at=? WHERE id=? AND companion_id=?").run(new Date().toISOString(),id,companion).changes) throw new Error('Idea not found for this companion');
  return {ok:true};
}
export function revealAllowanceGift(id: string) {
  const row=getDb().prepare("SELECT id FROM companion_allowance_ledger WHERE id=? AND kind='reserve' AND status IN ('purchased','refunded')").get(id);
  if(!row) throw new Error('Only a purchased gift can be revealed');
  getDb().prepare('INSERT OR IGNORE INTO allowance_gift_reveals VALUES(?,?)').run(id,new Date().toISOString());
  return {ok:true};
}
export function quoteSummary(q:any) {
  const extrasCents=Math.max(0,q.total_cents-q.item_cents);
  return {...q, extrasCents, extrasLabel:'Shipping, tax, and other checkout additions combined',
    highExtras:extrasCents>q.item_cents/2, expired:Date.parse(q.expires_at)<=Date.now(),
    advice:extrasCents>q.item_cents/2?'Compare another seller or save; checkout additions exceed half the item estimate.':'Compare delivered totals, not sticker prices.'};
}
export async function quoteAllowancePurchase(id:string, worker=runAllowanceCheckoutWorker, profile=getCheckoutProfile) {
  const db=getDb(),row=db.prepare("SELECT * FROM companion_allowance_ledger WHERE id=? AND status='ready' AND kind='reserve'").get(id) as any;
  if(!row?.item_url || row.note!=='Autonomously selected through Shopify Catalog') throw new Error('A ready Shopify reservation is required');
  if(db.prepare('SELECT 1 FROM allowance_jobs WHERE reservation_id=?').get(id) || db.prepare('SELECT 1 FROM companion_allowance_payments WHERE reservation_id=?').get(id)) throw new Error('Purchase already started; inspect its existing status');
  const probe=await worker({checkoutUrl:row.item_url,profile:profile(),dryRun:true,allowedHosts:[new URL(row.item_url).hostname]});
  if(!probe.ok || !Number.isInteger(probe.totalCents) || probe.totalCents!<=0) throw new Error('Could not verify a one-time delivered total; no card created');
  const q={reservation_id:id,item_cents:Math.abs(row.amount_cents),total_cents:probe.totalCents!,quoted_at:new Date().toISOString(),expires_at:new Date(Date.now()+15*60_000).toISOString()};
  db.prepare('INSERT INTO allowance_quotes VALUES(@reservation_id,@item_cents,@total_cents,@quoted_at,@expires_at) ON CONFLICT(reservation_id) DO UPDATE SET total_cents=excluded.total_cents,quoted_at=excluded.quoted_at,expires_at=excluded.expires_at').run(q);
  return quoteSummary(q);
}
export function compareAllowanceQuotes(ids:string[]) {
  if(!Array.isArray(ids)||!ids.length||ids.length>10) throw new Error('Compare 1–10 reservation IDs');
  return ids.map(id=>getDb().prepare('SELECT * FROM allowance_quotes WHERE reservation_id=?').get(id)).filter(Boolean).map(quoteSummary).sort((a,b)=>a.total_cents-b.total_cents);
}
