import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { BookOpen, RefreshCw, Loader2, Moon, Anchor, HelpCircle } from 'lucide-react';
import { AppShell } from './AppShell';
import { motion, useIsPresent } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { journalFileName, journalFolds, vividBlocks } from '../lib/journal-desk';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { Paginator, usePaged } from './Paginator';
import { apiFetch } from '../bytelight';
import { normalizeCompanionRows } from '../lib/companion-row';

interface JournalAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  embedded?: boolean;
}

interface JournalEntry {
  id: string;
  companion_id: string;
  entry_type: 'journal' | 'dream';
  content: string;
  dream_type: string | null;
  emerged_question: string | null;
  vividness: number | null;
  effective_vividness: number | null;
  anchored_at: string | null;
  created_at: string;
}

interface Companion {
  slug: string;
  display_name: string;
  color: string | null;
  avatar_url: string | null;
}

type Filter = 'all' | 'dreams' | string; // string = companion slug
type Source = 'house' | 'mind';

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return time;
  const sameYear = d.getFullYear() === now.getFullYear();
  const date = d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  return `${date}, ${time}`;
}

export function JournalApp({ onClose, themeConfig, themeMode, embedded }: JournalAppProps) {
  const colors = themeConfig[themeMode];
  const deskShell = React.useContext(DeskShellContext);
  const desk = embedded ? null : deskShell;
  const present = useIsPresent();
  // Which long entries she has unfolded (Desktop look).
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  // Twenty entries a page — this one grows every single day.
  const journalPage = usePaged(entries);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  // Journals live HERE — including the Neuralis Mind-side ones (the operator's
  // routing: one journal door, two sources).
  const [source, setSource] = useState<Source>('house');
  const [mindJournals, setMindJournals] = useState<any[]>([]);
  const [mindLoading, setMindLoading] = useState(false);
  const [mindNotConnected, setMindNotConnected] = useState(false);
  async function loadMindJournals() {
    setMindLoading(true);
    try {
      const res = await apiFetch('/api/mind/journals');
      setMindNotConnected(res.status === 503);
      if (res.ok) {
        const jr = await res.json();
        setMindJournals(jr.results || jr.observations || jr.journals || (Array.isArray(jr) ? jr : []));
      }
    } catch { /* pane shows empty */ }
    setMindLoading(false);
  }
  useEffect(() => { if (source === 'mind' && mindJournals.length === 0) loadMindJournals(); }, [source]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(true);
  const [recalling, setRecalling] = useState<string | null>(null);
  // Why the list is empty when it is not simply empty: the journal lives in
  // the Mind Bridge brain, and a house without one (or one that can't reach
  // it) used to fall through to 'No entries yet', which read as a blank diary.
  const [houseProblem, setHouseProblem] = useState<'no-brain' | 'unreachable' | null>(null);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filter === 'dreams') params.set('type', 'dream');
      else if (filter !== 'all') params.set('companion', filter);
      params.set('limit', '100');
      const [journalRes, companionsRes] = await Promise.all([
        apiFetch(`/api/journal?${params}`).then(async (r) => {
          if (r.ok) return { ...(await r.json()), problem: null };
          const body = await r.json().catch(() => null) as { code?: string } | null;
          return { entries: [], problem: body?.code === 'brain_not_connected' ? 'no-brain' as const : 'unreachable' as const };
        }),
        apiFetch('/api/companions').then((r) => (r.ok ? r.json() : { companions: [] })),
      ]);
      setEntries(journalRes.entries || []);
      setHouseProblem(journalRes.problem);
      setCompanions(normalizeCompanionRows(companionsRes.companions) as typeof companions);
    } catch (err) {
      console.error('Failed to load journal:', err);
      setHouseProblem('unreachable');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // Reading a dream from the phone counts as recalling it — vividness +15.
  async function recall(entry: JournalEntry) {
    if (entry.entry_type !== 'dream' || entry.anchored_at || recalling) return;
    setRecalling(entry.id);
    try {
      const res = await apiFetch(`/api/journal/${entry.id}/recall`, { method: 'POST' });
      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => prev.map((e) => (e.id === entry.id ? updated : e)));
      }
    } catch (err) {
      console.error('Failed to recall dream:', err);
    } finally {
      setRecalling(null);
    }
  }

  const companionOf = (slug: string) => companions.find((c) => c.slug === slug);

  function filterChip(value: Filter, label: string, accent?: string | null) {
    const active = filter === value;
    const chipAccent = accent || colors.accent;
    return (
      <button
        key={value}
        onClick={() => setFilter(value)}
        className={cn('shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors', colors.panelBorder, !active && colors.panelBg)}
        style={active
          ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent }
          : { color: accent || undefined }}
      >
        {label}
      </button>
    );
  }

  function vividnessBar(entry: JournalEntry) {
    const v = entry.effective_vividness ?? 0;
    return (
      <div className="flex items-center gap-2 mt-2">
        <div className="h-1.5 flex-1 rounded-full overflow-hidden" style={{ background: 'rgba(127,127,127,0.2)' }}>
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${v}%`, background: companionOf(entry.companion_id)?.color || colors.accent, opacity: 0.4 + (v / 100) * 0.6 }}
          />
        </div>
        <span className={cn('text-[10px] font-mono shrink-0', colors.textMuted)}>{v}%</span>
      </div>
    );
  }

  function entryCard(entry: JournalEntry) {
    const companion = companionOf(entry.companion_id);
    const accent = companion?.color || colors.accent;
    const isDream = entry.entry_type === 'dream';
    const faded = isDream && !entry.anchored_at && (entry.effective_vividness ?? 0) === 0;
    return (
      <div
        key={entry.id}
        onClick={() => recall(entry)}
        className={cn('rounded-2xl border p-3 mb-2 backdrop-blur-md', colors.panelBg, colors.panelBorder, isDream && !entry.anchored_at && 'cursor-pointer')}
        style={{ borderLeftWidth: 3, borderLeftColor: accent, opacity: faded ? 0.45 : 1 }}
      >
        <div className="flex items-center gap-2">
          {companion?.avatar_url ? (
            <img src={companion.avatar_url} alt="" className="h-6 w-6 rounded-full object-cover shrink-0" style={{ boxShadow: `0 0 0 1.5px ${accent}` }} />
          ) : (
            <div className="h-6 w-6 rounded-full shrink-0" style={{ background: accent }} />
          )}
          <span className={cn('text-xs font-semibold', colors.textMain)}>{companion?.display_name || entry.companion_id}</span>
          {isDream && (
            <span
              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
              style={{ background: 'rgba(127,127,127,0.15)', color: accent }}
            >
              <Moon size={9} />
              {entry.dream_type || 'dream'}
            </span>
          )}
          {entry.anchored_at && (
            <span title="Anchored — permanent memory">
              <Anchor size={11} className={cn(colors.textMuted)} />
            </span>
          )}
          <span className={cn('ml-auto text-[10px] shrink-0', colors.textMuted)}>{formatWhen(entry.created_at)}</span>
        </div>
        <div className={cn('mt-2 text-sm leading-relaxed', colors.textMain, isDream && 'italic')}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkBreaks]}
            components={{
              p: ({ children }) => <span className="block">{children}</span>,
              // Discord-style "-# whisper" subtext (preprocessed to h6 below)
              h6: ({ children }) => <span className="block text-[11px] leading-snug opacity-60 italic">{children}</span>,
            }}
          >
            {entry.content.replace(/(^|\n)-# +(.*)/g, (_m, brk: string, text: string) => `${brk}###### ${text}`)}
          </ReactMarkdown>
        </div>
        {entry.emerged_question && (
          <div className={cn('mt-2 flex items-start gap-1.5 text-xs italic', colors.textMuted)}>
            <HelpCircle size={12} className="mt-0.5 shrink-0" />
            {entry.emerged_question}
          </div>
        )}
        {isDream && vividnessBar(entry)}
        {recalling === entry.id && (
          <div className={cn('mt-1 text-[10px]', colors.textMuted)}>recalling…</div>
        )}
      </div>
    );
  }

  if (desk) {
    const md = (text: string) => (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          p: ({ children }) => <span className="block">{children}</span>,
          h6: ({ children }) => <span className="block dk-jwhisper">{children}</span>,
        }}
      >
        {text.replace(/(^|\n)-# +(.*)/g, (_m, brk: string, t: string) => `${brk}###### ${t}`)}
      </ReactMarkdown>
    );
    const toggle = (id: string) => setOpen((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
    const foldButton = (id: string) => (
      <button type="button" className="dk-jbtn dk-jfold" aria-expanded={open.has(id)} onClick={() => toggle(id)}>{open.has(id) ? 'fold ▴' : 'read more ▾'}</button>
    );
    const page = (entry: JournalEntry, i: number) => {
      const companion = companionOf(entry.companion_id);
      const slot = Math.max(0, companions.findIndex((c) => c.slug === entry.companion_id));
      const name = companion?.display_name || entry.companion_id;
      const isDream = entry.entry_type === 'dream';
      const lit = vividBlocks(entry.effective_vividness);
      const folds = journalFolds(entry.content);
      const shut = folds && !open.has(entry.id);
      return (
        <React.Fragment key={entry.id}>
          <article className="dk-win dk-jentry" data-dream={isDream || undefined} data-tilt={isDream ? i % 3 : undefined} data-faded={(isDream && !entry.anchored_at && lit === 0) || undefined} style={{ ['--dk-bar' as string]: `var(--dk-bar-${(slot % 3) + 1})`, ['--dk-on-bar' as string]: `var(--dk-on-bar-${(slot % 3) + 1})` }}>
            <div className="dk-bar">
              {companion?.avatar_url ? <img className="dk-nface" src={companion.avatar_url} alt="" /> : <span className="dk-nface" aria-hidden>{name.slice(0, 1).toUpperCase()}</span>}
              <span className="dk-bar-title">{journalFileName(name, entry.created_at, isDream)}</span>
              <span className="dk-apps-count">{isDream && <Moon size={11} className="dk-inl" aria-hidden />}{formatWhen(entry.created_at)}</span>
            </div>
            <div className="dk-jbody" data-shut={shut || undefined}>{md(entry.content)}</div>
            <div className="dk-jfoot">
              {isDream ? (
                <>
                  <span>{entry.anchored_at ? <><Anchor size={12} className="dk-inl" aria-hidden />kept</> : entry.dream_type || 'dream'}</span>
                  <span className="dk-jmeter" role="img" aria-label={`Vividness ${entry.effective_vividness ?? 0} percent`}>{[0, 1, 2, 3, 4].map((n) => <i key={n} data-on={n < lit || undefined} />)}</span>
                </>
              ) : <span className="dk-jtag">journal</span>}
              <span className="dk-jfoot-end">
                {folds && foldButton(entry.id)}
                {isDream && !entry.anchored_at && (
                  <button type="button" className="dk-jbtn dk-jrecall" disabled={!!recalling} onClick={() => recall(entry)}>{recalling === entry.id ? 'recalling…' : 'RECALL +15'}</button>
                )}
              </span>
            </div>
          </article>
          {entry.emerged_question && (
            <aside className="dk-win dk-jq" data-tilt={(i + 1) % 3}>
              <div className="dk-bar"><span className="dk-bar-title">question.txt</span><span aria-hidden>?</span></div>
              <p>{entry.emerged_question}</p>
            </aside>
          )}
        </React.Fragment>
      );
    };
    const mindPage = (mj: any, i: number) => {
      const id = `mind-${mj.id ?? i}`;
      const text = String(mj.entry || mj.content || '');
      const folds = journalFolds(text);
      return (
        <article key={id} className="dk-win dk-jentry">
          <div className="dk-bar">
            <span className="dk-bar-title">{journalFileName('mind', mj.created_at, false)}</span>
            <span className="dk-apps-count">{mj.created_at ? formatWhen(mj.created_at) : ''}</span>
          </div>
          <div className="dk-jbody dk-jplain" data-shut={(folds && !open.has(id)) || undefined}>{text}</div>
          <div className="dk-jfoot">
            <span className="dk-jtag">{mj.emotion || 'mind'}</span>
            {(mj.tags || []).slice(0, 3).map((t: string) => <span key={t} className="dk-jhash">#{t}</span>)}
            <span className="dk-jfoot-end">{folds && foldButton(id)}</span>
          </div>
        </article>
      );
    };
    const word = (value: Filter, label: string) => <button key={value} type="button" className="dk-menu-word" data-on={filter === value} aria-pressed={filter === value} onClick={() => { setFilter(value); journalPage.setPage(1); }}>{label}</button>;
    const note = (text: string) => <p className="dk-nempty">{text}</p>;
    const count = source === 'mind' ? mindJournals.length : entries.length;
    return (
      <motion.div
        className="dk dk-quests dk-journal absolute inset-0 z-40 flex flex-col"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
        style={{ pointerEvents: present ? undefined : 'none' }}
      >
        <div className="dk-grid-paper" aria-hidden />
        <div className="dk-apps-scroll bytelight-app-body" data-desk="">
          <div className="dk-qtabs" data-desk="" role="tablist" aria-label="Journal source">
            {(['house', 'mind'] as const).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={source === s} className="dk-thread-tab" data-on={source === s} onClick={() => setSource(s)}>{s}</button>
            ))}
          </div>
          <section className="dk-win dk-apps-top">
            <div className="dk-bar">
              <button type="button" className="dk-apps-back" aria-label="Back from Journal" onClick={onClose}>◂</button>
              <span className="dk-bar-title">journal.exe</span>
              <span className="dk-apps-count">{count} {count === 1 ? 'page' : 'pages'}</span>
              <span className="dk-dots" aria-hidden><i /><i /><i /></span>
            </div>
            <div className="dk-apps-menu dk-qmenu dk-nmenu">
              {source === 'house' ? (
                <>
                  {word('all', 'All')}
                  {companions.map((c) => word(c.slug, c.display_name))}
                  {word('dreams', 'Dreams')}
                </>
              ) : <span className="dk-jmind-note">from the mind</span>}
              <button type="button" className="dk-qadv" disabled={loading || mindLoading} onClick={() => (source === 'mind' ? loadMindJournals() : load())}>{loading || mindLoading ? '↻ …' : '↻ refresh'}</button>
            </div>
          </section>

          {count > 0 && <div className="dk-nlabel"><span>{source === 'mind' ? 'mind pages' : filter === 'dreams' ? 'dreams' : 'the pages'}</span><span>newest first</span></div>}

          {source === 'mind' ? (
            mindLoading ? note('loading…')
              : mindJournals.length === 0 ? note(mindNotConnected
                ? 'No brain is connected yet. Add the Mind Bridge API URL and key under Integrations → Secrets to read its journals here.'
                : 'No Mind journals surfaced yet.')
                : mindJournals.map(mindPage)
          ) : loading && entries.length === 0 ? note('loading…')
            : entries.length === 0 && houseProblem === 'no-brain' ? note('No brain is connected yet, so there is no journal to read. Add the Mind Bridge API URL and key under Integrations → Secrets, and entries will show here.')
              : entries.length === 0 && houseProblem === 'unreachable' ? note('Could not reach the brain that holds the journal. Check that it is running, then refresh.')
                : entries.length === 0 ? note('No entries yet. The pages are waiting.')
                  : journalPage.visible.map(page)}

          {source === 'house' && journalPage.pageCount > 1 && (
            <div className="dk-npager">
              <button type="button" aria-label="Previous page" disabled={journalPage.page <= 1} onClick={() => journalPage.setPage(journalPage.page - 1)}>◂</button>
              <span>page {journalPage.page} of {journalPage.pageCount}</span>
              <button type="button" aria-label="Next page" disabled={journalPage.page >= journalPage.pageCount} onClick={() => journalPage.setPage(journalPage.page + 1)}>▸</button>
            </div>
          )}
        </div>
        <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active={desk.active} onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />
      </motion.div>
    );
  }

  return (
    <AppShell
      embedded={embedded}
      title="Journal"
      icon={BookOpen}
      onClose={onClose}
      themeConfig={themeConfig}
      themeMode={themeMode}
      headerRight={
        <button
          onClick={() => load()}
          className={cn('rounded-full p-2 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
          title="Refresh"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
        </button>
      }
    >
      <div className={cn('p-3 rounded-2xl border backdrop-blur-md mb-4 flex items-center gap-2', colors.panelBg, colors.panelBorder)}>
        {/* One journal door, two sources — the house's own pages and the
            Neuralis Mind-side journals (the operator's routing). */}
        <div className="flex gap-1.5 shrink-0">
          {(['house', 'mind'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSource(s)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all',
                colors.panelBorder,
                source === s ? colors.textMain : cn(colors.textMuted, 'opacity-70'),
              )}
              style={source === s ? { background: colors.accent + '33', borderColor: colors.accent } : undefined}
            >
              {s === 'house' ? 'House' : 'Mind'}
            </button>
          ))}
        </div>
        {source === 'house' && (
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide flex-1">
            {filterChip('all', 'All')}
            {companions.map((c) => filterChip(c.slug, c.display_name, c.color))}
            {filterChip('dreams', 'Dreams')}
          </div>
        )}
      </div>

      {source === 'mind' ? (
        mindLoading ? (
          <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>Loading…</div>
        ) : mindJournals.length === 0 ? (
          <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
            {mindNotConnected
              ? 'No brain is connected yet. Add the Mind Bridge API URL and key under Integrations → Secrets to read its journals here.'
              : 'No Mind journals surfaced yet.'}
          </div>
        ) : (
          mindJournals.map((mj: any, i: number) => (
            <div key={mj.id ?? i} className={cn('mb-3 rounded-2xl border p-4 backdrop-blur-md', colors.panelBg, colors.panelBorder)}>
              <div className="flex items-center gap-2">
                {mj.emotion && <span className={cn('rounded-full border px-2 py-0.5 text-[10px]', colors.panelBorder, colors.textMuted)}>{mj.emotion}</span>}
                <span className={cn('ml-auto text-[10px]', colors.textMuted)}>{mj.created_at ? formatWhen(mj.created_at) : ''}</span>
              </div>
              <p className={cn('mt-2 whitespace-pre-wrap text-sm leading-relaxed', colors.textMain)}>{mj.entry || mj.content}</p>
              {mj.tags?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {mj.tags.map((t: string) => (
                    <span key={t} className={cn('rounded px-1.5 py-0.5 text-[10px]', colors.textMuted)}>#{t}</span>
                  ))}
                </div>
              )}
            </div>
          ))
        )
      ) : loading && entries.length === 0 ? (
        <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>Loading…</div>
      ) : entries.length === 0 && houseProblem === 'no-brain' ? (
        <div className={cn('rounded-2xl border px-4 py-6 text-center text-xs leading-relaxed backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
          No brain is connected yet, so there is no journal to read. The journal lives in a Mind Bridge brain:
          add its URL and key under Integrations → Secrets (Mind Bridge API URL and Mind Bridge API key), and entries will show here.
        </div>
      ) : entries.length === 0 && houseProblem === 'unreachable' ? (
        <div className={cn('rounded-2xl border px-4 py-6 text-center text-xs leading-relaxed backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
          Could not reach the brain that holds the journal. Check that it is running and that its address and key are right, then refresh.
        </div>
      ) : entries.length === 0 ? (
        <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
          No entries yet. The pages are waiting.
        </div>
      ) : (
        <>
          {journalPage.visible.map(entryCard)}
          <Paginator
            page={journalPage.page}
            pageCount={journalPage.pageCount}
            onPage={journalPage.setPage}
            colors={colors}
          />
        </>
      )}
    </AppShell>
  );
}
