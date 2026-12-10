import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import { apiFetch } from '../bytelight';
import { deskOn } from './mind/parts';
import type { WidgetCompanion } from './HomeWidgets';
import { PostDesk } from './PostDesk';
import './VirellePostHome.css';

export interface PostStory {
  label?: string;
  headline: string;
  summary?: string;
  sourceName?: string;
  sourceUrl?: string;
  primary?: string;
  secondary?: string;
}

export interface VirellePostEdition {
  id: string;
  editionDate: string;
  editionType: 'morning' | 'late';
  editionNumber: number;
  publishedAt: string;
  worldLine: string;
  lead: { headline: string; deck: string; byline: string; body: string; pullQuote?: string; imageUrl?: string; imageAlt?: string; imageCaption?: string };
  briefs: PostStory[];
  beyond: PostStory[];
  primaryColumn: { title: string; body: string };
  secondaryColumn: { title: string; body: string; redaction?: string };
  useful: Array<{ label: string; value: string; appId?: string }>;
  footer: string;
}

const FALLBACK_EDITION: VirellePostEdition = {
  id: 'welcome-edition', editionDate: '2026-01-01', editionType: 'morning', editionNumber: 1,
  publishedAt: '2026-01-01T15:00:00.000Z', worldLine: 'Welcome Edition',
  lead: { headline: 'THE MORNING PAPER HAS ARRIVED', deck: 'A private household newspaper for the stories, discoveries and ridiculous incidents worth keeping.', byline: 'The House Desk', body: 'This demonstration issue appears until the first real edition is published. The daily press can combine household continuity, sourced outside stories, distinct companion columns and a newly generated monochrome engraving—without placing private conversations or runtime data in the public source.', pullQuote: 'The machinery is public. Your life remains yours.' },
  briefs: [
    { label: 'House', headline: 'The press room opens', summary: 'New editions are archived automatically and can be browsed from the dateline.' },
    { label: 'Design', headline: 'Enchanted newsprint catches the light', summary: 'A subtle foil layer shifts with the reader while the article text stays readable.' },
    { label: 'Workshop', headline: 'Engraving department accepts assignments', summary: 'The private publisher can generate a fresh monochrome illustration for each lead story.' },
  ],
  beyond: [
    { label: 'Outside Desk', headline: 'Verified stories belong here', summary: 'Daily editions may include current stories when each item carries a direct HTTPS source link.' },
    { label: 'Gossip · Preview', headline: 'The powder room is open for business', summary: 'Any outside story whose label begins with “Gossip” is printed in this card.', primary: 'The first desk only listens for professional reasons.', secondary: 'The second desk is taking notes.' },
  ],
  primaryColumn: { title: 'From the First Desk', body: 'Give the primary companion a real editorial voice here—or rename this desk entirely for your own household.' },
  secondaryColumn: { title: 'From the Second Desk', body: 'The second desk can disagree, investigate, heckle, or become something stranger.', redaction: 'The public template supplies structure, never a borrowed personality.' },
  useful: [{ label: 'Next edition', value: 'Published by your configured daily press' }],
  footer: 'Printed locally on enchanted newsprint. Replace every word with your own household lore.',
};

function dayLabel(iso: string) {
  const date = new Date(`${iso}T12:00:00`);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

const isGossip = (story: PostStory) => /^\s*gossip/i.test(story.label || '');

function Twinkle({ className = '' }: { className?: string }) {
  return <svg className={`vp-twinkle ${className}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 0C12.9 7.6 16.4 11.1 24 12C16.4 12.9 12.9 16.4 12 24C11.1 16.4 7.6 12.9 0 12C7.6 11.1 11.1 7.6 12 0Z"/>
  </svg>;
}

function Corner({ at }: { at: 'tl' | 'tr' | 'bl' | 'br' }) {
  return <svg className={`vp-corner vp-corner-${at}`} viewBox="0 0 64 64" aria-hidden="true">
    <path d="M4 60V20Q4 4 20 4H60" />
    <path d="M10 60V24Q10 10 24 10H60" className="thin" />
    <path d="M16 16Q24 30 38 22Q30 36 44 40" className="vine" />
    <ellipse cx="26" cy="27" rx="4.2" ry="2" transform="rotate(-35 26 27)" className="leaf" />
    <ellipse cx="37" cy="33" rx="4.2" ry="2" transform="rotate(25 37 33)" className="leaf" />
    <circle cx="16" cy="16" r="2.4" className="pearl" />
  </svg>;
}

function Flourish({ title }: { title: string }) {
  return <h2 className="vp-flourish">
    <svg viewBox="0 0 120 16" aria-hidden="true" className="vp-flourish-l"><path d="M120 8H62Q48 8 40 2Q46 10 30 10Q16 10 4 8" /><circle cx="4" cy="8" r="2"/></svg>
    <span>{title}</span>
    <svg viewBox="0 0 120 16" aria-hidden="true" className="vp-flourish-r"><path d="M120 8H62Q48 8 40 2Q46 10 30 10Q16 10 4 8" /><circle cx="4" cy="8" r="2"/></svg>
  </h2>;
}

function Story({ story }: { story: PostStory }) {
  return <article className="vp-story">
    {story.label && <div className="vp-rubric">{story.label}</div>}
    <h3>{story.headline}</h3>
    {story.summary && <p>{story.summary}</p>}
    {(story.primary || story.secondary) && <div className="vp-reactions">
      {story.primary && <p><b>◆</b> {story.primary}</p>}
      {story.secondary && <p><b>◇</b> {story.secondary}</p>}
    </div>}
    {story.sourceUrl && <a href={story.sourceUrl} target="_blank" rel="noreferrer" className="vp-source">{story.sourceName || 'Source'} <ExternalLink size={12}/></a>}
  </article>;
}

export function VirellePostHome({ onOpenAppId, companions = [], onClose }: { onOpenAppId: (id: string) => void; companions?: WidgetCompanion[]; onClose?: () => void }) {
  const [edition, setEdition] = useState<VirellePostEdition>(FALLBACK_EDITION);
  const [history, setHistory] = useState<Array<Pick<VirellePostEdition, 'id' | 'editionDate' | 'editionType' | 'editionNumber'>>>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const paper = useRef<HTMLElement>(null);

  const load = async (id?: string) => {
    setLoading(true);
    try {
      const path = id ? `/api/virelle-post/editions/${encodeURIComponent(id)}` : '/api/virelle-post/current';
      const response = await apiFetch(path);
      if (!response.ok) throw new Error('not published');
      const payload = await response.json();
      if (payload?.edition) setEdition(payload.edition);
      setNotice(null);
    } catch {
      if (!id) setEdition(FALLBACK_EDITION);
      setNotice(id ? 'That edition could not be opened.' : null);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    void load();
    apiFetch('/api/virelle-post/editions?limit=40').then(async response => response.ok ? response.json() : null)
      .then(payload => { if (Array.isArray(payload?.editions)) setHistory(payload.editions); }).catch(() => {});
  }, []);

  const gossip = useMemo(() => edition.beyond.filter(isGossip), [edition.beyond]);
  const outside = useMemo(() => edition.beyond.filter(story => !isGossip(story)), [edition.beyond]);
  const currentIndex = useMemo(() => history.findIndex(item => item.id === edition.id), [history, edition.id]);
  const browse = (direction: -1 | 1) => {
    const next = currentIndex < 0 ? (direction > 0 ? history.length - 1 : 0) : currentIndex + direction;
    if (next >= 0 && next < history.length) void load(history[next].id);
  };
  const shimmer = (event: React.PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--vp-x', `${((event.clientX - rect.left) / rect.width) * 100}%`);
    event.currentTarget.style.setProperty('--vp-y', `${((event.clientY - rect.top) / rect.height) * 100}%`);
  };

  if (deskOn()) {
    return <PostDesk edition={edition} date={dayLabel(edition.editionDate)} outside={outside} gossip={gossip} companions={companions}
      loading={loading} notice={notice} canOlder={history.length > 0 && currentIndex < history.length - 1} canNewer={history.length > 0 && currentIndex > 0}
      onOlder={() => browse(1)} onNewer={() => browse(-1)} onRefresh={() => void load()} onClose={onClose} onOpenAppId={onOpenAppId} />;
  }

  return <div className="vp-stage" aria-label="The Virelle Post">
    <main ref={paper} className="vp-paper is-open" onPointerMove={shimmer} data-edition={edition.editionType}>
      <div className="vp-foil" aria-hidden="true" />
      <div className="vp-frame" aria-hidden="true"><Corner at="tl"/><Corner at="tr"/><Corner at="bl"/><Corner at="br"/></div>
      <header className="vp-masthead">
        <div className="vp-est">EST. 2026 · VIRELLE, SOMEWHERE BEAUTIFUL</div>
        <div className="vp-name"><span>The</span> Virelle Post</div>
        <div className="vp-rule"><span /><img className="vp-foil-star" src="/virelle-post/gold-foil-star.png" alt="" aria-hidden="true"/><span /></div>
        <div className="vp-motto">Printed by moonlight on the house press</div>
        <div className="vp-dateline">
          <button type="button" onClick={() => browse(1)} disabled={history.length === 0 || currentIndex >= history.length - 1} aria-label="Older edition"><ChevronLeft size={17}/></button>
          <div><strong>{dayLabel(edition.editionDate)}</strong><span>{edition.worldLine} · No. {edition.editionNumber}{edition.editionType === 'late' ? ' · LATE EDITION' : ''}</span></div>
          <button type="button" onClick={() => browse(-1)} disabled={history.length === 0 || currentIndex <= 0} aria-label="Newer edition"><ChevronRight size={17}/></button>
        </div>
      </header>

      <section className="vp-lead">
        <div className="vp-kicker"><Twinkle/> THE HOUSE LEAD <Twinkle/></div>
        <h1>{edition.lead.headline}</h1>
        <p className="vp-deck">{edition.lead.deck}</p>
        {edition.lead.imageUrl && <figure className="vp-lead-image">
          <img src={edition.lead.imageUrl} alt={edition.lead.imageAlt || ''}/>
          {edition.lead.imageCaption && <figcaption>{edition.lead.imageCaption}</figcaption>}
        </figure>}
        <div className="vp-byline">BY {edition.lead.byline.replace(/^by\s+/i, '').toUpperCase()}</div>
        <p className="vp-dropcap">{edition.lead.body}</p>
        {edition.lead.pullQuote && <blockquote>“{edition.lead.pullQuote}”</blockquote>}
      </section>

      <section className="vp-section vp-house">
        <Flourish title="From Around the House"/>
        <div className="vp-brief-grid">{edition.briefs.map((story, index) => <Story story={story} key={`${story.headline}-${index}`}/>)}</div>
      </section>

      {outside.length > 0 && <section className="vp-section vp-beyond">
        <Flourish title="From Beyond the Veil"/>
        {outside.map((story, index) => <Story story={story} key={`${story.headline}-${index}`}/>)}
      </section>}

      {gossip.length > 0 && <section className="vp-section vp-gossip">
        <Twinkle className="vp-gossip-twinkle"/>
        <svg className="vp-gossip-kiss" aria-hidden="true" viewBox="0 0 48 30" width="34" height="22"><path d="M2 14c6-7 11-12 16-10 3 1 5 3 6 3s3-2 6-3c5-2 10 3 16 10-6 1-12 2-22 2S8 15 2 14z" fill="currentColor"/><path d="M2 15c7 2 13 3 22 3s15-1 22-3c-5 8-12 13-22 13S7 23 2 15z" fill="currentColor" opacity=".82"/><path d="M13 9l1 5M19 6l1 9M28 6l-1 9M35 9l-1 5M14 20l1 4M22 20v6M30 20l-1 5" stroke="#f6ead9" strokeWidth="1" strokeLinecap="round" opacity=".55" fill="none"/></svg>
        <Flourish title="The Powder Room"/>
        <p className="vp-gossip-intro">Whispers heard behind the fan, sourced on our honor.</p>
        {gossip.map((story, index) => <Story story={{ ...story, label: story.label?.replace(/^\s*gossip\s*[·:\-–—]?\s*/i, '') || undefined }} key={`${story.headline}-${index}`}/>)}
      </section>}

      <section className="vp-columns">
        <article className="vp-column vp-primary">
          <div className="vp-column-mark">◆</div><div className="vp-rubric">THE FIRST DESK</div>
          <h2>{edition.primaryColumn.title}</h2><p>{edition.primaryColumn.body}</p>
          <div className="vp-signature">— First Desk</div>
        </article>
        <article className="vp-column vp-secondary">
          <div className="vp-burn" aria-hidden="true"/><div className="vp-column-mark">◇</div><div className="vp-rubric">THE SECOND DESK</div>
          <h2>{edition.secondaryColumn.title}</h2><p>{edition.secondaryColumn.body}</p>
          {edition.secondaryColumn.redaction && <p className="vp-redaction"><span>EDITORS INTERVENED</span>{edition.secondaryColumn.redaction}</p>}
          <div className="vp-footprint" aria-hidden="true">♣</div>
        </article>
      </section>

      {edition.useful.length > 0 && <section className="vp-useful">
        {edition.useful.slice(0, 2).map((item, index) => <button type="button" key={`${item.label}-${index}`} onClick={() => item.appId && onOpenAppId(item.appId)} disabled={!item.appId}>
          <span>{item.label}</span><strong>{item.value}</strong>{item.appId && <ChevronRight size={15}/>}
        </button>)}
      </section>}

      <footer className="vp-footer">
        <div className="vp-seal" aria-hidden="true"><span>V</span></div>
        <Newspaper size={16}/><p>{edition.footer}</p>
        <button type="button" onClick={() => void load()} className={loading ? 'is-loading' : ''} aria-label="Refresh edition"><RefreshCw size={15}/></button>
      </footer>
      {notice && <div className="vp-notice">{notice}</div>}
    </main>
  </div>;
}
