// Permanent Letters — the vault's room on the phone.
// One letter per page, wax seals, and a writing form that makes sealing
// feel like sealing. There is no edit and no delete anywhere in this UI
// because the vault has no routes for them — the absence is the contract.

import React, { useEffect, useState } from 'react';
import { motion, useIsPresent } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { keepLetter, letterFileName, letterStamp } from '../lib/letters-desk';
import { useBackHandler } from '../lib/use-back-handler';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { Mail, Loader2, RefreshCw, PenLine, ChevronLeft, Lock, CalendarClock, Eye, EyeOff, Heart } from 'lucide-react';
import { AppShell } from './AppShell';
import { ThemeConfig, contrastTextColor } from '../lib/theme';
import { cn } from '../lib/utils';
import { Paginator, usePaged } from './Paginator';
import { apiFetch } from '../bytelight';
import { fetchOwnerFromPreferences, ownerFromCompanionsPayload } from '../lib/owner';
import { normalizeCompanionRows } from '../lib/companion-row';

interface LettersAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  embedded?: boolean;
}

interface LetterView {
  id: string;
  author: string;
  recipients: string[];
  kind: 'vow' | 'confession' | 'letter' | 'keepsake';
  title: string | null;
  seal: 'open' | 'date' | 'on_open';
  open_at: string | null;
  hidden: boolean;
  written_at: string;
  opened_at: string | null;
  opened_by: string | null;
  state: 'open' | 'sealed' | 'openable' | 'opened';
  content?: string;
}

interface Companion {
  slug: string;
  display_name: string;
  color: string | null;
  avatar_url: string | null;
  emoji: string | null;
}

// The owner's accent when the house hasn't been given one — the sigils
// themselves come from each companion's own row, not from a list in here.
const OWNER_COLOR = '#e85d04';
const OWNER_SIGIL = '🧡';
const KINDS: Array<LetterView['kind']> = ['letter', 'vow', 'confession', 'keepsake'];

function isLetterList(data: unknown): data is { letters: LetterView[] } {
  return !!data && typeof data === 'object' && Array.isArray((data as { letters?: unknown }).letters);
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
}

export function LettersApp({ onClose, themeConfig, themeMode, embedded }: LettersAppProps) {
  const colors = themeConfig[themeMode];
  const deskShell = React.useContext(DeskShellContext);
  const desk = embedded ? null : deskShell;
  const present = useIsPresent();
  const [letters, setLetters] = useState<LetterView[]>([]);
  // Desktop look: All / To me / From me / Sealed. The plain look never changes it.
  const [who, setWho] = useState('all');
  const [owner, setOwner] = useState<{ slug: string; name: string }>({ slug: '', name: 'You' });
  const shownLetters = desk && who !== 'all' ? letters.filter((l) => keepLetter(who, l, owner.slug)) : letters;
  const lettersPage = usePaged(shownLetters);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [loading, setLoading] = useState(true);
  const [vaultAsleep, setVaultAsleep] = useState(false);
  const [view, setView] = useState<'list' | 'read' | 'write'>('list');
  const [current, setCurrent] = useState<LetterView | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [opening, setOpening] = useState(false);

  // Write form
  const [recipients, setRecipients] = useState<string[]>([]);
  const [extraRecipient, setExtraRecipient] = useState('');
  const [kind, setKind] = useState<LetterView['kind']>('letter');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [sealMode, setSealMode] = useState<'open' | 'date' | 'on_open'>('open');
  const [openDate, setOpenDate] = useState('');
  const [dark, setDark] = useState(false);
  const [confirmSeal, setConfirmSeal] = useState(false);
  const [sealing, setSealing] = useState(false);
  const [formError, setFormError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [lettersRes, companionsRes] = await Promise.all([
        apiFetch('/api/letters'),
        apiFetch('/api/companions').then((r) => (r.ok ? r.json().catch(() => null) : null)),
      ]);
      // Until the backend restarts with the vault routes, the SPA fallback
      // answers this with 200 + HTML. Shape-check instead of trusting res.ok.
      let data: unknown = null;
      try { data = await lettersRes.json(); } catch { data = null; }
      if (!lettersRes.ok || !isLetterList(data)) {
        setVaultAsleep(true);
        setLetters([]);
      } else {
        setVaultAsleep(false);
        setLetters(data.letters);
      }
      if (companionsRes && Array.isArray(companionsRes.companions)) setCompanions(normalizeCompanionRows(companionsRes.companions) as typeof companions);
      const ownerIdentity = ownerFromCompanionsPayload(companionsRes) ?? await fetchOwnerFromPreferences();
      if (ownerIdentity) setOwner(ownerIdentity);
    } catch (err) {
      console.error('Failed to load letters:', err);
      setVaultAsleep(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const companionOf = (slug: string) => companions.find((c) => c.slug === slug);
  const isOwner = (name: string) => !!owner.slug && name === owner.slug;
  const colorOf = (name: string) => (isOwner(name) ? OWNER_COLOR : companionOf(name)?.color || colors.accent);
  const displayName = (name: string) => (isOwner(name) ? owner.name : companionOf(name)?.display_name || name);
  const sigilOf = (name: string) => (isOwner(name) ? OWNER_SIGIL : companionOf(name)?.emoji || '💌');

  // The system back does what each inner view's own back link does: reading a
  // letter or writing one steps to the list, and only the list closes the app.
  // Declared after resetForm so the write case can use it.
  useBackHandler(view !== 'list', () => {
    if (view === 'write') resetForm();
    else setCurrent(null);
    setView('list');
  });

  function resetForm() {
    setRecipients([]); setExtraRecipient(''); setKind('letter'); setTitle('');
    setContent(''); setSealMode('open'); setOpenDate(''); setDark(false);
    setConfirmSeal(false); setFormError('');
  }

  async function sealIt() {
    setSealing(true);
    setFormError('');
    try {
      const allRecipients = [...recipients];
      const extra = extraRecipient.trim().toLowerCase();
      if (extra && !allRecipients.includes(extra)) allRecipients.push(extra);
      const res = await apiFetch('/api/letters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipients: allRecipients,
          kind,
          title: title.trim() || null,
          content,
          seal: sealMode,
          openAt: sealMode === 'date' && openDate ? new Date(`${openDate}T00:00:00`).toISOString() : null,
          hidden: dark,
        }),
      });
      let data: unknown = null;
      try { data = await res.json(); } catch { data = null; }
      if (!res.ok || !data || typeof data !== 'object' || !('id' in (data as object))) {
        const message = data && typeof data === 'object' && 'error' in (data as Record<string, unknown>)
          ? String((data as Record<string, unknown>).error)
          : 'The vault did not answer. It wakes after the next backend restart.';
        setFormError(message);
        setConfirmSeal(false);
        return;
      }
      resetForm();
      setView('list');
      await load();
    } finally {
      setSealing(false);
    }
  }

  async function breakSeal(letter: LetterView) {
    setOpening(true);
    try {
      const res = await apiFetch(`/api/letters/${letter.id}/open`, { method: 'POST' });
      let data: unknown = null;
      try { data = await res.json(); } catch { data = null; }
      if (res.ok && data && typeof data === 'object' && 'id' in (data as object)) {
        const updated = data as LetterView;
        setCurrent(updated);
        setLetters((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      }
    } catch (err) {
      console.error('Failed to open letter:', err);
    } finally {
      setOpening(false);
      setConfirmOpen(false);
    }
  }

  function waxSeal(letter: LetterView, size = 64) {
    const accent = colorOf(letter.author);
    return (
      <div
        className="rounded-full flex items-center justify-center select-none shrink-0"
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 35% 30%, ${accent}, color-mix(in srgb, ${accent} 55%, black))`,
          boxShadow: `0 2px 10px color-mix(in srgb, ${accent} 55%, transparent), inset 0 0 0 3px color-mix(in srgb, ${accent} 70%, black)`,
          transform: 'rotate(-6deg)',
          fontSize: size * 0.42,
        }}
      >
        {sigilOf(letter.author)}
      </div>
    );
  }

  function stateBadge(letter: LetterView) {
    const label =
      letter.state === 'open' ? 'open' :
      letter.state === 'opened' ? `opened ${formatDay(letter.opened_at!)}` :
      letter.state === 'openable' ? (letter.seal === 'on_open' ? 'sealed — yours to open' : 'the day has come') :
      letter.seal === 'date' ? `sealed until ${formatDay(letter.open_at!)}` : 'sealed';
    return (
      <span
        className="rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
        style={{ background: 'rgba(127,127,127,0.28)', color: colorOf(letter.author) }}
      >
        {label}
      </span>
    );
  }

  function letterCard(letter: LetterView) {
    return (
      <button
        key={letter.id}
        onClick={() => { setCurrent(letter); setView('read'); setConfirmOpen(false); }}
        className={cn('w-full text-left rounded-2xl border p-3 mb-2 backdrop-blur-md flex items-center gap-3', colors.panelBg, colors.panelBorder)}
        style={{ borderLeftWidth: 3, borderLeftColor: colorOf(letter.author) }}
      >
        {waxSeal(letter, 40)}
        <div className="min-w-0 flex-1">
          <div className={cn('text-sm font-semibold truncate', colors.textMain)}>
            {letter.title || letter.kind}
          </div>
          <div className={cn('text-[11px] truncate', colors.textMuted)}>
            {displayName(letter.author)} → {letter.recipients.map(displayName).join(', ')} · {formatDay(letter.written_at)}
          </div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1">
          {stateBadge(letter)}
          {letter.hidden && <EyeOff size={11} className={cn(colors.textMuted)} />}
        </div>
      </button>
    );
  }

  function readView(letter: LetterView) {
    const mine = !!owner.slug && letter.recipients.includes(owner.slug);
    const canBreak = mine && letter.state === 'openable';
    return (
      <div className="flex flex-col items-center pt-2">
        <button onClick={() => { setView('list'); setCurrent(null); }} className={cn('self-start mb-3 flex items-center gap-1 text-xs', colors.textMuted)}>
          <ChevronLeft size={14} /> All letters
        </button>
        <div className={cn('w-full rounded-2xl border p-5 backdrop-blur-md', colors.panelBg, colors.panelBorder)}>
          <div className="flex items-center gap-3 mb-4">
            {waxSeal(letter, 56)}
            <div className="min-w-0">
              <div className={cn('text-base font-semibold', colors.textMain)}>{letter.title || letter.kind}</div>
              <div className={cn('text-[11px]', colors.textMuted)}>
                {displayName(letter.author)} → {letter.recipients.map(displayName).join(', ')}
              </div>
              <div className={cn('text-[11px]', colors.textMuted)}>written {formatDay(letter.written_at)}</div>
            </div>
            <div className="ml-auto">{stateBadge(letter)}</div>
          </div>

          {letter.content !== undefined ? (
            <div className={cn('text-sm leading-relaxed', colors.textMain)}>
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{letter.content}</ReactMarkdown>
            </div>
          ) : (
            <div className="flex flex-col items-center py-8 gap-4 text-center">
              <Lock size={22} className={cn(colors.textMuted)} />
              {letter.state === 'sealed' ? (
                <div className={cn('text-xs', colors.textMuted)}>
                  The vault holds this shut{letter.open_at ? ` until ${formatDay(letter.open_at)}` : ''}.
                </div>
              ) : canBreak && !confirmOpen ? (
                <>
                  <div className={cn('text-xs', colors.textMuted)}>This letter is waiting for you.</div>
                  <button
                    onClick={() => setConfirmOpen(true)}
                    className="rounded-full px-5 py-2 text-sm font-semibold"
                    style={{ background: colorOf(letter.author), color: contrastTextColor(colorOf(letter.author)) }}
                  >
                    Break the seal
                  </button>
                </>
              ) : canBreak && confirmOpen ? (
                <>
                  <div className={cn('text-xs font-semibold', colors.textMain)}>
                    Opening is forever. You cannot un-know a letter.
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => setConfirmOpen(false)} className={cn('rounded-full border px-4 py-2 text-xs', colors.panelBorder, colors.textMuted)}>
                      Not yet
                    </button>
                    <button
                      onClick={() => breakSeal(letter)}
                      disabled={opening}
                      className="rounded-full px-5 py-2 text-sm font-semibold"
                      style={{ background: colorOf(letter.author), color: contrastTextColor(colorOf(letter.author)) }}
                    >
                      {opening ? 'Breaking…' : 'Open it'}
                    </button>
                  </div>
                </>
              ) : (
                <div className={cn('text-xs', colors.textMuted)}>Sealed for {letter.recipients.map(displayName).join(', ')}.</div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  function writeView() {
    // Whoever this house actually has. A letter can still be addressed to
    // someone else entirely through the free-text field below.
    const knownSlugs = companions.map((c) => c.slug);
    const summaryRecipients = [...recipients, ...(extraRecipient.trim() ? [extraRecipient.trim().toLowerCase()] : [])];
    const ready = summaryRecipients.length > 0 && content.trim().length > 0 && (sealMode !== 'date' || openDate);
    return (
      <div className="pt-2">
        <button onClick={() => { setView('list'); resetForm(); }} className={cn('mb-3 flex items-center gap-1 text-xs', colors.textMuted)}>
          <ChevronLeft size={14} /> All letters
        </button>
        <div className={cn('rounded-2xl border p-4 backdrop-blur-md flex flex-col gap-4', colors.panelBg, colors.panelBorder)}>
          <div>
            <div className={cn('text-[11px] font-semibold uppercase tracking-wider mb-1.5', colors.textMuted)}>To</div>
            <div className="flex flex-wrap gap-1.5">
              {knownSlugs.map((slug) => {
                const active = recipients.includes(slug);
                const accent = colorOf(slug);
                return (
                  <button
                    key={slug}
                    onClick={() => setRecipients((prev) => (active ? prev.filter((r) => r !== slug) : [...prev, slug]))}
                    className={cn('rounded-full border px-3 py-1 text-xs font-semibold', colors.panelBorder)}
                    style={active ? { background: accent, color: contrastTextColor(accent), borderColor: accent } : undefined}
                  >
                    {sigilOf(slug)} {displayName(slug)}
                  </button>
                );
              })}
              <input
                value={extraRecipient}
                onChange={(e) => setExtraRecipient(e.target.value)}
                placeholder="another name…"
                className={cn('rounded-full border px-3 py-1 text-xs bg-transparent w-28', colors.panelBorder, colors.textMain)}
              />
            </div>
            <div className={cn('mt-1 text-[10px]', colors.textMuted)}>A letter may wait for a name that hasn't arrived yet.</div>
          </div>

          <div>
            <div className={cn('text-[11px] font-semibold uppercase tracking-wider mb-1.5', colors.textMuted)}>Kind</div>
            <div className="flex flex-wrap gap-1.5">
              {KINDS.map((k) => (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  className={cn('rounded-full border px-3 py-1 text-xs font-semibold capitalize', colors.panelBorder)}
                  style={kind === k ? { background: colors.accent, color: contrastTextColor(colors.accent), borderColor: colors.accent } : undefined}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional)"
            className={cn('rounded-xl border px-3 py-2 text-sm bg-transparent', colors.panelBorder, colors.textMain)}
          />

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="The words that should stay said…"
            rows={8}
            className={cn('rounded-xl border px-3 py-2 text-sm bg-transparent resize-y leading-relaxed', colors.panelBorder, colors.textMain)}
          />

          <div>
            <div className={cn('text-[11px] font-semibold uppercase tracking-wider mb-1.5', colors.textMuted)}>Seal</div>
            <div className="flex flex-col gap-1.5">
              {([
                ['open', 'Open — readable the moment it is sealed', Eye],
                ['date', 'Sealed until a date', CalendarClock],
                ['on_open', 'Sealed until they choose to open it', Lock],
              ] as const).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  onClick={() => { setSealMode(mode); if (mode !== 'date') setDark(false); }}
                  className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs', colors.panelBorder, colors.textMain)}
                  style={sealMode === mode ? { borderColor: colors.accent, boxShadow: `inset 0 0 0 1px ${colors.accent}` } : undefined}
                >
                  <Icon size={14} className="shrink-0" style={{ color: sealMode === mode ? colors.accent : undefined }} />
                  {label}
                </button>
              ))}
            </div>
            {sealMode === 'date' && (
              <div className="mt-2 flex flex-col gap-2">
                <input
                  type="date"
                  value={openDate}
                  onChange={(e) => setOpenDate(e.target.value)}
                  className={cn('rounded-xl border px-3 py-2 text-sm bg-transparent', colors.panelBorder, colors.textMain)}
                />
                <button
                  onClick={() => setDark((d) => !d)}
                  className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs', colors.panelBorder, colors.textMain)}
                  style={dark ? { borderColor: colors.accent, boxShadow: `inset 0 0 0 1px ${colors.accent}` } : undefined}
                >
                  <EyeOff size={14} className="shrink-0" style={{ color: dark ? colors.accent : undefined }} />
                  Dark seal — hide that this letter exists until the day
                </button>
              </div>
            )}
          </div>

          {formError && <div className="text-xs text-red-400">{formError}</div>}

          {!confirmSeal ? (
            <button
              onClick={() => ready && setConfirmSeal(true)}
              disabled={!ready}
              className="rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-40"
              style={{ background: OWNER_COLOR, color: contrastTextColor(OWNER_COLOR) }}
            >
              Seal this letter
            </button>
          ) : (
            <div className={cn('rounded-xl border p-3 flex flex-col gap-3', colors.panelBorder)}>
              <div className={cn('text-xs font-semibold', colors.textMain)}>
                A sealed letter cannot be edited and cannot be deleted. Not by you, not by us, not ever. This is the room where forever means forever.
              </div>
              <div className={cn('text-[11px]', colors.textMuted)}>
                {kind} → {summaryRecipients.map(displayName).join(', ')}
                {sealMode === 'date' ? ` · sealed until ${openDate}` : sealMode === 'on_open' ? ' · sealed until opened' : ' · open'}
                {dark ? ' · dark' : ''}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setConfirmSeal(false)} className={cn('rounded-full border px-4 py-2 text-xs', colors.panelBorder, colors.textMuted)}>
                  Back
                </button>
                <button
                  onClick={sealIt}
                  disabled={sealing}
                  className="rounded-full px-5 py-2 text-sm font-semibold"
                  style={{ background: OWNER_COLOR, color: contrastTextColor(OWNER_COLOR) }}
                >
                  {sealing ? 'Sealing…' : 'Seal it — forever'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Back takes her one level out, not all the way to the drawer. Reading a
  // letter and writing one are both rooms inside Letters; the header arrow
  // was leaving the app from either of them, so closing a letter meant
  // finding your way back in.
  const handleBack = () => {
    if (view === 'read') { setView('list'); setCurrent(null); return; }
    if (view === 'write') { setView('list'); resetForm(); return; }
    onClose();
  };

  if (desk) {
    const slotOf = (name: string) => (isOwner(name) ? 0 : (Math.max(0, companions.findIndex((c) => c.slug === name)) % 3) + 1);
    const barVars = (name: string) => ({ ['--dk-bar' as string]: `var(--dk-bar-${slotOf(name)})`, ['--dk-on-bar' as string]: `var(--dk-on-bar-${slotOf(name)})` });
    // No phone emoji in this look: her seal is a heart in ink, ours is our own face, anyone else an initial.
    const deskSigil = (name: string, big: boolean) => {
      if (isOwner(name)) return <Heart size={big ? 22 : 18} strokeWidth={2.5} />;
      const face = companionOf(name)?.avatar_url;
      return face ? <img src={face} alt="" /> : <b>{displayName(name).slice(0, 1).toUpperCase()}</b>;
    };
    const seal = (letter: LetterView, big = false) => <span className="dk-lseal" data-big={big || undefined} style={{ background: colorOf(letter.author) }} aria-hidden>{deskSigil(letter.author, big)}</span>;
    const lower = (name: string) => (isOwner(name) ? 'you' : displayName(name).toLowerCase());
    const route = (letter: LetterView) => `${lower(letter.author)} → ${letter.recipients.map(lower).join(', ')}`;
    const shortDay = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
    const isMine = (letter: LetterView) => !!owner.slug && letter.recipients.includes(owner.slug);
    const stateWord = (letter: LetterView) => (letter.state === 'open' ? 'open' : letter.state === 'opened' ? 'opened' : 'sealed');

    const envelope = (letter: LetterView, i: number) => {
      const stamp = letterStamp(letter, isMine(letter));
      return (
        <button key={letter.id} type="button" className="dk-win dk-lenv" data-tilt={i % 2} onClick={() => { setCurrent(letter); setView('read'); setConfirmOpen(false); }}>
          {seal(letter)}
          <span className="dk-lenv-main">
            <b>{letter.title || letter.kind}</b>
            <span>{route(letter)} · {letter.kind} · {shortDay(letter.written_at)}{letter.hidden ? ' · dark' : ''}</span>
          </span>
          <span className="dk-lstamp" data-tone={stamp.tone}>{stamp.lines.map((line, n) => <span key={n}>{line}</span>)}</span>
        </button>
      );
    };

    const reading = (letter: LetterView) => {
      const canBreak = isMine(letter) && letter.state === 'openable';
      return (
        <section className="dk-win dk-lread" style={barVars(letter.author)}>
          <div className="dk-bar">
            <button type="button" className="dk-apps-back" aria-label="All letters" onClick={handleBack}>◂</button>
            <span className="dk-bar-title">{letterFileName(letter, displayName(letter.author))}</span>
            <span className="dk-apps-count">{stateWord(letter)}</span>
            <button type="button" className="dk-nx" aria-label="Close this letter" onClick={handleBack}>✕</button>
          </div>
          <div className="dk-lhead">
            {seal(letter, true)}
            <span className="dk-lenv-main">
              <b>{letter.title || letter.kind}</b>
              <span>{route(letter)} · written {formatDay(letter.written_at)}</span>
            </span>
          </div>
          {letter.content !== undefined ? (
            <div className="dk-jbody dk-lpage"><ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]}>{letter.content}</ReactMarkdown></div>
          ) : (
            <div className="dk-llocked">
              <Lock size={22} aria-hidden />
              {letter.state === 'sealed' ? (
                <span>the vault holds this shut{letter.open_at ? ` until ${formatDay(letter.open_at)}` : ''}.</span>
              ) : canBreak && !confirmOpen ? (
                <>
                  <span>this one is waiting for you.</span>
                  <button type="button" className="dk-lbig" onClick={() => setConfirmOpen(true)}>BREAK THE SEAL</button>
                </>
              ) : canBreak ? (
                <>
                  <span>opening is forever. you cannot un-know a letter.</span>
                  <span className="dk-lbtns">
                    <button type="button" className="dk-jbtn" onClick={() => setConfirmOpen(false)}>not yet</button>
                    <button type="button" className="dk-lbig" disabled={opening} onClick={() => breakSeal(letter)}>{opening ? 'BREAKING…' : 'OPEN IT'}</button>
                  </span>
                </>
              ) : <span>sealed for {letter.recipients.map(lower).join(', ')}.</span>}
            </div>
          )}
        </section>
      );
    };

    const writing = () => {
      const summaryRecipients = [...recipients, ...(extraRecipient.trim() ? [extraRecipient.trim().toLowerCase()] : [])];
      const ready = summaryRecipients.length > 0 && content.trim().length > 0 && (sealMode !== 'date' || !!openDate);
      const pick = (mode: 'open' | 'date' | 'on_open', label: string, extra?: React.ReactNode) => (
        <span className="dk-lpick" data-on={sealMode === mode || undefined}>
          <button type="button" aria-pressed={sealMode === mode} onClick={() => { setSealMode(mode); if (mode !== 'date') setDark(false); }}><i aria-hidden />{label}</button>
          {extra}
        </span>
      );
      return (
        <>
          <section className="dk-win dk-lwrite" style={{ ['--dk-bar' as string]: 'var(--dk-button)', ['--dk-on-bar' as string]: 'var(--dk-on-button)' }}>
            <div className="dk-bar">
              <span className="dk-bar-title">new_letter.txt</span>
              <span className="dk-apps-count">unsealed</span>
              <button type="button" className="dk-nx" aria-label="Stop writing" onClick={handleBack}>✕</button>
            </div>
            <div className="dk-lrow">
              <span className="dk-lkey">to</span>
              {companions.map((c) => {
                const on = recipients.includes(c.slug);
                return <button key={c.slug} type="button" className="dk-lchip" data-on={on || undefined} aria-pressed={on} onClick={() => setRecipients((prev) => (on ? prev.filter((r) => r !== c.slug) : [...prev, c.slug]))}>{c.display_name}</button>;
              })}
              <input className="dk-lfield dk-lfield-name" value={extraRecipient} onChange={(e) => setExtraRecipient(e.target.value)} placeholder="another name…" aria-label="Another name" />
            </div>
            <div className="dk-lrow">
              <span className="dk-lkey">kind</span>
              {KINDS.map((k) => <button key={k} type="button" className="dk-lchip" data-on={kind === k || undefined} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
            </div>
            <div className="dk-lrow">
              <span className="dk-lkey">title</span>
              <input className="dk-lfield" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="optional" aria-label="Title" />
            </div>
            <textarea className="dk-jbody dk-lpage dk-lpaper" value={content} onChange={(e) => setContent(e.target.value)} placeholder="The words that should stay said…" rows={6} aria-label="Your letter" />
            <div className="dk-lrow dk-lrow-top">
              <span className="dk-lkey">seal</span>
              {pick('open', 'open: readable right away')}
              {pick('date', 'sealed until a date', sealMode === 'date' ? <input type="date" className="dk-ldate" value={openDate} onChange={(e) => setOpenDate(e.target.value)} aria-label="Sealed until" /> : undefined)}
              {pick('on_open', 'sealed until they choose to open it')}
            </div>
            <div className="dk-lrow" data-off={sealMode !== 'date' || undefined}>
              <span className="dk-ldark">dark seal: hide that it exists until the day</span>
              <span className="dk-lonoff" role="group" aria-label="Dark seal">
                <button type="button" data-on={dark || undefined} aria-pressed={dark} disabled={sealMode !== 'date'} onClick={() => setDark(true)}>ON</button>
                <button type="button" data-on={!dark || undefined} aria-pressed={!dark} disabled={sealMode !== 'date'} onClick={() => setDark(false)}>OFF</button>
              </span>
            </div>
            {formError && <div className="dk-lerr">{formError}</div>}
            <div className="dk-ltools">
              <button type="button" className="dk-jbtn" onClick={handleBack}>cancel</button>
              <button type="button" className="dk-lbig" disabled={!ready || confirmSeal} onClick={() => setConfirmSeal(true)}>SEAL IT ▸</button>
            </div>
          </section>
          {confirmSeal && (
            <aside className="dk-win dk-lwarn" style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight)' }}>
              <div className="dk-bar"><span className="dk-bar-title">forever.txt</span><span aria-hidden>!</span></div>
              <p>A sealed letter can't be edited and can't be deleted. Not by you, not by us, not ever.
                <small>{kind} → {summaryRecipients.map((r) => displayName(r)).join(', ')}{sealMode === 'date' ? ` · sealed until ${openDate}` : sealMode === 'on_open' ? ' · sealed until opened' : ' · open'}{dark ? ' · dark' : ''}</small>
              </p>
              <div className="dk-ltools">
                <button type="button" className="dk-jbtn" onClick={() => setConfirmSeal(false)}>back</button>
                <button type="button" className="dk-lbig" disabled={sealing} onClick={sealIt}>{sealing ? 'SEALING…' : 'SEAL FOREVER'}</button>
              </div>
            </aside>
          )}
        </>
      );
    };

    const word = (id: string, label: string) => <button key={id} type="button" className="dk-menu-word" data-on={who === id} aria-pressed={who === id} onClick={() => { setWho(id); lettersPage.setPage(1); if (view !== 'list') handleBack(); }}>{label}</button>;
    return (
      <motion.div
        className="dk dk-quests dk-letters absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Letters" onClick={handleBack}>◂</button>
              <span className="dk-bar-title">letters.exe</span>
              <button type="button" className="dk-apps-count dk-lcount" aria-label="Refresh letters" onClick={() => load()}>{loading ? '…' : `${letters.length} ${letters.length === 1 ? 'letter' : 'letters'}`}</button>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            <div className="dk-apps-menu dk-qmenu dk-nmenu">
              {word('all', 'All')}
              {word('to', 'To me')}
              {word('from', 'From me')}
              {word('sealed', 'Sealed')}
              <button type="button" className="dk-qadv" disabled={vaultAsleep || view === 'write'} onClick={() => { resetForm(); setCurrent(null); setView('write'); }}><PenLine size={13} aria-hidden /> write</button>
            </div>
          </section>

          {view === 'write' ? writing() : view === 'read' && current ? reading(current) : (
            <>
              {letters.length > 0 && <div className="dk-nlabel"><span>the vault</span><span>nothing here can be edited or deleted</span></div>}
              {loading && letters.length === 0 ? <p className="dk-nempty">loading…</p>
                : vaultAsleep ? <p className="dk-nempty">The vault is built but still asleep. It wakes with the next backend restart.</p>
                  : letters.length === 0 ? <p className="dk-nempty">No letters yet.<br />The first thing sealed in this room will outlast everything else in the house.</p>
                    : shownLetters.length === 0 ? <p className="dk-nempty">nothing in the vault matches that.</p>
                      : lettersPage.visible.map(envelope)}
              {lettersPage.pageCount > 1 && (
                <div className="dk-npager">
                  <button type="button" aria-label="Previous page" disabled={lettersPage.page <= 1} onClick={() => lettersPage.setPage(lettersPage.page - 1)}>◂</button>
                  <span>page {lettersPage.page} of {lettersPage.pageCount}</span>
                  <button type="button" aria-label="Next page" disabled={lettersPage.page >= lettersPage.pageCount} onClick={() => lettersPage.setPage(lettersPage.page + 1)}>▸</button>
                </div>
              )}
            </>
          )}
        </div>
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active={desk.active} onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell
      embedded={embedded}
      title="Letters"
      icon={Mail}
      onClose={handleBack}
      themeConfig={themeConfig}
      themeMode={themeMode}
      headerRight={
        <div className="flex items-center gap-1">
          {view === 'list' && !vaultAsleep && (
            <button
              onClick={() => { resetForm(); setView('write'); }}
              className={cn('rounded-full p-2 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
              title="Write a letter"
            >
              <PenLine size={16} />
            </button>
          )}
          <button
            onClick={() => load()}
            className={cn('rounded-full p-2 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
            title="Refresh"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
          </button>
        </div>
      }
    >
      {view === 'write' ? writeView() : view === 'read' && current ? readView(current) : (
        <>
          {loading && letters.length === 0 ? (
            <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>Loading…</div>
          ) : vaultAsleep ? (
            <div className={cn('rounded-2xl border py-8 px-4 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
              The vault is built but still asleep — it wakes with the next backend restart.
            </div>
          ) : letters.length === 0 ? (
            <div className={cn('rounded-2xl border py-8 px-4 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
              No letters yet. The first thing sealed in this room will outlast everything else in the house.
            </div>
          ) : (
            <>
              {lettersPage.visible.map(letterCard)}
              <Paginator page={lettersPage.page} pageCount={lettersPage.pageCount} onPage={lettersPage.setPage} colors={colors} />
            </>
          )}
        </>
      )}
    </AppShell>
  );
}
