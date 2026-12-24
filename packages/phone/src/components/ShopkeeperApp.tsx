import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { ShopkeeperDesk } from './ShopkeeperDesk';
import { playShopBell } from '../lib/house-sounds';
import { SHOP_DEFAULT_LIMITS, SHOP_NO_ETSY, ShopNotInstalled, askEtsyTitle, readShelfCheck, type ShelfSlip, type TitleIdea, counterHeard, readCounter, etsyAllowPage, etsyDisconnect, glanceLine, hangDraftPicture, readGlance, readNumbers, readShelf, readShop, saveDraftToEtsy, saveNumber, shopPrice, shopQuantity, shopSearches, shopTag, writeListing, type TagNumbers, type DraftPicture, type ListingDraft, type SavedDraft, type ShelfItem, type ShopCounter, type ShopEtsy, type ShopLimits, BOOTH_STRIP_MAX, saveBoothShot, takeBoothShot, type BoothHang, type BoothKind, type BoothScene, type BoothShot, type BoothWait } from '../bytelight/shopkeeper';

const NOT_INSTALLED = "The shop is built, but the house hasn't restarted since. Tap restart.exe, then come back.";

/** A picture too big never leaves the phone: say so plainly. */
export function shopArtTooBig(file: { name: string; size: number }, maxBytes: number): string | null {
  if (file.size <= maxBytes) return null;
  return `${file.name} is over ${Math.round(maxBytes / (1024 * 1024))} MB. Nothing was sent. Try a smaller export.`;
}

// shopkeeper.exe: her Etsy back room. State lives here; ShopkeeperDesk draws.
export function ShopkeeperApp({ onClose }: { onClose: () => void }) {
  const shell = React.useContext(DeskShellContext);
  const [limits, setLimits] = useState<ShopLimits>(SHOP_DEFAULT_LIMITS);
  const [quiet, setQuiet] = useState<string | null>(null);
  const [art, setArt] = useState<File | null>(null);
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [words, setWords] = useState('');
  const [writing, setWriting] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [copied, setCopied] = useState<'title' | 'tags' | 'description' | 'callback' | null>(null);
  const copyTimer = useRef<number | null>(null);
  const [etsy, setEtsy] = useState<ShopEtsy>(SHOP_NO_ETSY);
  const [allowUrl, setAllowUrl] = useState<string | null>(null);
  const [doorBusy, setDoorBusy] = useState(false);
  const [glance, setGlance] = useState<string | null>(null);
  useEffect(() => {
    if (!etsy.connected) { setGlance(null); return; }
    let alive = true;
    setGlance('asking Etsy…');
    readGlance().then(g => { if (alive) setGlance(glanceLine(g)); }).catch(error => { if (alive) setGlance(error instanceof ShopNotInstalled ? 'the numbers arrive after the next restart' : error instanceof Error ? error.message : 'Etsy would not say just now'); });
    return () => { alive = false; };
  }, [etsy.connected]);

  // The counter: her waiting orders. Asked for when the shop is connected,
  // when she comes back to the app, and when she taps "look again". A sale
  // the bell rang for while she was away rings here once, and puts her
  // under the counter sign.
  const [tab, setTab] = useState<'writer' | 'counter' | 'shelf' | 'booth'>('writer');
  const [counter, setCounter] = useState<ShopCounter | null>(null);
  const [counterNote, setCounterNote] = useState<string | null>(null);
  const [counterBusy, setCounterBusy] = useState(false);
  const [newIds, setNewIds] = useState<number[]>([]);
  const looking = useRef(false);
  const lookAtCounter = useCallback(async () => {
    if (looking.current) return;
    looking.current = true; setCounterBusy(true);
    try {
      const next = await readCounter();
      setCounter(next); setCounterNote(null);
      if (next.fresh.length) {
        setNewIds(ids => [...new Set([...next.fresh, ...ids])]);
        playShopBell(); setTab('counter');
        void counterHeard().catch(() => undefined);
      }
    } catch (error) { setCounterNote(error instanceof ShopNotInstalled ? 'The counter arrives after the next restart.' : error instanceof Error ? error.message : 'Etsy would not hand over your orders just now.'); }
    finally { looking.current = false; setCounterBusy(false); }
  }, []);
  useEffect(() => {
    if (!etsy.connected) { setCounter(null); setTab(t => (t === 'booth' ? t : 'writer')); return; }
    void lookAtCounter();
    const back = () => { if (document.visibilityState === 'visible') void lookAtCounter(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [etsy.connected, lookAtCounter]);

  // The shelf check: asked for the first time she stands under its sign, and
  // again only when she taps "check again". It reads her shop; it changes nothing.
  const [slips, setSlips] = useState<ShelfSlip[] | null>(null);
  const [slipsNote, setSlipsNote] = useState<string | null>(null);
  const [slipsBusy, setSlipsBusy] = useState(false);
  const [titleIdeas, setTitleIdeas] = useState<Record<number, TitleIdea>>({});
  const checking = useRef(false);
  const checkShelf = useCallback(async () => {
    if (checking.current) return;
    checking.current = true; setSlipsBusy(true);
    try { setSlips(await readShelfCheck()); setSlipsNote(null); }
    catch (error) { setSlipsNote(error instanceof ShopNotInstalled ? 'The shelf check arrives after the next restart.' : error instanceof Error ? error.message : 'Etsy would not hand over your listings just now.'); }
    finally { checking.current = false; setSlipsBusy(false); }
  }, []);
  const askedShelf = useRef(false);
  useEffect(() => {
    if (!etsy.connected) { setSlips(null); setTitleIdeas({}); askedShelf.current = false; return; }
    if (tab !== 'shelf' || askedShelf.current) return;
    askedShelf.current = true; void checkShelf();
  }, [etsy.connected, tab, checkShelf]);
  const askTitle = async (listingId: number) => {
    if (titleIdeas[listingId]?.state === 'asking') return;
    setTitleIdeas(ideas => ({ ...ideas, [listingId]: { state: 'asking' } }));
    let idea: TitleIdea;
    try { const text = await askEtsyTitle(listingId); idea = text ? { state: 'got', text } : { state: 'none' }; }
    catch (error) { idea = { state: 'failed', why: error instanceof ShopNotInstalled ? 'That arrives after the next restart.' : error instanceof Error ? error.message : 'Etsy would not say just now.' }; }
    setTitleIdeas(ideas => ({ ...ideas, [listingId]: idea }));
  };
  const copyText = async (text: string) => {
    try { await navigator.clipboard.writeText(text); }
    catch { setTrouble('Your phone would not let me copy that. Press and hold the text to copy it yourself.'); }
  };

  // Saving to Etsy: her own listings to copy the category and shipping from,
  // a price, how many. Asked for only once a draft exists and the shop is connected.
  const [shelf, setShelf] = useState<ShelfItem[] | null>(null);
  const [shelfNote, setShelfNote] = useState<string | null>(null);
  const [likeId, setLikeId] = useState<number | null>(null);
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<SavedDraft | null>(null);
  const [withPicture, setWithPicture] = useState(true);
  const [picture, setPicture] = useState<{ state: DraftPicture; why: string | null }>({ state: 'none', why: null });
  const hasDraft = draft !== null;
  useEffect(() => {
    if (!etsy.connected || !hasDraft || shelf) return;
    let alive = true;
    setShelfNote('asking Etsy for your listings…');
    readShelf().then(items => { if (!alive) return; setShelf(items); setShelfNote(items.length ? null : 'You have no listings up to copy from yet, so this one has to be started on Etsy. The copy stamps still work.'); })
      .catch(error => { if (alive) setShelfNote(error instanceof ShopNotInstalled ? 'Saving drafts arrives after the next restart.' : error instanceof Error ? error.message : 'Etsy would not hand over your listings just now.'); });
    return () => { alive = false; };
  }, [etsy.connected, hasDraft, shelf]);
  const pickLike = (id: number | null) => {
    setLikeId(id);
    const item = shelf?.find(l => l.listingId === id);
    if (!item) return;
    if (!price.trim() && item.price !== null) setPrice(item.price.toFixed(2));
    if (!quantity.trim() && item.quantity !== null) setQuantity(String(Math.min(999, item.quantity)));
  };
  const changeDraft = (next: ListingDraft) => { setDraft(next); setSaved(null); };
  const saveToEtsy = async () => {
    const p = shopPrice(price), q = shopQuantity(quantity);
    if (saving || saved || !draft || likeId === null || p === null || q === null) return;
    setSaving(true); setTrouble(null);
    let made: SavedDraft;
    try { made = await saveDraftToEtsy(draft, p, q, likeId); }
    catch (error) { setTrouble(error instanceof ShopNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'The draft did not get saved. Nothing in your shop changed.'); setSaving(false); return; }
    // The draft is safe on Etsy before the picture is tried, so a picture
    // that fails never costs her the draft.
    const hang = withPicture && art ? art : null;
    setPicture({ state: hang ? 'hanging' : 'none', why: null }); setSaved(made); setSaving(false);
    if (!hang) return;
    try { await hangDraftPicture(made.listingId, hang); setPicture({ state: 'on', why: null }); }
    catch (error) { setPicture({ state: 'failed', why: error instanceof ShopNotInstalled ? 'that part arrives after the next restart' : error instanceof Error ? error.message.replace(/\.$/, '') : null }); }
  };

  // Her tag notebook. Read once the room is up; each row saves when she leaves it.
  const [numbers, setNumbers] = useState<TagNumbers>({});
  const [numbersNote, setNumbersNote] = useState<string | null>(null);
  useEffect(() => {
    if (quiet) return;
    let alive = true;
    readNumbers().then(next => { if (alive) { setNumbers(next); setNumbersNote(null); } })
      .catch(error => { if (alive) setNumbersNote(error instanceof ShopNotInstalled ? 'The notebook arrives after the next restart.' : error instanceof Error ? error.message : 'The notebook would not open just now.'); });
    return () => { alive = false; };
  }, [quiet]);
  const writeNumber = async (rawTag: string, rawSearches: string, rawListings: string) => {
    const tag = shopTag(rawTag, limits.tag), searches = shopSearches(rawSearches), listings = shopSearches(rawListings);
    if (!tag) return;
    if (searches === undefined || listings === undefined) { setTrouble('Whole numbers only, like 1240 or 1.2k. Nothing was written down.'); return; }
    const had = numbers[tag];
    // Listings alone waits for its searches; an emptied searches box rubs the row out.
    if (searches === null && !had) return;
    if (had && searches === had.searches && listings === had.listings) return;
    try { setNumbers(await saveNumber(tag, searches, searches === null ? null : listings)); }
    catch (error) { setTrouble(error instanceof ShopNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'That number did not get written down. Try again.'); }
  };

  // The mockup booth: the art on the easel, laid into a scene. Each shot
  // lives on this phone only, until she saves it or hangs it on a draft.
  const [scene, setScene] = useState<BoothScene>('paper');
  const [kind, setKind] = useState<BoothKind>('sticker');
  const [boothNote, setBoothNote] = useState('');
  const [shootWait, setShootWait] = useState<BoothWait>('waiting');
  const [shots, setShots] = useState<BoothShot[]>([]);
  const [shooting, setShooting] = useState(false);
  const [openShot, setOpenShot] = useState<number | null>(null);
  const [hangs, setHangs] = useState<Record<number, BoothHang>>({});
  const shotCount = useRef(0), shotUrls = useRef(new Set<string>());
  useEffect(() => () => { for (const url of shotUrls.current) URL.revokeObjectURL(url); }, []);
  const dropUrl = (url: string) => { URL.revokeObjectURL(url); shotUrls.current.delete(url); };
  const takeShot = async () => {
    if (shooting || !art) return;
    setShooting(true); setShootWait('waiting'); setTrouble(null);
    try {
      const file = await takeBoothShot(art, scene, kind, boothNote, setShootWait), url = URL.createObjectURL(file), id = ++shotCount.current;
      shotUrls.current.add(url);
      setShots(old => { for (const gone of old.slice(BOOTH_STRIP_MAX - 1)) dropUrl(gone.url); return [{ id, scene, kind, file, url }, ...old.slice(0, BOOTH_STRIP_MAX - 1)]; });
      setOpenShot(id);
    } catch (error) { setTrouble(error instanceof ShopNotInstalled ? 'The booth is built, but the house hasn\'t restarted since. Tap restart.exe, then come back.' : error instanceof Error ? error.message : 'The picture did not get taken. Try again.'); }
    finally { setShooting(false); }
  };
  const tossShot = (id: number) => {
    setShots(old => { const gone = old.find(s => s.id === id); if (gone) dropUrl(gone.url); return old.filter(s => s.id !== id); });
    setOpenShot(open => (open === id ? null : open));
  };
  const keepShot = async (id: number) => {
    const shot = shots.find(s => s.id === id);
    if (!shot) return;
    if (await saveBoothShot(shot.file) === 'failed') setTrouble('Your phone would not take the file. Press and hold the picture itself, then pick Save to Photos.');
  };
  const hangShot = async (id: number) => {
    const shot = shots.find(s => s.id === id);
    if (!shot || !saved || hangs[id] === 'hanging' || hangs[id] === 'on') return;
    setHangs(h => ({ ...h, [id]: 'hanging' }));
    try { await hangDraftPicture(saved.listingId, shot.file, 'last'); setHangs(h => ({ ...h, [id]: 'on' })); }
    catch (error) { setHangs(h => ({ ...h, [id]: 'failed' })); setTrouble(error instanceof ShopNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'The picture did not go on the draft. The draft itself is fine.'); }
  };
  // A new draft is a new place to hang things: nothing is on it yet.
  const savedId = saved?.listingId ?? null;
  useEffect(() => { setHangs({}); }, [savedId]);

  const load = useCallback(async () => {
    try { const shop = await readShop(); setLimits(shop.limits); setEtsy(shop.etsy); if (shop.etsy.connected) setAllowUrl(null); setQuiet(null); }
    catch (error) { setQuiet(error instanceof ShopNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'The shop is not answering. Try again in a moment.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (artUrl) URL.revokeObjectURL(artUrl); }, [artUrl]);
  // While Etsy's page is out, keep looking: she comes back connected. The
  // sign-in is only good for ten minutes, so the link goes away with it.
  useEffect(() => {
    if (!allowUrl) return;
    const tick = window.setInterval(() => { void load(); }, 3000);
    const seen = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', seen);
    const done = window.setTimeout(() => setAllowUrl(null), 9 * 60_000);
    return () => { window.clearInterval(tick); window.clearTimeout(done); document.removeEventListener('visibilitychange', seen); };
  }, [allowUrl, load]);

  const getAllowPage = async () => {
    if (doorBusy) return;
    setDoorBusy(true); setTrouble(null);
    try { setAllowUrl(await etsyAllowPage()); }
    catch (error) { setTrouble(error instanceof ShopNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'Could not reach Etsy\'s page. Try again.'); }
    finally { setDoorBusy(false); }
  };
  const disconnect = async () => {
    if (doorBusy || !window.confirm('Disconnect the shop from Etsy? Your listings and orders are not touched.')) return;
    setDoorBusy(true);
    try { await etsyDisconnect(); await load(); }
    catch (error) { setTrouble(error instanceof Error ? error.message : 'That did not go through. Try again.'); }
    finally { setDoorBusy(false); }
  };
  useEffect(() => () => { if (copyTimer.current) window.clearTimeout(copyTimer.current); }, []);

  const pickArt = (file: File | null) => {
    if (file) {
      const problem = shopArtTooBig(file, limits.artBytes);
      if (problem) { setTrouble(problem); return; }
    }
    setArt(file); setArtUrl(file ? URL.createObjectURL(file) : null);
  };

  const write = async () => {
    if (writing) return;
    setWriting(true); setTrouble(null);
    try { setDraft(await writeListing(words.trim(), art)); setSaved(null); }
    catch (error) { setTrouble(error instanceof ShopNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'The listing did not get written. Try again in a moment.'); }
    finally { setWriting(false); }
  };

  const copy = async (what: 'title' | 'tags' | 'description' | 'callback') => {
    if (what !== 'callback' && !draft) return;
    const text = what === 'callback' ? etsy.callback : what === 'title' ? draft!.title : what === 'tags' ? draft!.tags.join(', ') : draft!.description;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 1800);
    } catch { setTrouble('Your phone would not let me copy that. Press and hold the text to copy it yourself.'); }
  };

  return (
    <motion.div className="dk dk-quests dk-shop-room absolute inset-0 z-40 flex flex-col" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}>
      <div className="dk-grid-paper" aria-hidden />
      <div className="dk-apps-scroll bytelight-app-body" data-desk="">
        <ShopkeeperDesk
          onClose={onClose} limits={limits} quiet={quiet}
          artUrl={artUrl} onArt={pickArt} words={words} onWords={setWords}
          writing={writing} onWrite={() => { void write(); }}
          trouble={trouble} onClearTrouble={() => setTrouble(null)}
          draft={draft} onDraft={changeDraft} copied={copied} onCopy={(what) => { void copy(what); }}
          etsy={etsy} glance={glance} allowUrl={allowUrl} doorBusy={doorBusy} onAllowPage={() => { void getAllowPage(); }} onDisconnect={() => { void disconnect(); }}
          shelf={shelf} shelfNote={shelfNote} likeId={likeId} onLike={pickLike} price={price} onPrice={setPrice} quantity={quantity} onQuantity={setQuantity}
          saving={saving} saved={saved} onSave={() => { void saveToEtsy(); }}
          tab={tab} onTab={setTab} counter={counter} counterNote={counterNote} counterBusy={counterBusy} onLookAgain={() => { void lookAtCounter(); }} onRing={playShopBell} newIds={newIds}
          numbers={numbers} numbersNote={numbersNote} onNumber={(tag, searches, listings) => { void writeNumber(tag, searches, listings); }}
          slips={slips} slipsNote={slipsNote} slipsBusy={slipsBusy} onCheckShelf={() => { void checkShelf(); }} titleIdeas={titleIdeas} onAskTitle={(id) => { void askTitle(id); }} onCopyText={(text) => { void copyText(text); }}
          scene={scene} onScene={setScene} kind={kind} onKind={setKind} boothNote={boothNote} onBoothNote={setBoothNote} shootWait={shootWait} shots={shots} shooting={shooting} onShoot={() => { void takeShot(); }} openShot={openShot} onOpenShot={setOpenShot}
          onKeepShot={(id) => { void keepShot(id); }} onTossShot={tossShot} hangs={hangs} onHangShot={(id) => { void hangShot(id); }}
          hasArt={!!art} withPicture={withPicture} onWithPicture={setWithPicture} picture={picture.state} pictureWhy={picture.why}
        />
      </div>
      {shell && <DeskTaskbar apps={shell.dockApps.slice(0, 4)} active={shell.active} onOpenApp={shell.onOpenApp} onStart={shell.onStart} onHome={shell.onHome} badge={shell.badge} />}
    </motion.div>
  );
}
