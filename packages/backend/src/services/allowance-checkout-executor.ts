import {join} from 'node:path';
import {homedir} from 'node:os';
import {PROJECT_ROOT} from '../config.js';
import {spawn} from 'node:child_process';
import {getSecret} from './secrets.js';

const WORKER=process.env.ALLOWANCE_CHECKOUT_WORKER || join(PROJECT_ROOT,'workers/allowance-checkout/index.mjs');
export const CHECKOUT_PROFILE_SECRET='allowance_checkout_profile';

export type CheckoutPayload={checkoutUrl:string;card?:{pan:string;cvv:string;expMonth:string;expYear:string};profile:Record<string,string>;confirmed?:boolean;allowedHosts?:string[];dryRun?:boolean;expectedAmountCents?:number};
type WorkerResult={ok:boolean;status:string;receipt?:string;url?:string;error?:string;totalCents?:number};
type Runner=(payload:CheckoutPayload)=>Promise<WorkerResult>;

async function processRunner(payload:CheckoutPayload):Promise<WorkerResult>{
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[WORKER],{stdio:['pipe','pipe','pipe'],env:{PATH:process.env.PATH||'/usr/bin:/bin',HOME:homedir()}});
    let stdout='',stderr='';
    const timer=setTimeout(()=>{child.kill('SIGKILL');reject(new Error('Checkout worker timed out'));},120_000);
    child.stdout.setEncoding('utf8');child.stdout.on('data',x=>stdout+=x);
    child.stderr.setEncoding('utf8');child.stderr.on('data',x=>stderr+=x.slice(0,2000));
    child.on('error',e=>{clearTimeout(timer);reject(e)});
    child.on('close',()=>{clearTimeout(timer);try{resolve(JSON.parse(stdout))}catch{reject(new Error(stderr||'Checkout worker returned an invalid receipt'))}});
    child.stdin.end(JSON.stringify(payload));
  });
}

export function checkoutProfileConfigured(){return Boolean(getSecret(CHECKOUT_PROFILE_SECRET));}
export function getCheckoutProfile(){const raw=getSecret(CHECKOUT_PROFILE_SECRET);if(!raw)throw new Error('Allowance delivery profile is not configured');const value=JSON.parse(raw);for(const key of ['email','firstName','lastName','address1','city','region','postalCode','country'])if(!value?.[key])throw new Error(`Allowance delivery profile is missing ${key}`);return value as Record<string,string>;}
export async function runAllowanceCheckoutWorker(payload:CheckoutPayload,runner:Runner=processRunner){return runner(payload);}
