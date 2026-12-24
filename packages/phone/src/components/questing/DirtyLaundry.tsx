import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../bytelight';
import { haptic } from '../../lib/utils';
import { DeskWin } from '../DeskBits';
import { getOwnerAvatar, useHouseRoster } from '../../lib/house';
import { crown, DECK_KEY, DEFAULT_DECK, fillBlank, flip, housePlaying, layCards, load, loadDeck, newGame, parseDeck, players, SEATS, startRound, STORE_KEY, TARGET, type Deck, type Game, type Play, type Say, type Seat } from '../../lib/dirty-laundry';
import './DirtyLaundry.css';

type Names = Record<Seat, string>;
/** Who is at the table: your companions by their own names and faces, and the guest you named. */
function useTable(guest: string): { names: Names; faces: Record<Seat, string | undefined> } {
  const { companions } = useHouseRoster();
  const of = (slug: string) => companions.find((c) => c.slug === slug);
  const a = of('companion-a'), b = of('companion-b');
  return {
    names: { you: 'you', a: a?.display_name || 'Companion A', b: b?.display_name || 'Companion B', guest },
    faces: { you: getOwnerAvatar().url, a: a?.avatar_url ?? undefined, b: b?.avatar_url ?? undefined, guest: undefined },
  };
}
/** A seat's little face, or its initial when there's no picture yet. */
const Face = ({ who, faces, names }: { who: Seat; faces: Record<Seat, string | undefined>; names: Names }) => faces[who]
  ? <img src={faces[who]} alt={names[who]} className="dk-dl-face" />
  : <>{names[who].replace(/^the\s+/i, '').charAt(0).toUpperCase()}</>;
/** "Wren and the guest", "Ivy, Wren and the guest". */
const listed = (who: Seat[], names: Names) => who.length < 2 ? who.map((s) => names[s]).join('') : `${who.slice(0, -1).map((s) => names[s]).join(', ')} and ${names[who[who.length - 1]]}`;
type Pick = { index: number; says: Say[] };
/** Markdown bold doesn't render on the table, so stray asterisks come out. */
const unstar = (t: string) => t.replace(/\*+/g, '');

async function ask<T>(path: 'play' | 'pick', body: object): Promise<T> {
  const r = await apiFetch(`/api/questing/dirty-laundry/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 404) throw new Error('The card table opens after the house restarts.');
  if (!r.ok) throw new Error(j.error || 'Somebody dropped their cards.');
  return j as T;
}

export function DirtyLaundry({ desk }: { desk?: boolean }) {
  const [game, setGame] = useState<Game | null>(() => load(typeof localStorage === 'undefined' ? null : localStorage.getItem(STORE_KEY)));
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const flight = useRef(false);
  const [deck, setDeck] = useState<Deck>(() => loadDeck(typeof localStorage === 'undefined' ? null : localStorage.getItem(DECK_KEY)));
  const [editing, setEditing] = useState(false);
  const { names: NAME, faces } = useTable(deck.guestName);

  const save = useCallback((g: Game | null) => { setGame(g); try { g ? localStorage.setItem(STORE_KEY, JSON.stringify(g)) : localStorage.removeItem(STORE_KEY); } catch { /* private mode */ } }, []);

  /** Ask the house for whatever the companions owe this round, then lay the cards (and get their pick). */
  const run = useCallback(async (g: Game, mine: string | null) => {
    if (flight.current || !g.round) return;
    flight.current = true; setError('');
    try {
      const r = g.round;
      const table = { tone: deck.tone, guestName: deck.guestName, guestPersona: deck.guestPersona };
      // Owners go along only when the guest picks: it never reads them, the companions only hear them after its blind pick.
      const askPick = (rr: NonNullable<Game['round']>) => ask<Pick>('pick', { house: table, picker: rr.picker, prompt: rr.prompt, cards: rr.plays.map((p) => p.card), ...(rr.picker === 'guest' ? { owners: rr.plays.map((p) => p.who) } : {}) });
      if (r.phase === 'picking') {
        const pick = await askPick(r);
        save(crown(g, pick.index, pick.says ?? [])); haptic(60); setChosen(null);
        return;
      }
      const house = housePlaying(r.picker);
      const hands = Object.fromEntries(house.map((b) => [b, g.hands[b]]));
      const { played } = await ask<{ played: Record<string, { card: string; line: string }> }>('play', { house: table, prompt: r.prompt, hands });
      // Anyone the house didn't answer for sits this round out.
      const plays: Play[] = house.filter((b) => played?.[b]?.card).map((b) => ({ who: b, card: played[b].card, line: played[b].line ?? '' }));
      if (!plays.length) throw new Error('Nobody threw a card down. Try again.');
      if (r.picker !== 'you' && mine) plays.push({ who: 'you', card: mine, line: '' });
      let next = layCards(g, plays);
      save(next);
      if (r.picker !== 'you') {
        const pick = await askPick(next.round!);
        next = crown(next, pick.index, pick.says ?? []);
        save(next); haptic(60);
      }
      setChosen(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Somebody dropped their cards.'); }
    finally { flight.current = false; }
  }, [save, deck]);

  // When you are the picker the rest of the table plays as soon as the prompt lands.
  useEffect(() => { if (game?.round?.phase === 'asking' && game.round.picker === 'you' && !error) void run(game, null); }, [game, run, error]);

  if (!desk) return <p className="p-4 text-sm">Dirty Laundry needs the desktop look.</p>;

  const r = game?.round ?? null;
  const seats = game && (
    <div className="dk-dl-seats">
      {SEATS.map((s) => (
        <span key={s} className="dk-dl-seat" data-who={s} data-picker={r?.picker === s}>
          <i><Face who={s} faces={faces} names={NAME} /></i>{NAME[s]} · {game.scores[s] ?? 0}{r?.picker === s ? ' · PICKS' : ''}
        </span>
      ))}
    </div>
  );

  if (editing) return <DeckMaker deck={deck} onClose={() => setEditing(false)} onSave={(d) => {
    try { d === DEFAULT_DECK ? localStorage.removeItem(DECK_KEY) : localStorage.setItem(DECK_KEY, JSON.stringify(d)); } catch { /* private mode: the deck lasts until you leave */ }
    setDeck(d); setEditing(false);
  }} />;

  if (!game) return (
    <DeskWin title="how_to_play.txt" right="first to 7" slot={2} tilt={1}>
      <div className="dk-dl-intro">
        <p><b>Dirty Laundry</b> · four seats, one deck, {deck.prompts.length} prompts and {deck.answers.length} answers.</p>
        <p>You, {NAME.a}, {NAME.b} and {NAME.guest}. Nobody knows whose card is whose. Each round one seat picks and the other three play a card. The funniest card takes the point.</p>
        <button type="button" className="dk-dl-go" onClick={() => { haptic(45); save(startRound(newGame(undefined, deck))); }}>DEAL ▸</button>
        <p>{deck.prompts === DEFAULT_DECK.prompts ? 'This is the tame starter deck. It gets good when the cards are about your own house.' : 'Playing with your own deck.'}</p>
        <button type="button" className="dk-dl-link" onClick={() => { haptic(30); setEditing(true); }}>make it yours</button>
      </div>
    </DeskWin>
  );

  const sentence = (p: Play) => fillBlank(r!.prompt, p.card);
  const err = error && (
    <div className="dk-dl-err" role="alert">{error}
      <button type="button" onClick={() => { setError(''); if (game.round) void run(game, chosen); }}>try again</button>
    </div>
  );

  return (
    <>
      <DeskWin title="card_table.txt" right={`first to ${TARGET}`} slot={2} tilt={0}>
        <div className="dk-dl-table">
          {seats}
          {r && <div className="dk-dl-card dk-dl-prompt">{r.prompt}<small>PROMPT</small></div>}

          {r?.phase === 'asking' && r.picker === 'you' && <p className="dk-dl-wait">{error ? '' : 'Everyone is choosing a card…'}</p>}

          {r?.phase === 'choose' && (
            <>
              <p className="dk-dl-wait">{NAME[r.picker]} picks this round. Play one of yours.</p>
              <div className="dk-dl-hand">
                {game.hands.you.map((c) => (
                  <button type="button" key={c} className="dk-dl-card dk-dl-ans" data-on={chosen === c} onClick={() => { haptic(30); setChosen(c); }}>{c}<small>answer</small></button>
                ))}
              </div>
              <button type="button" className="dk-dl-go" disabled={!chosen || flight.current} onClick={() => { if (!chosen || !game.round) return; haptic(45); const g = structuredClone(game); g.round!.phase = 'asking'; save(g); void run(g, chosen); }}>PLAY IT ▸</button>
            </>
          )}

          {r?.phase === 'asking' && r.picker !== 'you' && <p className="dk-dl-wait">{error ? '' : `${listed(players(r.picker).filter((s) => s !== 'you'), NAME)} are choosing, then ${NAME[r.picker]} picks…`}</p>}

          {(r?.phase === 'flip' || r?.phase === 'picking' || r?.phase === 'done') && (
            <div className="dk-dl-played">
              {r.plays.map((p, i) => {
                const up = r.phase !== 'flip' || r.flipped.includes(i);
                const canPick = r.phase === 'flip' && r.flipped.length === r.plays.length;
                return (
                  <button type="button" key={i} className="dk-dl-card dk-dl-ans" data-down={!up} data-win={r.winner === i}
                    onClick={() => { if (r.phase !== 'flip') return; haptic(35); if (!up) save(flip(game, i)); else if (canPick) save(crown(game, i)); }}>
                    {up ? p.card : ''}
                    {r.phase === 'done' && <small>{NAME[p.who]}</small>}
                    {r.winner === i && <span className="dk-dl-pin">WINNER</span>}
                  </button>
                );
              })}
            </div>
          )}
          {r?.phase === 'flip' && <p className="dk-dl-wait">{r.flipped.length < r.plays.length ? 'Flip them over.' : 'Tap the winner.'}</p>}
          {r?.phase === 'picking' && <p className="dk-dl-wait">{error ? '' : `${NAME[r.picker]} is picking…`}</p>}
          {err}
        </div>
      </DeskWin>

      {r?.phase === 'done' && r.winner != null && (
        <DeskWin title="the_winner.txt" right={NAME[r.plays[r.winner].who]} slot={4} tilt={2}>
          <div className="dk-dl-result">
            <p className="dk-dl-line"><b>{sentence(r.plays[r.winner])}</b></p>
            {/* In the order it happened : the trash talk as the cards went down, then the pick, then the fallout. */}
            {r.plays.filter((p) => p.line).map((p) => <p key={p.who} className="dk-dl-say" data-who={p.who}><b><Face who={p.who} faces={faces} names={NAME} /></b>{unstar(p.line)}</p>)}
            {r.picker === 'guest' && <p className="dk-dl-wait">{NAME.guest} picked it blind.</p>}
            {(r.says ?? []).map((x, k) => <p key={`s${k}`} className="dk-dl-say" data-who={x.who}><b><Face who={x.who} faces={faces} names={NAME} /></b>{unstar(x.text)}</p>)}
            {game.champion
              ? <><p className="dk-dl-champ">{game.champion === 'you' ? 'YOU WIN THE WHOLE THING.' : `${NAME[game.champion].toUpperCase()} WINS.`}</p>
                  <button type="button" className="dk-dl-go" onClick={() => { haptic(45); save(startRound(newGame(undefined, deck))); }}>NEW GAME ▸</button></>
              : <button type="button" className="dk-dl-go" onClick={() => { haptic(45); setError(''); save(startRound(game)); }}>NEXT ROUND ▸</button>}
          </div>
        </DeskWin>
      )}

      <div className="dk-dl-foot"><button type="button" onClick={() => { if (confirm('Throw this game in the wash and start over?')) save(null); }}>new game</button></div>
    </>
  );
}

/** Write your own deck: one card per line, a tone for the table, and who sits in the fourth seat. */
function DeckMaker({ deck, onSave, onClose }: { deck: Deck; onSave: (d: Deck) => void; onClose: () => void }) {
  const [draft, setDraft] = useState({ prompts: deck.prompts.join('\n'), answers: deck.answers.join('\n'), tone: deck.tone, guestName: deck.guestName, guestPersona: deck.guestPersona });
  const [trouble, setTrouble] = useState('');
  const set = (k: keyof typeof draft) => (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => { const v = e.currentTarget.value; setDraft((d) => ({ ...d, [k]: v })); };
  return (
    <DeskWin title="make_it_yours.txt" right="kept on this phone" slot={3} tilt={0}>
      <div className="dk-dl-intro dk-dl-maker">
        <label>Prompts, one per line, each with one ____<textarea rows={8} value={draft.prompts} onChange={set('prompts')} /></label>
        <label>Answers, one per line<textarea rows={8} value={draft.answers} onChange={set('answers')} /></label>
        <label>The tone of the table<input value={draft.tone} maxLength={300} placeholder="silly and clean, or as crude as you like" onChange={set('tone')} /></label>
        <label>Who sits in the fourth seat<input value={draft.guestName} maxLength={40} onChange={set('guestName')} /></label>
        <label>What they are like<textarea rows={4} value={draft.guestPersona} maxLength={1500} placeholder="a retired pirate who thinks every game is poker" onChange={set('guestPersona')} /></label>
        {trouble && <div className="dk-dl-err" role="alert">{trouble}</div>}
        <button type="button" className="dk-dl-go" onClick={() => { try { onSave(parseDeck(draft)); haptic(45); } catch (e) { setTrouble(e instanceof Error ? e.message : 'That deck would not save.'); } }}>KEEP IT ▸</button>
        <button type="button" className="dk-dl-link" onClick={onClose}>never mind</button>
        <button type="button" className="dk-dl-link" onClick={() => { if (confirm('Go back to the starter deck? Your own cards are thrown away.')) onSave(DEFAULT_DECK); }}>starter deck</button>
      </div>
    </DeskWin>
  );
}
