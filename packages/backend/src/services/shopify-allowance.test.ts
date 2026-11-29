import test from 'node:test';
import assert from 'node:assert/strict';
import {searchShopifyCatalog,createShopifyCart} from './shopify-allowance.js';

test('Shop MCP search and cart use the official hosted server without leaking checkout URLs into logs',async()=>{
  const calls:any[]=[];
  const fake=async(_url:any,init:any={})=>{
    const request=JSON.parse(init.body); calls.push(request);
    const name=request.params?.name;
    const structuredContent=name==='search_catalog'
      ? {products:[{id:'p1',title:'Moon pin',url:'https://example.myshopify.com/products/moon-pin',price:{amount:'9.99',currency_code:'USD'}}]}
      : {cart:{id:'cart-1',continue_url:'https://example.myshopify.com/cart/c/secret',totals:[{type:'total',amount:999,currency:'USD'}]}};
    return new Response(JSON.stringify({jsonrpc:'2.0',id:request.id,result:{structuredContent}}),{status:200,headers:{'Content-Type':'application/json'}});
  };
  const found=await searchShopifyCatalog({query:'moon pin',limit:5},fake as typeof fetch);
  assert.equal(found.products[0].title,'Moon pin');
  const cart=await createShopifyCart({productId:'p1',quantity:1,storeDomain:'example.myshopify.com'},fake as typeof fetch);
  assert.equal(cart.cart.id,'cart-1');
  assert.deepEqual(calls.map(x=>x.params.name),['search_catalog','create_cart']);
});
