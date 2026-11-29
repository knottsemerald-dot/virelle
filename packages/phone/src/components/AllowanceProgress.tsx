import React from 'react';
type Job={reservation_id:string;companion_id:string;phase:string;payment_accepted:number;merchant_confirmed:number;message:string;updated_at:string};
type Idea={id:string;companion_id:string;title:string;target_cents:number;progressCents:number;gift_hidden:number;status:string};
const names:Record<string,string>={'companion-a':'Companion A','companion-b':'Companion B'};
const labels:Record<string,string>={queued:'Queued',checking:'Checking price',preparing:'Preparing payment',paying:'Paying once',reconciling:'Checking receipt',confirmed:'Confirmed',review:'Needs review — do not retry',failed:'Stopped before payment'};
const money=(c:number)=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(c/100);
export function AllowanceProgress({jobs=[],ideas=[],checkPayment}:{jobs?:Job[];ideas?:Idea[];checkPayment?:(id:string)=>void}){
 const active=jobs.filter(j=>!['confirmed','failed'].includes(j.phase));
 const past=jobs.filter(j=>['confirmed','failed'].includes(j.phase));
 const purchase=(j:Job)=><article key={j.reservation_id} className="rounded-xl border p-3 space-y-2">
  <div className="text-sm font-semibold" role="status">{names[j.companion_id]||j.companion_id} · {labels[j.phase]||j.phase}</div>
  {j.phase==='review'&&<p className="text-xs">{j.message}</p>}
  {j.phase==='review'&&checkPayment&&<button className="rounded-lg border px-3 py-2 text-xs" onClick={()=>checkPayment(j.reservation_id)}>Check existing payment — no new charge</button>}
  <details className="text-xs"><summary className="cursor-pointer opacity-70">Details</summary>
   {j.phase!=='review'&&<p className="mt-2">{j.message}</p>}
   <p className="mt-2">Payment accepted: {j.payment_accepted?'Yes':'Not verified'} · Merchant confirmed: {j.merchant_confirmed?'Yes':'Not verified'}</p>
   <p className="mt-1 opacity-60">Updated {new Date(j.updated_at).toLocaleString()}</p>
  </details>
 </article>;
 return <div className="space-y-4">
  <section className="rounded-2xl border p-4 space-y-3" aria-label="Savings">
   <h3 className="font-semibold">Savings</h3>
   {!ideas.length&&<p className="text-sm opacity-70">No goals yet.</p>}
   {ideas.map(i=><article key={i.id} className="rounded-xl border p-3">
    <div className="text-sm font-semibold">{names[i.companion_id]||i.companion_id} · {i.title}</div>
    <p className="text-xs mt-1">{money(i.progressCents)} / {money(i.target_cents)}</p>
    <progress className="w-full mt-2" aria-label="Savings progress" max={i.target_cents} value={i.progressCents}/>
   </article>)}
   <details className="text-xs opacity-70"><summary className="cursor-pointer">About savings</summary><p className="mt-2">Goals track available allowance; they do not reserve funds or create a separate savings pot.</p></details>
  </section>
  {active.length>0&&<section className="rounded-2xl border p-4 space-y-3" aria-label="Active purchases"><h3 className="font-semibold">Buying now</h3>{active.map(purchase)}</section>}
  {past.length>0&&<details className="rounded-2xl border p-4"><summary className="cursor-pointer font-semibold">Past purchases</summary><div className="mt-3 space-y-2">{past.map(purchase)}</div></details>}
 </div>
}
