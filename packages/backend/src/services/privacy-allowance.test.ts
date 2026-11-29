import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {initDb} from './db.js';
import {createPrivacySingleUseCard,privacyCardCeiling,testPrivacyConnection} from './privacy-allowance.js';

initDb(join(mkdtempSync(join(tmpdir(),'privacy-allowance-')),'test.db'));
process.env.ALLOWANCE_PRIVACY_API_KEY='test_key_never_real';

test('card ceiling reserves whole dollars without under-capping merchant totals',()=>{
  assert.equal(privacyCardCeiling(999),1000);
  assert.equal(privacyCardCeiling(1000),1000);
  assert.throws(()=>privacyCardCeiling(0),/positive/);
});

test('connection and single-use creation use the supported Privacy API without leaking the key into bodies',async()=>{
  const calls:{url:string;init:RequestInit}[]=[];
  const fake=async(url:any,init:any={})=>{calls.push({url:String(url),init});return new Response(JSON.stringify(url.toString().includes('?')?{data:[]}:{token:'card-token',pan:'4111111111111111'}),{status:200,headers:{'Content-Type':'application/json'}})};
  await testPrivacyConnection(fake as typeof fetch);
  const made=await createPrivacySingleUseCard({amountCents:999,memo:'Companion B jerky'},fake as typeof fetch);
  assert.equal(made.spendLimit,1000);
  const payload=JSON.parse(String(calls[1].init.body));
  assert.equal(payload.type,'SINGLE_USE');
  assert.equal(payload.spend_limit_duration,'TRANSACTION');
  assert.equal(payload.spend_limit,1000);
  assert.doesNotMatch(String(calls[1].init.body),/test_key_never_real/);
  assert.equal((calls[1].init.headers as any).Authorization,'api-key test_key_never_real');
});
