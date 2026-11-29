import type {RequestHandler} from 'express';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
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
  res.sendFile(file+(encoding==='br'?'.br':'.gz'),{maxAge:0},err=>{if(err)next(err)});
 };
}
