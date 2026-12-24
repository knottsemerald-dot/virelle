import React, { useCallback, useEffect, useState } from 'react';
import { Stamp } from 'lucide-react';
import { motion, useIsPresent } from 'motion/react';
import { AppShell } from './AppShell';
import { DeskTaskbar } from './DeskChrome';
import { DeskWin } from './DeskBits';
import { NookNowPlaying } from './NookNowPlaying';
import { ImageLightbox } from './ImageLightbox';
import type { ThemeConfig } from '../lib/theme';
import type { QuestingDesk } from './QuestingApp';
import { haptic } from '../lib/utils';
import { useHouseRoster } from '../lib/house';
import { greetingFrom, postcardSender, postcardSky, postcardTilt, postmark, rackCount, unseenCount, type Postcard } from '../lib/postcards';
import { PostcardsNotInstalled, listPostcards, markPostcardsSeen } from '../bytelight/postcards';
import './postcards.css';

// Postcards: a wire spinner rack.
// Wherever the companions have been, one of them writes home. Painted front, a few lines on
// the back, a stamp each. Cards come when somebody sends one; the rack never
// counts days or expects anything.

const NOT_INSTALLED = "The rack is built, but the house hasn't restarted since. Tap restart.exe, then come back.";

function Front({ card, big, onEnlarge }: { card: Postcard; big?: boolean; onEnlarge?: () => void }) {
  const sender = postcardSender(card.by);
  const painted = card.frontState === 'ready' && !!card.front;
  return (
    <div className="dk-pc-front" data-sky={painted ? undefined : postcardSky(card.id)} data-blank={sender.wordless || undefined} data-big={big || undefined}>
      {painted && (big && onEnlarge
        ? <button type="button" className="dk-pc-pic" aria-label={`Enlarge the picture of ${card.place}`} onClick={onEnlarge}><img src={card.front!} alt={`A painting of ${card.place}`} /></button>
        : <img className="dk-pc-pic" loading="lazy" src={card.front!} alt="" />)}
      {sender.wordless && <span className="dk-pc-nose" aria-hidden />}
      {card.frontState === 'painting' && <span className="dk-pc-wet">paint still wet</span>}
      <span className="dk-pc-place">{big ? greetingFrom(card.place) : card.place}</span>
    </div>
  );
}

function Back({ card, name }: { card: Postcard; name: string }) {
  const sender = postcardSender(card.by, name);
  const mark = postmark(card);
  return (
    <div className="dk-pc-back" data-rough={sender.rough || undefined} data-blank={sender.wordless || undefined}>
      {sender.wordless
        ? <div className="dk-pc-msg"><span className="dk-pc-nose" role="img" aria-label="A nose print. Nothing is written." /></div>
        : <p className="dk-pc-msg">{card.message}<b>{sender.initial}</b></p>}
      <div className="dk-pc-addr">
        <i className="dk-pc-stamp" data-stamp={sender.stamp} aria-label={`A stamp with the letter ${sender.initial}`}>{sender.initial}</i>
        <i className="dk-pc-mark" aria-label={`Postmarked ${mark.join(', ')}`}>{mark[0]}<br />{mark[1]}<br />{mark[2]}</i>
        {sender.address.map((line) => <u key={line}>{line}</u>)}
      </div>
      {sender.rough && <i className="dk-pc-ring" aria-hidden />}
    </div>
  );
}

function Rack() {
  const [cards, setCards] = useState<Postcard[] | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [quiet, setQuiet] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [turned, setTurned] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
  const { companions } = useHouseRoster();
  const nameOf = (slug: string) => companions.find((c) => c.slug === slug)?.display_name ?? 'someone';

  const load = useCallback(async (first: boolean) => {
    try {
      const list = await listPostcards();
      setCards(list); setQuiet(null);
      if (first && unseenCount(list) > 0) {
        // Remember which were new for this visit, then tell the house the slot is empty.
        setFresh(new Set(list.filter((c) => !c.seenAt).map((c) => c.id)));
        void markPostcardsSeen().catch(() => { /* they stay new until the next visit */ });
      }
    } catch (error) {
      if (!first) return;
      setCards([]);
      setQuiet(error instanceof PostcardsNotInstalled ? NOT_INSTALLED : error instanceof Error && error.message ? error.message : 'The rack is not answering. Try again in a moment.');
    }
  }, []);
  useEffect(() => { void load(true); }, [load]);
  // A front that is still being painted arrives on its own: look again while one is wet.
  const wet = !!cards?.some((c) => c.frontState === 'painting');
  useEffect(() => {
    if (!wet) return;
    const timer = setInterval(() => { void load(false); }, 20_000);
    return () => clearInterval(timer);
  }, [wet, load]);

  const card = cards?.find((c) => c.id === open) ?? null;
  const pick = (id: string) => { haptic(10); setTurned(false); setOpen(open === id ? null : id); };
  return (
    <>
      <div className="dk-pc-rack" data-desk="">
        <span className="dk-pc-pole" aria-hidden />
        {cards === null && <p className="dk-pc-note" role="status">Spinning the rack.</p>}
        {quiet && <p className="dk-pc-note" role="status">{quiet}</p>}
        {cards !== null && !quiet && cards.length === 0 && <p className="dk-pc-note">Nobody has written yet. A card turns up here when one of us has been somewhere worth writing home about.</p>}
        <div className="dk-pc-grid">
          {cards?.map((c) => (
            <button key={c.id} type="button" className="dk-pc-card" data-new={fresh.has(c.id) || undefined} aria-expanded={open === c.id}
              aria-label={`Postcard from ${c.place}, sent by ${nameOf(c.by)}${fresh.has(c.id) ? ', new' : ''}`} style={{ '--pc-tilt': `${postcardTilt(c.id)}deg` } as React.CSSProperties} onClick={() => pick(c.id)}>
              <Front card={c} />
            </button>
          ))}
        </div>
      </div>
      {card && (
        <DeskWin title={`from ${card.place.toLowerCase()}`} right={<button type="button" className="dk-pc-x" aria-label="Put this card back on the rack" onClick={() => setOpen(null)}>✕</button>} slot={2} tilt={1}>
          <div className="dk-pc-table">
            <div className="dk-pc-held" data-turned={turned || undefined}>
              {turned ? <Back card={card} name={nameOf(card.by)} /> : <Front card={card} big onEnlarge={card.front ? () => setViewer(card.front) : undefined} />}
              <button type="button" className="dk-pc-turn" aria-pressed={turned} aria-label={turned ? 'Turn the card to its picture' : 'Turn the card over to read it'} onClick={() => { haptic(10); setTurned(!turned); }}>turn</button>
            </div>
          </div>
        </DeskWin>
      )}
      {viewer && <ImageLightbox images={[viewer]} startIndex={0} onClose={() => setViewer(null)} />}
    </>
  );
}

export function PostcardsApp({ onClose, themeConfig, themeMode, desk }: {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'dark' | 'light';
  desk?: QuestingDesk | null;
}) {
  const present = useIsPresent();
  if (desk) {
    return (
      <motion.div
        className="dk dk-quests absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll">
          <section className="dk-win dk-qwin dk-qfirst dk-pc-win">
            <div className="dk-bar" data-desk=""><button type="button" className="dk-apps-back" aria-label="Back from Postcards" onClick={onClose}>◂</button><span className="dk-bar-title">postcards.exe</span><span className="dk-apps-count">wish you were here</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
            <Rack />
          </section>
        </div>
        <NookNowPlaying className="relative z-[1] shrink-0 px-3 pb-2" />
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active="postcards" onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }
  return (
    <AppShell title="Postcards" icon={Stamp} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} bodyClassName="p-3 overflow-y-auto">
      <Rack />
    </AppShell>
  );
}
