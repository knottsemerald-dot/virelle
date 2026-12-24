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
export interface VirellePostHouseDigestMessage { role: string; createdAt: string; content: string }
export interface VirellePostHouseDigestRoom {
  id: string; name: string; type: string; kind: 'living' | 'maintenance'; messages: VirellePostHouseDigestMessage[];
}
export interface VirellePostHouseDigest {
  generatedAt: string; windowHours: number; rooms: VirellePostHouseDigestRoom[];
}
const clean=(v:unknown,n=800)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,n);

const maintenanceRoom = (name: string) => /\b(?:build(?:ing|er)?|dev(?:elopment)?|coding|maintenance|workshop|ops?)\b/i.test(name);

/**
 * A bounded, read-only press packet spanning the owner's active rooms. The
 * wake still decides what is newsworthy, but it can no longer mistake the
 * room it rang in for the whole house.
 */
export function buildVirellePostHouseDigest(
  db: { prepare(sql: string): { all(...args: any[]): any[] } },
  maxMessagesPerRoom = 30,
  windowHours = 24,
  now = new Date(),
): VirellePostHouseDigest {
  const perRoom = Math.max(1, Math.min(60, Math.floor(maxMessagesPerRoom) || 30));
  const hours = Math.max(1, Math.min(72, Math.floor(windowHours) || 24));
  const cutoff = new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString();
  const threads = db.prepare(`
    SELECT id, name, type
    FROM threads
    WHERE archived_at IS NULL
    ORDER BY COALESCE(last_activity_at, created_at) DESC
  `).all() as Array<{ id: string; name: string; type: string }>;
  const messages = db.prepare(`
    SELECT role, created_at, content
    FROM messages
    WHERE thread_id = ?
      AND created_at >= ?
      AND deleted_at IS NULL
      AND trim(content) <> ''
      AND role IN ('user', 'assistant', 'companion')
    ORDER BY created_at DESC
    LIMIT ?
  `);
  const rooms = threads.map((thread): VirellePostHouseDigestRoom => ({
    id: clean(thread.id, 100),
    name: clean(thread.name, 120) || 'Untitled room',
    type: clean(thread.type, 40),
    kind: maintenanceRoom(thread.name) ? 'maintenance' : 'living',
    messages: messages.all(thread.id, cutoff, perRoom).reverse().map((message: any) => ({
      role: clean(message.role, 20),
      createdAt: clean(message.created_at, 40),
      content: clean(message.content, 2400),
    })),
  })).filter(room => room.messages.length > 0);
  return { generatedAt: now.toISOString(), windowHours: hours, rooms };
}

/**
 * The press's house style for the lead engraving. Likeness rules for your own
 * household belong in the wake prompt's lead.imageScene, never in this source.
 */
export function buildVirellePostEngravingPrompt(lead?: { headline?: unknown; imageScene?: unknown; body?: unknown }): string {
  const headline = clean(lead?.headline, 220);
  const scene = clean(lead?.imageScene || lead?.body, 1200);
  return `Horizontal antique newspaper wood engraving. Illustrate this lead story: ${headline}. Scene notes: ${scene}. One dark plum-brown ink on warm parchment, fine crosshatching and stipple, magical Art Nouveau editorial illustration, sophisticated readable silhouettes, no typography, no caption, no logo, no border, no full color, no photorealism.`;
}

// The Post's picture is always its own sepia engraving. An empty styleId means
// "no style": without it the painter lays the default chat style over the top
// and the front page comes out in full color.
export function buildVirellePostEngravingRequest(lead?: { headline?: unknown; imageScene?: unknown; body?: unknown }): { backend: 'codex'; size: 'landscape'; styleId: ''; prompt: string } {
  return { backend: 'codex', size: 'landscape', styleId: '', prompt: buildVirellePostEngravingPrompt(lead) };
}
const story=(v:any):PostStory=>{const out:PostStory={label:clean(v?.label,50)||undefined,headline:clean(v?.headline,180),summary:clean(v?.summary,1200)||undefined,primary:clean(v?.primary,600)||undefined,secondary:clean(v?.secondary,600)||undefined};const url=clean(v?.sourceUrl,500);if(/^https:\/\//i.test(url)){out.sourceUrl=url;out.sourceName=clean(v?.sourceName,80)||'Source';}return out;};
export function normalizeVirellePostEdition(v:any, now=new Date()):VirellePostEdition {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v?.editionDate??''))) throw new Error('editionDate must be YYYY-MM-DD');
  const lead=v?.lead??{}; const editionType=v?.editionType==='late'?'late':'morning';
  const imageUrl=clean(lead.imageUrl,500); const safeImage=/^\/api\/studio\/gallery\/[A-Za-z0-9._-]+$/.test(imageUrl)||/^\/virelle-post\/[A-Za-z0-9._-]+$/.test(imageUrl);
  const out:VirellePostEdition={id:clean(v?.id,80)||randomUUID(),editionDate:v.editionDate,editionType,editionNumber:Math.max(1,Math.floor(Number(v?.editionNumber)||1)),publishedAt:clean(v?.publishedAt,40)||now.toISOString(),worldLine:clean(v?.worldLine,140),lead:{headline:clean(lead.headline,220),deck:clean(lead.deck,400),byline:clean(lead.byline,100).replace(/^by\s+/i,''),body:clean(lead.body,4000),pullQuote:clean(lead.pullQuote,400)||undefined,imageUrl:safeImage?imageUrl:undefined,imageAlt:clean(lead.imageAlt,300)||undefined,imageCaption:clean(lead.imageCaption,300)||undefined},briefs:Array.isArray(v?.briefs)?v.briefs.slice(0,8).map(story):[],beyond:Array.isArray(v?.beyond)?v.beyond.slice(0,8).map(story):[],primaryColumn:{title:clean(v?.primaryColumn?.title,120),body:clean(v?.primaryColumn?.body,2400)},secondaryColumn:{title:clean(v?.secondaryColumn?.title,120),body:clean(v?.secondaryColumn?.body,2400),redaction:clean(v?.secondaryColumn?.redaction,500)||undefined},useful:Array.isArray(v?.useful)?v.useful.slice(0,8).map((x:any)=>({label:clean(x?.label,50),value:clean(x?.value,240),appId:/^[a-z0-9-]+$/.test(clean(x?.appId,50))?clean(x.appId,50):undefined})):[],footer:clean(v?.footer,300)};
  if(!out.lead.headline||!out.lead.body) throw new Error('A lead headline and body are required');
  return out;
}
export function publishVirellePost(v:unknown):VirellePostEdition {const e=normalizeVirellePostEdition(v);getDb().prepare(`INSERT INTO virelle_post_editions(id,edition_date,edition_type,edition_number,content_json,published_at) VALUES(?,?,?,?,?,?) ON CONFLICT(edition_date,edition_type,edition_number) DO UPDATE SET id=excluded.id,content_json=excluded.content_json,published_at=excluded.published_at`).run(e.id,e.editionDate,e.editionType,e.editionNumber,JSON.stringify(e),e.publishedAt);return e;}
const parse=(row:any):VirellePostEdition|null=>row?JSON.parse(row.content_json):null;
export function currentVirellePost(){return parse(getDb().prepare('SELECT content_json FROM virelle_post_editions ORDER BY published_at DESC LIMIT 1').get());}
export function getVirellePost(id:string){return parse(getDb().prepare('SELECT content_json FROM virelle_post_editions WHERE id=?').get(id));}
export function listVirellePost(limit=40){return getDb().prepare('SELECT id,edition_date AS editionDate,edition_type AS editionType,edition_number AS editionNumber,published_at AS publishedAt,json_extract(content_json,\'$.lead.headline\') AS headline FROM virelle_post_editions ORDER BY published_at DESC LIMIT ?').all(Math.min(100,Math.max(1,limit)));}
