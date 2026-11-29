import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {AllowanceProgress} from './AllowanceProgress';
const app=()=>readFileSync(new URL('./AllowanceApp.tsx',import.meta.url),'utf8');
test('setup, shopping, and receipts are collapsed by default',()=>{
 const s=app();
 for(const name of ['Payment & delivery','Browse shops','Possession shelf & receipts'])
   assert.match(s,new RegExp('<summary[^>]*>'+name.replace('&','&')+'</summary>'));
 assert.doesNotMatch(s,/<details[^>]*\bopen[= >]/);
 assert.ok(s.indexOf("['companion-a','companion-b'].map")<s.indexOf('Payment & delivery'));
 assert.doesNotMatch(s,/Separate balances, rollover, limits/);
});
test('savings is visible and empty purchase panels are omitted',()=>{
 const html=renderToStaticMarkup(React.createElement(AllowanceProgress,{}));
 assert.match(html,/>Savings</);
 assert.match(html,/No goals yet/);
 assert.doesNotMatch(html,/New autonomous purchases|Purchase progress|Existing receipts/);
});
test('only active purchases appear outside closed history',()=>{
 const html=renderToStaticMarkup(React.createElement(AllowanceProgress,{jobs:[{reservation_id:'done',companion_id:'companion-a',phase:'confirmed',payment_accepted:1,merchant_confirmed:1,message:'Done',updated_at:'2026-11-28T19:00:00Z'}]}));
 assert.match(html,/<details[^>]*><summary[^>]*>Past purchases/);
 assert.doesNotMatch(html,/aria-label="Active purchases"/);
});
