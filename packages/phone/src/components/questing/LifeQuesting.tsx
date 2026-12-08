import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Castle, Check, Gem, Gift, HeartHandshake, HeartPulse, Minus, MoonStar, Paintbrush, PartyPopper, Plus, Sparkles, Trash2, WandSparkles } from 'lucide-react';
import { AdventureGate } from './AdventureGate';
import { apiFetch } from '../../bytelight';
import type { ThemeColors } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { launchQuestFireworks } from '../../lib/quest-fireworks';
import { HouseSoundToggle } from '../HouseSoundToggle';
import { meterFill, nextVault } from '../../lib/quest-meter';
import { DeskMeter, DeskWin } from '../DeskBits';

export const LIFE_META = {
  artistry: { name: 'Artistry', plain: 'Creative', color: '#e99bc1', Icon: Paintbrush },
  vitality: { name: 'Vitality', plain: 'Health', color: '#91b889', Icon: HeartPulse },
  dominion: { name: 'Dominion', plain: 'Adulting', color: '#d9ae62', Icon: Castle },
  lore: { name: 'Lore', plain: 'Knowledge', color: '#9499dc', Icon: BookOpen },
  revelry: { name: 'Revelry', plain: 'Joy', color: '#efa57f', Icon: PartyPopper },
  veil: { name: 'The Veil', plain: 'Spiritual', color: '#a982c5', Icon: MoonStar },
  bonds: { name: 'Bonds', plain: 'Connection', color: '#c96f7e', Icon: HeartHandshake },
} as const;
export type LifeCategory = keyof typeof LIFE_META;
export type LifeQuest = { id:string; title:string; task:string; category:LifeCategory; xp:number; bucket:'main'|'side'; carried:boolean; roomADay?:boolean; scheduledDate:string };
type PendingReward={id:string;category:LifeCategory;level:number;choices:Array<{id:string;mark:string}>};
type EarnedReward={id:string;vaultId:string;category:LifeCategory;level:number;kind:'digital'|'real';title:string;description:string;chosenAt:number};
export type LifeState = { quests:LifeQuest[]; categories:Array<{id:LifeCategory;points:number;level:number;current:number;needed:number}>; totalXp:number; pendingRewards:PendingReward[]; collection:EarnedReward[]; roomADay?:RoomADay };
export type RoomWeight = { name:string; times:number };
export type RoomADay = { enabled:boolean; rooms:string[]; weights:RoomWeight[]; today:string|null; next:string|null };
export const emptyLifeState: LifeState = { quests: [], categories: Object.keys(LIFE_META).map(id => ({ id:id as LifeCategory, points:0, level:0, current:0, needed:50 })), totalXp:0, pendingRewards:[], collection:[] };

export async function lifeRequest(path = '', init?: RequestInit): Promise<LifeState> {
  const response = await apiFetch(`/api/questing/life${path}`, init);
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || 'Questing could not open.');
  return json;
}

function LifeWheel({ state, compact=false }: { state:LifeState; compact?:boolean }) {
  const total = Math.max(1, state.totalXp);
  let cursor = 0;
  const stops:string[] = [];
  for (const c of state.categories) {
    const share = state.totalXp ? (c.points / total) * 100 : 100 / 7;
    const end = cursor + share;
    const color = LIFE_META[c.id].color;
    stops.push(`${color} ${cursor}% ${end}%`); cursor = end;
  }
  const level = state.categories.reduce((n,c) => n + c.level, 0);
  return <div className={cn('relative mx-auto rounded-full p-[3px]', compact ? 'h-24 w-24' : 'h-64 w-64')} style={{ background:`conic-gradient(${stops.join(',')})`, boxShadow:'0 0 30px color-mix(in srgb, var(--bytelight-accent) 24%, transparent)' }}>
    <div className="absolute inset-[13%] flex flex-col items-center justify-center rounded-full border text-center" style={{background:'var(--bytelight-surface-strong)',borderColor:'var(--bytelight-hairline)'}}>
      <Sparkles size={compact ? 13 : 22} style={{color:'var(--bytelight-accent)'}} />
      <strong className={compact ? 'text-sm' : 'text-2xl'}>{level}</strong>
      <span className={compact ? 'text-[8px]' : 'text-[10px] uppercase tracking-widest'}>Life level</span>
      {!compact && <span className="mt-1 text-xs opacity-70">{state.totalXp} XP</span>}
    </div>
    {!compact && state.categories.map((c,i) => c.level > 1 && <span key={c.id} aria-hidden className="absolute animate-pulse text-white" style={{left:`${48 + 39*Math.cos((i/7)*Math.PI*2-Math.PI/2)}%`,top:`${48 + 39*Math.sin((i/7)*Math.PI*2-Math.PI/2)}%`,textShadow:'0 0 8px white'}}>✦</span>)}
  </div>;
}

function Dashboard({ state, colors }: {state:LifeState;colors:ThemeColors}) {
  return <div className="space-y-5">
    <LifeWheel state={state} />
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{state.categories.map(c => { const m=LIFE_META[c.id]; const pct=Math.min(100,(c.current/c.needed)*100); return <article key={c.id} data-appearance-card="" className={cn('rounded-2xl border p-3',colors.panelBg,colors.panelBorder)}>
      <div className="flex items-center gap-3"><m.Icon size={22} strokeWidth={1.8} style={{color:m.color}}/><div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><strong>{m.name}</strong><span className="text-xs">Level {c.level}</span></div><p className={cn('text-[10px]',colors.textMuted)}>{m.plain} · {c.points} XP</p></div></div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{background:'var(--bytelight-hairline)'}}><div className="h-full rounded-full transition-all" style={{width:`${pct}%`,background:m.color,boxShadow:c.level>2?`0 0 9px ${m.color}`:undefined}} /></div>
      <p className={cn('mt-1 text-right text-[10px]',colors.textMuted)}>{c.needed-c.current} XP to next level</p>
    </article>;})}</div>
  </div>;
}

/** Desktop look: the wheel in its own window, then a stat sheet with a row per category. */
function DeskWheel({ state }: {state:LifeState}) {
  const total=state.categories.reduce((n,c)=>n+c.points,0);
  return <>
    <section className="dk-win dk-qwin" data-slot="2"><div className="dk-bar" data-desk=""><span className="dk-bar-title">life_wheel.exe</span><span className="dk-apps-count">{total} XP all told</span></div>
      <div className="dk-wheel"><LifeWheel state={state} /></div>
    </section>
    <DeskWin title="seven_paths.sav" right={`${state.categories.length} paths`} slot={3}>
      {state.categories.map(c => { const m=LIFE_META[c.id]; const pct=Math.min(100,(c.current/c.needed)*100); return <div key={c.id} className="dk-path">
        <i className="dk-fico" style={{background:m.color}} aria-hidden><m.Icon size={17} strokeWidth={2.25}/></i>
        <span className="dk-fmain">
          <span className="dk-path-top"><b>{m.name}</b><span className="dk-pill" data-on="">level {c.level}</span></span>
          <small>{m.plain} · {c.points} XP</small>
          <DeskMeter small percent={pct} label={`${m.name}: ${Math.round(pct)} percent of the way to level ${c.level+1}`} />
          <small className="dk-path-next">{c.needed-c.current} XP to level {c.level+1}</small>
        </span>
      </div>;})}
    </DeskWin>
  </>;
}

function RewardVault({state,colors,onChange,desk}:{state:LifeState;colors:ThemeColors;onChange:(s:LifeState)=>void;desk?:boolean}) {
  const [busy,setBusy]=useState(false); const pending=state.pendingRewards[0];
  const choose=async(choiceId:string)=>{if(!pending)return;setBusy(true);try{onChange(await lifeRequest(`/rewards/${pending.id}/choose`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({choiceId})}));}finally{setBusy(false)}};
  if(desk){
    const P=pending?LIFE_META[pending.category]:null;
    return <>
      {pending&&P&&<DeskWin title="sealed_vault.exe" right={`level ${pending.level} · ${P.name.toLowerCase()}`} slot={4} tilt={1}>
        <p className="dk-rnote">Three rewards are sealed. Choose one. The others vanish unopened.</p>
        <div className="dk-vseals">{pending.choices.map((choice,i)=><button key={choice.id} type="button" disabled={busy} onClick={()=>void choose(choice.id)} aria-label={`Choose sealed reward ${i+1}`} className="dk-vseal" style={{background:P.color}}><i aria-hidden>{i+1}</i><b aria-hidden>{choice.mark}</b><small>open ▸</small></button>)}</div>
        {state.pendingRewards.length>1&&<p className="dk-rnote">+ {state.pendingRewards.length-1} more sealed vault{state.pendingRewards.length===2?'':'s'} waiting after this one.</p>}
      </DeskWin>}
      <DeskWin title="relics/" right={`${state.collection.length} ${state.collection.length===1?'relic':'relics'}`} slot={2}>
        {!state.collection.length&&<p className="dk-q-empty">Your first relic appears when any path reaches level 1.</p>}
        {state.collection.map(r=>{const M=LIFE_META[r.category];return <div key={r.vaultId} className="dk-path">
          <i className="dk-fico" style={{background:M.color}} aria-hidden>{r.kind==='real'?<Gem size={17} strokeWidth={2.25}/>:<M.Icon size={17} strokeWidth={2.25}/>}</i>
          <span className="dk-fmain">
            <span className="dk-path-top"><b className="dk-vtitle">{r.title}</b>{r.kind==='real'&&<span className="dk-pill" data-warn="">real-world</span>}</span>
            <span className="dk-vdesc">{r.description}</span>
            <small>{M.name} · level {r.level}</small>
          </span>
        </div>;})}
      </DeskWin>
    </>;
  }
  return <div className="space-y-4">{pending&&<section data-appearance-card="" className={cn('overflow-hidden rounded-3xl border p-5 text-center',colors.panelBg,colors.panelBorder)} style={{boxShadow:`0 0 32px color-mix(in srgb, ${LIFE_META[pending.category].color} 28%, transparent)`}}><Gift className="mx-auto mb-2" style={{color:LIFE_META[pending.category].color}}/><p className="text-[10px] uppercase tracking-[.24em]">Level {pending.level} · {LIFE_META[pending.category].name}</p><h2 className="mt-1 text-xl font-semibold">Three rewards are sealed.</h2><p className={cn('mt-1 text-sm',colors.textMuted)}>Choose one. The others vanish unopened.</p><div className="mt-5 grid grid-cols-3 gap-2">{pending.choices.map((choice,i)=><button key={choice.id} disabled={busy} onClick={()=>void choose(choice.id)} aria-label={`Choose sealed reward ${i+1}`} className="relative aspect-[3/4] overflow-hidden rounded-2xl border text-3xl transition-transform active:scale-95 disabled:opacity-50" style={{borderColor:LIFE_META[pending.category].color,background:`linear-gradient(145deg, color-mix(in srgb, ${LIFE_META[pending.category].color} 45%, var(--bytelight-surface)), var(--bytelight-surface-strong))`,boxShadow:`inset 0 0 22px ${LIFE_META[pending.category].color}44`}}><span className="absolute inset-2 rounded-xl border opacity-50"/><span className="relative">{choice.mark}</span></button>)}</div></section>}{state.pendingRewards.length>1&&<p className={cn('text-center text-xs',colors.textMuted)}>+ {state.pendingRewards.length-1} more sealed vault{state.pendingRewards.length===2?'':'s'} waiting</p>}<section className="space-y-2"><h2 className="text-xs uppercase tracking-widest" style={{color:colors.accent}}>Your Collection</h2>{!state.collection.length&&<div data-appearance-card="" className={cn('rounded-2xl border p-5 text-center text-sm',colors.panelBg,colors.panelBorder,colors.textMuted)}>Your first relic appears when any category reaches Level 1.</div>}{state.collection.map(r=>{const M=LIFE_META[r.category];return <article key={r.vaultId} data-appearance-card="" className={cn('rounded-2xl border p-4',colors.panelBg,colors.panelBorder)} style={{borderLeft:`3px solid ${M.color}`}}><div className="flex items-start gap-3">{r.kind==='real'?<Gem size={24} style={{color:M.color}}/>:<M.Icon size={24} strokeWidth={1.8} style={{color:M.color}}/>}<div><div className="flex flex-wrap items-center gap-2"><strong>{r.title}</strong>{r.kind==='real'&&<span className="rounded-full border px-2 py-0.5 text-[9px] uppercase">Real-world reward</span>}</div><p className={cn('mt-1 text-sm',colors.textMuted)}>{r.description}</p><p className="mt-2 text-[9px] uppercase tracking-widest" style={{color:M.color}}>{M.name} · Level {r.level}</p></div></div></article>})}</section></div>;
}

/** The top of Today: the wheel, what is left, and a few deliberate stars in the day's own colours. */
function TodayBanner({ state, colors }: {state:LifeState;colors:ThemeColors}) {
  const left=state.quests.length; const lead=state.quests[0]?LIFE_META[state.quests[0].category].color:'var(--bytelight-accent)';
  const date=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(new Date());
  const stars:Array<[number,number,number]>=[[8,24,0],[22,70,1.2],[46,14,2.1],[63,78,.5],[78,22,1.6],[93,56,2.6]];
  return <section data-appearance-card="" className={cn('relative overflow-hidden rounded-3xl border p-4',colors.panelBg,colors.panelBorder)} style={{backgroundImage:`radial-gradient(90% 120% at 0% 0%, color-mix(in srgb, ${lead} 26%, transparent), transparent 62%), radial-gradient(80% 110% at 100% 100%, color-mix(in srgb, var(--bytelight-accent) 20%, transparent), transparent 60%)`}}>
    <style>{`@keyframes lq-twinkle{0%,100%{opacity:.2;transform:scale(.7) rotate(0)}50%{opacity:.95;transform:scale(1.1) rotate(45deg)}}@media (prefers-reduced-motion: reduce){.lq-star{animation:none!important}}`}</style>
    {stars.map(([x,y,d],i)=><span key={i} aria-hidden className="lq-star pointer-events-none absolute text-[10px]" style={{left:`${x}%`,top:`${y}%`,color:i%2?lead:'#fff',textShadow:'0 0 8px currentColor',animation:`lq-twinkle 3.6s ease-in-out ${d}s infinite`}}>✦</span>)}
    <div className="relative flex items-center gap-4"><LifeWheel state={state} compact/><div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-[.22em]" style={{color:colors.accent}}>{date}</p><h2 className="mt-0.5 text-xl font-semibold leading-tight">{left===0?'Nothing is waiting.':left===1?'One quest waiting.':`${left} quests waiting.`}</h2><p className={cn('mt-1 text-xs',colors.textMuted)}>{state.totalXp} XP earned so far</p></div><HouseSoundToggle className="flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full opacity-75"/></div>
  </section>;
}

function QuestCard({ q, colors, onChange, level=0, onRooms }: {q:LifeQuest;colors:ThemeColors;onChange:(s:LifeState)=>void;level?:number;onRooms?:()=>void}) {
  const [busy,setBusy]=useState(false); const m=LIFE_META[q.category];
  // Finishing a quest is the one press that gets fireworks, launched from the button itself.
  const complete=async(e:React.MouseEvent<HTMLButtonElement>)=>{const r=e.currentTarget.getBoundingClientRect();setBusy(true);try{const s=await lifeRequest(`/${q.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete'})});const now=s.categories.find(c=>c.id===q.category)?.level??level;launchQuestFireworks({x:r.left+r.width/2,y:r.top+r.height/2,color:m.color,xp:q.xp,label:m.name,levelUp:now>level?now:undefined});onChange(s);window.dispatchEvent(new Event('bytelight:life-quests'));}finally{setBusy(false)}};
  const act=async(action:string,extra={})=>{setBusy(true);try{onChange(await lifeRequest(`/${q.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})}));window.dispatchEvent(new Event('bytelight:life-quests'));}finally{setBusy(false)}};
  return <article data-appearance-card="" className={cn('rounded-2xl border p-3',colors.panelBg,colors.panelBorder)} style={{borderLeft:`3px solid ${m.color}`}}>
    <div className="flex items-start gap-3"><button disabled={busy} aria-label={`Complete ${q.task}`} onClick={e=>void complete(e)} className="mt-0.5 flex h-10 w-10 transition-transform active:scale-90 shrink-0 items-center justify-center rounded-full border" style={{borderColor:m.color,color:m.color}}><Check size={18}/></button><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong className="break-words">{q.title}</strong>{q.carried&&<span className="rounded-full px-2 py-0.5 text-[9px] uppercase" style={{background:'var(--bytelight-surface)'}}>Carried forward</span>}</div><p className="text-sm break-words">{q.task}</p><p className={cn('mt-1 text-[10px]',colors.textMuted)} style={{color:m.color}}>{m.name} · {q.xp} XP</p></div><button aria-label="Delete quest" disabled={busy} onClick={()=>void act('delete')} className="p-2 opacity-55"><Trash2 size={15}/></button></div>
    <button disabled={busy} onClick={()=>void act('bucket',{bucket:q.bucket==='main'?'side':'main'})} className={cn('mt-2 text-[10px] underline',colors.textMuted)}>{q.bucket==='main'?'Move to Side Quests':'Make a Main Quest'}</button>
    {q.roomADay&&onRooms&&<button onClick={onRooms} className={cn('ml-4 mt-2 text-[10px] underline',colors.textMuted)}>Not this room today? Swap it</button>}
  </article>;
}

/** One Room a Day, in her hands: switch it on or off, swap today's room, and
 *  decide which rooms are in the rotation and how often each one comes up. */
function RoomEditor({ state, colors, onChange, desk }: {state:LifeState;colors:ThemeColors;onChange:(s:LifeState)=>void;desk?:boolean}) {
  // A house that has not restarted since this screen arrived answers without the editor's fields.
  const ready=!!state.roomADay&&Array.isArray(state.roomADay.weights);
  const plan:RoomADay=ready?state.roomADay!:{enabled:!!state.roomADay?.enabled,rooms:state.roomADay?.rooms??[],weights:[],today:null,next:state.roomADay?.next??null};
  const [draft,setDraft]=useState<RoomWeight[]>(plan.weights); const [name,setName]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [saved,setSaved]=useState(false);
  const saveKey=JSON.stringify(plan.weights);
  useEffect(()=>{setDraft(JSON.parse(saveKey) as RoomWeight[]);},[saveKey]);
  const dirty=JSON.stringify(draft)!==saveKey;
  const send=async(body:unknown,done?:()=>void)=>{setBusy(true);setError('');setSaved(false);try{onChange(await lifeRequest('/rooms',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));done?.();}catch(e){setError(e instanceof Error?e.message:'The rooms could not be saved.');}finally{setBusy(false)}};
  const add=()=>{const room=name.trim();if(!room)return;if(draft.some(w=>w.name.toLowerCase()===room.toLowerCase())){setError('That room is already on the list. Raise its count instead.');return;}setError('');setDraft(d=>[...d,{name:room,times:1}]);setName('');};
  const days=draft.reduce((n,w)=>n+w.times,0);
  const card=cn('rounded-2xl border p-4',colors.panelBg,colors.panelBorder); const dominion=LIFE_META.dominion.color;
  const round='flex h-9 w-9 shrink-0 items-center justify-center rounded-full border disabled:opacity-30';
  if(desk){
    if(!ready)return <DeskWin title="rooms.cfg" slot={2}><p className="dk-q-empty">The room editor opens after the house's next restart. Your rooms are safe as they are.</p></DeskWin>;
    const step=(i:number,by:number)=>setDraft(d=>d.map((x,n)=>n===i?{...x,times:x.times+by}:x));
    return <>
      <DeskWin title="rooms.cfg" slot={2}>
        <div className="dk-rrow"><span className="dk-rmain"><b>One Room a Day</b><small>One room, reset to livable. An unfinished room just waits. Nothing stacks.</small></span>
          <button type="button" role="switch" aria-checked={plan.enabled} aria-label="One Room a Day" className="dk-switch" data-on={plan.enabled} disabled={busy||(!plan.enabled&&!plan.rooms.length)} onClick={()=>void send({enabled:!plan.enabled})}><b data-side="on">ON</b><b data-side="off">OFF</b></button></div>
      </DeskWin>
      {plan.enabled&&<DeskWin title="today.txt" slot={4} tilt={1}>
        {plan.today?<>
          <div className="dk-rtoday"><small>today's room</small><b>{plan.today}</b></div>
          {plan.weights.some(w=>w.name!==plan.today)&&<div className="dk-rswap"><small>Not feeling it? Tap another and today's room becomes that one.</small><div className="dk-rchips">{plan.weights.filter(w=>w.name!==plan.today).map(w=><button key={w.name} type="button" className="dk-rbtn" disabled={busy} onClick={()=>void send({today:w.name})}>{w.name}</button>)}</div></div>}
        </>:<div className="dk-rtoday"><small>today</small><b>Today's room is settled.</b>{plan.next&&<small>Up next: {plan.next}.</small>}</div>}
      </DeskWin>}
      <DeskWin title="rotation.cfg" right={`${days}-day cycle`} slot={5}>
        <p className="dk-rnote">The number is how many times a room comes up each cycle. Rooms that get messy faster get a bigger number.</p>
        {draft.map((w,i)=><div key={w.name} className="dk-rrow"><span className="dk-rmain"><b>{w.name}</b></span>
          <span className="dk-rstep"><button type="button" aria-label={`${w.name} less often`} disabled={w.times<=1} onClick={()=>step(i,-1)}>−</button><em aria-label={`${w.times} times per cycle`}>{w.times}×</em><button type="button" aria-label={`${w.name} more often`} disabled={w.times>=7} onClick={()=>step(i,1)}>+</button></span>
          <button type="button" className="dk-rx" aria-label={`Remove ${w.name}`} disabled={draft.length<=1} onClick={()=>setDraft(d=>d.filter((_,n)=>n!==i))}>✕</button></div>)}
        <div className="dk-radd"><input aria-label="New room" value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add();}} maxLength={40} placeholder="add a room"/><button type="button" className="dk-rbtn" disabled={!name.trim()||draft.length>=20} onClick={add}>+ add</button></div>
        {error&&<p role="alert" className="dk-lerr">{error}</p>}
        {dirty&&<div className="dk-ltools"><button type="button" className="dk-rbtn" disabled={busy} onClick={()=>setDraft(plan.weights)}>undo changes</button><button type="button" className="dk-lbig" disabled={busy||!draft.length} onClick={()=>void send({weights:draft,...(plan.rooms.length?{}:{enabled:true})},()=>setSaved(true))}>{busy?'SAVING…':'SAVE ROOMS'}</button></div>}
        {saved&&!dirty&&<p role="status" className="dk-rnote">Saved. The rotation picks up where it was.</p>}
      </DeskWin>
    </>;
  }
  if(!ready)return <div data-appearance-card="" className={cn(card,'text-center')}><Castle className="mx-auto mb-2" style={{color:dominion}}/><h2 className="font-semibold">The room editor is waiting for a restart.</h2><p className={cn('mt-1 text-sm',colors.textMuted)}>It opens after the house's next backend restart. Your rooms are safe as they are.</p></div>;
  return <div className="space-y-4">
    <section data-appearance-card="" className={cn(card,'flex items-center gap-3')}><Castle size={24} strokeWidth={1.8} style={{color:dominion}}/><div className="min-w-0 flex-1"><h2 className="font-semibold">One Room a Day</h2><p className={cn('text-xs',colors.textMuted)}>One room, reset to livable. An unfinished room just waits. Nothing stacks.</p></div>
      <button role="switch" aria-checked={plan.enabled} aria-label="One Room a Day" disabled={busy||(!plan.enabled&&!plan.rooms.length)} onClick={()=>void send({enabled:!plan.enabled})} className="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40" style={{background:plan.enabled?dominion:'var(--bytelight-hairline)'}}><span className="absolute top-0.5 h-6 w-6 rounded-full bg-white transition-all" style={{left:plan.enabled?'22px':'2px'}}/></button></section>
    {plan.enabled&&<section data-appearance-card="" className={cn(card,'space-y-3')} style={{borderLeft:`3px solid ${dominion}`}}>
      {plan.today?<><div><p className="text-[10px] uppercase tracking-widest" style={{color:dominion}}>Today’s room</p><h3 className="text-xl font-semibold">{plan.today}</h3></div>
        <div><p className={cn('mb-2 text-xs',colors.textMuted)}>Not feeling it? Tap another and today’s room becomes that one.</p><div className="flex flex-wrap gap-2">{plan.weights.filter(w=>w.name!==plan.today).map(w=><button key={w.name} disabled={busy} onClick={()=>void send({today:w.name})} className="min-h-9 rounded-full border px-3 text-xs disabled:opacity-50" style={{borderColor:'var(--bytelight-hairline)'}}>{w.name}</button>)}</div></div></>
      :<div><p className="text-[10px] uppercase tracking-widest" style={{color:dominion}}>Today</p><h3 className="font-semibold">Today’s room is settled.</h3>{plan.next&&<p className={cn('text-sm',colors.textMuted)}>Up next: {plan.next}.</p>}</div>}
    </section>}
    <section className="space-y-2"><div className="flex items-baseline justify-between"><h2 className="text-xs uppercase tracking-widest" style={{color:colors.accent}}>The rotation</h2><span className={cn('text-[10px]',colors.textMuted)}>{days}-day cycle</span></div>
      <p className={cn('text-xs',colors.textMuted)}>The number is how many times a room comes up each cycle. Rooms that get messy faster get a bigger number.</p>
      {draft.map((w,i)=><div key={w.name} data-appearance-card="" className={cn('flex items-center gap-2 rounded-2xl border p-2 pl-4',colors.panelBg,colors.panelBorder)}><strong className="min-w-0 flex-1 break-words text-sm">{w.name}</strong>
        <button aria-label={`${w.name} less often`} disabled={w.times<=1} onClick={()=>setDraft(d=>d.map((x,n)=>n===i?{...x,times:x.times-1}:x))} className={round} style={{borderColor:'var(--bytelight-hairline)'}}><Minus size={15}/></button>
        <span className="w-8 text-center text-sm font-semibold" aria-label={`${w.times} times per cycle`}>{w.times}×</span>
        <button aria-label={`${w.name} more often`} disabled={w.times>=7} onClick={()=>setDraft(d=>d.map((x,n)=>n===i?{...x,times:x.times+1}:x))} className={round} style={{borderColor:'var(--bytelight-hairline)'}}><Plus size={15}/></button>
        <button aria-label={`Remove ${w.name}`} disabled={draft.length<=1} onClick={()=>setDraft(d=>d.filter((_,n)=>n!==i))} className="p-2 opacity-55 disabled:opacity-20"><Trash2 size={15}/></button></div>)}
      <div className="flex gap-2"><input aria-label="New room" value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add();}} maxLength={40} placeholder="Add a room" className={cn('min-h-11 w-full rounded-xl border bg-transparent px-3 text-base',colors.panelBorder)}/><button disabled={!name.trim()||draft.length>=20} onClick={add} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border px-4 text-sm font-semibold disabled:opacity-40" style={{borderColor:colors.accent,color:colors.accent}}><Plus size={16}/>Add</button></div>
      {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
      {dirty&&<div className="flex gap-2"><button disabled={busy} onClick={()=>setDraft(plan.weights)} className="min-h-11 flex-1 rounded-xl border text-sm" style={{borderColor:'var(--bytelight-hairline)'}}>Undo changes</button><button disabled={busy||!draft.length} onClick={()=>void send({weights:draft,...(plan.rooms.length?{}:{enabled:true})},()=>setSaved(true))} className="min-h-11 flex-[2] rounded-xl font-semibold disabled:opacity-50" style={{background:colors.accent,color:'var(--bytelight-on-accent)'}}>{busy?'Saving…':'Save rooms'}</button></div>}
      {saved&&!dirty&&<p role="status" className={cn('text-center text-xs',colors.textMuted)}>Saved. The rotation picks up where it was.</p>}
    </section>
  </div>;
}

type Draft={title:string;task:string;category:LifeCategory;xp:number;bucket?:'main'|'side'};
function Forge({ colors, onAdded, seed, desk }: {colors:ThemeColors;onAdded:(s:LifeState)=>void;seed?:string;desk?:boolean}) {
  const [dump,setDump]=useState(seed??''); const [drafts,setDrafts]=useState<Draft[]>([]); const [busy,setBusy]=useState(false); const [error,setError]=useState('');
  const forge=async(text:string=dump)=>{setBusy(true);setError('');try{const r=await apiFetch('/api/questing/life/forge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dump:text})});const j=await r.json();if(!r.ok)throw new Error(j.error);setDrafts(j.quests.map((q:Draft,i:number)=>({...q,bucket:i<3?'main':'side'})));}catch(e){setError(e instanceof Error?e.message:'The Forge went dark.');}finally{setBusy(false)}};
  const add=async()=>{setBusy(true);try{const s=await lifeRequest('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({quests:drafts})});onAdded(s);window.dispatchEvent(new Event('bytelight:life-quests'));setDrafts([]);setDump('');}catch(e){setError(e instanceof Error?e.message:'Could not add quests.');}finally{setBusy(false)}};
  // A pile handed over from Today's notepad is forged the moment this opens.
  const seeded=useRef(false);
  useEffect(()=>{if(seed?.trim()&&!seeded.current){seeded.current=true;void forge(seed);}},[]); // eslint-disable-line react-hooks/exhaustive-deps
  if(desk){
    const patch=(i:number,p:Partial<Draft>)=>setDrafts(d=>d.map((x,n)=>n===i?{...x,...p}:x));
    if(!drafts.length)return <>
      <DeskWin title="brain_dump.txt" right={`${dump.length} / 4000`} slot={2} className="dk-fwrite">
        <p className="dk-rnote">What's rattling around in your head? Throw the whole pile in. No formatting required.</p>
        <textarea className="dk-fpad" aria-label="Brain dump" value={dump} onChange={e=>setDump(e.target.value)} placeholder="everything, in any order…" maxLength={4000}/>
        {error&&<p role="alert" className="dk-lerr">{error}</p>}
        <div className="dk-ltools dk-ltools-end"><button type="button" className="dk-lbig" disabled={busy||!dump.trim()} onClick={()=>void forge()}>{busy?'FORGING…':'FORGE ▸'}</button></div>
      </DeskWin>
      {busy&&<DeskWin title="forging.txt" slot={6} tilt={0} className="dk-fbusy"><p className="dk-q-empty">Sorting your pile into quests. This takes a few seconds.</p></DeskWin>}
    </>;
    return <>
      <DeskWin title="review.txt" right={`${drafts.length} ${drafts.length===1?'quest':'quests'}`} slot={2}><p className="dk-rnote">Look these over before they enter Today. Change anything. Nothing is added until you press the button at the bottom.</p></DeskWin>
      {drafts.map((q,i)=>{const m=LIFE_META[q.category];return <DeskWin key={i} title={`quest_${String(i+1).padStart(2,'0')}.txt`} right={q.bucket==='main'?'main':'side'} slot={3+(i%5)}>
        <div className="dk-fedit">
          <label><small>title</small><input aria-label="Quest title" value={q.title} onChange={e=>patch(i,{title:e.target.value})}/></label>
          <label><small>what you'll do</small><input aria-label="Task" value={q.task} onChange={e=>patch(i,{task:e.target.value})}/></label>
          <label><small>path</small><span className="dk-fpath"><i className="dk-fico" style={{background:m.color}} aria-hidden><m.Icon size={15} strokeWidth={2.25}/></i><select aria-label="Category" value={q.category} onChange={e=>patch(i,{category:e.target.value as LifeCategory})}>{Object.entries(LIFE_META).map(([id,x])=><option key={id} value={id}>{x.name} · {x.plain}</option>)}</select></span></label>
          <div className="dk-frow"><small>how hard to start</small><span className="dk-seg" role="group" aria-label="XP">{[5,10,20,30].map(x=><button key={x} type="button" aria-pressed={q.xp===x} onClick={()=>patch(i,{xp:x})}>{x}</button>)}</span></div>
          <div className="dk-frow"><small>kind</small><span className="dk-seg" role="group" aria-label="Main or side quest"><button type="button" aria-pressed={q.bucket==='main'} onClick={()=>patch(i,{bucket:'main'})}>main</button><button type="button" aria-pressed={q.bucket!=='main'} onClick={()=>patch(i,{bucket:'side'})}>side</button></span></div>
        </div>
        <div className="dk-ltools dk-ltools-end"><button type="button" className="dk-rbtn" onClick={()=>setDrafts(d=>d.filter((_,n)=>n!==i))}>remove</button></div>
      </DeskWin>;})}
      {error&&<DeskWin title="error.txt" slot={6}><p role="alert" className="dk-lerr">{error}</p></DeskWin>}
      <div className="dk-fend"><button type="button" className="dk-rbtn" disabled={busy} onClick={()=>setDrafts([])}>◂ back to the pile</button><button type="button" className="dk-lbig" disabled={busy||!drafts.length} onClick={()=>void add()}>{busy?'ADDING…':`ADD ${drafts.length} TO TODAY ▸`}</button></div>
    </>;
  }
  const field=cn('w-full rounded-xl border bg-transparent px-3 py-2 text-sm',colors.panelBorder);
  if(!drafts.length)return <section data-appearance-card="" className={cn('rounded-2xl border p-4 space-y-3',colors.panelBg,colors.panelBorder)}><div><p className="text-xs uppercase tracking-widest" style={{color:colors.accent}}>The Quest Forge</p><h2 className="text-xl font-semibold">What’s rattling around in your head?</h2></div><textarea className={cn(field,'min-h-36 text-base')} value={dump} onChange={e=>setDump(e.target.value)} placeholder="Throw the whole pile in here. No formatting required." maxLength={4000}/>{error&&<p role="alert" className="text-sm text-red-400">{error}</p>}<button disabled={busy||!dump.trim()} onClick={()=>void forge()} className="min-h-11 w-full rounded-xl font-semibold disabled:opacity-50" style={{background:colors.accent,color:'var(--bytelight-on-accent)'}}><WandSparkles size={17} className="mr-2 inline"/>{busy?'Forging…':'Separate into quests'}</button></section>;
  return <div className="space-y-3"><p className={cn('text-sm',colors.textMuted)}>Review everything before it enters Today.</p>{drafts.map((q,i)=><article key={i} data-appearance-card="" className={cn('rounded-2xl border p-3 space-y-2',colors.panelBg,colors.panelBorder)}><input aria-label="Quest title" className={field} value={q.title} onChange={e=>setDrafts(d=>d.map((x,n)=>n===i?{...x,title:e.target.value}:x))}/><input aria-label="Task" className={field} value={q.task} onChange={e=>setDrafts(d=>d.map((x,n)=>n===i?{...x,task:e.target.value}:x))}/><div className="flex gap-2"><select className={field} value={q.category} onChange={e=>setDrafts(d=>d.map((x,n)=>n===i?{...x,category:e.target.value as LifeCategory}:x))}>{Object.entries(LIFE_META).map(([id,m])=><option key={id} value={id}>{m.name}</option>)}</select><select className={cn(field,'w-28')} value={q.xp} onChange={e=>setDrafts(d=>d.map((x,n)=>n===i?{...x,xp:Number(e.target.value)}:x))}>{[5,10,20,30].map(x=><option key={x} value={x}>{x} XP</option>)}</select></div><div className="flex justify-between"><button onClick={()=>setDrafts(d=>d.filter((_,n)=>n!==i))} className="text-xs opacity-65">Remove</button><button onClick={()=>setDrafts(d=>d.map((x,n)=>n===i?{...x,bucket:x.bucket==='main'?'side':'main'}:x))} className="text-xs underline">{q.bucket==='main'?'Main Quest':'Side Quest'}</button></div></article>)}{error&&<p role="alert" className="text-sm text-red-400">{error}</p>}<button disabled={busy||!drafts.length} onClick={()=>void add()} className="min-h-11 w-full rounded-xl font-semibold" style={{background:colors.accent,color:'var(--bytelight-on-accent)'}}>Forge My Day · {drafts.length} quests</button></div>;
}

/* ── Desktop look (her design, 2026-12-06): Today as a quest log ───────── */

const Dots=()=> <span className="dk-dots" aria-hidden><i/><i/><i/></span>;

function DeskQuestRow({ q, level, onChange, onDone, onRooms }: {q:LifeQuest;level:number;onChange:(s:LifeState)=>void;onDone:(q:LifeQuest)=>void;onRooms:()=>void}) {
  const [busy,setBusy]=useState(false); const [open,setOpen]=useState(false); const m=LIFE_META[q.category];
  const complete=async(e:React.MouseEvent<HTMLButtonElement>)=>{const r=e.currentTarget.getBoundingClientRect();setBusy(true);try{const s=await lifeRequest(`/${q.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete'})});const now=s.categories.find(c=>c.id===q.category)?.level??level;launchQuestFireworks({x:r.left+r.width/2,y:r.top+r.height/2,color:m.color,xp:q.xp,label:m.name,levelUp:now>level?now:undefined});onDone(q);onChange(s);window.dispatchEvent(new Event('bytelight:life-quests'));}finally{setBusy(false)}};
  const act=async(action:string,extra={})=>{setBusy(true);try{onChange(await lifeRequest(`/${q.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra})}));window.dispatchEvent(new Event('bytelight:life-quests'));}finally{setBusy(false)}};
  return <div className="dk-q" data-open={open||undefined}>
    <div className="dk-q-row">
      <button type="button" className="dk-q-box" disabled={busy} aria-label={`Complete ${q.task||q.title}`} onClick={e=>void complete(e)}/>
      <button type="button" className="dk-q-text" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>
        <strong>{q.title}</strong>
        {q.task&&q.task!==q.title&&<span className="dk-q-task">{q.task}</span>}
        <span className="dk-q-chips"><span className="dk-q-chip"><m.Icon size={11} strokeWidth={2.2} aria-hidden/>{m.name.toLowerCase()}</span>{q.carried&&<span className="dk-q-chip dk-q-carried">carried forward</span>}</span>
      </button>
      <span className="dk-q-xp">+{q.xp}</span>
    </div>
    {open&&<div className="dk-q-more">
      <button type="button" disabled={busy} onClick={()=>void act('bucket',{bucket:q.bucket==='main'?'side':'main'})}>{q.bucket==='main'?'move to side quests':'make it a main quest'}</button>
      {q.roomADay&&<button type="button" onClick={onRooms}>swap room</button>}
      <button type="button" disabled={busy} onClick={()=>void act('delete')}><Trash2 size={12} aria-hidden/> delete</button>
    </div>}
  </div>;
}

function DeskFolder({ title, slot, quests, done, state, onChange, onDone, onRooms, foot }: {title:string;slot:number;quests:LifeQuest[];done:LifeQuest[];state:LifeState;onChange:(s:LifeState)=>void;onDone:(q:LifeQuest)=>void;onRooms:()=>void;foot?:React.ReactNode}) {
  const n=quests.length+done.length;
  return <section className="dk-win dk-qwin" data-desk="" data-slot={slot}>
    <div className="dk-bar"><span className="dk-bar-title">{title}</span><span className="dk-apps-count">{n} {n===1?'item':'items'}</span><Dots/></div>
    {quests.map(q=><DeskQuestRow key={q.id} q={q} level={state.categories.find(c=>c.id===q.category)?.level??0} onChange={onChange} onDone={onDone} onRooms={onRooms}/>)}
    {done.map(q=><div key={`done-${q.id}`} className="dk-q dk-q-done"><div className="dk-q-row"><span className="dk-q-box" data-done="true" aria-hidden><Check size={15} strokeWidth={3}/></span><span className="dk-q-text"><strong>{q.title}</strong><span className="dk-q-chips"><span className="dk-q-chip">{LIFE_META[q.category].name.toLowerCase()}</span></span></span><span className="dk-q-xp" data-done="true">+{q.xp}</span></div></div>)}
    {foot}
  </section>;
}

function DeskToday({ state, onChange, go, onForge }: {state:LifeState;onChange:(s:LifeState)=>void;go:(v:'vault'|'rooms'|'forge')=>void;onForge:(dump:string)=>void}) {
  const [done,setDone]=useState<LifeQuest[]>([]); const [vaultShut,setVaultShut]=useState(false); const [dump,setDump]=useState(''); const [busy,setBusy]=useState(false);
  const level=state.categories.reduce((n,c)=>n+c.level,0); const next=nextVault(state.categories); const lit=next?meterFill(next.current,next.needed):0;
  const roomQuest=state.quests.find(q=>q.roomADay); const plan=state.roomADay;
  const open=state.quests.filter(q=>!q.roomADay); const main=open.filter(q=>q.bucket==='main'); const side=open.filter(q=>q.bucket==='side');
  const doneMain=done.filter(q=>q.bucket==='main'&&!q.roomADay); const doneSide=done.filter(q=>q.bucket==='side'&&!q.roomADay);
  const pending=state.pendingRewards[0]; const onDone=(q:LifeQuest)=>setDone(d=>[...d,q]);
  const finishRoom=async(e:React.MouseEvent<HTMLButtonElement>)=>{if(!roomQuest)return;const q=roomQuest,m=LIFE_META[q.category],r=e.currentTarget.getBoundingClientRect(),before=state.categories.find(c=>c.id===q.category)?.level??0;setBusy(true);try{const s=await lifeRequest(`/${q.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete'})});const now=s.categories.find(c=>c.id===q.category)?.level??before;launchQuestFireworks({x:r.left+r.width/2,y:r.top+r.height/2,color:m.color,xp:q.xp,label:m.name,levelUp:now>before?now:undefined});onDone(q);onChange(s);window.dispatchEvent(new Event('bytelight:life-quests'));}finally{setBusy(false)}};
  return <>
    <section className="dk-win dk-qwin" data-desk="" data-slot="1">
      <div className="dk-bar"><span className="dk-bar-title">you.sav</span><button type="button" className="dk-qbar-link" onClick={()=>go('vault')}>{state.collection.length} {state.collection.length===1?'relic':'relics'} ▸</button><Dots/></div>
      <div className="dk-save">
        <div className="dk-save-lvl"><span>LEVEL</span><b>{level}</b></div>
        <div className="dk-save-xp">
          <div className="dk-save-lab"><span>LIFE XP</span><span>{next?`${next.current} / ${next.needed}`:`${state.totalXp}`}</span></div>
          <div className="dk-meter" role="img" aria-label={next?`${next.current} of ${next.needed} XP`:'XP'}>{Array.from({length:12},(_,i)=><i key={i} data-on={i<lit||undefined}/>)}</div>
          <p>{next?<>{next.left} XP to your next reward vault <small>· {LIFE_META[next.id].name.toLowerCase()}</small></>:`${state.totalXp} XP earned so far`}</p>
        </div>
      </div>
    </section>

    {pending&&!vaultShut&&<section className="dk-win dk-qwin dk-qpop" data-desk="">
      <div className="dk-bar"><span className="dk-bar-title">vault.exe</span><button type="button" className="dk-apps-back" aria-label="Not now" onClick={()=>setVaultShut(true)}>✕</button></div>
      <div className="dk-qpop-body"><p>A REWARD VAULT IS WAITING</p>
        <div className="dk-chests" aria-hidden>{pending.choices.slice(0,3).map((c,i)=><i key={c.id} data-n={i}>?</i>)}</div>
        <button type="button" className="dk-apps-ok" onClick={()=>go('vault')}>OPEN</button>
        {state.pendingRewards.length>1&&<small>+ {state.pendingRewards.length-1} more sealed</small>}
      </div>
    </section>}

    {(roomQuest||plan?.enabled)&&<section className="dk-win dk-qwin" data-desk="" data-slot="3">
      <div className="dk-bar"><span className="dk-bar-title">todays_room.txt</span>{roomQuest&&<span className="dk-apps-count">+{roomQuest.xp} XP</span>}<Dots/></div>
      <div className="dk-room">
        <div className="dk-room-head"><i aria-hidden><Castle size={22} strokeWidth={2}/></i><div>
          {roomQuest?<><b>{plan?.today||roomQuest.title}</b><span>{roomQuest.task&&roomQuest.task!==(plan?.today||roomQuest.title)?roomQuest.task:'Reset to livable. That’s the whole job.'}</span></>
            :<><b>Settled.</b><span>{plan?.next?`Today’s room is done. Up next: ${plan.next}.`:'Today’s room is done.'}</span></>}
        </div></div>
        <div className="dk-room-btns">
          {roomQuest&&<button type="button" className="dk-room-done" disabled={busy} onClick={e=>void finishRoom(e)}><Check size={14} strokeWidth={3} aria-hidden/> it’s livable</button>}
          <button type="button" onClick={()=>go('rooms')}>{roomQuest?'swap room':'the rotation'}</button>
        </div>
      </div>
    </section>}

    <DeskFolder title="main_quests/" slot={2} quests={main} done={doneMain} state={state} onChange={onChange} onDone={onDone} onRooms={()=>go('rooms')}
      foot={<>{!main.length&&!doneMain.length&&<p className="dk-q-empty">{open.length?'nothing main today.':'Today is uncharted. Give the notepad below whatever is rattling around.'}</p>}<div className="dk-apps-foot dk-q-foot"><span>{done.length} done this visit</span><span>tap the box · tap a quest for more</span></div></>}/>
    {(side.length>0||doneSide.length>0)&&<DeskFolder title="side_quests/" slot={5} quests={side} done={doneSide} state={state} onChange={onChange} onDone={onDone} onRooms={()=>go('rooms')}/>}

    <section className="dk-win dk-qwin" data-desk="" data-slot="4">
      <div className="dk-bar"><span className="dk-bar-title">brain_dump.txt</span><Dots/></div>
      <form className="dk-dump" onSubmit={e=>{e.preventDefault();if(dump.trim())onForge(dump);}}>
        <textarea value={dump} onChange={e=>setDump(e.target.value)} maxLength={4000} placeholder="throw the whole pile in here…" aria-label="Brain dump"/>
        <button type="submit" disabled={!dump.trim()}>FORGE ▸</button>
      </form>
    </section>
  </>;
}


export function LifeQuesting({ colors, desk, onBack }: {colors:ThemeColors;desk?:boolean;onBack?:()=>void}) {
  const [state,setState]=useState<LifeState>(); const [view,setView]=useState<'today'|'wheel'|'forge'|'vault'|'rooms'>('today');const [gate,setGate]=useState(false); const [error,setError]=useState(''); const [seed,setSeed]=useState('');
  useEffect(()=>{void lifeRequest().then(setState).catch(e=>setError(e.message));},[]);
  const groups=useMemo(()=>({main:state?.quests.filter(q=>q.bucket==='main')??[],side:state?.quests.filter(q=>q.bucket==='side')??[]}),[state]);
  const tab=(id:typeof view,label:string)=><button onClick={()=>setView(id)} className="min-h-10 shrink-0 rounded-xl px-3 text-xs font-semibold" style={view===id?{background:colors.accent,color:'var(--bytelight-on-accent)'}:undefined}>{label}</button>;
  if(desk&&!error){
    const word=(id:typeof view,label:string)=><button type="button" className="dk-menu-word" data-on={view===id||(id==='today'&&view==='vault')} onClick={()=>{setSeed('');setView(id);}}>{label}</button>;
    return <>
      <section className="dk-win dk-qwin dk-qfirst" data-desk="">
        <div className="dk-bar"><button type="button" className="dk-apps-back" aria-label="Back from Questing" onClick={onBack}>◂</button><span className="dk-bar-title">quest_log.exe</span><HouseSoundToggle className="dk-qbar-sound"/><Dots/></div>
        <div className="dk-apps-menu dk-qmenu">{word('today','Today')}{word('wheel','Wheel')}{word('forge','Forge')}{word('rooms','Rooms')}</div>
      </section>
      {!state?<section className="dk-win dk-qwin" data-desk=""><p className="dk-q-empty">opening the quest log…</p></section>
        :view==='today'?<DeskToday state={state} onChange={setState} go={v=>setView(v)} onForge={d=>{setSeed(d);setView('forge');}}/>
        :view==='wheel'?<DeskWheel state={state}/>
        :view==='forge'?<Forge key={seed} seed={seed} desk colors={colors} onAdded={s=>{setState(s);setSeed('');setView('today')}}/>
        :view==='rooms'?<RoomEditor desk state={state} colors={colors} onChange={s=>{setState(s);window.dispatchEvent(new Event('bytelight:life-quests'));}}/>
        :<RewardVault desk state={state} colors={colors} onChange={setState}/>}
    </>;
  }
  if(error)return <div className="mx-auto max-w-xl p-4"><div role="alert" data-appearance-card="" className={cn('rounded-2xl border p-6 text-center',colors.panelBg,colors.panelBorder)}><Sparkles className="mx-auto mb-2" style={{color:colors.accent}}/><h2 className="font-semibold">Questing is waiting for activation.</h2><p className={cn('mt-1 text-sm',colors.textMuted)}>The new screen arrived before its data service. It will open after the next service reload.</p></div></div>;
  return <div className="mx-auto max-w-xl p-4 pb-20 space-y-4"><nav data-appearance-card="" className={cn('sticky top-0 z-10 flex gap-1 overflow-x-auto rounded-2xl border p-2 scrollbar-hide',colors.panelBg,colors.panelBorder)}>{tab('today','Today')}{tab('wheel','Wheel')}{tab('forge','Brain Dump')}{tab('vault',`Vault${state?.pendingRewards.length?` · ${state.pendingRewards.length}`:''}`)}{tab('rooms','Rooms')}<button onClick={()=>setGate(true)} className="min-h-10 shrink-0 rounded-xl px-3 text-xs font-semibold" style={{color:colors.accent}}>Adventure ✦</button></nav>{gate&&<AdventureGate onLeave={()=>setGate(false)}/>}{error&&<p role="alert">{error}</p>}{!state?<p className={colors.textMuted}>Opening the Life Wheel…</p>:view==='wheel'?<Dashboard state={state} colors={colors}/>:view==='forge'?<Forge colors={colors} onAdded={s=>{setState(s);setView('today')}}/>:view==='vault'?<RewardVault state={state} colors={colors} onChange={setState}/>:view==='rooms'?<RoomEditor state={state} colors={colors} onChange={s=>{setState(s);window.dispatchEvent(new Event('bytelight:life-quests'));}}/>:<div className="space-y-4"><TodayBanner state={state} colors={colors}/>{state.pendingRewards.length>0&&<button onClick={()=>setView('vault')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl font-semibold" style={{background:LIFE_META[state.pendingRewards[0].category].color,color:'#21151d'}}><Gift size={18}/>A reward vault is waiting</button>}<button onClick={()=>setView('forge')} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold" style={{borderColor:colors.accent,color:colors.accent}}><Plus size={17}/>Brain dump more</button>{groups.main.length>0&&<section className="space-y-2"><h2 className="text-xs uppercase tracking-widest" style={{color:colors.accent}}>Main Quests</h2>{groups.main.map(q=><QuestCard key={q.id} q={q} colors={colors} onChange={setState} level={state.categories.find(c=>c.id===q.category)?.level??0} onRooms={()=>setView('rooms')}/>)}</section>}{groups.side.length>0&&<section className="space-y-2"><h2 className={cn('text-xs uppercase tracking-widest',colors.textMuted)}>Side Quests</h2>{groups.side.map(q=><QuestCard key={q.id} q={q} colors={colors} onChange={setState} level={state.categories.find(c=>c.id===q.category)?.level??0} onRooms={()=>setView('rooms')}/>)}</section>}{!state.quests.length&&<div data-appearance-card="" className={cn('rounded-2xl border p-6 text-center',colors.panelBg,colors.panelBorder)}><Sparkles className="mx-auto mb-2" style={{color:colors.accent}}/><h2 className="font-semibold">Today is uncharted.</h2><p className={cn('text-sm',colors.textMuted)}>Give the Forge whatever is rattling around.</p></div>}</div>}</div>;
}

export { LifeWheel };
