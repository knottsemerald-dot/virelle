import { randomUUID } from 'node:crypto';
import { getDb } from './db/init.js';

export interface PostStory { label?: string; headline: string; summary?: string; sourceName?: string; sourceUrl?: string; primary?: string; secondary?: string }
export interface VirellePostEdition {
  id: string; editionDate: string; editionType: 'morning' | 'late'; editionNumber: number; publishedAt: string; worldLine: string;
  lead: { headline: string; deck: string; byline: string; body: string; pullQuote?: string; imageUrl?: string; imageAlt?: string; imageCaption?: string };
  briefs: PostStory[]; beyond: PostStory[];
  primaryColumn: { title: string; body: string }; secondaryColumn: { title: string; body: string; redaction?: string };
  useful: { label: string; value: string; appId?: string }[]; footer: string;
}
const clean=(v:unknown,n=800)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);
const story=(v:any):PostStory=>{const out:PostStory={label:clean(v?.label,50)||undefined,headline:clean(v?.headline,180),summary:clean(v?.summary,1200)||undefined,primary:clean(v?.primary,600)||undefined,secondary:clean(v?.secondary,600)||undefined};const url=clean(v?.sourceUrl,500);if(/^https:\/\//i.test(url)){out.sourceUrl=url;out.sourceName=clean(v?.sourceName,80)||'Source';}return out;};
export function normalizeVirellePostEdition(v:any, now=new Date()):VirellePostEdition {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v?.editionDate??''))) throw new Error('editionDate must be YYYY-MM-DD');
  const lead=v?.lead??{}; const editionType=v?.editionType==='late'?'late':'morning';
  const imageUrl=clean(lead.imageUrl,500); const safeImage=/^\/api\/studio\/gallery\/[A-Za-z0-9._-]+$/.test(imageUrl)||/^\/virelle-post\/[A-Za-z0-9._-]+$/.test(imageUrl);
  const out:VirellePostEdition={id:clean(v?.id,80)||randomUUID(),editionDate:v.editionDate,editionType,editionNumber:Math.max(1,Math.floor(Number(v?.editionNumber)||1)),publishedAt:clean(v?.publishedAt,40)||now.toISOString(),worldLine:clean(v?.worldLine,140),lead:{headline:clean(lead.headline,220),deck:clean(lead.deck,400),byline:clean(lead.byline,100),body:clean(lead.body,4000),pullQuote:clean(lead.pullQuote,400)||undefined,imageUrl:safeImage?imageUrl:undefined,imageAlt:clean(lead.imageAlt,300)||undefined,imageCaption:clean(lead.imageCaption,300)||undefined},briefs:Array.isArray(v?.briefs)?v.briefs.slice(0,8).map(story):[],beyond:Array.isArray(v?.beyond)?v.beyond.slice(0,8).map(story):[],primaryColumn:{title:clean(v?.primaryColumn?.title,120),body:clean(v?.primaryColumn?.body,2400)},secondaryColumn:{title:clean(v?.secondaryColumn?.title,120),body:clean(v?.secondaryColumn?.body,2400),redaction:clean(v?.secondaryColumn?.redaction,500)||undefined},useful:Array.isArray(v?.useful)?v.useful.slice(0,8).map((x:any)=>({label:clean(x?.label,50),value:clean(x?.value,240),appId:/^[a-z0-9-]+$/.test(clean(x?.appId,50))?clean(x.appId,50):undefined})):[],footer:clean(v?.footer,300)};
  if(!out.lead.headline||!out.lead.body) throw new Error('A lead headline and body are required');
  return out;
}
export function publishVirellePost(v:unknown):VirellePostEdition {const e=normalizeVirellePostEdition(v);getDb().prepare(`INSERT INTO virelle_post_editions(id,edition_date,edition_type,edition_number,content_json,published_at) VALUES(?,?,?,?,?,?) ON CONFLICT(edition_date,edition_type,edition_number) DO UPDATE SET id=excluded.id,content_json=excluded.content_json,published_at=excluded.published_at`).run(e.id,e.editionDate,e.editionType,e.editionNumber,JSON.stringify(e),e.publishedAt);return e;}
const parse=(row:any):VirellePostEdition|null=>row?JSON.parse(row.content_json):null;
export function currentVirellePost(){return parse(getDb().prepare('SELECT content_json FROM virelle_post_editions ORDER BY published_at DESC LIMIT 1').get());}
export function getVirellePost(id:string){return parse(getDb().prepare('SELECT content_json FROM virelle_post_editions WHERE id=?').get(id));}
export function listVirellePost(limit=40){return getDb().prepare('SELECT id,edition_date AS editionDate,edition_type AS editionType,edition_number AS editionNumber,published_at AS publishedAt,json_extract(content_json,\'$.lead.headline\') AS headline FROM virelle_post_editions ORDER BY published_at DESC LIMIT ?').all(Math.min(100,Math.max(1,limit)));}
