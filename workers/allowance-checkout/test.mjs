import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {runCheckout} from './index.mjs';
const html=`<html><title>Test checkout</title><input name=email><input name=firstName><input name=lastName><input name=address1><input name=city><input name=postalCode><div>Order total $9.99</div><button type=submit>Pay now</button></html>`;
test('dry run fills an allowlisted checkout, reads the total, and never submits',async()=>{let submitted=false;const server=http.createServer((q,r)=>{if(q.method==='POST')submitted=true;r.end(html)}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const {port}=server.address();const url=`http://127.0.0.1:${port}/checkout`;const result=await runCheckout({checkoutUrl:url,dryRun:true,testMode:true,allowedHosts:['127.0.0.1'],profile:{email:'x@example.com'}});assert.equal(result.status,'ready');assert.equal(result.totalCents,999);assert.equal(submitted,false);server.close();});
test('rejects unapproved hosts before launching a browser',async()=>{await assert.rejects(()=>runCheckout({checkoutUrl:'https://example.com/checkout',dryRun:true}),/approved Shopify merchant/)});
test('waits for delayed shipping calculation and fills split card iframes',async()=>{
  const htmlWithAsyncShipping=`<html><title>Async Shopify</title>
    <input name="email"><input name="firstName"><input name="lastName"><input name="address1"><input name="city">
    <input name="postalCode" oninput="setTimeout(()=>{document.getElementById('tot').textContent='Total $5.30'},400)">
    <div>Subtotal $4.00</div>
    <div id="tot">Total $4.00</div>
    <iframe srcdoc="<input name='number'>"></iframe>
    <iframe srcdoc="<input name='expiry'>"></iframe>
    <iframe srcdoc="<input name='verification_value'>"></iframe>
    <button type="button" onclick="if(Array.from(document.querySelectorAll('iframe')).every(f=>f.contentDocument.querySelector('input').value)){document.body.innerHTML='<h1>Thank you!</h1>'}">Pay now</button>
  </html>`;
  const server=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(htmlWithAsyncShipping)}).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  const {port}=server.address();
  const url=`http://127.0.0.1:${port}/checkout`;
  try{
    const dry=await runCheckout({checkoutUrl:url,dryRun:true,testMode:true,allowedHosts:['127.0.0.1'],profile:{email:'a@b.c',postalCode:'92101'}});
    assert.equal(dry.totalCents,530);
    const paid=await runCheckout({checkoutUrl:url,confirmed:true,testMode:true,expectedAmountCents:530,allowedHosts:['127.0.0.1'],profile:{email:'a@b.c',postalCode:'92101'},card:{pan:'4111222233334444',expMonth:'12',expYear:'2029',cvv:'123'}});
    assert.equal(paid.ok,true);
    assert.equal(paid.status,'submitted');
  }finally{server.close();}
});

test('subscription checkout is refused before card fill or submit',async()=>{
 const server=http.createServer((_q,r)=>r.end(html.replace('Order total','Subscription plan · Order total'))).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 try{
  const result=await runCheckout({checkoutUrl:`http://127.0.0.1:${server.address().port}/checkout`,dryRun:true,testMode:true,allowedHosts:['127.0.0.1'],profile:{}});
  assert.equal(result.status,'recurring_not_allowed');
 }finally{server.close();}
});
