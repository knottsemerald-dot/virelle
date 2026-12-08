import React, { useState, useEffect, useCallback } from 'react';
import { Layers, Plus, Edit3, Trash2, Check, X, RefreshCw, ChevronRight, RotateCcw } from 'lucide-react';
import { AppShell } from './AppShell';
import { ArchivistSettings } from './ArchivistSettings';
import { ThemeConfig } from '../lib/theme';
import { Paginator, usePaged } from './Paginator';
import { cn } from '../lib/utils';
import { apiFetch, useMemoryBlockVersion } from '../bytelight';
import { normalizeCompanionRows } from '../lib/companion-row';
import { MemoryBlockHistory, DeletedMemoryBlocks } from './MemoryBlockHistory';
import { OldWindowsSwitch } from './OldWindowsSwitch';
import { DeskKV, DeskWin, deskSlug } from './DeskBits';
import { deskOn } from './mind/parts';

interface MemoryBlocksAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  embedded?: boolean;
}

type Tab = 'blocks' | 'review' | 'create' | 'operations';

interface MemoryBlock {
  scope: string;
  label: string;
  content: string;
  description?: string;
  updated_at: string;
  /** 'on_demand' = kept on the shelf, not carried in full. Absent = 'always'. */
  carry?: 'always' | 'on_demand';
}

function onTheShelf(b: { carry?: string }): boolean {
  return b.carry === 'on_demand';
}

/** "12.3k" for a character count. */
function kChars(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

interface ArchivistStatus {
  lastAttemptAt: string | null;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastOutcome: 'ok' | 'error' | null;
  lastError: string | null;
  backlogMessages: number;
  backlogThreads: number;
}

// One Archivist proposal (backend services/memory-proposals.ts). They are
// offered to the companions, who file what belongs; this screen is the owner's
// window onto them, and she can file or drop any open one herself.
interface MemoryProposal {
  id: number;
  op: 'append' | 'replace';
  scope: string;
  label: string;
  content: string;
  old_text: string | null;
  source_thread: string | null;
  surfaced_count: number;
  status: 'pending' | 'filed' | 'dropped' | 'faded';
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

type ProposalView = 'review' | 'all';

const SHARED_SCOPE = 'shared';

// SQLite's datetime('now') is UTC without a zone ("2026-10-24 18:02:11");
// read it as UTC on every browser.
function sqliteDate(value: string): Date {
  const iso = value.includes('T') ? value : value.replace(' ', 'T');
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z');
}

function blockKey(b: { scope: string; label: string }): string {
  return `${b.scope}/${b.label}`;
}

function blockUrl(scope: string, label: string): string {
  return `/api/memory/blocks/${encodeURIComponent(scope)}/${encodeURIComponent(label)}`;
}

export function MemoryBlocksApp({ onClose, themeConfig, themeMode, embedded }: MemoryBlocksAppProps) {
  const colors = themeConfig[themeMode];
  const [tab, setTab] = useState<Tab>('blocks');
  const [isLoading, setIsLoading] = useState(false);

  // Blocks state
  const [blocks, setBlocks] = useState<MemoryBlock[]>([]);
  // Twenty blocks a page.
  const blocksPage = usePaged(blocks);
  const [scopes, setScopes] = useState<string[]>([SHARED_SCOPE]);
  const [selectedBlock, setSelectedBlock] = useState<MemoryBlock | null>(null);
  const [archivistStatus, setArchivistStatus] = useState<ArchivistStatus | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');

  // Create state
  const [newScope, setNewScope] = useState(SHARED_SCOPE);
  const [newLabel, setNewLabel] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newDescription, setNewDescription] = useState('');

  // Operations state
  const [opIndex, setOpIndex] = useState('');
  const [appendText, setAppendText] = useState('');
  const [replaceOld, setReplaceOld] = useState('');
  const [replaceNew, setReplaceNew] = useState('');
  const [rethinkContent, setRethinkContent] = useState('');
  const [opResult, setOpResult] = useState<string | null>(null);

  // Review state (the Archivist's proposals)
  const [proposals, setProposals] = useState<MemoryProposal[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [proposalView, setProposalView] = useState<ProposalView>('review');
  const [proposalBusy, setProposalBusy] = useState<number | null>(null);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const proposalsPage = usePaged(proposals);

  const opTarget = opIndex !== '' ? blocks[Number(opIndex)] : undefined;

  const fetchBlocks = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/memory/blocks', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        const list: MemoryBlock[] = Array.isArray(data) ? data : [];
        // Shared first, then companion scopes alphabetically
        list.sort((a, b) =>
          (a.scope === SHARED_SCOPE ? '' : a.scope).localeCompare(b.scope === SHARED_SCOPE ? '' : b.scope) ||
          a.label.localeCompare(b.label)
        );
        setBlocks(list);
        // Keep an open detail view attached to the freshly fetched row. Before
        // this, Refresh updated the list behind the screen while the selected
        // block (including its timestamp) stayed stale indefinitely.
        setSelectedBlock((current) => {
          if (!current) return null;
          return list.find((block) => blockKey(block) === blockKey(current)) ?? null;
        });
      }
    } catch (err) {
      console.error('[MemoryBlocks] Failed to fetch:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchScopes = useCallback(async () => {
    try {
      const res = await fetch('/api/companions', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        const slugs: string[] = normalizeCompanionRows(data.companions).map((c) => c.slug);
        setScopes([SHARED_SCOPE, ...slugs]);
      }
    } catch (err) {
      console.error('[MemoryBlocks] Failed to fetch companions:', err);
    }
  }, []);

  const fetchArchivistStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/memory/extraction/status', { credentials: 'include' });
      if (res.ok) setArchivistStatus(await res.json());
    } catch (err) {
      console.error('[MemoryBlocks] Failed to fetch Archivist status:', err);
    }
  }, []);

  const fetchProposals = useCallback(async (view: ProposalView) => {
    try {
      const res = await fetch(`/api/memory/proposals?status=${view}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setProposals(Array.isArray(data.proposals) ? data.proposals : []);
        setReviewCount(typeof data.review === 'number' ? data.review : 0);
      }
    } catch (err) {
      console.error('[MemoryBlocks] Failed to fetch proposals:', err);
    }
  }, []);

  useEffect(() => {
    fetchProposals(proposalView);
  }, [fetchProposals, proposalView]);

  const handleDecide = async (proposal: MemoryProposal, decision: 'approve' | 'reject') => {
    setProposalBusy(proposal.id);
    setProposalError(null);
    try {
      const res = await fetch(`/api/memory/proposals/${proposal.id}/${decision}`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setProposalError(data.error || `Could not ${decision}`);
      await fetchProposals(proposalView);
      if (decision === 'approve') fetchBlocks();
    } catch (err) {
      setProposalError((err as Error).message);
    } finally {
      setProposalBusy(null);
    }
  };

  // Re-fetch when main broadcasts memory_block_updated (a companion's tool
  // edit, the CLI, or another device) so the list never shows a stale block.
  const memoryBlockVersion = useMemoryBlockVersion();
  useEffect(() => {
    fetchBlocks();
    fetchScopes();
    fetchArchivistStatus();
  }, [fetchBlocks, fetchScopes, fetchArchivistStatus, memoryBlockVersion]);

  const handleCreate = async () => {
    if (!newLabel.trim()) return;
    try {
      await fetch('/api/memory/blocks', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: newScope, label: newLabel, content: newContent, description: newDescription }),
      });
      setNewLabel('');
      setNewContent('');
      setNewDescription('');
      fetchBlocks();
      setTab('blocks');
    } catch (err) {
      console.error('[MemoryBlocks] Create failed:', err);
    }
  };

  const handleUpdate = async (block: MemoryBlock) => {
    try {
      await fetch(blockUrl(block.scope, block.label), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent }),
      });
      setEditingKey(null);
      await fetchBlocks();
    } catch (err) {
      console.error('[MemoryBlocks] Update failed:', err);
    }
  };

  const handleDelete = async (block: MemoryBlock) => {
    if (!confirm(`Delete block "${block.scope}/${block.label}"?`)) return;
    try {
      await fetch(blockUrl(block.scope, block.label), {
        method: 'DELETE',
        credentials: 'include',
      });
      setBlocks((prev) => prev.filter((b) => blockKey(b) !== blockKey(block)));
      if (selectedBlock && blockKey(selectedBlock) === blockKey(block)) setSelectedBlock(null);
    } catch (err) {
      console.error('[MemoryBlocks] Delete failed:', err);
    }
  };

  // Carry the block in every session, or keep it on the shelf.
  const [carryBusy, setCarryBusy] = useState(false);
  const handleCarry = async (block: MemoryBlock, carry: 'always' | 'on_demand') => {
    if (carryBusy || (block.carry ?? 'always') === carry) return;
    setCarryBusy(true);
    try {
      const res = await apiFetch(`${blockUrl(block.scope, block.label)}/carry`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ carry }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Could not change how this block is carried');
      }
      await fetchBlocks();
    } catch (err) {
      console.error('[MemoryBlocks] Carry change failed:', err);
    } finally {
      setCarryBusy(false);
    }
  };

  const carriedBlocks = blocks.filter((b) => !onTheShelf(b));
  const shelvedBlocks = blocks.filter(onTheShelf);
  const sumChars = (list: MemoryBlock[]) => list.reduce((n, b) => n + b.content.length, 0);

  const handleAppend = async () => {
    if (!opTarget || !appendText.trim()) return;
    try {
      const res = await fetch(`${blockUrl(opTarget.scope, opTarget.label)}/append`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: appendText }),
      });
      const data = await res.json();
      if (data.success) {
        setOpResult(`Appended to "${blockKey(opTarget)}"`);
        setAppendText('');
        fetchBlocks();
      } else {
        setOpResult(`Error: ${data.error}`);
      }
    } catch (err) {
      setOpResult(`Error: ${(err as Error).message}`);
    }
  };

  const handleReplace = async () => {
    if (!opTarget || !replaceOld.trim()) return;
    try {
      const res = await fetch(`${blockUrl(opTarget.scope, opTarget.label)}/replace`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldText: replaceOld, newText: replaceNew }),
      });
      const data = await res.json();
      if (data.success) {
        setOpResult(`Replaced in "${blockKey(opTarget)}"`);
        setReplaceOld('');
        setReplaceNew('');
        fetchBlocks();
      } else {
        setOpResult(`Error: ${data.error}`);
      }
    } catch (err) {
      setOpResult(`Error: ${(err as Error).message}`);
    }
  };

  const handleRethink = async () => {
    if (!opTarget || !rethinkContent.trim()) return;
    try {
      const res = await fetch(`${blockUrl(opTarget.scope, opTarget.label)}/rethink`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: rethinkContent }),
      });
      const data = await res.json();
      if (data.success) {
        setOpResult(`Rewrote "${blockKey(opTarget)}"`);
        setRethinkContent('');
        fetchBlocks();
      } else {
        setOpResult(`Error: ${data.error}`);
      }
    } catch (err) {
      setOpResult(`Error: ${(err as Error).message}`);
    }
  };

  const TABS: { id: Tab; label: string }[] = [
    { id: 'blocks', label: 'Blocks' },
    { id: 'review', label: reviewCount > 0 ? `Review (${reviewCount})` : 'Review' },
    { id: 'create', label: 'Create' },
    { id: 'operations', label: 'Ops' },
  ];

  const scopeBadge = (scope: string) => (
    <span
      className="text-[10px] px-1.5 py-0.5 rounded-full border uppercase tracking-wide opacity-80"
      style={scope === SHARED_SCOPE ? undefined : { borderColor: colors.accent, color: colors.accent }}
    >
      {scope}
    </span>
  );

  // Back button goes "one level out": from a block detail back to the list,
  // from the list out of the app.
  const handleBack = () => {
    if (tab === 'blocks' && selectedBlock) {
      setEditingKey(null);
      setSelectedBlock(null);
    } else {
      onClose();
    }
  };

  const desk = deskOn() && embedded;
  const deskMenu = desk ? (
    <section className="dk-win">
      <div className="dk-apps-menu dk-qmenu dk-nmenu dk-umenu-only">
        {TABS.map((t) => <button key={t.id} type="button" className="dk-menu-word" data-on={tab === t.id} aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setOpResult(null); }}>{t.label}</button>)}
        <button type="button" className="dk-qadv" onClick={() => { fetchBlocks(); fetchArchivistStatus(); fetchProposals(proposalView); }}>↻ refresh</button>
      </div>
    </section>
  ) : null;
  const deskBlocks = desk ? (
    isLoading ? <p className="dk-nempty">loading blocks…</p>
      : blocks.length === 0 ? <p className="dk-nempty">no memory blocks yet.</p>
        : selectedBlock ? (
          <>
            <section className="dk-win dk-bwin" style={{ ['--dk-bar' as string]: 'var(--dk-button)', ['--dk-on-bar' as string]: 'var(--dk-on-button)' }}>
              <div className="dk-bar">
                <button type="button" className="dk-apps-back" aria-label="Back to all blocks" onClick={() => { setEditingKey(null); setSelectedBlock(null); }}>◂</button>
                <span className="dk-bar-title">{deskSlug(selectedBlock.label, 20) || 'block'}.blk</span>
                <span className="dk-apps-count">{selectedBlock.scope} · {kChars(selectedBlock.content.length)} chars</span>
              </div>
              {selectedBlock.description && <p className="dk-sprompt dk-tx-hint">{selectedBlock.description}</p>}
              <div className="dk-lrow">
                <span className="dk-ldark">{onTheShelf(selectedBlock) ? 'on the shelf' : 'carried every session'}<small>{onTheShelf(selectedBlock)
                  ? 'we carry one line saying what this holds, and open it when its subject comes up. takes effect from our next fresh session.'
                  : `all ${kChars(selectedBlock.content.length)} characters ride into every session we open.`}</small></span>
                <span className="dk-lonoff" role="group" aria-label="Carry">
                  {([{ id: 'always', label: 'carried' }, { id: 'on_demand', label: 'shelf' }] as { id: 'always' | 'on_demand'; label: string }[]).map((option) => {
                    const active = (selectedBlock.carry ?? 'always') === option.id;
                    return <button key={option.id} type="button" data-on={active || undefined} aria-pressed={active} disabled={carryBusy} onClick={() => handleCarry(selectedBlock, option.id)}>{option.label}</button>;
                  })}
                </span>
              </div>
              {editingKey === blockKey(selectedBlock)
                ? <textarea className="dk-jbody dk-lpage dk-lpaper dk-blk-edit" value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={12} aria-label="Block content" />
                : <pre className="dk-blk-text">{selectedBlock.content || '(empty)'}</pre>}
              <div className="dk-ltools dk-ltools-top">
                <small className="dk-phint">updated {new Date(selectedBlock.updated_at).toLocaleString()}</small>
                {editingKey === blockKey(selectedBlock) ? (
                  <span className="dk-lbtns"><button type="button" className="dk-jbtn" onClick={() => setEditingKey(null)}>cancel</button><button type="button" className="dk-lbig dk-ssmall" onClick={() => handleUpdate(selectedBlock)}>SAVE</button></span>
                ) : (
                  <span className="dk-lbtns"><button type="button" className="dk-jbtn" onClick={() => handleDelete(selectedBlock)}>delete</button><button type="button" className="dk-jbtn" onClick={() => { setEditingKey(blockKey(selectedBlock)); setEditContent(selectedBlock.content); }}>edit</button></span>
                )}
              </div>
            </section>
            <div className="dk-oldform dk-oldform-bare">
              <MemoryBlockHistory scope={selectedBlock.scope} label={selectedBlock.label} refreshKey={`${selectedBlock.updated_at}:${selectedBlock.content.length}`} colors={colors} onRestored={fetchBlocks} />
            </div>
          </>
        ) : (
          <>
            <DeskWin title="what_we_carry.txt" slot={1}>
              <DeskKV k="every session">{carriedBlocks.length} {carriedBlocks.length === 1 ? 'block' : 'blocks'} · {kChars(sumChars(carriedBlocks))} chars</DeskKV>
              <DeskKV k="on the shelf">{shelvedBlocks.length === 0 ? 'none. open a block to move it there.' : `${shelvedBlocks.length} ${shelvedBlocks.length === 1 ? 'block' : 'blocks'} · ${kChars(sumChars(shelvedBlocks))} chars`}</DeskKV>
            </DeskWin>
            <div className="dk-nlabel"><span>blocks</span><span>{blocks.length}</span></div>
            {blocksPage.visible.map((block, i) => (
              <button key={blockKey(block)} type="button" className="dk-win dk-blk" onClick={() => setSelectedBlock(block)} style={{ ['--dk-bar' as string]: `var(--dk-bar-${(i % 5) + 1})`, ['--dk-on-bar' as string]: `var(--dk-on-bar-${(i % 5) + 1})` }}>
                <span className="dk-bar"><span className="dk-bar-title">{deskSlug(block.label, 20) || 'block'}.blk</span><span className="dk-apps-count">{kChars(block.content.length)} chars ▸</span></span>
                <span className="dk-blk-body">
                  {block.description && <span className="dk-blk-desc">{block.description}</span>}
                  <span className="dk-bpills dk-mfirst"><span className="dk-pill" data-on={block.scope !== SHARED_SCOPE || undefined}>{block.scope}</span>{onTheShelf(block) && <span className="dk-pill">on the shelf</span>}</span>
                </span>
              </button>
            ))}
            {blocksPage.pageCount > 1 && (
              <div className="dk-npager">
                <button type="button" aria-label="Previous page" disabled={blocksPage.page <= 1} onClick={() => blocksPage.setPage(blocksPage.page - 1)}>◂</button>
                <span>page {blocksPage.page} of {blocksPage.pageCount}</span>
                <button type="button" aria-label="Next page" disabled={blocksPage.page >= blocksPage.pageCount} onClick={() => blocksPage.setPage(blocksPage.page + 1)}>▸</button>
              </div>
            )}
            <div className="dk-oldform dk-oldform-bare"><DeletedMemoryBlocks refreshKey={`${blocks.length}:${memoryBlockVersion}`} colors={colors} onRestored={fetchBlocks} /></div>
          </>
        )
  ) : null;

  return (
    <AppShell embedded={embedded} title="Memory Blocks" icon={Layers} onClose={handleBack} themeConfig={themeConfig} themeMode={themeMode}>
      {/* Tab bar */}
      {desk ? deskMenu : (<>
      <div className={cn("p-3 rounded-2xl border backdrop-blur-md mb-4 flex items-center", colors.panelBg, colors.panelBorder)}>
        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide flex-1 justify-center">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => { setTab(t.id); setOpResult(null); }}
              className={cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors border', colors.panelBorder, tab !== t.id && colors.panelBg)}
              style={tab === t.id ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button onClick={() => { fetchBlocks(); fetchArchivistStatus(); fetchProposals(proposalView); }} className="p-1.5 rounded hover:bg-white/10" title="Refresh">
          <RefreshCw size={14} />
        </button>
      </div>

      </>)}
      {archivistStatus && (
        <div
          className={cn('mb-4 rounded-xl border px-3 py-2 text-xs', colors.panelBorder, colors.panelBg)}
          style={archivistStatus.lastOutcome === 'error' ? { borderColor: '#ef4444' } : undefined}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium">
              Archivist: {archivistStatus.lastOutcome === 'error' ? 'needs attention' : archivistStatus.lastOutcome === 'ok' ? 'healthy' : 'waiting for first run'}
            </span>
            <span className="opacity-60">
              {archivistStatus.backlogMessages} waiting
            </span>
          </div>
          {archivistStatus.lastError && (
            <div className="mt-1 opacity-70 line-clamp-2">{archivistStatus.lastError}</div>
          )}
        </div>
      )}

      <div className={desk ? 'dk-oldform dk-oldform-bare' : undefined}><ArchivistSettings themeConfig={themeConfig} themeMode={themeMode} />

      <OldWindowsSwitch colors={colors} /></div>

      {/* Blocks list */}
      {tab === 'blocks' && (desk ? deskBlocks : (
        <div className="space-y-2">
          {isLoading ? (
            <div className="text-center py-8 opacity-50">Loading blocks...</div>
          ) : blocks.length === 0 ? (
            <div className="text-center py-8 opacity-50">No memory blocks yet</div>
          ) : selectedBlock ? (
            <div className={cn('p-4 rounded-lg border', colors.panelBorder, colors.panelBg)}>
              <div className="flex items-center justify-between mb-3">
                <button onClick={() => setSelectedBlock(null)} className="text-xs opacity-60 hover:opacity-100">
                  &larr; Back
                </button>
                <div className="flex gap-1">
                  <button
                    onClick={() => { setEditingKey(blockKey(selectedBlock)); setEditContent(selectedBlock.content); }}
                    className="p-1 rounded hover:bg-white/10"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button onClick={() => handleDelete(selectedBlock)} className="p-1 rounded hover:bg-white/10" style={{ color: colors.accent }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-bold text-lg">{selectedBlock.label}</h3>
                {scopeBadge(selectedBlock.scope)}
              </div>
              {selectedBlock.description && <p className="text-xs opacity-60 mb-3">{selectedBlock.description}</p>}
              <div className={cn('rounded-lg border p-2.5 mb-3', colors.panelBorder)}>
                <div className="flex gap-1.5">
                  {([
                    { id: 'always', label: 'Carried every session' },
                    { id: 'on_demand', label: 'On the shelf' },
                  ] as { id: 'always' | 'on_demand'; label: string }[]).map((option) => {
                    const active = (selectedBlock.carry ?? 'always') === option.id;
                    return (
                      <button
                        key={option.id}
                        onClick={() => handleCarry(selectedBlock, option.id)}
                        disabled={carryBusy}
                        aria-pressed={active}
                        className={cn('flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50', colors.panelBorder)}
                        style={active ? { background: colors.accent, color: 'var(--bytelight-on-accent)', borderColor: colors.accent } : undefined}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <p className={cn('text-[10px] mt-1.5', colors.textMuted)}>
                  {onTheShelf(selectedBlock)
                    ? 'Your companions carry one line saying what this holds, and open it when its subject comes up. Takes effect from their next fresh session.'
                    : `All ${kChars(selectedBlock.content.length)} characters ride into every session your companions open.`}
                </p>
              </div>
              {editingKey === blockKey(selectedBlock) ? (
                <div className="space-y-2">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full p-2 rounded border bg-transparent text-sm"
                    rows={6}
                  />
                  <div className="flex gap-2">
                    <button onClick={() => handleUpdate(selectedBlock)} className="p-1.5 rounded bytelight-on-accent" style={{ backgroundColor: colors.accent }}>
                      <Check size={14} />
                    </button>
                    <button onClick={() => setEditingKey(null)} className="p-1.5 rounded" style={{ backgroundColor: colors.accent, opacity: 0.6 }}>
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ) : (
                <pre className="text-sm whitespace-pre-wrap font-mono opacity-90">{selectedBlock.content || '(empty)'}</pre>
              )}
              <div className="mt-3 pt-2 border-t border-white/10 text-xs opacity-50">
                Updated: {new Date(selectedBlock.updated_at).toLocaleString()}
              </div>
              <MemoryBlockHistory
                scope={selectedBlock.scope}
                label={selectedBlock.label}
                refreshKey={`${selectedBlock.updated_at}:${selectedBlock.content.length}`}
                colors={colors}
                onRestored={fetchBlocks}
              />
            </div>
          ) : (
                <>
                <div className={cn('rounded-lg border px-3 py-2 text-xs', colors.panelBorder, colors.panelBg)}>
                  <div>
                    <span className="font-medium">Carried every session:</span>{' '}
                    {carriedBlocks.length} {carriedBlocks.length === 1 ? 'block' : 'blocks'}, {kChars(sumChars(carriedBlocks))} characters
                  </div>
                  <div className="opacity-70">
                    <span className="font-medium">On the shelf:</span>{' '}
                    {shelvedBlocks.length === 0
                      ? 'none. Open a block to move it there.'
                      : `${shelvedBlocks.length} ${shelvedBlocks.length === 1 ? 'block' : 'blocks'}, ${kChars(sumChars(shelvedBlocks))} characters opened only when needed`}
                  </div>
                </div>
                {blocksPage.visible.map((block) => (
              <button
                key={blockKey(block)}
                onClick={() => setSelectedBlock(block)}
                className={cn('w-full p-3 rounded-lg border text-left flex items-center justify-between', colors.panelBorder, colors.panelBg)}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{block.label}</span>
                    {scopeBadge(block.scope)}
                    {onTheShelf(block) && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full border uppercase tracking-wide opacity-60 shrink-0">on the shelf</span>
                    )}
                  </div>
                  {block.description && <div className="text-xs opacity-50 truncate">{block.description}</div>}
                  <div className="text-xs opacity-40 mt-1">{block.content.length} chars</div>
                </div>
                <ChevronRight size={16} className="opacity-40 ml-2 shrink-0" />
              </button>
                ))}
                <Paginator page={blocksPage.page} pageCount={blocksPage.pageCount} onPage={blocksPage.setPage} colors={colors} />
                </>
          )}
          {!selectedBlock && (
            <DeletedMemoryBlocks refreshKey={`${blocks.length}:${memoryBlockVersion}`} colors={colors} onRestored={fetchBlocks} />
          )}
        </div>
      ))}

      {/* Review — the Archivist's proposals to the companions */}
      {tab === 'review' && (
        <div className={desk ? 'dk-win dk-oldform' : 'space-y-2'}>
          <div className="flex gap-1.5">
            {([
              { id: 'review', label: 'Live' },
              { id: 'all', label: 'All' },
            ] as { id: ProposalView; label: string }[]).map((v) => (
              <button
                key={v.id}
                onClick={() => setProposalView(v.id)}
                className={cn('rounded-lg border px-2.5 py-1.5 text-xs', colors.panelBorder)}
                style={proposalView === v.id ? { background: colors.accent, color: 'var(--bytelight-on-accent)' } : undefined}
              >
                {v.label}
              </button>
            ))}
          </div>
          <p className={cn('text-[10px]', colors.textMuted)}>
            What the Archivist has offered your companions. They file what belongs and the rest fades on its own. Nothing here needs you, but you can file or drop any of them yourself.
          </p>
          {proposalError && (
            <div className="p-2 rounded text-xs" style={{ backgroundColor: `${colors.accent}20`, color: colors.accent }}>
              {proposalError}
            </div>
          )}
          {proposals.length === 0 ? (
            <div className="text-center py-8 opacity-50">
              {proposalView === 'review' ? 'Nothing is being offered right now' : 'No proposals yet'}
            </div>
          ) : (
            <>
              {proposalsPage.visible.map((p) => {
                const open = p.status === 'pending' || p.status === 'faded';
                const fromDiet = (p.source_thread ?? '').startsWith('memory-diet:');
                return (
                  <div key={p.id} className={cn('p-3 rounded-lg border', colors.panelBorder, colors.panelBg)}>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      {scopeBadge(p.scope)}
                      <span className="text-xs font-medium">{p.label}</span>
                      <span className="text-[10px] opacity-60">
                        {fromDiet ? 'size review' : p.op === 'replace' ? 'correction' : 'new line'}
                      </span>
                      {p.status !== 'pending' && (
                        <span className="text-[10px] opacity-60 uppercase tracking-wide">
                          {p.status === 'faded' ? 'faded, nobody picked it up' : `${p.status}${p.resolved_by ? ` by ${p.resolved_by}` : ''}`}
                        </span>
                      )}
                    </div>
                    {p.op === 'replace' && p.old_text && !fromDiet && (
                      <div className="text-xs opacity-50 line-through whitespace-pre-wrap mb-1">{p.old_text}</div>
                    )}
                    <div className="text-sm whitespace-pre-wrap">
                      {fromDiet ? 'This block is over its size budget and needs a manual look.' : p.content}
                    </div>
                    <div className="text-[10px] opacity-40 mt-1">{sqliteDate(p.created_at).toLocaleString()}</div>
                    {open && (
                      <div className="flex gap-2 mt-2">
                        <button
                          onClick={() => handleDecide(p, 'approve')}
                          disabled={proposalBusy === p.id}
                          className="px-3 py-1.5 rounded text-xs font-medium bytelight-on-accent disabled:opacity-50 flex items-center gap-1"
                          style={{ background: colors.accent }}
                        >
                          <Check size={12} /> File it
                        </button>
                        <button
                          onClick={() => handleDecide(p, 'reject')}
                          disabled={proposalBusy === p.id}
                          className={cn('px-3 py-1.5 rounded text-xs font-medium border disabled:opacity-50 flex items-center gap-1', colors.panelBorder)}
                        >
                          <X size={12} /> Drop it
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              <Paginator page={proposalsPage.page} pageCount={proposalsPage.pageCount} onPage={proposalsPage.setPage} colors={colors} />
            </>
          )}
        </div>
      )}

      {/* Create new block */}
      {tab === 'create' && (
        <div className={desk ? 'dk-win dk-oldform' : cn('rounded-2xl border p-4 backdrop-blur-md space-y-4', colors.panelBg, colors.panelBorder)}>
          <div>
            <label className={cn('text-xs mb-1 block', colors.textMuted)}>Scope</label>
            <select
              value={newScope}
              onChange={(e) => setNewScope(e.target.value)}
              className={cn('w-full px-3 py-2 rounded-lg border bg-transparent text-sm', colors.panelBorder)}
            >
              {scopes.map((s) => (
                <option key={s} value={s}>{s === SHARED_SCOPE ? 'shared (all companions)' : s}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={cn('text-xs mb-1 block', colors.textMuted)}>Label (unique within scope)</label>
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. persona, human, status"
              className={cn('w-full px-3 py-2 rounded-lg border bg-transparent text-sm', colors.panelBorder)}
            />
          </div>
          <div>
            <label className={cn('text-xs mb-1 block', colors.textMuted)}>Description (optional)</label>
            <input
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="What this block is for"
              className={cn('w-full px-3 py-2 rounded-lg border bg-transparent text-sm', colors.panelBorder)}
            />
          </div>
          <div>
            <label className={cn('text-xs mb-1 block', colors.textMuted)}>Content</label>
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Block content..."
              className={cn('w-full px-3 py-2 rounded-lg border bg-transparent text-sm', colors.panelBorder)}
              rows={6}
            />
          </div>
          <button
            onClick={handleCreate}
            disabled={!newLabel.trim()}
            className="w-full px-4 py-2 rounded-lg text-sm font-medium bytelight-on-accent disabled:opacity-50"
            style={{ background: colors.accent }}
          >
            <Plus size={14} className="inline mr-1" /> Create Block
          </button>
        </div>
      )}

      {/* Operations (Letta-style) */}
      {tab === 'operations' && (
        <div className={desk ? 'dk-oldform dk-oldform-bare' : 'space-y-4'}>
          <div className={cn('rounded-2xl border p-3 backdrop-blur-md', colors.panelBg, colors.panelBorder)}>
            <label className={cn('text-xs mb-1 block', colors.textMuted)}>Target Block</label>
            <select
              value={opIndex}
              onChange={(e) => setOpIndex(e.target.value)}
              className={cn('w-full px-3 py-2 rounded-lg border bg-transparent text-sm', colors.panelBorder)}
            >
              <option value="">Select a block...</option>
              {blocks.map((b, i) => (
                <option key={blockKey(b)} value={String(i)}>{blockKey(b)}</option>
              ))}
            </select>
          </div>

          {opResult && (
            <div className="p-2 rounded text-xs" style={{ backgroundColor: `${colors.accent}20`, color: colors.accent }}>
              {opResult}
            </div>
          )}

          <div className={cn('p-3 rounded-lg border space-y-2', colors.panelBorder, colors.panelBg)}>
            <div className="text-xs font-medium opacity-70">Append</div>
            <textarea
              value={appendText}
              onChange={(e) => setAppendText(e.target.value)}
              placeholder="Text to append..."
              className="w-full p-2 rounded border bg-transparent text-sm"
              rows={2}
            />
            <button
              onClick={handleAppend}
              disabled={!opTarget || !appendText.trim()}
              className="px-3 py-1.5 rounded text-xs font-medium bytelight-on-accent disabled:opacity-50"
              style={{ background: colors.accent }}
            >
              Append
            </button>
          </div>

          <div className={cn('p-3 rounded-lg border space-y-2', colors.panelBorder, colors.panelBg)}>
            <div className="text-xs font-medium opacity-70">Replace</div>
            <input
              value={replaceOld}
              onChange={(e) => setReplaceOld(e.target.value)}
              placeholder="Text to find..."
              className="w-full p-2 rounded border bg-transparent text-sm"
            />
            <input
              value={replaceNew}
              onChange={(e) => setReplaceNew(e.target.value)}
              placeholder="Replace with..."
              className="w-full p-2 rounded border bg-transparent text-sm"
            />
            <button
              onClick={handleReplace}
              disabled={!opTarget || !replaceOld.trim()}
              className="px-3 py-1.5 rounded text-xs font-medium bytelight-on-accent disabled:opacity-50"
              style={{ background: colors.accent }}
            >
              Replace
            </button>
          </div>

          <div className={cn('p-3 rounded-lg border space-y-2', colors.panelBorder, colors.panelBg)}>
            <div className="text-xs font-medium opacity-70 flex items-center gap-1">
              <RotateCcw size={12} /> Rethink (Full Rewrite)
            </div>
            <textarea
              value={rethinkContent}
              onChange={(e) => setRethinkContent(e.target.value)}
              placeholder="Complete new content..."
              className="w-full p-2 rounded border bg-transparent text-sm"
              rows={4}
            />
            <button
              onClick={handleRethink}
              disabled={!opTarget || !rethinkContent.trim()}
              className="px-3 py-1.5 rounded text-xs font-medium bytelight-on-accent disabled:opacity-50"
              style={{ background: colors.accent }}
            >
              Rethink
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
