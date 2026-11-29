import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {AllowanceProgress} from './AllowanceProgress';
test('review card distinguishes accepted payment from missing merchant confirmation and offers no checkout retry',()=>{
 const html=renderToStaticMarkup(React.createElement(AllowanceProgress,{jobs:[{reservation_id:'x',companion_id:'companion-a',phase:'review',payment_accepted:1,merchant_confirmed:0,message:'Check existing receipt',updated_at:'2026-11-28T19:00:00Z'}],checkPayment:()=>{}}));
 assert.match(html,/Needs review/);assert.match(html,/Payment accepted: Yes/);assert.match(html,/Merchant confirmed: Not verified/);
 assert.match(html,/Check existing payment — no new charge/);assert.doesNotMatch(html,/Retry checkout/);
});
test('savings progress is a target, not a reservation or spend',()=>{
 const html=renderToStaticMarkup(React.createElement(AllowanceProgress,{ideas:[{id:'x',companion_id:'companion-b',title:'Concealed savings idea',target_cents:2000,progressCents:1000,gift_hidden:1,status:'saving'}]}));
 assert.match(html,/do not reserve funds/);assert.match(html,/max="2000" value="1000"/);
 assert.match(html,/Companion B/);assert.match(html,/Concealed savings idea/);
});
