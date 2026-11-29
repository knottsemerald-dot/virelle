import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Allowance is a launchable phone app with owner freeze and funding controls',()=>{
 const apps=read('../lib/apps.ts'), shell=read('../App.tsx'), view=read('./AllowanceApp.tsx');
 assert.match(apps,/id: 'allowance'.*name: 'Allowance'/);
 assert.match(shell,/osState === 'allowance'/);
 assert.match(view,/Freeze all spending/);
 assert.match(view,/Create frozen account/);
 assert.match(view,/Possession shelf & receipts/);
 assert.match(view,/Secure handoff/);
 assert.match(view,/Mark purchased/);
 assert.match(view,/Record refund/);
 assert.match(view,/Privacy payment connection/);
 assert.match(view,/allowance_privacy_api_key/);
 assert.match(view,/Save & test/);
});
