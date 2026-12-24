import React from 'react';
import { Plus } from 'lucide-react';
import { DeskWin } from './DeskBits';
import {
  TAROT_DECK, TAROT_SUITS, bookShelf, classicArt, majorPlace, paintedArt, pullDay, pullWord, readingStamp, showingUp, tarotCard, tarotName,
  type LaidCard, type TarotMeanings, type TarotPull, type TarotSpread,
} from '../lib/tarot';
import type { TarotLimits } from '../bytelight/tarot';

// tarot.exe, drawn. The cloth is the room; everything else sits on it.
// All state lives in TarotApp: this file only draws what it is handed.

export type TarotTab = 'table' | 'journal' | 'box';
export interface TarotMaker { name: string; places: string[] }
export interface TarotDeskProps {
  onClose: () => void; tab: TarotTab; onTab: (tab: TarotTab) => void;
  /** Set when the table cannot be reached; the room says why and draws nothing else. */
  quiet: string | null; ready: boolean;
  meanings: TarotMeanings; painted: { cards: string[]; back: boolean }; reversals: boolean; limits: TarotLimits; readerName: string;
  question: string; onQuestion: (text: string) => void;
  spreads: TarotSpread[]; spreadId: string; onSpread: (id: string) => void;
  riffling: boolean; onRiffle: (on: boolean) => void; cutMark: number; onCut: () => void; onPull: () => void;
  laid: LaidCard[] | null; selected: number | null; onFlip: (index: number) => void;
  /** Where the pull was sent, once it has been. */
  sentTo: string | null; sendsTo: string; canSend: boolean; kept: boolean; busy: boolean; onRead: () => void; onKeep: () => void; onClear: () => void;
  trouble: string | null; onClearTrouble: () => void;
  maker: TarotMaker | null; makerBusy: boolean; onMaker: (maker: TarotMaker | null) => void; onMakerSave: () => void; onRemoveSpread: (id: string) => void;
  pulls: TarotPull[]; noting: string | null; noteDraft: string; onNote: (id: string | null) => void; onNoteDraft: (text: string) => void; onNoteSave: () => void;
  tearing: string | null; onTear: (id: string | null) => void; onTearConfirm: () => void;
  viewing: string | null; onView: (id: string | null) => void;
  onReversals: (on: boolean) => void;
}

const TABS: { tab: TarotTab; label: string }[] = [{ tab: 'table', label: 'table' }, { tab: 'journal', label: 'journal' }, { tab: 'box', label: 'deck box' }];

function art(id: string, painted: readonly string[]): string { return painted.includes(id) ? paintedArt(id) : classicArt(id); }

/** The back of a card: her own painting when she has hung one, the stand-in starburst until then. */
function CardBack({ own }: { own: boolean }) {
  return <span className="dk-tarot-back" data-own={own ? '' : undefined} style={own ? { backgroundImage: `url(${paintedArt('back')})` } : undefined} aria-hidden />;
}
function CardFace({ id, reversed, painted }: { id: string; reversed: boolean; painted: readonly string[] }) {
  return <img className="dk-tarot-face" data-reversed={reversed ? '' : undefined} src={art(id, painted)} alt={`${tarotName(id)}${reversed ? ', reversed' : ''}`} draggable={false} />;
}

/** One card's own window: whose reading it is, where it sits, and what to ask of it. */
function CardWindow({ id, reversed, meanings, readerName, tilt }: { id: string; reversed: boolean; meanings: TarotMeanings; readerName: string; tilt?: number }) {
  const card = tarotCard(id);
  if (!card) return null;
  const meaning = meanings.cards[id], stamp = readingStamp(meaning, meanings.author, readerName), place = majorPlace(card);
  const truth = place ? meanings.columns[String(place.column)] : '';
  const title = `${card.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.card`;
  return (
    <DeskWin title={title} slot={stamp.own ? 4 : 2} tilt={tilt} className="dk-tarot-says">
      <div className="dk-tarot-pad">
        <span className="dk-tarot-stamp" data-own={stamp.own ? '' : undefined}>{stamp.text}</span>
        {reversed && <span className="dk-tarot-stamp" data-turn="">reversed</span>}
        {place && <p className="dk-tarot-where"><i>{place.line}</i><i>column {place.column}{truth ? ` · ${truth}` : ''}</i> sits with {place.mates.join(' and ')}</p>}
        {meaning?.gist ? <p className="dk-tarot-gist">{meaning.gist}</p> : <p className="dk-tarot-gist">No words are written for this card yet.</p>}
        {!!meaning?.questions.length && <>
          <p className="dk-tarot-lab">{stamp.own ? 'questions to sit with' : meanings.author ? `${meanings.author}'s questions` : 'questions to sit with'}</p>
          <ol className="dk-tarot-qs">{meaning.questions.map((q, i) => <li key={i}>{q}</li>)}</ol>
        </>}
      </div>
    </DeskWin>
  );
}

function SpreadLay({ spread }: { spread: TarotSpread }) {
  const n = spread.follow ? 4 : spread.places.length;
  return <span className="dk-tarot-lay" data-n={n > 5 ? 'many' : n} aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} data-small={spread.follow && i > 0 ? '' : undefined} />)}</span>;
}

function TheTable(p: TarotDeskProps) {
  const spread = p.spreads.find(s => s.id === p.spreadId) ?? p.spreads[0];
  if (p.laid) {
    const allUp = p.laid.every(c => c.up), picked = p.selected !== null && p.laid[p.selected]?.up ? p.laid[p.selected] : null;
    return (
      <>
        <p className="dk-tarot-whisper">{allUp ? (p.question.trim() || spread?.name || '') : 'The cards are face down. Tap one to turn it over.'}</p>
        <div className="dk-tarot-row" data-many={p.laid.length > 3 ? '' : undefined}>
          {p.laid.map((c, i) => (
            <div key={c.card} className="dk-tarot-pos" data-on={p.selected === i && c.up ? '' : undefined}>
              <button type="button" className="dk-tarot-card" data-up={c.up ? '' : undefined} data-own-sound="" aria-label={c.up ? `${tarotName(c.card)}${c.reversed ? ', reversed' : ''}. Show its reading` : `Card ${i + 1}, face down. Turn it over`} onClick={() => p.onFlip(i)}>
                <span className="dk-tarot-flip">
                  <CardBack own={p.painted.back} />
                  {c.up && <CardFace id={c.card} reversed={c.reversed} painted={p.painted.cards} />}
                </span>
              </button>
              <span className="dk-tarot-place">{c.place || i + 1}</span>
            </div>
          ))}
        </div>
        {picked && <CardWindow id={picked.card} reversed={picked.reversed} meanings={p.meanings} readerName={p.readerName} tilt={1} />}
        {p.trouble && <button type="button" className="dk-tarot-trouble" onClick={p.onClearTrouble}>{p.trouble}</button>}
        <div className="dk-tarot-seals">
          <button type="button" className="dk-tarot-seal" data-seal="read" disabled={!allUp || p.busy || !p.canSend || !!p.sentTo} onClick={p.onRead}>{p.sentTo ? <>sent to<br />chat</> : <>read it<br />with me</>}</button>
          <button type="button" className="dk-tarot-seal" data-seal="keep" disabled={!allUp || p.busy || p.kept} onClick={p.onKeep}>{p.kept ? <>kept</> : <>keep it<br />in the<br />journal</>}</button>
          <button type="button" className="dk-tarot-seal" data-seal="clear" disabled={p.busy} onClick={p.onClear}>clear<br />the<br />table</button>
        </div>
        <p className="dk-tarot-whisper">{p.sentTo ? `It is waiting in ${p.sentTo}. Go and read it together.` : !allUp ? 'Turn them all over first.' : !p.canSend ? 'Open a chat once and the first seal wakes up.' : `"read it with me" hands this pull to ${p.readerName} in ${p.sendsTo}.`}</p>
      </>
    );
  }
  return (
    <>
      <label className="dk-tarot-slip">
        <small>what are you asking? (or leave it blank)</small>
        <textarea rows={2} value={p.question} maxLength={p.limits.questionMax} onChange={(e) => p.onQuestion(e.target.value)} aria-label="Your question" />
      </label>
      <div className="dk-tarot-spreads" role="radiogroup" aria-label="Spread">
        {p.spreads.map(s => (
          <button key={s.id} type="button" role="radio" aria-checked={s.id === spread?.id} className="dk-tarot-spread" data-on={s.id === spread?.id ? '' : undefined} onClick={() => p.onSpread(s.id)}>
            <SpreadLay spread={s} />{s.name}
          </button>
        ))}
        <button type="button" className="dk-tarot-spread" data-new="" aria-label="Make a new spread" onClick={() => p.onMaker({ name: '', places: ['', '', ''] })}><span className="dk-tarot-lay" aria-hidden><Plus size={22} strokeWidth={2.6} /></span>new spread</button>
      </div>
      {spread?.follow && <p className="dk-tarot-whisper">One card, then one more for each question about it.</p>}
      {p.maker && <SpreadMaker {...p} />}
      <div className="dk-tarot-deckzone">
        <button type="button" className="dk-tarot-deck" data-riffle={p.riffling ? '' : undefined} data-cut={p.cutMark % 2 ? 'a' : 'b'} data-own-sound="" aria-label="Hold to shuffle the deck" disabled={!p.ready}
          onPointerDown={() => p.onRiffle(true)} onPointerUp={() => p.onRiffle(false)} onPointerLeave={() => p.onRiffle(false)} onPointerCancel={() => p.onRiffle(false)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') p.onRiffle(true); }} onKeyUp={() => p.onRiffle(false)} onContextMenu={(e) => e.preventDefault()}>
          <CardBack own={p.painted.back} /><CardBack own={p.painted.back} /><CardBack own={p.painted.back} /><CardBack own={p.painted.back} />
        </button>
        <p className="dk-tarot-how"><b>hold the deck</b>It riffles for as long as your thumb is on it. Let go when it feels done.</p>
      </div>
      {p.trouble && <button type="button" className="dk-tarot-trouble" onClick={p.onClearTrouble}>{p.trouble}</button>}
      <div className="dk-tarot-tools">
        <button type="button" className="dk-tarot-ribbon" disabled={!p.ready} onClick={p.onCut}>cut the deck</button>
        <button type="button" className="dk-tarot-tag" disabled={!p.ready || !spread} onClick={p.onPull}>{spread ? pullWord(spread) : 'pull'}</button>
      </div>
    </>
  );
}

function SpreadMaker(p: TarotDeskProps) {
  const m = p.maker!;
  const set = (places: string[]) => p.onMaker({ ...m, places });
  return (
    <DeskWin title="new-spread.card" slot={3} tilt={0} className="dk-tarot-maker" right={<button type="button" className="dk-tarot-x" aria-label="Close without saving" onClick={() => p.onMaker(null)}>✕</button>}>
      <div className="dk-tarot-pad">
        <label className="dk-tarot-field"><span>its name</span><input value={m.name} maxLength={p.limits.nameMax} placeholder="new moon" onChange={(e) => p.onMaker({ ...m, name: e.target.value })} /></label>
        <p className="dk-tarot-lab">what each card is for (leave any blank)</p>
        {m.places.map((place, i) => (
          <label key={i} className="dk-tarot-field" data-row=""><span>{i + 1}</span><input value={place} maxLength={p.limits.placeMax} placeholder={i === 0 ? 'what is leaving' : i === 1 ? 'what is arriving' : ''} onChange={(e) => set(m.places.map((old, j) => (j === i ? e.target.value : old)))} /></label>
        ))}
        <div className="dk-tarot-makerrow">
          <button type="button" className="dk-tarot-chip" disabled={m.places.length >= p.limits.maxPlaces} onClick={() => set([...m.places, ''])}>one more card</button>
          <button type="button" className="dk-tarot-chip" disabled={m.places.length <= 1} onClick={() => set(m.places.slice(0, -1))}>one fewer</button>
          <button type="button" className="dk-tarot-tag" disabled={p.makerBusy || !m.name.trim()} onClick={p.onMakerSave}>{p.makerBusy ? 'saving' : 'keep this spread'}</button>
        </div>
      </div>
    </DeskWin>
  );
}

function TheJournal(p: TarotDeskProps) {
  const seen = showingUp(p.pulls, p.meanings);
  return (
    <>
      {!!seen.length && (
        <DeskWin title="keeps-showing-up.txt" slot={5} tilt={2}>
          <div className="dk-tarot-pad">
            <div className="dk-tarot-tally">{seen.map(s => <span key={s.label}><b>{s.count}</b> {s.label}</span>)}</div>
            <p className="dk-tarot-fine">Counted from the pulls you kept. Nothing here counts days.</p>
          </div>
        </DeskWin>
      )}
      {!p.pulls.length && <p className="dk-tarot-empty">No pulls kept yet. Keep one from the table and it lands here.</p>}
      {p.pulls.map(pull => (
        <article key={pull.id} className="dk-tarot-entry">
          <button type="button" className="dk-tarot-x" data-tear="" aria-label="Tear this page out" onClick={() => p.onTear(pull.id)}>✕</button>
          <p className="dk-tarot-day">{pullDay(pull.at)} · {pull.spreadName}</p>
          <p className="dk-tarot-q">{pull.question || '(no question)'}</p>
          <div className="dk-tarot-thumbs">
            {pull.cards.map(c => (
              <button key={c.card} type="button" className="dk-tarot-thumb" aria-label={`Look at ${tarotName(c.card)}`} onClick={() => p.onView(c.card)}>
                <img data-reversed={c.reversed ? '' : undefined} src={art(c.card, p.painted.cards)} alt="" loading="lazy" draggable={false} />
                <span>{tarotName(c.card)}{c.reversed ? ' (rev.)' : ''}</span>
              </button>
            ))}
          </div>
          {p.tearing === pull.id ? (
            <p className="dk-tarot-note" data-ask="">Tear this page out for good? <button type="button" className="dk-tarot-chip" disabled={p.busy} onClick={p.onTearConfirm}>yes, tear it out</button> <button type="button" className="dk-tarot-chip" onClick={() => p.onTear(null)}>keep it</button></p>
          ) : p.noting === pull.id ? (
            <div className="dk-tarot-note" data-edit="">
              <textarea rows={2} autoFocus value={p.noteDraft} maxLength={p.limits.noteMax} onChange={(e) => p.onNoteDraft(e.target.value)} aria-label="Your note on this pull" />
              <button type="button" className="dk-tarot-chip" disabled={p.busy} onClick={p.onNoteSave}>save</button> <button type="button" className="dk-tarot-chip" onClick={() => p.onNote(null)}>never mind</button>
            </div>
          ) : (
            <button type="button" className="dk-tarot-note" onClick={() => p.onNote(pull.id)}>{pull.note ? <>your note: {pull.note}</> : 'tap to write a note'}</button>
          )}
        </article>
      ))}
      {p.trouble && <button type="button" className="dk-tarot-trouble" onClick={p.onClearTrouble}>{p.trouble}</button>}
    </>
  );
}

function TheBox(p: TarotDeskProps) {
  const shelf = bookShelf(p.meanings), own = p.spreads.filter(s => s.own);
  const groups = [{ label: 'Majors', cards: TAROT_DECK.filter(c => c.suit === 'major') }, ...TAROT_SUITS.map(({ suit, name }) => ({ label: name, cards: TAROT_DECK.filter(c => c.suit === suit) }))];
  return (
    <>
      <DeskWin title="my-deck.box" slot={1}>
        <div className="dk-tarot-pad">
          <p className="dk-tarot-lab">{p.painted.cards.length} of 78 painted by you</p>
          {groups.map(group => (
            <React.Fragment key={group.label}>
              <p className="dk-tarot-suit">{group.label}</p>
              <div className="dk-tarot-grid" data-majors={group.label === 'Majors' ? '' : undefined}>
                {group.cards.map(card => <button key={card.id} type="button" data-own={p.painted.cards.includes(card.id) ? '' : undefined} aria-label={`${card.name}${p.painted.cards.includes(card.id) ? ', painted by you' : ', classic art'}`} onClick={() => p.onView(card.id)} />)}
              </div>
            </React.Fragment>
          ))}
          <p className="dk-tarot-fine">Filled = yours. Pale = the classic deck holding its place. Tap any card to see it big. To swap one, drop your painting on the Workbench and say which card it is.</p>
        </div>
      </DeskWin>
      <DeskWin title="card-back.png" slot={2} tilt={1}>
        <div className="dk-tarot-pad dk-tarot-backrow">
          <span className="dk-tarot-mini"><CardBack own={p.painted.back} /></span>
          <p className="dk-tarot-fine">{p.painted.back ? 'Your own back is on all 78.' : `The back is the part you look at most. This one is a stand-in ${p.readerName} drew. Paint yours and it goes on all 78.`}</p>
        </div>
      </DeskWin>
      <DeskWin title="the-books.shelf" slot={3} tilt={0}>
        <div className="dk-tarot-pad">
          <div className="dk-tarot-shelf">
            {shelf.have.map(book => <span key={book} className="dk-tarot-spine">{book}</span>)}
            {shelf.missing.map(book => <span key={book} className="dk-tarot-spine" data-gap="">{book}</span>)}
          </div>
          <p className="dk-tarot-fine">{shelf.fromBooks} of 78 cards are read from {p.meanings.author ? `${p.meanings.author}'s books` : 'your books'}.{shelf.missing.length ? ` Dashed spines are still to come. Until then ${p.readerName} reads those cards in the same spirit, and each one says so.` : ''}</p>
        </div>
      </DeskWin>
      <DeskWin title="my-spreads.drawer" slot={4} tilt={2}>
        <div className="dk-tarot-pad">
          {!own.length && <p className="dk-tarot-fine">No spreads of your own yet.</p>}
          {own.map(s => (
            <div key={s.id} className="dk-tarot-own">
              <SpreadLay spread={s} /><span><b>{s.name}</b>{s.places.filter(Boolean).join(' · ') || `${s.places.length} cards`}</span>
              <button type="button" className="dk-tarot-x" aria-label={`Take ${s.name} out of the drawer`} onClick={() => p.onRemoveSpread(s.id)}>✕</button>
            </div>
          ))}
          <button type="button" className="dk-tarot-chip" onClick={() => p.onMaker({ name: '', places: ['', '', ''] })}>make a new spread</button>
        </div>
      </DeskWin>
      {p.maker && <SpreadMaker {...p} />}
      <DeskWin title="how-we-read.cfg" slot={5}>
        <div className="dk-tarot-pad dk-tarot-backrow">
          <button type="button" role="switch" aria-checked={p.reversals} aria-label="Reversals" className="dk-tarot-knife" data-on={p.reversals ? '' : undefined} onClick={() => p.onReversals(!p.reversals)}><i aria-hidden /></button>
          <p className="dk-tarot-fine"><b>Reversals: {p.reversals ? 'on' : 'off'}.</b> {p.reversals ? 'Cards can land upside down from the next shuffle.' : 'Every card lands upright and is read one way, inward. Throw the switch if you ever want upside-down cards in the shuffle.'}</p>
        </div>
      </DeskWin>
      {p.trouble && <button type="button" className="dk-tarot-trouble" onClick={p.onClearTrouble}>{p.trouble}</button>}
    </>
  );
}

export function TarotDesk(p: TarotDeskProps) {
  const viewing = p.viewing ? tarotCard(p.viewing) : null;
  return (
    <>
      <section className="dk-win dk-tarot-top" data-desk="">
        <div className="dk-bar">
          <button type="button" className="dk-apps-back" aria-label="Back from the tarot table" onClick={p.onClose}>◂</button>
          <span className="dk-bar-title">tarot.exe</span>
          <span className="dk-dots" aria-hidden><i /><i /><i /></span>
        </div>
      </section>
      <div className="dk-tarot-flaps" role="tablist" aria-label="Tarot table">
        {TABS.map(({ tab, label }) => <button key={tab} type="button" role="tab" aria-selected={p.tab === tab} className="dk-tarot-flap" data-on={p.tab === tab ? '' : undefined} onClick={() => p.onTab(tab)}>{label}</button>)}
      </div>
      {p.quiet ? <p className="dk-tarot-empty">{p.quiet}</p>
        : !p.ready ? <p className="dk-tarot-empty">laying the cloth…</p>
          : p.tab === 'table' ? <TheTable {...p} /> : p.tab === 'journal' ? <TheJournal {...p} /> : <TheBox {...p} />}
      {viewing && (
        <div className="dk-tarot-over" role="dialog" aria-label={viewing.name} onClick={() => p.onView(null)}>
          <div className="dk-tarot-big" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="dk-tarot-x" data-close="" aria-label="Close" onClick={() => p.onView(null)}>✕</button>
            <img src={art(viewing.id, p.painted.cards)} alt={viewing.name} draggable={false} />
            <p className="dk-tarot-artline">{p.painted.cards.includes(viewing.id) ? 'painted by you' : 'classic art, 1909'}</p>
            <CardWindow id={viewing.id} reversed={false} meanings={p.meanings} readerName={p.readerName} />
          </div>
        </div>
      )}
    </>
  );
}
