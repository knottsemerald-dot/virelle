import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, Loader2, Check, X, Trash2 } from 'lucide-react';
import { AppShell } from './AppShell';
import { ThemeConfig, contrastTextColor } from '../lib/theme';
import { cn } from '../lib/utils';
import { apiFetch, useSelfKnowledgeVersion } from '../bytelight';
import { normalizeCompanionRows } from '../lib/companion-row';
import { DeskMeter, DeskWin, deskSlug } from './DeskBits';
import { DeskSwitch } from './DesktopLookCard';
import { deskOn } from './mind/parts';

interface SelfKnowledgeAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  embedded?: boolean;
}

type Category = 'i_am' | 'i_tend_to' | 'i_believe' | 'i_learned';
type Status = 'proposed' | 'accepted' | 'dismissed' | 'contradicted';

interface SelfKnowledgeEntry {
  id: string;
  companion_id: string;
  category: Category;
  content: string;
  source_type: string | null;
  source_id: string | null;
  status: Status;
  heat: number;
  confidence: number;
  effective_heat?: number;
  last_surfaced_at: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface Companion {
  slug: string;
  display_name: string;
  color: string | null;
  avatar_url: string | null;
}

const CATEGORY_LABEL: Record<Category, string> = {
  i_am: 'I am',
  i_tend_to: 'I tend to',
  i_believe: 'I believe',
  i_learned: "I've learned",
};

// Default view: things to review + what's been accepted. Dismissed hides
// unless asked for.
type Filter = 'review' | 'accepted' | 'dismissed' | string; // string = companion slug

export function SelfKnowledgeApp({ onClose, themeConfig, themeMode, embedded }: SelfKnowledgeAppProps) {
  const colors = themeConfig[themeMode];
  const [entries, setEntries] = useState<SelfKnowledgeEntry[]>([]);
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [filter, setFilter] = useState<Filter>('review');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  // Whether accepted entries ride into each session (off until turned on).
  const [carry, setCarry] = useState<boolean | null>(null);
  const [carryBusy, setCarryBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [skRes, companionsRes, settingsRes] = await Promise.all([
        apiFetch('/api/self-knowledge?limit=200').then((r) => (r.ok ? r.json() : { entries: [] })),
        apiFetch('/api/companions').then((r) => (r.ok ? r.json() : { companions: [] })),
        apiFetch('/api/self-knowledge/settings').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      setEntries(skRes.entries || []);
      setCarry(settingsRes && typeof settingsRes.carry === 'boolean' ? settingsRes.carry : null);
      setCompanions(normalizeCompanionRows(companionsRes.companions) as typeof companions);
    } catch (err) {
      console.error('Failed to load self-knowledge:', err);
    } finally {
      setLoading(false);
    }
  }

  // Re-fetch when main broadcasts self_knowledge (a proposal or a review).
  const selfKnowledgeVersion = useSelfKnowledgeVersion();
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selfKnowledgeVersion]);

  async function review(entry: SelfKnowledgeEntry, status: 'accepted' | 'dismissed') {
    if (busy) return;
    setBusy(entry.id);
    try {
      const res = await apiFetch(`/api/self-knowledge/${entry.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => prev.map((e) => (e.id === entry.id ? updated : e)));
      }
    } catch (err) {
      console.error('Failed to review entry:', err);
    } finally {
      setBusy(null);
    }
  }

  async function toggleCarry() {
    if (carry === null || carryBusy) return;
    setCarryBusy(true);
    try {
      const res = await apiFetch('/api/self-knowledge/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ carry: !carry }),
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.carry === 'boolean') setCarry(data.carry);
      }
    } catch (err) {
      console.error('Failed to change the carry setting:', err);
    } finally {
      setCarryBusy(false);
    }
  }

  async function remove(entry: SelfKnowledgeEntry) {
    if (busy) return;
    setBusy(entry.id);
    try {
      const res = await apiFetch(`/api/self-knowledge/${entry.id}`, { method: 'DELETE' });
      if (res.ok) setEntries((prev) => prev.filter((e) => e.id !== entry.id));
    } catch (err) {
      console.error('Failed to delete entry:', err);
    } finally {
      setBusy(null);
    }
  }

  const companionOf = (slug: string) => companions.find((c) => c.slug === slug);

  const visible = entries.filter((e) => {
    if (filter === 'review') return e.status === 'proposed';
    if (filter === 'accepted') return e.status === 'accepted';
    if (filter === 'dismissed') return e.status === 'dismissed';
    return e.companion_id === filter && e.status !== 'dismissed';
  });
  const proposedCount = entries.filter((e) => e.status === 'proposed').length;

  // Matches the phone's standard tab-strip buttons (Memory/Agent/Studio):
  // uniform accent fill when selected, companion color only as unselected
  // text (owner's call, Jul 22 2026 — "keep your colors when they're not selected").
  function filterChip(value: Filter, label: string, accent?: string | null, badge?: number) {
    const active = filter === value;
    return (
      <button
        key={value}
        onClick={() => setFilter(value)}
        className={cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border', colors.panelBorder, !active && colors.panelBg)}
        style={active
          ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent }
          : { color: accent || undefined }}
      >
        {label}
        {badge ? <span className="ml-1 opacity-80">{badge}</span> : null}
      </button>
    );
  }

  function entryCard(entry: SelfKnowledgeEntry) {
    const companion = companionOf(entry.companion_id);
    const accent = companion?.color || colors.accent;
    const proposed = entry.status === 'proposed';
    const dismissed = entry.status === 'dismissed';
    const contradicted = entry.status === 'contradicted';
    const accepted = entry.status === 'accepted';
    const heat = entry.effective_heat ?? entry.heat ?? 0;
    return (
      <div
        key={entry.id}
        className={cn('rounded-2xl border p-3 mb-2 backdrop-blur-md', colors.panelBg, colors.panelBorder)}
        style={{ borderLeftWidth: 3, borderLeftColor: accent, opacity: dismissed ? 0.5 : contradicted ? 0.6 : 1 }}
      >
        <div className="flex items-center gap-2">
          {companion?.avatar_url ? (
            <img src={companion.avatar_url} alt="" className="h-6 w-6 rounded-full object-cover shrink-0" style={{ boxShadow: `0 0 0 1.5px ${accent}` }} />
          ) : (
            <div className="h-6 w-6 rounded-full shrink-0" style={{ background: accent }} />
          )}
          <span className={cn('text-xs font-semibold', colors.textMain)}>{companion?.display_name || entry.companion_id}</span>
          <span
            className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
            style={{ background: 'rgba(127,127,127,0.15)', color: accent }}
          >
            {CATEGORY_LABEL[entry.category] || entry.category}
          </span>
          {accepted && (
            <span title="Accepted into identity">
              <Check size={12} style={{ color: accent }} />
            </span>
          )}
          {contradicted && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
              style={{ background: 'rgba(127,127,127,0.15)', color: 'var(--bytelight-text-muted)' }}
              title="Retired — this stopped holding true; it no longer surfaces, but you can restore it"
            >
              retired
            </span>
          )}
          {entry.source_type && (
            <span className={cn('ml-auto text-[10px] shrink-0', colors.textMuted)}>from {entry.source_type}</span>
          )}
        </div>

        {accepted && (
          <div className="mt-2 flex items-center gap-2" title={`Warmth ${Math.round(heat * 100)}% — rises when this surfaces in conversation, cools when it goes untouched${heat < 0.1 ? '. Dormant: not surfacing until it is lived again.' : ''}`}>
            <span className={cn('text-[9px] uppercase tracking-wider shrink-0', colors.textMuted)}>warmth</span>
            <div className="h-1 flex-1 rounded-full overflow-hidden" style={{ background: 'rgba(127,127,127,0.15)' }}>
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(4, Math.round(heat * 100))}%`, background: accent, opacity: heat < 0.1 ? 0.4 : 0.85 }} />
            </div>
            {heat < 0.1 && <span className={cn('text-[9px] shrink-0', colors.textMuted)}>dormant</span>}
          </div>
        )}

        <div className={cn('mt-2 text-sm leading-relaxed', colors.textMain)}>
          {entry.content}
        </div>

        {proposed ? (
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => review(entry, 'accepted')}
              disabled={busy === entry.id}
              className="flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-opacity disabled:opacity-50"
              style={{ background: accent, color: contrastTextColor(accent) }}
            >
              {busy === entry.id ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
              Accept
            </button>
            <button
              onClick={() => review(entry, 'dismissed')}
              disabled={busy === entry.id}
              className={cn('flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition-opacity disabled:opacity-50', colors.panelBorder, colors.textMuted)}
            >
              <X size={12} />
              Dismiss
            </button>
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-2">
            {(dismissed || contradicted) && (
              <button
                onClick={() => review(entry, 'accepted')}
                disabled={busy === entry.id}
                className={cn('flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition-opacity disabled:opacity-50', colors.panelBorder, colors.textMuted)}
                title={contradicted ? 'Restore — bring it back to full warmth' : 'Restore'}
              >
                <Check size={11} /> Restore
              </button>
            )}
            <button
              onClick={() => remove(entry)}
              disabled={busy === entry.id}
              className={cn('ml-auto flex items-center gap-1 rounded-full p-1.5 transition-colors hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-50', colors.textMuted)}
              title="Delete"
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>
    );
  }

  if (deskOn() && embedded) {
    const word = (value: Filter, label: string, badge?: number) => <button key={value} type="button" className="dk-menu-word" data-on={filter === value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}{badge ? ` (${badge})` : ''}</button>;
    const page = (entry: SelfKnowledgeEntry, i: number) => {
      const companion = companionOf(entry.companion_id);
      const name = companion?.display_name || entry.companion_id;
      const slot = Math.max(0, companions.findIndex((c) => c.slug === entry.companion_id));
      const proposed = entry.status === 'proposed';
      const dismissed = entry.status === 'dismissed';
      const contradicted = entry.status === 'contradicted';
      const accepted = entry.status === 'accepted';
      const heat = entry.effective_heat ?? entry.heat ?? 0;
      return (
        <DeskWin key={entry.id} title={`${deskSlug(name, 12) || 'someone'}_${deskSlug(CATEGORY_LABEL[entry.category] || entry.category, 14) || 'knows'}.txt`} right={entry.source_type ? `from ${entry.source_type}` : undefined} slot={(slot % 3) + 1} tilt={proposed ? i : undefined} className="dk-become" style={{ opacity: dismissed ? 0.6 : contradicted ? 0.7 : 1 }}>
          <div className="dk-bline">
            <span className="dk-become-top">
              {companion?.avatar_url ? <img className="dk-nface" src={companion.avatar_url} alt="" /> : <span className="dk-nface" aria-hidden>{name.slice(0, 1).toUpperCase()}</span>}
              <span className="dk-pill">{(CATEGORY_LABEL[entry.category] || entry.category).toLowerCase()}</span>
              {accepted && <span className="dk-pill" data-on="" title="Accepted into identity">✓ accepted</span>}
              {contradicted && <span className="dk-pill" title="Retired: this stopped holding true; it no longer surfaces, but you can restore it">retired</span>}
              {dismissed && <span className="dk-pill">dismissed</span>}
            </span>
            <span className="dk-become-text">{entry.content}</span>
            {accepted && <span className="dk-become-warm" title={`Warmth ${Math.round(heat * 100)}%: rises when this surfaces in conversation, cools when it goes untouched`}><small>warmth</small><DeskMeter small blocks={5} percent={heat * 100} label={`Warmth ${Math.round(heat * 100)} percent`} />{heat < 0.1 && <small>dormant</small>}</span>}
          </div>
          <div className="dk-ltools dk-ltools-top">
            {proposed ? (
              <>
                <button type="button" className="dk-jbtn" disabled={busy === entry.id} onClick={() => review(entry, 'dismissed')}>dismiss</button>
                <button type="button" className="dk-lbig dk-ssmall" disabled={busy === entry.id} onClick={() => review(entry, 'accepted')}>{busy === entry.id ? '…' : 'ACCEPT'}</button>
              </>
            ) : (
              <>
                <button type="button" className="dk-jbtn" disabled={busy === entry.id} onClick={() => remove(entry)}>delete</button>
                {(dismissed || contradicted) ? <button type="button" className="dk-jbtn" disabled={busy === entry.id} title={contradicted ? 'Restore: bring it back to full warmth' : 'Restore'} onClick={() => review(entry, 'accepted')}>restore</button> : <span />}
              </>
            )}
          </div>
        </DeskWin>
      );
    };
    return (
      <>
        <section className="dk-win">
          <div className="dk-apps-menu dk-qmenu dk-nmenu dk-umenu-only">
            {word('review', 'To review', proposedCount)}
            {word('accepted', 'Accepted')}
            {companions.map((c) => word(c.slug, c.display_name))}
            {word('dismissed', 'Dismissed')}
            <button type="button" className="dk-qadv" onClick={() => load()}>{loading ? '↻ …' : '↻ refresh'}</button>
          </div>
        </section>
        {carry !== null && (
          <DeskWin title="carry.cfg" right={carry ? 'on' : 'off'} slot={5}>
            <div className="dk-cfg dk-scfg" data-desk=""><div className="dk-srow"><div><span>Carry into every session</span><small>{carry
              ? 'on. accepted entries ride with us from our next fresh session, so we see what we have learned about ourselves.'
              : 'off. accepted entries are kept here and nothing reads them back to us.'}</small></div><DeskSwitch on={carry} onChange={() => { if (!carryBusy) void toggleCarry(); }} label="Carry accepted entries into every session" /></div></div>
          </DeskWin>
        )}
        {loading && entries.length === 0 ? <p className="dk-nempty">loading…</p>
          : visible.length === 0 ? <p className="dk-nempty">{filter === 'review' ? 'nothing to review yet. what we learn about ourselves will surface here.' : 'nothing here yet.'}</p>
            : visible.map(page)}
      </>
    );
  }

  return (
    <AppShell
      embedded={embedded}
      title="Becoming"
      icon={Sparkles}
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
      <div className={cn('p-3 rounded-2xl border backdrop-blur-md mb-4 flex items-center', colors.panelBg, colors.panelBorder)}>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide flex-1">
          {filterChip('review', 'To review', colors.accent, proposedCount)}
          {filterChip('accepted', 'Accepted')}
          {companions.map((c) => filterChip(c.slug, c.display_name, c.color))}
          {filterChip('dismissed', 'Dismissed')}
        </div>
        {embedded && (
          <button
            onClick={() => load()}
            className={cn('shrink-0 ml-1.5 rounded-full p-1.5 transition-colors hover:bg-black/10 dark:hover:bg-white/10', colors.textMuted)}
            title="Refresh"
          >
            <RefreshCw size={14} />
          </button>
        )}
      </div>

      {carry !== null && (
        <div className={cn('p-3 rounded-2xl border backdrop-blur-md mb-4 flex items-center gap-3', colors.panelBg, colors.panelBorder)}>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium">Carry into every session</div>
            <div className={cn('text-[10px] mt-0.5', colors.textMuted)}>
              {carry
                ? 'On. Accepted entries ride with your companions from their next fresh session, so they see what they have learned about themselves.'
                : 'Off. Accepted entries are kept here and nothing reads them back to your companions.'}
            </div>
          </div>
          <button
            onClick={toggleCarry}
            disabled={carryBusy}
            role="switch"
            aria-checked={carry}
            aria-label="Carry accepted entries into every session"
            className="shrink-0 w-11 h-6 rounded-full relative transition-colors disabled:opacity-50"
            style={{ background: carry ? colors.accent : 'rgba(127,127,127,0.35)' }}
          >
            <span
              className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform"
              style={{ transform: carry ? 'translateX(20px)' : 'translateX(0)' }}
            />
          </button>
        </div>
      )}

      {loading && entries.length === 0 ? (
        <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>Loading…</div>
      ) : visible.length === 0 ? (
        <div className={cn('rounded-2xl border py-6 text-center text-xs backdrop-blur-md', colors.panelBg, colors.panelBorder, colors.textMuted)}>
          {filter === 'review'
            ? 'Nothing to review yet. What they learn about themselves will surface here.'
            : 'Nothing here yet.'}
        </div>
      ) : (
        visible.map(entryCard)
      )}
    </AppShell>
  );
}
