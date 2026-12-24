import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { WorkbenchDesk } from './WorkbenchDesk';
import { useWorkboard } from './useWorkboard';
import { COMPANIONS } from '../lib/speaker-label';
import { saveToDevice } from '../lib/download';
import {
  WORKBENCH_DEFAULT_LIMITS, WorkbenchNotInstalled, benchSize, listWorkbench, setDownPiece, tossWorkbenchPiece,
  workbenchDownloadUrl, writeWorkbenchNote, type WorkbenchLimits, type WorkbenchPiece,
} from '../bytelight/workbench';

const NOT_INSTALLED = "The bench is built, but the house hasn't restarted since. Tap restart.exe, then come back.";

/** A file too big never leaves the phone: say so in the bench's own words. */
export function benchTooBig(file: { name: string; size: number }, maxBytes: number): string | null {
  if (file.size <= maxBytes) return null;
  return `${file.name} is ${benchSize(file.size)} and the bench holds ${Math.round(maxBytes / (1024 * 1024))} MB. Nothing was saved. Try a smaller export.`;
}

// workbench.exe: she sets a piece down at full size and we build with it.
// State and uploads live here; WorkbenchDesk draws.
export function WorkbenchApp({ onClose, ownerName = 'You' }: { onClose: () => void; ownerName?: string }) {
  const shell = React.useContext(DeskShellContext);
  const [pieces, setPieces] = useState<WorkbenchPiece[] | null>(null);
  const [limits, setLimits] = useState<WorkbenchLimits>(WORKBENCH_DEFAULT_LIMITS);
  const [quiet, setQuiet] = useState<string | null>(null);
  const [lengths, setLengths] = useState<Record<string, number>>({});
  const [landing, setLanding] = useState<{ name: string; percent: number; left: number } | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [viewing, setViewing] = useState<WorkbenchPiece | null>(null);
  const [taping, setTaping] = useState<WorkbenchPiece | null>(null);
  const [tapeDraft, setTapeDraft] = useState('');
  const [tapeBusy, setTapeBusy] = useState(false);
  const [tossing, setTossing] = useState<WorkbenchPiece | null>(null);
  const [tossBusy, setTossBusy] = useState(false);

  const names = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of COMPANIONS) if (!map[c.slug]) map[c.slug] = c.display_name;
    return map;
  }, []);

  // The plans side. It reads the board the first time she turns to it.
  const [tab, setTab] = useState<'bench' | 'board'>('bench');
  const board = useWorkboard(tab === 'board', names, ownerName);

  const load = useCallback(async () => {
    try {
      const bench = await listWorkbench();
      setPieces(bench.pieces); setLimits(bench.limits); setQuiet(null);
    } catch (error) {
      setQuiet(error instanceof WorkbenchNotInstalled ? NOT_INSTALLED : error instanceof Error ? error.message : 'The bench is not answering. Try again in a moment.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const pick = async (files: File[]) => {
    const problems: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const tooBig = benchTooBig(file, limits.maxBytes);
      if (tooBig) { problems.push(tooBig); continue; }
      setLanding({ name: file.name, percent: 0, left: files.length - i - 1 });
      try {
        const piece = await setDownPiece(file, (percent) => setLanding((now) => now && { ...now, percent }));
        setPieces((now) => [piece, ...(now ?? []).filter((p) => p.id !== piece.id)]);
      } catch (error) {
        if (error instanceof WorkbenchNotInstalled) { setQuiet(NOT_INSTALLED); break; }
        problems.push(error instanceof Error ? error.message : `${file.name} would not go up. Nothing was saved.`);
      }
    }
    setLanding(null);
    if (problems.length) setTrouble(problems.join(' '));
  };

  const saveTape = async () => {
    if (!taping || tapeBusy) return;
    setTapeBusy(true);
    try {
      const piece = await writeWorkbenchNote(taping.id, tapeDraft.trim());
      setPieces((now) => (now ?? []).map((p) => (p.id === piece.id ? piece : p)));
      setTaping(null);
    } catch (error) {
      setTaping(null);
      setTrouble(error instanceof Error ? error.message : 'The tape would not stick. Your note was not saved.');
    } finally { setTapeBusy(false); }
  };

  const confirmToss = async () => {
    if (!tossing || tossBusy) return;
    setTossBusy(true);
    try {
      await tossWorkbenchPiece(tossing.id);
      setPieces((now) => (now ?? []).filter((p) => p.id !== tossing.id));
      setTossing(null);
    } catch (error) {
      setTossing(null);
      setTrouble(error instanceof Error ? error.message : 'That piece would not come off the bench. It is still there.');
    } finally { setTossBusy(false); }
  };

  return (
    <motion.div className="dk dk-quests dk-bench-room absolute inset-0 z-40 flex flex-col" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}>
      <div className="dk-grid-paper" aria-hidden />
      <div className="dk-apps-scroll bytelight-app-body" data-desk="">
        <WorkbenchDesk
          tab={tab} onTab={setTab} board={board}
          onClose={onClose} pieces={pieces} limits={limits} quiet={quiet} names={names}
          lengths={lengths} onLength={(id, seconds) => setLengths((now) => (now[id] === seconds ? now : { ...now, [id]: seconds }))}
          landing={landing} trouble={trouble} onClearTrouble={() => setTrouble(null)} onPick={(files) => { void pick(files); }}
          viewing={viewing} onView={setViewing}
          taping={taping} tapeDraft={tapeDraft} tapeBusy={tapeBusy} onTapeDraft={setTapeDraft} onTapeSave={() => { void saveTape(); }}
          onTape={(piece) => { setTaping(piece); setTapeDraft(piece?.note ?? ''); }}
          tossing={tossing} tossBusy={tossBusy} onToss={setTossing} onTossConfirm={() => { void confirmToss(); }}
          onSave={(piece) => { void saveToDevice(workbenchDownloadUrl(piece), piece.name); }}
        />
      </div>
      {shell && <DeskTaskbar apps={shell.dockApps.slice(0, 4)} active={shell.active} onOpenApp={shell.onOpenApp} onStart={shell.onStart} onHome={shell.onHome} badge={shell.badge} />}
    </motion.div>
  );
}
