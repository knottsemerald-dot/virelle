import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { TarotDesk, type TarotMaker, type TarotTab } from './TarotDesk';
import { COMPANIONS } from '../lib/speaker-label';
import { sendUserMessageToThread, useBytelight } from '../bytelight';
import {
  TAROT_DEFAULT_LIMITS, TarotNotInstalled, addSpread, keepPull, notePull, readTarotTable, removeSpread, setReversals, tearOutPull, type TarotTable,
} from '../bytelight/tarot';
import { allSpreads, classicArt, cutDeck, layCards, paintedArt, pullMessage, readingThread, shuffleDeck, type DeckCard, type LaidCard, type TarotMeanings } from '../lib/tarot';

const NOT_INSTALLED = "The table is built, but the house hasn't restarted since. Tap restart.exe, then come back.";
const NO_WORDS: TarotMeanings = { cards: {}, columns: {}, author: '' };
/** How often the deck is shuffled again while her thumb is on it. */
const RIFFLE_MS = 140;

// tarot.exe: a deck she shuffles herself, read the way her own books read it.
// State and the shuffle live here; TarotDesk draws.
export function TarotApp({ onClose }: { onClose: () => void }) {
  const shell = React.useContext(DeskShellContext);
  const activeThreadId = useBytelight((s) => s.activeThreadId);
  const threads = useBytelight((s) => s.threads);
  // The pull goes to her Tarot chat when she keeps one; otherwise to the chat she has open.
  const thread = useMemo(() => readingThread(threads, activeThreadId), [threads, activeThreadId]);
  const threadLabel = thread?.name?.trim() ? `"${thread.name.trim()}"` : 'your chat';
  const readerName = useMemo(() => COMPANIONS[0]?.display_name ?? 'Your companion', []);

  const [table, setTable] = useState<TarotTable | null>(null);
  const [quiet, setQuiet] = useState<string | null>(null);
  const [tab, setTab] = useState<TarotTab>('table');
  const [question, setQuestion] = useState('');
  const [spreadId, setSpreadId] = useState('three');
  const [deck, setDeck] = useState<DeckCard[]>([]);
  const [riffling, setRiffling] = useState(false);
  const [cutMark, setCutMark] = useState(0);
  const [laid, setLaid] = useState<LaidCard[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [maker, setMaker] = useState<TarotMaker | null>(null);
  const [makerBusy, setMakerBusy] = useState(false);
  const [noting, setNoting] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [tearing, setTearing] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const reversals = table?.settings.reversals ?? false;
  const meanings = table?.meanings ?? NO_WORDS;
  const spreads = useMemo(() => allSpreads(table?.spreads ?? []), [table?.spreads]);
  const spread = spreads.find(s => s.id === spreadId) ?? spreads[0];
  const said = (error: unknown, fallback: string) => (error instanceof TarotNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : fallback);

  const load = useCallback(async () => {
    try {
      const next = await readTarotTable();
      setTable(next); setQuiet(null);
      // A fresh deck, already shuffled once, so even an impatient pull is honest.
      setDeck(shuffleDeck(next.settings.reversals));
    } catch (error) { setQuiet(error instanceof TarotNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'The table is not answering. Try again in a moment.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // While she holds the deck it is shuffled again and again, for real.
  const reversalsRef = useRef(reversals);
  reversalsRef.current = reversals;
  useEffect(() => {
    if (!riffling) return;
    setDeck(shuffleDeck(reversalsRef.current));
    const timer = window.setInterval(() => setDeck(shuffleDeck(reversalsRef.current)), RIFFLE_MS);
    return () => window.clearInterval(timer);
  }, [riffling]);

  const cut = () => { setDeck((now) => cutDeck(now)); setCutMark((n) => n + 1); };
  const pull = () => {
    if (!spread || !deck.length) return;
    const cards = layCards(deck, spread, meanings);
    // Fetch the faces now, so a card turned over is already there to see.
    const mine = table?.painted.cards ?? [];
    for (const c of cards) { const img = new Image(); img.src = mine.includes(c.card) ? paintedArt(c.card) : classicArt(c.card); }
    setLaid(cards); setSelected(null); setSentTo(null); setKept(false); setTrouble(null); setMaker(null);
  };
  const flip = (index: number) => {
    setLaid((now) => now && now.map((c, i) => (i === index ? { ...c, up: true } : c)));
    setSelected(index);
  };
  const clear = () => {
    setLaid(null); setSelected(null); setSentTo(null); setKept(false); setTrouble(null); setQuestion('');
    setDeck(shuffleDeck(reversals));
  };
  const laidOut = () => (laid ?? []).map(({ card, reversed, place }) => ({ card, reversed, place }));
  const read = () => {
    if (!laid || !spread || !thread) return;
    sendUserMessageToThread(thread.id, pullMessage(spread.name, question, laidOut(), meanings));
    setSentTo(threadLabel);
  };
  const keep = async () => {
    if (!laid || !spread || busy) return;
    setBusy(true);
    try {
      const saved = await keepPull({ spreadId: spread.id, spreadName: spread.name, question, cards: laidOut() });
      setTable((now) => now && { ...now, pulls: [saved, ...now.pulls] });
      setKept(true); setTrouble(null);
    } catch (error) { setTrouble(said(error, 'The journal would not take it. Your pull was not saved.')); } finally { setBusy(false); }
  };

  const saveSpread = async () => {
    if (!maker || makerBusy) return;
    setMakerBusy(true);
    try {
      const made = await addSpread(maker.name, maker.places);
      setTable((now) => now && { ...now, spreads: [...now.spreads, made] });
      setSpreadId(made.id); setMaker(null); setTrouble(null);
    } catch (error) { setTrouble(said(error, 'The drawer would not take it. Your spread was not saved.')); } finally { setMakerBusy(false); }
  };
  const dropSpread = async (id: string) => {
    try {
      await removeSpread(id);
      setTable((now) => now && { ...now, spreads: now.spreads.filter(s => s.id !== id) });
      if (spreadId === id) setSpreadId('three');
    } catch (error) { setTrouble(said(error, 'That spread would not come out. It is still in the drawer.')); }
  };
  const saveNote = async () => {
    if (!noting || busy) return;
    setBusy(true);
    try {
      const saved = await notePull(noting, noteDraft);
      setTable((now) => now && { ...now, pulls: now.pulls.map(p => (p.id === saved.id ? saved : p)) });
      setNoting(null); setTrouble(null);
    } catch (error) { setTrouble(said(error, 'The journal would not take that. Your note was not saved.')); } finally { setBusy(false); }
  };
  const tearOut = async () => {
    if (!tearing || busy) return;
    setBusy(true);
    try {
      await tearOutPull(tearing);
      setTable((now) => now && { ...now, pulls: now.pulls.filter(p => p.id !== tearing) });
      setTearing(null); setTrouble(null);
    } catch (error) { setTearing(null); setTrouble(said(error, 'That page would not come out. It is still in the journal.')); } finally { setBusy(false); }
  };
  const flipReversals = async (on: boolean) => {
    try {
      const now = await setReversals(on);
      setTable((old) => old && { ...old, settings: { reversals: now } });
      // Cards already on the cloth stay as they fell; the deck is shuffled fresh.
      if (!laid) setDeck(shuffleDeck(now));
    } catch (error) { setTrouble(said(error, 'The switch would not move. Nothing was changed.')); }
  };

  return (
    <motion.div className="dk dk-quests dk-tarot-room absolute inset-0 z-40 flex flex-col" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}>
      <div className="dk-tarot-cloth" aria-hidden />
      <div className="dk-apps-scroll bytelight-app-body" data-desk="">
        <TarotDesk
          onClose={onClose} tab={tab} onTab={(next) => { setTab(next); setTrouble(null); setMaker(null); }}
          quiet={quiet} ready={!!table} meanings={meanings} painted={table?.painted ?? { cards: [], back: false }} reversals={reversals}
          limits={table?.limits ?? TAROT_DEFAULT_LIMITS} readerName={readerName}
          question={question} onQuestion={setQuestion} spreads={spreads} spreadId={spread?.id ?? 'three'} onSpread={setSpreadId}
          riffling={riffling} onRiffle={setRiffling} cutMark={cutMark} onCut={cut} onPull={pull}
          laid={laid} selected={selected} onFlip={flip}
          sentTo={sentTo} sendsTo={threadLabel} canSend={!!thread} kept={kept} busy={busy} onRead={read} onKeep={() => { void keep(); }} onClear={clear}
          trouble={trouble} onClearTrouble={() => setTrouble(null)}
          maker={maker} makerBusy={makerBusy} onMaker={setMaker} onMakerSave={() => { void saveSpread(); }} onRemoveSpread={(id) => { void dropSpread(id); }}
          pulls={table?.pulls ?? []} noting={noting} noteDraft={noteDraft}
          onNote={(id) => { setNoting(id); setTearing(null); setNoteDraft(id ? table?.pulls.find(p => p.id === id)?.note ?? '' : ''); }}
          onNoteDraft={setNoteDraft} onNoteSave={() => { void saveNote(); }}
          tearing={tearing} onTear={(id) => { setTearing(id); setNoting(null); }} onTearConfirm={() => { void tearOut(); }}
          viewing={viewing} onView={setViewing} onReversals={(on) => { void flipReversals(on); }}
        />
      </div>
      {shell && <DeskTaskbar apps={shell.dockApps.slice(0, 4)} active={shell.active} onOpenApp={shell.onOpenApp} onStart={shell.onStart} onHome={shell.onHome} badge={shell.badge} />}
    </motion.div>
  );
}
