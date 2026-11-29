import {chromium} from 'playwright';

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const readStdin=()=>new Promise((resolve,reject)=>{let s='';process.stdin.setEncoding('utf8');process.stdin.on('data',x=>s+=x);process.stdin.on('end',()=>{try{resolve(JSON.parse(s))}catch(e){reject(e)}})});
const one=async(scope,selectors)=>{for(const s of selectors){const x=scope.locator(s).first();if(await x.count())return x}return null};
const fill=async(scope,selectors,value)=>{if(!value)return false;const x=await one(scope,selectors);if(!x)return false;await x.fill(String(value));return true};
const hasChallenge=async page=>Boolean(await page.locator('iframe[src*="captcha"], iframe[title*="challenge" i], [data-testid*="captcha" i]').count()||await page.getByText(/verify you are human/i).count());

function extractFinalTotalCents(text){
  const matches=[...text.matchAll(/\b(?:order\s+)?total\b(?:\s+due)?[\s:\n]*(?:USD\s*)?\$?\s*([0-9,]+\.\d{2})/gi)];
  if(!matches.length)return null;
  return Math.round(Number(matches[matches.length-1][1].replace(/,/g,''))*100);
}

async function readSettledTotalCents(page,testMode=false){
  await sleep(testMode?300:2500);
  const stepMs=testMode?150:700;
  const maxChecks=testMode?10:18;
  let last=null,stable=0;
  for(let i=0;i<maxChecks;i++){
    const text=await page.locator('body').innerText().catch(()=>'');
    const calculating=/\b(?:calculating|calculating shipping|updating shipping|fetching shipping)\b/i.test(text);
    const current=extractFinalTotalCents(text);
    if(!calculating&&Number.isInteger(current)&&current>0){
      stable=current===last?stable+1:1;
      last=current;
      if(stable>=(testMode?2:3))return current;
    }else{
      stable=0;
    }
    await sleep(stepMs);
  }
  return null;
}

export function hasRecurringTerms(text){
  return /subscribe\s*(?:&|and)\s*save|recurring (?:charge|payment|order)|auto[- ]?renew|every \d+ (?:days|weeks|months)|subscription (?:plan|purchase|order)/i.test(text);
}
async function recurringCheckout(page){
  const text=await page.locator('body').innerText();
  const plan=await page.locator('input[name*="selling_plan"]').evaluateAll(xs=>xs.some(x=>Boolean(x.value))).catch(()=>false);
  return plan||hasRecurringTerms(text);
}
export async function runCheckout(input){
  const u=new URL(input.checkoutUrl);
  const allowedHost=u.hostname.endsWith('.myshopify.com')||input.allowedHosts?.includes(u.hostname);
  const allowedProtocol=u.protocol==='https:'||(input.testMode===true&&u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname));
  if(!allowedProtocol||!allowedHost)throw new Error('Checkout host is not an approved Shopify merchant');
  if(!input.dryRun&&input.confirmed!==true)throw new Error('Purchase execution was not preauthorized');
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({locale:'en-US'});
  const page=await context.newPage();
  try{
    await page.goto(input.checkoutUrl,{waitUntil:'domcontentloaded',timeout:45_000});
    if(await hasChallenge(page))return {ok:false,status:'challenge',url:page.url()};
    const p=input.profile||{};
    const country=await one(page,['select[name="countryCode"]','select[name="country"]']);
    if(country&&p.country)await country.selectOption(p.country).catch(()=>{});
    await fill(page,['input[name="email"]','input#email','input[type="email"]'],p.email);
    await fill(page,['input[name="firstName"]','input[name="first_name"]'],p.firstName);
    await fill(page,['input[name="lastName"]','input[name="last_name"]'],p.lastName);
    await fill(page,['input[name="address1"]'],p.address1);
    await fill(page,['input[name="address2"]'],p.address2);
    await fill(page,['input[name="city"]'],p.city);
    const region=await one(page,['select[name="zone"]','select[name="province"]']);
    if(region&&p.region)await region.selectOption(p.region).catch(()=>{});
    const zipFilled=await one(page,['input[name="postalCode"]','input[name="zip"]']);
    if(zipFilled&&p.postalCode){await zipFilled.fill(String(p.postalCode));await zipFilled.press('Tab').catch(()=>{});}
    await fill(page,['input[name="phone"]','input[type="tel"]'],p.phone);
    if(await hasChallenge(page))return {ok:false,status:'challenge',url:page.url()};
    if(await recurringCheckout(page))return {ok:false,status:'recurring_not_allowed'};
    const totalCents=await readSettledTotalCents(page,input.testMode===true);
    if(input.dryRun)return totalCents?{ok:true,status:'ready',url:page.url(),title:await page.title(),totalCents}:{ok:false,status:'total_unavailable',url:page.url()};
    if(!Number.isInteger(input.expectedAmountCents)||input.expectedAmountCents<=0||totalCents!==input.expectedAmountCents)return {ok:false,status:'total_mismatch',url:page.url(),totalCents};
    const card=input.card||{};
    const fullName=[p.firstName,p.lastName].filter(Boolean).join(' ').trim();
    const expValue=`${String(card.expMonth||'').padStart(2,'0')}/${String(card.expYear||'').slice(-2)}`;
    let panFilled=false,expFilled=false,cvvFilled=false;
    for(const f of page.frames()){
      if(!panFilled&&await fill(f,['input[name="number"]','input[name="cardNumber"]','input[autocomplete="cc-number"]'],card.pan))panFilled=true;
      if(!expFilled&&await fill(f,['input[name="expiry"]','input[autocomplete="cc-exp"]'],expValue))expFilled=true;
      if(!cvvFilled&&await fill(f,['input[name="verification_value"]','input[name="cvv"]','input[autocomplete="cc-csc"]'],card.cvv))cvvFilled=true;
      if(fullName)await fill(f,['input[name="name"]','input[autocomplete="cc-name"]'],fullName).catch(()=>false);
    }
    if(!panFilled||!expFilled||!cvvFilled)return {ok:false,status:'payment_form_unavailable',url:page.url()};
    if(await hasChallenge(page))return {ok:false,status:'challenge',url:page.url()};
    const pay=await one(page,['button#checkout-pay-button','button:has-text("Pay now")','button:has-text("Complete order")','button[type="submit"]']);
    if(!pay)return {ok:false,status:'submit_unavailable',url:page.url()};
    // Last check before the irreversible action, after card fields settled.
    if(await recurringCheckout(page))return {ok:false,status:'recurring_not_allowed'};
    if(await readSettledTotalCents(page,input.testMode===true)!==input.expectedAmountCents)return {ok:false,status:'total_mismatch'};
    await pay.click();
    const waitCycles=input.testMode===true?6:25;
    for(let i=0;i<waitCycles;i++){
      await sleep(input.testMode===true?150:1000);
      if(await hasChallenge(page))return {ok:false,status:'challenge',url:page.url()};
      const curUrl=page.url();
      const receiptEl=await page.locator('[data-order-id], [data-testid="order-confirmation"], h1:has-text("Thank you"), h2:has-text("Thank you"), h2:has-text("Your order is confirmed")').first().textContent().catch(()=>null);
      if(receiptEl||/\/thank[-_]?you\b|\/orders\/[a-z0-9]/i.test(curUrl)){
        return {ok:true,status:'submitted',url:curUrl,receipt:(receiptEl||'Order confirmed').trim().slice(0,300)};
      }
      const bodyText=await page.locator('body').innerText().catch(()=>'');
      if(/your payment details couldn.t be verified|card was declined|payment couldn.t be processed|enter a valid card|security code is invalid/i.test(bodyText)){
        return {ok:false,status:'payment_declined',url:curUrl};
      }
    }
    return {ok:false,status:'uncertain',url:page.url()};
  }finally{await context.close();await browser.close();}
}

if(import.meta.url===`file://${process.argv[1]}`){
  try{const input=await readStdin();const result=await runCheckout(input);process.stdout.write(JSON.stringify(result));}
  catch(e){process.stdout.write(JSON.stringify({ok:false,status:'error',error:e instanceof Error?e.message:String(e)}));process.exitCode=1;}
}
