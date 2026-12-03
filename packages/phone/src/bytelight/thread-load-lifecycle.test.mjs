import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const src=fs.readFileSync(process.env.THREAD_LOAD_FIXTURE || new URL('./socket.ts',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('export async function loadThread('),src.indexOf('// Load a window of')).replace('export ','');
for(const same of [false,true])test(same?'failed refresh keeps current messages':'switch immediately removes old room messages',async()=>{
 const messages=[{id:'m',thread_id:'a'}];let state={messages,activeThreadId:'a'};
 let reject;const request=new Promise((_,r)=>reject=r);
 const run=new Function('getState','setState','apiFetch','console','let threadLoadRequest=0;'+ts.transpile(fn,{target:ts.ScriptTarget.ES2022})+';return loadThread;')(()=>state,p=>{state={...state,...(typeof p==='function'?p(state):p)}},()=>request,{error(){}});
 const pending=run(same?'a':'b');assert.deepEqual(state.messages,same?messages:[]);reject(Error('offline'));await pending;assert.deepEqual(state.messages,same?messages:[]);assert.equal(state.loadingThread,false);
});
