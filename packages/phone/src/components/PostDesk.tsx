// The Virelle Post in the Desktop look (2026-12-08): the paper stays a
// real newspaper, ink on newsprint, and the desk goes around it. Data and
// buttons come from VirellePostHome, which still owns loading and browsing.
import React from 'react';
import type { PostStory, VirellePostEdition } from './VirellePostHome';
import type { WidgetCompanion } from './HomeWidgets';

export interface PostDeskProps {
  edition: VirellePostEdition; date: string; outside: PostStory[]; gossip: PostStory[];
  companions: WidgetCompanion[]; loading: boolean; notice: string | null; canOlder: boolean; canNewer: boolean;
  onOlder: () => void; onNewer: () => void; onRefresh: () => void; onClose?: () => void; onOpenAppId: (id: string) => void;
}

export function PostDesk({ edition, date, outside, gossip, companions, loading, notice, canOlder, canNewer, onOlder, onNewer, onRefresh, onClose, onOpenAppId }: PostDeskProps) {
    const face = (slug: string, fallback: string) => {
      const c = companions.find((x) => x.slug === slug);
      return c?.avatar
        ? <img className="dk-vp-face" src={c.avatar} alt="" />
        : <span className="dk-vp-face" style={c?.color ? { background: c.color } : undefined}>{(c?.name || fallback).charAt(0).toUpperCase()}</span>;
    };
    const nameOf = (slug: string, fallback: string) => companions.find((x) => x.slug === slug)?.name || fallback;
    const kind = (label?: string) => {
      const l = (label || '').toLowerCase();
      if (l.includes('letter')) return 'letter';
      if (l.includes('correction')) return 'fix';
      if (l.includes('classified')) return 'classy';
      return '';
    };
    const clip = (story: PostStory, i: number, tabClass = '') => (
      <article key={`${story.headline}-${i}`} className={`dk-vp-clip ${kind(story.label) ? `dk-vp-${kind(story.label)}` : ''}`}>
        {story.label && <span className={`dk-vp-tab ${tabClass}`}>{story.label}</span>}
        <h3>{story.headline}</h3>
        {story.summary && <p>{story.summary}</p>}
        {(story.primary || story.secondary) && <div className="dk-vp-react">{story.primary && <p><b>{nameOf('companion-a', 'First Desk')}:</b> {story.primary}</p>}{story.secondary && <p><b>{nameOf('companion-b', 'Second Desk')}:</b> {story.secondary}</p>}</div>}
        {story.sourceUrl && <a className="dk-vp-key dk-vp-src" href={story.sourceUrl} target="_blank" rel="noreferrer">{story.sourceName || 'source'} ▸</a>}
      </article>
    );
    const bar = (title: string, extra?: React.ReactNode, cls = '') => (
      <div className={`dk-bar ${cls}`}><span className="dk-bar-title">{title}</span>{extra}<span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
    );
    return <div className="dk dk-vp" aria-label="The Virelle Post">
      <div className="dk-grid-paper" aria-hidden="true" />
      <div className="dk-vp-scroll">
        <section className="dk-win dk-vp-top">
          <div className="dk-bar">{onClose && <button type="button" className="dk-apps-back" aria-label="Back to Home" onClick={onClose}>◂</button>}
            <span className="dk-bar-title">virelle_post.pdf</span><span className="dk-apps-count">No. {edition.editionNumber} · {edition.editionType === 'late' ? 'late' : 'morning'}</span>
            <span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          <div className="dk-vp-issue">
            <button type="button" className="dk-vp-key" onClick={() => onOlder()} disabled={!canOlder} aria-label="Older edition">◂ older</button>
            <span className="dk-vp-mid"><b>{date}</b><small>{edition.worldLine}</small></span>
            <button type="button" className="dk-vp-key" onClick={() => onNewer()} disabled={!canNewer} aria-label="Newer edition">newer ▸</button>
            <button type="button" className={`dk-vp-key ${loading ? 'is-loading' : ''}`} onClick={() => onRefresh()} aria-label="Refresh edition">↻</button>
          </div>
        </section>

        <section className="dk-win dk-vp-front">
          {bar('front_page.news', undefined, 'dk-vp-bar-front')}
          <div className="dk-vp-news">
            <header className="dk-vp-mast">
              <div className="dk-vp-est">EST. 2026 · VIRELLE, SOMEWHERE BEAUTIFUL</div>
              <div className="dk-vp-name"><span>The</span> Virelle Post</div>
              <div className="dk-vp-motto">Printed by moonlight on the house press</div>
              <div className="dk-vp-date"><span>{date.toUpperCase()}</span><span>No. {edition.editionNumber}{edition.editionType === 'late' ? ' · LATE' : ' · MORNING'}</span></div>
            </header>
            <div className="dk-vp-kick">✦ THE HOUSE LEAD ✦</div>
            <h1>{edition.lead.headline}</h1>
            {edition.lead.deck && <p className="dk-vp-deck">{edition.lead.deck}</p>}
            {edition.lead.imageUrl && <figure className="dk-vp-polaroid"><span className="dk-vp-tape" aria-hidden />
              <img src={edition.lead.imageUrl} alt={edition.lead.imageAlt || ''} />
              {edition.lead.imageCaption && <figcaption>{edition.lead.imageCaption}</figcaption>}</figure>}
            <span className="dk-vp-by">BY {edition.lead.byline.replace(/^by\s+/i, '').toUpperCase()}</span>
            <p className="dk-vp-body">{edition.lead.body}</p>
            {edition.lead.pullQuote && <blockquote className="dk-vp-sticky">“{edition.lead.pullQuote}”</blockquote>}
          </div>
        </section>

        {edition.briefs.length > 0 && <section className="dk-win dk-vp-sect">
          {bar('around_the_house/', <span className="dk-apps-count">{edition.briefs.length} clipping{edition.briefs.length !== 1 ? 's' : ''}</span>, 'dk-vp-bar-house')}
          <div className="dk-vp-clips">{edition.briefs.map((s, i) => clip(s, i))}</div>
        </section>}

        {outside.length > 0 && <section className="dk-win dk-vp-sect">
          {bar('beyond_the_veil/', <span className="dk-apps-count">{outside.length}</span>, 'dk-vp-bar-veil')}
          <div className="dk-vp-clips">{outside.map((s, i) => clip(s, i, 'dk-vp-tab-veil'))}</div>
        </section>}

        {gossip.length > 0 && <section className="dk-win dk-vp-sect dk-vp-powder">
          {bar('powder_room.mirror', undefined, 'dk-vp-bar-powder')}
          <div className="dk-vp-mirror"><svg viewBox="0 0 40 18" aria-hidden><path d="M2 9c5-6 10-7 13-4 2-2 4-2 5 0 1-2 3-2 5 0 3-3 8-2 13 4-6 6-13 8-18 8S8 15 2 9z" /><path d="M2 9c8 2 28 2 36 0" /></svg><span>The Powder Room</span></div>
          <p className="dk-vp-intro">Whispers heard behind the fan, sourced on our honor.</p>
          <div className="dk-vp-clips">{gossip.map((s, i) => clip({ ...s, label: s.label?.replace(/^\s*gossip\s*[·:\-–—]?\s*/i, '') || undefined }, i, 'dk-vp-tab-powder'))}</div>
        </section>}

        <div className="dk-vp-cols">
          <article className="dk-win dk-vp-col dk-vp-col-a">
            {bar('first_desk.col', undefined, 'dk-vp-bar-a')}
            {face('companion-a', 'F')}
            <h4>{edition.primaryColumn.title}</h4><p>{edition.primaryColumn.body}</p>
            <div className="dk-vp-sig">— {nameOf('companion-a', 'First Desk')}</div>
          </article>
          <article className="dk-win dk-vp-col dk-vp-col-b">
            {bar('second_desk.col', undefined, 'dk-vp-bar-b')}
            {face('companion-b', 'S')}
            <h4>{edition.secondaryColumn.title}</h4><p>{edition.secondaryColumn.body}</p>
            {edition.secondaryColumn.redaction && <div className="dk-vp-redact"><b>EDITORS INTERVENED</b><i /><i /><small>{edition.secondaryColumn.redaction}</small></div>}
          </article>
        </div>

        {edition.useful.length > 0 && <div className="dk-vp-notes">
          {edition.useful.slice(0, 2).map((item, i) => <button type="button" key={`${item.label}-${i}`} className="dk-vp-note" disabled={!item.appId} onClick={() => item.appId && onOpenAppId(item.appId)}>
            <b>{item.label}</b>{item.value}{item.appId && ' ▸'}</button>)}
        </div>}

        {edition.footer && <section className="dk-win dk-vp-memo">
          <div className="dk-bar dk-vp-bar-memo"><span className="dk-vp-moth" aria-hidden><svg viewBox="0 0 24 24"><path d="M12 6v13M12 8C9 3 3 4 3 9s4 6 9 3M12 8c3-5 9-4 9 1s-4 6-9 3M12 13c-3 1-6 3-6 6M12 13c3 1 6 3 6 6" /></svg></span><span className="dk-bar-title">editors_note.txt</span></div>
          <p>{edition.footer}</p>
        </section>}
        {notice && <p className="dk-vp-notice">{notice}</p>}
      </div>
    </div>;
}
