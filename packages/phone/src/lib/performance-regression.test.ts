import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
test('allowance and both Studio pollers pause when hidden and serialize requests',()=>{
 for(const p of ['../components/AllowanceApp.tsx','../components/StudioJobTray.tsx','../components/studio/use-studio-state.ts']){
 const s=read(p);assert.match(s,/startVisiblePolling/);assert.doesNotMatch(s,/setInterval\(/);
 }
});
test('reroll counts are precomputed and expensive screens load on demand',()=>{
 const s=read('../App.tsx');assert.match(s,/buildRerollCounts/);assert.doesNotMatch(s,/ksMessages\.slice\(from\)/);
 for(const name of ['StudioApp','LibraryApp','GamesApp']) assert.match(s,new RegExp(`lazy\\(\\(\\) => import\\('\\./components/${name}'\\)`));
});
import {startVisiblePolling} from './visible-polling';
import {buildRerollCounts} from './reroll-counts';
test('hidden, overlap, return, failures, and unmount polling lifecycle',async()=>{
 let hidden=true, listener=()=>{}, calls=0, release:()=>void=()=>{};
 const pending=new Map<number,()=>void>();let serial=0;
 const doc={get hidden(){return hidden},addEventListener:(_n:string,f:()=>void)=>{listener=f},removeEventListener:()=>{listener=()=>{}}};
 const timers={setTimeout:(f:()=>void)=>{pending.set(++serial,f);return serial},clearTimeout:(id:number)=>pending.delete(id)};
 const stop=startVisiblePolling(()=>{calls++;return new Promise<void>(r=>{release=r})},()=>15000,doc as any,timers as any);
 assert.equal(calls,0);hidden=false;listener();assert.equal(calls,1);
 listener();listener();assert.equal(calls,1);assert.equal(pending.size,0);
 hidden=true;listener();release();await Promise.resolve();await Promise.resolve();assert.equal(pending.size,0);
 hidden=false;listener();assert.equal(calls,2);release();await Promise.resolve();await Promise.resolve();assert.equal(pending.size,1);
 stop();assert.equal(pending.size,0);listener();assert.equal(calls,2);
 let errors=0;const end=startVisiblePolling(async()=>{errors++;throw Error('offline')},()=>15000,doc as any,timers as any);
 await Promise.resolve();await Promise.resolve();assert.equal(errors,1);assert.equal(pending.size,1);end();assert.equal(pending.size,0);
});
test('reroll suffix map matches original for all rows, including duplicate/local/deleted ids',()=>{
 const rows=Array.from({length:2000},(_,i)=>({id:i%17===0?'duplicate':i%13===0?`cmd-${i}`:`m-${i}`,deleted_at:i%7===0?'deleted':null}));
 const map=buildRerollCounts(rows);
 for(const m of rows){const i=rows.findIndex(x=>x.id===m.id);assert.equal(map.get(m.id),rows.slice(i).filter(x=>!x.deleted_at&&!x.id.startsWith('cmd-')).length)}
 assert.equal(map.get('missing')??0,0);
});
