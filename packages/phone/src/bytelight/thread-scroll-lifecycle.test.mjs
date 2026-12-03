import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync(process.env.THREAD_SCROLL_FIXTURE || new URL('../App.tsx',import.meta.url),'utf8');
const setup=source.slice(source.indexOf('  // Track scroll position'),source.indexOf('  // Keep the thread pinned'));
function fixture(){
 const effects=[], frames=[],timers=new Map();let resolvePage, requests=0, moves=0;
 const c=Object.assign(new EventTarget(),{scrollTop:0,scrollHeight:1000,clientHeight:400,scrollTo(){moves++}});
 const win={setTimeout:f=>{const n=timers.size+1;timers.set(n,f);return n},clearTimeout:n=>timers.delete(n)};
 const env={useRef:current=>({current}),useEffect:f=>effects.push(f),scrollContainerRef:{current:c},ksActiveThreadId:'a',messages:[1],osState:'messages',isLoaded:true,setIsAtBottom:()=>{},loadOlderMessages:()=>{requests++;return new Promise(r=>resolvePage=r)},requestAnimationFrame:f=>frames.push(f),forceScrollWindow:{current:0},pendingJumpMessageId:{current:null},isNearBottom:()=>false,window:win,setTimeout:win.setTimeout};
 new Function(...Object.keys(env),ts.transpile(setup,{target:ts.ScriptTarget.ES2022}))(...Object.values(env));
 const cleanup=effects.map(f=>f());
 return {c,timers,frames,cleanup,resolve:()=>resolvePage(true),requests:()=>requests,moves:()=>moves};
}
test('opening a room does not prefetch history; real scroll does, stale page cannot move next room',async()=>{
 const f=fixture();assert.equal(f.requests(),0);f.c.dispatchEvent(new Event('scroll'));assert.equal(f.requests(),1);
 f.cleanup.forEach(fn=>fn?.());f.c.scrollHeight+=200;f.resolve();await Promise.resolve();f.frames.forEach(cb=>cb());assert.equal(f.c.scrollTop,0);
});
test('touch releases startup bottom-pinning and leaving clears delayed callbacks',()=>{
 const f=fixture();assert.ok(f.timers.size);f.c.dispatchEvent(new Event('touchstart'));f.timers.forEach(cb=>cb());assert.equal(f.moves(),0);f.cleanup.forEach(fn=>fn?.());assert.equal(f.timers.size,0);
});
