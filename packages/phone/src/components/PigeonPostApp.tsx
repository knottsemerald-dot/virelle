// Pigeon Post: slow mail between houses, carried by adopted birds.
// Letters from other houses are shown here as plain text for the owner to read.
// They are never handed to a companion, unless the owner taps "show" on that one letter.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Bird, Copy, Eye, Feather, ImagePlus, Send, X } from 'lucide-react';
import { AppShell } from './AppShell';
import { apiFetch } from '../bytelight';
import type { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { PigeonPortrait, type PigeonTraits } from './pigeon/PigeonPortrait';
import { FlightOverlay, LoftScene } from './pigeon/LoftScene';
import { HouseSoundToggle } from './HouseSoundToggle';
import { playPigeon, warmPigeonSounds } from '../lib/house-sounds';
import { landingNews } from '../lib/pigeon-landing';
import { pictureForBird, type BirdPicture } from '../lib/pigeon-picture';

/** What this house calls its companions on these buttons. The one phrase to change in another house. */
const COMPANIONS = 'your companions';
const pictureUrl = (letterId: string) => `/api/pigeon-post/pictures/${encodeURIComponent(letterId)}`;
const POSTSCRIPT_KEY = 'bytelight.pigeon.postscript';

type BirdCard = { id: string; name: string; traits: PigeonTraits };
type MyBird = BirdCard & { state: 'home' | 'flying-out' | 'visiting' | 'flying-home'; with: string | null; dueAt: number | null; portrait: string | null; painting: boolean; paintFailed: boolean; canPaint: boolean };
type Taste = { days: number; verdict: 'loved' | 'fine' | 'hated'; line: string };
type Guest = { letterId: string; from: string; bird: BirdCard; portrait: string | null; body: string; signer: string; arrivedAt: number; read: boolean; trinket: string | null; picture?: boolean; shown?: boolean };
type InboxItem = { id: string; kind: 'letter' | 'reply'; from: string; body: string; signer: string; arrivedAt: number; snack: string | null; taste: Taste | null; trinket: string | null; birdName: string; picture?: boolean; shown?: boolean };
type SentItem = { id: string; kind: 'letter' | 'reply'; to: string; body: string; sentAt: number; arrivesAt: number; snack: string | null; taste: Taste | null; picture?: boolean };
export type PigeonState = {
  canPostscript?: boolean; canShow?: boolean; canPicture?: boolean; notice?: string;
  loft: { name: string; url: string; ready: boolean };
  birds: MyBird[]; birdsAllowed: number; lettersSent: number; nextBirdAt: number | null; strays: PigeonTraits[]; straysDreamt: boolean; canDream: boolean;
  peers: Array<{ id: string; name: string }>; guests: Guest[];
  incoming: Array<{ from: string; kind: 'letter' | 'reply'; arrivesAt: number }>;
  inbox: InboxItem[]; sent: SentItem[];
  guestbook: Array<{ from: string; bird: BirdCard; portrait: string | null; visits: number; lastSeen: number }>;
  shelf: Array<{ id: string; name: string; from: string; birdName: string; foundAt: number }>;
};

async function pigeon<T = PigeonState>(path = '', init?: RequestInit): Promise<T> {
  const response = await apiFetch(`/api/pigeon-post${path}`, init);
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error || 'Pigeon Post could not open. If it is brand new, the house may need a restart.');
  return json;
}
const post = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** "lands in about 5 hours" */
export function until(at: number, now = Date.now()): string {
  const ms = at - now;
  if (ms <= 0) return 'any moment now';
  const hours = Math.round(ms / 3_600_000);
  if (hours < 1) return 'in under an hour';
  if (hours < 36) return `in about ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `in about ${days} days`;
}
const birdLine = (b: MyBird) => b.state === 'home' ? 'Home, preening.'
  : b.state === 'flying-out' ? `In the air toward ${b.with}. Lands ${until(b.dueAt ?? 0)}.`
  : b.state === 'visiting' ? `Sitting in ${b.with}, waiting to be fed.`
  : `Flying home from ${b.with}, digesting. Lands ${until(b.dueAt ?? 0)}.`;

const TABS = ['Loft', 'Write', 'Mail', 'Friends', 'Shelf'] as const;
type Tab = typeof TABS[number];

export function PigeonPostApp({ onClose, themeConfig, themeMode }: { onClose: () => void; themeConfig: ThemeConfig; themeMode: 'dark' | 'light' }) {
  const colors = themeConfig[themeMode];
  const [state, setState] = useState<PigeonState | null>(null);
  const [tab, setTab] = useState<Tab>('Loft');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const run = useCallback(async (work: () => Promise<PigeonState>, after?: () => void, waiting = '') => {
    setBusy(true); setError(''); setNote(waiting);
    try { const next = await work(); setState(next); after?.(); if (next.notice) setError(next.notice); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); setNote(''); }
  }, []);
  const writing = (postscript: boolean) => postscript ? `Hold on. ${COMPANIONS[0].toUpperCase()}${COMPANIONS.slice(1)} are writing on it before it flies…` : '';
  const show = useCallback((letterId: string) => run(() => pigeon(`/letters/${letterId}/show`, post({}))), [run]);
  useEffect(() => { void run(() => pigeon()); }, [run]);
  // A bird leaving or landing crosses the screen, with wings and a coo.
  const [flight, setFlight] = useState<{ kind: 'depart' | 'arrive'; key: number } | null>(null);
  const fly = useCallback((kind: 'depart' | 'arrive') => { setFlight({ kind, key: Date.now() }); playPigeon(kind); }, []);
  useEffect(() => { warmPigeonSounds(); }, []);
  // The newest landing this phone has already seen. Anything later is news.
  const newest = state ? state.inbox.reduce((latest, l) => Math.max(latest, l.arrivedAt), 0) : null;
  useEffect(() => {
    if (newest === null) return;
    let seen: string | null = null;
    try { seen = localStorage.getItem('bytelight.pigeon.last-landing'); } catch { return; }
    const news = landingNews(seen, newest);
    if (news.play) fly('arrive');
    if (news.remember) { try { localStorage.setItem('bytelight.pigeon.last-landing', String(newest)); } catch { /* private mode */ } }
  }, [newest, fly]);
  const wet = !!state?.birds.some((b) => b.painting);
  useEffect(() => { const timer = setInterval(() => { if (!document.hidden) pigeon().then(setState).catch(() => {}); }, wet ? 8_000 : 60_000); return () => clearInterval(timer); }, [wet]);
  // The first look at the roof each night: this house dreams up its own three strays.
  const needsDream = !!state && state.loft.ready && state.strays.length > 0 && state.canDream && !state.straysDreamt;
  const [climbing, setClimbing] = useState(false);
  useEffect(() => {
    if (!needsDream) return;
    let live = true; setClimbing(true);
    pigeon('/rooftop', post({})).then((next) => { if (live) setState(next); }).catch(() => {}).finally(() => { if (live) setClimbing(false); });
    return () => { live = false; };
  }, [needsDream]);

  const card = cn('rounded-2xl border p-4', colors.panelBg, colors.panelBorder);
  const field = cn('w-full rounded-xl border bg-transparent px-3 py-2 text-sm outline-none', colors.panelBorder, colors.textMain);
  const button = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50';
  const primary = { background: colors.accent, color: 'var(--bytelight-on-accent)' } as const;

  let body: ReactNode = <p className={cn('p-6 text-sm', colors.textMuted)}>Climbing up to the loft…</p>;
  if (state && !state.loft.ready) body = <LoftSetup card={card} field={field} button={button} primary={primary} muted={colors.textMuted} busy={busy} onSave={(name, url) => run(() => pigeon('/loft', post({ name, url }, 'PUT')))} />;
  else if (state && climbing && state.birds.length === 0) body = <p className={cn('p-6 text-sm', colors.textMuted)}>Climbing up to the roof. Something is rustling up there…</p>;
  else if (state && state.birds.length === 0) body = <Rooftop state={state} card={card} field={field} button={button} primary={primary} muted={colors.textMuted} busy={busy} onAdopt={(stray, name) => run(() => pigeon('/adopt', post({ stray, name })))} first />;
  else if (state) body = <>
    <div className={cn('flex gap-1 overflow-x-auto border-b px-4 py-2', colors.panelBorder)}>
      {TABS.map((t) => <button key={t} onClick={() => setTab(t)} className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold" style={tab === t ? primary : undefined}>
        {t}{t === 'Loft' && state.guests.length ? ` · ${state.guests.length}` : ''}</button>)}
    </div>
    <div className="space-y-5 p-4">
      {tab === 'Loft' && <>
        <LoftScene name={state.loft.name} home={state.birds.filter((b) => b.state === 'home').length} away={state.birds.length - state.birds.filter((b) => b.state === 'home').length} guests={state.guests.length} />
        {state.incoming.length > 0 && <Section muted={colors.textMuted} title="In the air">
          {state.incoming.map((f, i) => <div key={i} className={cn(card, 'text-sm')}>Something is flying toward you from <strong>{f.from}</strong>. It lands {until(f.arrivesAt)}.</div>)}
        </Section>}
        {state.guests.length > 0 && <Section muted={colors.textMuted} title={`Pecking at ${state.loft.name}`}>
          {state.guests.map((g) => <GuestCard key={g.letterId} guest={g} card={card} field={field} button={button} primary={primary} muted={colors.textMuted} busy={busy}
            onRead={() => { if (!g.read) void pigeon(`/letters/${g.letterId}/read`, post({})).then(setState).catch(() => {}); }}
            canShow={!!state.canShow} canPostscript={!!state.canPostscript} canPicture={!!state.canPicture} onShow={() => show(g.letterId)}
            onSendHome={(snack, reply, extras) => run(() => pigeon(`/guests/${g.letterId}/send-home`, post({ snack, body: reply, ...extras })), () => fly('depart'), writing(!!extras.postscript))} />)}
        </Section>}
        <Section muted={colors.textMuted} title="Your birds">
          {state.birds.map((b) => <div key={b.id} className={cn(card, 'flex items-center gap-4')}>
            <PigeonPortrait traits={b.traits} size={96} away={b.state !== 'home'} portrait={b.portrait} mystery={!b.portrait && !!b.traits.look} />
            <div className="min-w-0"><div className="text-base font-semibold">{b.name}</div>
              {b.traits.look && <div className="text-sm">{b.traits.look}</div>}
              <div className={cn('text-xs', colors.textMuted)}>{b.traits.quirks.join(' ')}</div>
              <div className="mt-1 text-sm">{birdLine(b)}</div>
              {b.painting && <div className={cn('mt-1 text-xs italic', colors.textMuted)}>Sitting for its portrait. The paint is still wet.</div>}
              {!b.painting && !b.portrait && b.canPaint && <button className="mt-1 text-xs underline" disabled={busy} onClick={() => run(() => pigeon(`/birds/${b.id}/repaint`, post({})))}>{b.paintFailed ? 'The portrait did not come out. Try again' : 'Paint its portrait'}</button>}</div>
          </div>)}
          {state.strays.length > 0
            ? <Rooftop state={state} card={card} field={field} button={button} primary={primary} muted={colors.textMuted} busy={busy} onAdopt={(stray, name) => run(() => pigeon('/adopt', post({ stray, name })))} />
            : climbing ? <p className={cn('text-xs', colors.textMuted)}>Something is rustling on the roof…</p> : state.nextBirdAt !== null && <p className={cn('text-xs', colors.textMuted)}>Room for another bird after {state.nextBirdAt} letters sent. You have sent {state.lettersSent}.</p>}
        </Section>
      </>}
      {tab === 'Write' && <WriteDesk state={state} card={card} field={field} button={button} primary={primary} muted={colors.textMuted} busy={busy}
        onSend={(birdId, peerId, text, extras, done) => run(() => pigeon('/letters', post({ birdId, peerId, body: text, ...extras })), () => { done(); setTab('Loft'); fly('depart'); }, writing(!!extras.postscript))} goFriends={() => setTab('Friends')} />}
      {tab === 'Mail' && <>
        <Section muted={colors.textMuted} title="Arrived">
          {state.inbox.length === 0 && <p className={cn('text-sm', colors.textMuted)}>Nothing has landed yet.</p>}
          {state.inbox.map((l) => <div key={l.id} className={card}>
            <div className={cn('text-xs', colors.textMuted)}>{l.kind === 'reply' ? `${l.birdName || 'Your bird'} came home from ${l.from}` : `${l.birdName || 'A bird'} from ${l.from}`} · {new Date(l.arrivedAt).toLocaleDateString()}</div>
            {l.body ? <p className="mt-2 whitespace-pre-wrap break-words text-sm">{l.body}</p> : <p className={cn('mt-2 text-sm italic', colors.textMuted)}>No note. Just a well-fed bird.</p>}
            {l.picture && <LetterPicture letterId={l.id} />}
            {state.canShow && (l.body || l.picture) && <ShowButton shown={!!l.shown} busy={busy} muted={colors.textMuted} onShow={() => show(l.id)} />}
            {l.signer && <p className={cn('mt-1 text-xs', colors.textMuted)}>signed, {l.signer}</p>}
            {l.snack && <p className={cn('mt-2 text-xs', colors.textMuted)}>They fed it: {l.snack}.{l.taste ? ` ${l.taste.line}` : ''}</p>}
            {l.trinket && <p className={cn('mt-1 text-xs', colors.textMuted)}>It was carrying {l.trinket}.</p>}
          </div>)}
        </Section>
        <Section muted={colors.textMuted} title="Sent">
          {state.sent.length === 0 && <p className={cn('text-sm', colors.textMuted)}>You have not released a bird yet.</p>}
          {state.sent.map((l) => <div key={l.id} className={card}>
            <div className={cn('text-xs', colors.textMuted)}>{l.kind === 'reply' ? 'Reply to' : 'To'} {l.to} · {new Date(l.sentAt).toLocaleDateString()}{l.arrivesAt > Date.now() ? ` · lands ${until(l.arrivesAt)}` : ''}</div>
            {l.body ? <p className="mt-2 whitespace-pre-wrap break-words text-sm">{l.body}</p> : <p className={cn('mt-2 text-sm italic', colors.textMuted)}>Sent home with no note.</p>}
            {l.picture && <LetterPicture letterId={l.id} />}
            {l.snack && <p className={cn('mt-2 text-xs', colors.textMuted)}>You fed it: {l.snack}.{l.taste ? ` ${l.taste.line} ${l.taste.days} day${l.taste.days === 1 ? '' : 's'} home.` : ''}</p>}
          </div>)}
        </Section>
      </>}
      {tab === 'Friends' && <Friends state={state} card={card} field={field} button={button} primary={primary} muted={colors.textMuted} busy={busy} setError={setError}
        onAccept={(code, done) => run(() => pigeon('/peers', post({ code })), done)} onRemove={(id) => run(() => pigeon(`/peers/${id}`, { method: 'DELETE' }))} />}
      {tab === 'Shelf' && <Section muted={colors.textMuted} title="Things your visitors dragged in">
        {state.shelf.length === 0 && <p className={cn('text-sm', colors.textMuted)}>Empty for now. Pigeons pick things up on the way, and sometimes a letter arrives with a little extra.</p>}
        <div className="grid grid-cols-2 gap-3">{state.shelf.map((x) => <div key={x.id} className={cn(card, 'text-sm')}><div className="font-semibold">{x.name}</div><div className={cn('mt-1 text-xs', colors.textMuted)}>{x.birdName || 'A bird'} carried it from {x.from}.</div></div>)}</div>
      </Section>}
    </div>
  </>;

  return <AppShell title="Pigeon Post" icon={Bird} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode} bodyClassName="p-0" headerRight={<HouseSoundToggle className="flex h-10 w-10 items-center justify-center rounded-full opacity-80" />}>
    <FlightOverlay flight={flight} />
    {error && <div className="mx-4 mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm" role="alert">{error}</div>}
    {note && <div className={cn('mx-4 mt-3 rounded-xl border px-3 py-2 text-sm italic', colors.panelBorder)} role="status">{note}</div>}
    {body}
  </AppShell>;
}

type Kit = { card: string; field: string; button: string; primary: { background: string; color: string }; muted: string; busy: boolean };

// Lives outside PigeonPostApp on purpose: a component defined inside the render is a new
// type every render, so each poll remounted the sections and slammed open reply boxes shut.
function Section({ title, muted, children }: { title: string; muted: string; children: ReactNode }) {
  return <section className="space-y-2"><h3 className={cn('text-[11px] font-semibold uppercase tracking-widest', muted)}>{title}</h3>{children}</section>;
}

function LoftSetup({ card, field, button, primary, muted, busy, onSave }: Kit & { onSave: (name: string, url: string) => void }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState(() => typeof window === 'undefined' ? '' : window.location.origin);
  return <div className="p-4"><div className={cn(card, 'space-y-3')}>
    <h2 className="text-lg font-semibold">Build your loft</h2>
    <p className={cn('text-sm', muted)}>Your friends' birds need to know where to land. Give your loft a name they will recognise, and check its address.</p>
    <label className="block text-xs font-medium">Loft name<input className={cn(field, 'mt-1')} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Crooked Chimney" /></label>
    <label className="block text-xs font-medium">Address other houses can reach<input className={cn(field, 'mt-1')} value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoCapitalize="none" /></label>
    <p className={cn('text-xs', muted)}>This is the same https address you open this app with from outside your home.</p>
    <button className={button} style={primary} disabled={busy || !name.trim() || !url.trim()} onClick={() => onSave(name, url)}>Raise the roof</button>
  </div></div>;
}

function Rooftop({ state, card, field, button, primary, muted, busy, onAdopt, first }: Kit & { state: PigeonState; onAdopt: (stray: number, name: string) => void; first?: boolean }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [name, setName] = useState('');
  return <div className={first ? 'p-4' : ''}><div className="space-y-3 rounded-2xl border p-4" style={{ background: 'linear-gradient(180deg, color-mix(in srgb, #9a8fd6 26%, transparent), color-mix(in srgb, #f2a9c4 22%, transparent) 60%, color-mix(in srgb, #f6c98f 20%, transparent))', borderColor: 'var(--bytelight-hairline)' }}>
    <h2 className="text-lg font-semibold">{first ? 'The rooftop, at dusk' : 'There is room for one more'}</h2>
    <p className={cn('text-sm', muted)}>{first ? 'No bird is waiting for you. You have to go and find one. Three strays are up here tonight.' : 'Three strays are on the roof tonight.'} Pick one and offer it a crumb. Different strays tomorrow.</p>
    <div className="space-y-2">{state.strays.map((s, i) => <button key={s.seed} type="button" onClick={() => setPicked(i)} aria-pressed={picked === i}
      className={cn(card, 'flex w-full items-center gap-4 text-left transition')} style={picked === i ? { outline: `2px solid ${primary.background}` } : undefined}>
      <PigeonPortrait traits={s} size={76} mystery={!!s.look} />
      {s.look ? <div><div className="text-sm">{s.look}</div><div className={cn('mt-1 text-xs', muted)}>{s.quirks.join(' ')}</div></div>
        : <div><div className="text-sm font-semibold capitalize">{s.marking === 'plain' ? '' : `${s.marking} `}{s.plumage} stray</div>
          <div className={cn('text-xs', muted)}>{s.eye} eyes{s.sheen !== 'none' ? `, ${s.sheen} sheen at the neck` : ''}</div>
          <div className="mt-1 text-sm">{s.quirks.join(' ')}</div></div>}
    </button>)}</div>
    {picked !== null && <div className="space-y-2">
      <StylePicker field={field} muted={muted} />
      <label className="block text-xs font-medium">It took the crumb. What is its name?<input autoFocus className={cn(field, 'mt-1')} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name your bird" /></label>
      <button className={button} style={primary} disabled={busy || !name.trim()} onClick={() => onAdopt(picked, name)}><Feather size={16} /> Take it home</button>
    </div>}
  </div></div>;
}

/** Which of the owner's own saved styles the portrait is painted in. Hidden when the house has none. */
function StylePicker({ field, muted }: { field: string; muted: string }) {
  const [list, setList] = useState<{ chosen: string; styles: Array<{ id: string; title: string }> } | null>(null);
  useEffect(() => { pigeon<{ chosen: string; styles: Array<{ id: string; title: string }> }>('/style').then(setList).catch(() => setList(null)); }, []);
  if (!list || list.styles.length === 0) return null;
  return <label className="block text-xs font-medium">Paint its portrait in
    <select className={cn(field, 'mt-1')} value={list.chosen} onChange={(e) => { const styleId = e.target.value; setList({ ...list, chosen: styleId }); void pigeon('/style', post({ styleId }, 'PUT')).catch(() => {}); }}>
      <option value="">My usual chat style</option>{list.styles.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
    </select><span className={cn('mt-1 block', muted)}>Painted once, when you take it home. It takes a minute or two.</span></label>;
}

/** A picture that came with a letter. Only ever the source of an image. */
function LetterPicture({ letterId }: { letterId: string }) {
  return <img src={pictureUrl(letterId)} alt="A picture tied to the letter" loading="lazy" decoding="async" className="mt-2 max-h-96 w-full rounded-xl object-contain" />;
}

/** The one door: the owner shows this house's companions one letter. */
function ShowButton({ shown, busy, muted, onShow }: { shown: boolean; busy: boolean; muted: string; onShow: () => void }) {
  if (shown) return <p className={cn('mt-2 flex items-center gap-1 text-xs', muted)}><Eye size={14} /> You showed {COMPANIONS} this one.</p>;
  return <button className="mt-2 inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50" style={{ borderColor: 'var(--bytelight-hairline)' }} disabled={busy} onClick={onShow}><Eye size={14} /> Show {COMPANIONS}</button>;
}

type Extras = { picture?: BirdPicture; postscript?: boolean };
/** What else can go on the bird: one picture, and a few lines from the house's companions. */
function LetterExtras({ canPostscript, canPicture, muted, onChange }: { canPostscript: boolean; canPicture: boolean; muted: string; onChange: (extras: Extras) => void }) {
  const [picture, setPicture] = useState<(BirdPicture & { preview: string }) | null>(null);
  const [postscript, setPostscript] = useState(() => { try { return localStorage.getItem(POSTSCRIPT_KEY) !== 'off'; } catch { return true; } });
  const [problem, setProblem] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    onChange({ ...(picture ? { picture: { type: picture.type, data: picture.data } } : {}), ...(canPostscript && postscript ? { postscript: true } : {}) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picture, postscript, canPostscript]);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem('');
    try { setPicture(await pictureForBird(file)); } catch (e) { setProblem(e instanceof Error ? e.message : 'That picture could not be opened.'); }
    if (input.current) input.current.value = '';
  };
  return <div className="space-y-2">
    <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void choose(e.target.files?.[0])} />
    {!canPicture ? null : picture
      ? <div className="relative inline-block"><img src={picture.preview} alt="The picture you are sending" className="max-h-48 rounded-xl" />
          <button aria-label="Take the picture off" className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white" onClick={() => setPicture(null)}><X size={14} /></button></div>
      : <button className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold" style={{ borderColor: 'var(--bytelight-hairline)' }} onClick={() => input.current?.click()}><ImagePlus size={14} /> Tie on a picture</button>}
    {problem && <p className="text-xs text-red-300" role="alert">{problem}</p>}
    {canPostscript && <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={postscript} onChange={(e) => { setPostscript(e.target.checked); try { localStorage.setItem(POSTSCRIPT_KEY, e.target.checked ? 'on' : 'off'); } catch { /* private mode */ } }} />
      <span>Let {COMPANIONS} add a postscript<span className={cn('block', muted)}>They read what you wrote and add a few lines under it before the bird leaves. It takes a minute. They only see the other loft's letter if you showed it to them.</span></span></label>}
  </div>;
}

function GuestCard({ guest, card, field, button, primary, muted, busy, canShow, canPostscript, canPicture, onRead, onShow, onSendHome }: Kit & { guest: Guest; canShow: boolean; canPostscript: boolean; canPicture: boolean; onRead: () => void; onShow: () => void; onSendHome: (snack: string, reply: string, extras: Extras) => void }) {
  const [open, setOpen] = useState(false);
  const [snack, setSnack] = useState('');
  const [reply, setReply] = useState('');
  const [extras, setExtras] = useState<Extras>({});
  return <div className={cn(card, 'space-y-3')}>
    <div className="flex items-center gap-4"><PigeonPortrait traits={guest.bird.traits} size={96} portrait={guest.portrait} />
      <div className="min-w-0"><div className="text-base font-semibold">{guest.bird.name}</div>
        {guest.bird.traits.look && <div className="text-sm">{guest.bird.traits.look}</div>}
        <div className={cn('text-xs', muted)}>from {guest.from}. {guest.bird.traits.quirks.join(' ')}</div>
        {!open && <div className="mt-1 text-sm">It is staring at you. There is a scroll tied to its leg.</div>}</div></div>
    {!open ? <button className={button} style={primary} onClick={() => { setOpen(true); onRead(); }}>Untie the scroll</button> : <>
      <div className="rounded-xl border p-3" style={{ borderColor: 'var(--bytelight-hairline)', background: 'color-mix(in srgb, #f5e9d4 14%, transparent)' }}>
        <p className="whitespace-pre-wrap break-words text-sm">{guest.body}</p>
        {guest.picture && <LetterPicture letterId={guest.letterId} />}
        {guest.signer && <p className={cn('mt-2 text-xs', muted)}>signed, {guest.signer}</p>}
      </div>
      {canShow && <ShowButton shown={!!guest.shown} busy={busy} muted={muted} onShow={onShow} />}
      {guest.trinket && <p className={cn('text-xs', muted)}>It also dropped {guest.trinket} on your windowsill. That is on your shelf now.</p>}
      <label className="block text-xs font-medium">Feed it for the flight home. Offer it anything you like.
        <input className={cn(field, 'mt-1')} maxLength={40} value={snack} onChange={(e) => setSnack(e.target.value)} placeholder="a pickle, a cheeseburger, one cold french fry" />
        <span className={cn('mt-1 block font-normal', muted)}>The bird decides. If it loves it, it is home in a day. If it takes offence, three. You find out after it leaves.</span></label>
      <label className="block text-xs font-medium">Tie a reply to its leg (optional)<textarea className={cn(field, 'mt-1 min-h-24')} maxLength={4000} value={reply} onChange={(e) => setReply(e.target.value)} /></label>
      <LetterExtras canPostscript={canPostscript} canPicture={canPicture} muted={muted} onChange={setExtras} />
      <button className={button} style={primary} disabled={busy || !snack.trim()} onClick={() => onSendHome(snack, reply, extras)}><Send size={16} /> Send {guest.bird.name} home</button>
    </>}
  </div>;
}

function WriteDesk({ state, card, field, button, primary, muted, busy, onSend, goFriends }: Kit & { state: PigeonState; onSend: (birdId: string, peerId: string, text: string, extras: Extras, done: () => void) => void; goFriends: () => void }) {
  const [extras, setExtras] = useState<Extras>({});
  const [round, setRound] = useState(0);
  const home = state.birds.filter((b) => b.state === 'home');
  const [birdId, setBirdId] = useState('');
  const [peerId, setPeerId] = useState('');
  const [text, setText] = useState('');
  const bird = home.find((b) => b.id === birdId) ?? home[0];
  const peer = state.peers.find((p) => p.id === peerId) ?? state.peers[0];
  if (!state.peers.length) return <div className={cn(card, 'space-y-3 text-sm')}><p>Your bird has nowhere to fly yet. Trade an invite with a friend first.</p><button className={button} style={primary} onClick={goFriends}>Find a friend</button></div>;
  if (!bird) return <div className={cn(card, 'text-sm')}>Every bird you have is out. One letter in the air per bird, so each one counts. {state.birds.map((b) => `${b.name}: ${birdLine(b)}`).join(' ')}</div>;
  return <div className={cn(card, 'space-y-3')}>
    <div className="flex items-center gap-4"><PigeonPortrait traits={bird.traits} size={76} portrait={bird.portrait} mystery={!bird.portrait && !!bird.traits.look} /><div><div className="text-base font-semibold">{bird.name} is ready</div><div className={cn('text-xs', muted)}>The flight out takes a day. How long the reply takes depends on what they feed it.</div></div></div>
    {home.length > 1 && <label className="block text-xs font-medium">Which bird<select className={cn(field, 'mt-1')} value={bird.id} onChange={(e) => setBirdId(e.target.value)}>{home.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
    <label className="block text-xs font-medium">Fly to<select className={cn(field, 'mt-1')} value={peer.id} onChange={(e) => setPeerId(e.target.value)}>{state.peers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label className="block text-xs font-medium">Your letter<textarea className={cn(field, 'mt-1 min-h-40')} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Roll it small. It has to fit on a leg." /></label>
    <LetterExtras key={round} canPostscript={!!state.canPostscript} canPicture={!!state.canPicture} muted={muted} onChange={setExtras} />
    <button className={button} style={primary} disabled={busy || !text.trim()} onClick={() => onSend(bird.id, peer.id, text, extras, () => { setText(''); setRound((n) => n + 1); })}><Feather size={16} /> Release {bird.name}</button>
  </div>;
}

function Friends({ state, card, field, button, primary, muted, busy, setError, onAccept, onRemove }: Kit & { state: PigeonState; setError: (m: string) => void; onAccept: (code: string, done: () => void) => void; onRemove: (id: string) => void }) {
  const [invite, setInvite] = useState('');
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const make = async () => { try { setInvite((await pigeon<{ code: string }>('/invites', post({}))).code); setCopied(false); } catch (e) { setError(e instanceof Error ? e.message : 'Could not make an invite.'); } };
  const copy = async () => { try { await navigator.clipboard.writeText(invite); setCopied(true); } catch { setCopied(false); } };
  return <div className="space-y-5">
    <div className={cn(card, 'space-y-3')}><h3 className="text-sm font-semibold">Invite a friend's loft</h3>
      <p className={cn('text-xs', muted)}>Make an invite and send it to one friend however you like. It works once and lasts three days. Only lofts you pair with can ever deliver here.</p>
      {invite ? <><textarea readOnly className={cn(field, 'min-h-24 text-xs')} value={invite} onFocus={(e) => e.currentTarget.select()} />
        <button className={button} style={primary} onClick={copy}><Copy size={16} /> {copied ? 'Copied' : 'Copy invite'}</button></>
        : <button className={button} style={primary} disabled={busy} onClick={make}>Make an invite</button>}
    </div>
    <div className={cn(card, 'space-y-3')}><h3 className="text-sm font-semibold">Got an invite?</h3>
      <textarea className={cn(field, 'min-h-20 text-xs')} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste it here. It starts with PGN1." autoCapitalize="none" />
      <button className={button} style={primary} disabled={busy || !code.trim()} onClick={() => onAccept(code, () => setCode(''))}>Pair our lofts</button>
    </div>
    <section className="space-y-2"><h3 className={cn('text-[11px] font-semibold uppercase tracking-widest', muted)}>Address book</h3>
      {state.peers.length === 0 && <p className={cn('text-sm', muted)}>No lofts yet.</p>}
      {state.peers.map((p) => <div key={p.id} className={cn(card, 'flex items-center justify-between gap-3 text-sm')}><strong>{p.name}</strong>
        <button className="text-xs underline" onClick={() => { if (window.confirm(`Remove ${p.name} from your address book? Their birds will no longer be able to land here.`)) onRemove(p.id); }}>Remove</button></div>)}
    </section>
    <section className="space-y-2"><h3 className={cn('text-[11px] font-semibold uppercase tracking-widest', muted)}>Guest book</h3>
      {state.guestbook.length === 0 && <p className={cn('text-sm', muted)}>Every bird that visits signs in here.</p>}
      <div className="grid grid-cols-2 gap-3">{state.guestbook.map((g) => <div key={`${g.from}-${g.bird.id}`} className={cn(card, 'flex flex-col items-center text-center text-sm')}>
        <PigeonPortrait traits={g.bird.traits} size={96} portrait={g.portrait} /><div className="mt-1 font-semibold">{g.bird.name}</div><div className={cn('text-xs', muted)}>{g.from} · {g.visits} visit{g.visits === 1 ? '' : 's'}</div></div>)}</div>
    </section>
  </div>;
}
