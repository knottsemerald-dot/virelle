const SHOP_MCP='https://mcp.shop.com/';
const PROTOCOL='2026-07-28';

type FetchLike=typeof fetch;
async function call(name:string,args:any,fetcher:FetchLike){
  const meta={'io.modelcontextprotocol/protocolVersion':PROTOCOL,'io.modelcontextprotocol/clientCapabilities':{}};
  const res=await fetcher(SHOP_MCP,{method:'POST',headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json','MCP-Protocol-Version':PROTOCOL,'Mcp-Method':'tools/call','Mcp-Name':name},body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'tools/call',params:{name,arguments:args,_meta:meta}}),signal:AbortSignal.timeout(20_000)});
  if(!res.ok) throw new Error(`Shopify shopping service returned ${res.status}`);
  const text=await res.text();
  const payload=text.trimStart().startsWith('data:')?JSON.parse(text.split('\n').find(x=>x.startsWith('data:'))!.slice(5)):JSON.parse(text);
  if(payload.error) throw new Error(payload.error.message||'Shopify shopping request failed');
  const result=payload.result;
  if(result?.isError||result?.resultType==='error') throw new Error(result?.content?.[0]?.text||`Shopify ${name} failed`);
  if(result?.structuredContent) return result.structuredContent;
  const raw=result?.content?.find?.((x:any)=>x?.type==='text')?.text;
  return raw?JSON.parse(raw):result;
}

export async function searchShopifyCatalog(input:{query:string;limit?:number;maxPriceCents?:number;country?:string;currency?:string},fetcher:FetchLike=fetch){
  const query=input.query?.trim();
  if(!query) throw new Error('Tell us what to shop for');
  const limit=Math.min(20,Math.max(1,Number(input.limit)||8));
  const context={address_country:input.country||'US',currency:input.currency||'USD'};
  const filters=input.maxPriceCents?{price:{max:Math.floor(input.maxPriceCents)}}:undefined;
  return call('search_catalog',{catalog:{query,context,filters,pagination:{limit}}},fetcher);
}

export async function getShopifyProduct(input:{id:string;shop?:string},fetcher:FetchLike=fetch){
  if(!input.id) throw new Error('A Shopify product id is required');
  return call('get_product',{...(input.shop?{shop:input.shop}:{}),catalog:{id:input.id,context:{address_country:'US',currency:'USD'}}},fetcher);
}

export async function createShopifyCart(input:{productId:string;quantity?:number;storeDomain:string},fetcher:FetchLike=fetch){
  if(!input.productId||!input.storeDomain) throw new Error('A selected product and Shopify store are required');
  const quantity=Math.min(99,Math.max(1,Math.floor(Number(input.quantity)||1)));
  return call('create_cart',{shop:input.storeDomain,cart:{line_items:[{item:{id:input.productId},quantity}]}},fetcher);
}
