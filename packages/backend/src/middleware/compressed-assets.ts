import type {RequestHandler} from 'express';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
/** A build file whose name carries its content hash (index-Dgdt_wZi.js) can
 * never change, so a phone may keep it for a year without asking again.
 * Anything else is re-checked on every load, as before. */
export function assetCaching(path:string):{maxAge:number|string;immutable?:boolean} {
 return /-[A-Za-z0-9_-]{8}\.(js|css)$/.test(path)?{maxAge:'1y',immutable:true}:{maxAge:0};
}
/** Public build assets only. Never compress API responses or chat streams. */
export function compressedAssets(root:string):RequestHandler {
 return (req,res,next)=>{
  if(!['GET','HEAD'].includes(req.method)||req.headers.range||!/^\/[\w.-]+\.(js|css)$/.test(req.path))return next();
  res.vary('Accept-Encoding');
  const file=join(root,'assets',req.path.slice(1));
  const formats:string[]=[];
  if(existsSync(file+'.br'))formats.push('br');
  if(existsSync(file+'.gz'))formats.push('gzip');
  const encoding=req.acceptsEncodings(...formats,'identity');
  if(!encoding){res.sendStatus(406);return;}
  if(encoding==='identity')return next();
  res.type(req.path.endsWith('.js')?'application/javascript':'text/css');
  res.setHeader('Content-Encoding',encoding);
  res.sendFile(file+(encoding==='br'?'.br':'.gz'),assetCaching(req.path),err=>{if(err)next(err)});
 };
}
