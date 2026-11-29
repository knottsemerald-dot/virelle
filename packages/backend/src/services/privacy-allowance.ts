import { getSecret } from './secrets.js';

const BASE = 'https://api.privacy.com/v1';
export const PRIVACY_SECRET = 'allowance_privacy_api_key';

type FetchLike = typeof fetch;

function key(){
  const value=getSecret(PRIVACY_SECRET);
  if(!value) throw new Error('Privacy API key is not connected');
  return value;
}

async function request(path:string,init:RequestInit={},fetcher:FetchLike=fetch){
  const res=await fetcher(`${BASE}${path}`,{...init,headers:{Accept:'application/json','Content-Type':'application/json',Authorization:`api-key ${key()}`,...init.headers},signal:AbortSignal.timeout(12_000)});
  const body=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(typeof body?.message==='string'?body.message:typeof body?.error==='string'?body.error:`Privacy returned ${res.status}`);
  return body;
}

export function privacyConfigured(){ return Boolean(getSecret(PRIVACY_SECRET)); }

export async function testPrivacyConnection(fetcher:FetchLike=fetch){
  await request('/cards?page_size=1',{},fetcher);
  return {ok:true,configured:true};
}

/** Privacy requires whole-dollar card limits. Reserve this rounded ceiling in Virelle first. */
export function privacyCardCeiling(amountCents:number){
  if(!Number.isInteger(amountCents)||amountCents<=0) throw new Error('amountCents must be positive whole cents');
  return Math.ceil(amountCents/100)*100;
}

export async function createPrivacySingleUseCard(input:{amountCents:number;memo:string},fetcher:FetchLike=fetch){
  const spendLimit=privacyCardCeiling(input.amountCents);
  const card=await request('/cards',{method:'POST',body:JSON.stringify({type:'SINGLE_USE',memo:input.memo.slice(0,80),spend_limit:spendLimit,spend_limit_duration:'TRANSACTION',state:'OPEN'})},fetcher);
  return {card,spendLimit};
}

export async function closePrivacyCard(token:string,fetcher:FetchLike=fetch){
  if(!/^[0-9a-f-]{36}$/i.test(token)) throw new Error('Invalid Privacy card token');
  await request(`/cards/${token}`,{method:'PATCH',body:JSON.stringify({state:'CLOSED'})},fetcher);
  return {ok:true};
}

export async function listPrivacyTransactions(cardToken:string,fetcher:FetchLike=fetch){
  if(!/^[0-9a-f-]{36}$/i.test(cardToken)) throw new Error('Invalid Privacy card token');
  const body=await request(`/transactions?card_token=${encodeURIComponent(cardToken)}&page_size=20`,{},fetcher);
  return Array.isArray(body?.data)?body.data:[];
}
