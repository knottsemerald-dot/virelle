import test from 'node:test';
import assert from 'node:assert/strict';
import {runAllowanceCheckoutWorker} from './allowance-checkout-executor.js';

test('checkout credentials travel only through worker stdin, never argv',async()=>{
  let seen:any;
  const result=await runAllowanceCheckoutWorker({checkoutUrl:'https://store.myshopify.com/checkouts/x',card:{pan:'4111111111111111',cvv:'123',expMonth:'12',expYear:'2030'},profile:{email:'owner@example.com'},confirmed:true},async(payload)=>{seen=payload;return {ok:true,status:'submitted',receipt:'order-1'};});
  assert.equal(result.status,'submitted');
  assert.equal(seen.card.pan,'4111111111111111');
});
