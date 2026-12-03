import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createAppSettingsRoutes } from './app-settings-routes.js';

test('native snapshot and upstream look sync cannot overwrite each other', async () => {
 let native: string|null = JSON.stringify({theme:{id:'custom'},appSettings:{themePresets:[{id:'kept'}]}});
 let look: string|null = null;
 const app=express();app.use(express.json());
 app.use(createAppSettingsRoutes({store:{get:()=>look,set:v=>{look=v;}},nativeStore:{get:()=>native,set:v=>{native=v;}}}));
 const server=app.listen(0,'127.0.0.1'); await new Promise<void>(r=>server.once('listening',r));
 const base=`http://127.0.0.1:${(server.address() as any).port}`;
 try {
 const before=native;
 assert.equal((await fetch(base+'/look-sync',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:{v:2,look:{mode:'light'}}})})).status,200);
 assert.equal(native,before);
 assert.deepEqual((await (await fetch(base+'/app-settings')).json()).settings,JSON.parse(before!));
 const savedLook=look;
 await fetch(base+'/app-settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:{theme:{id:'sage'}}})});
 assert.equal(look,savedLook);
 assert.equal((await fetch(base+'/app-settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings:{v:2,look:{}}})})).status,400);
 } finally {await new Promise<void>(r=>server.close(()=>r()));}
});
