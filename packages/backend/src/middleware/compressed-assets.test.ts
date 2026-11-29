import {test} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync,brotliCompressSync} from 'node:zlib';
import {compressedAssets} from './compressed-assets.js';
test('public assets negotiate compression without touching APIs or ranges',async()=>{
 const root=mkdtempSync(join(tmpdir(),'assets-test-'));mkdirSync(join(root,'assets'));
 const body='const hello = "world";'.repeat(100);
 const file=join(root,'assets','app-1234.js');writeFileSync(file,body);writeFileSync(file+'.br',brotliCompressSync(body));writeFileSync(file+'.gz',gzipSync(body));
 const app=express();app.use('/assets',compressedAssets(root));app.use(express.static(root));app.get('/api/test',(_req,res)=>res.json({ok:true}));
 const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));const base=`http://127.0.0.1:${(server.address() as any).port}`;
 try{
 for(const encoding of ['gzip','br']){const r=await fetch(base+'/assets/app-1234.js',{headers:{'Accept-Encoding':encoding}});assert.equal(r.headers.get('content-encoding'),encoding);assert.match(r.headers.get('vary')||'',/Accept-Encoding/);assert.equal(await r.text(),body)}
 const identity=await fetch(base+'/assets/app-1234.js',{headers:{'Accept-Encoding':'br;q=0,gzip;q=0,identity'}});assert.equal(identity.headers.get('content-encoding'),null);
 const range=await fetch(base+'/assets/app-1234.js',{headers:{Range:'bytes=0-4','Accept-Encoding':'gzip'}});assert.equal(range.status,206);assert.equal(range.headers.get('content-encoding'),null);
 const api=await fetch(base+'/api/test',{headers:{'Accept-Encoding':'gzip'}});assert.equal(api.headers.get('content-encoding'),null);
 }finally{await new Promise<void>(r=>server.close(()=>r()));rmSync(root,{recursive:true,force:true})}
});
