import { useCallback, useEffect, useState } from 'react';
import {
  WORKBOARD_DEFAULT_LIMITS, WorkboardNotInstalled, changeNote, listWorkboard, pinIdeas, unpinNote,
  type WorkboardLimits, type WorkboardNote, type WorkboardWhere,
} from '../bytelight/workboard';
import type { WorkboardDeskProps } from './WorkboardDesk';

const NOT_INSTALLED = "The board is built, but the house hasn't restarted since. Tap restart.exe, then come back.";
const said = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/** Everything the Workboard tab needs, loaded the first time the tab is opened. */
export function useWorkboard(open: boolean, names: Record<string, string>, ownerName: string): WorkboardDeskProps {
  const [notes, setNotes] = useState<WorkboardNote[] | null>(null);
  const [limits, setLimits] = useState<WorkboardLimits>(WORKBOARD_DEFAULT_LIMITS);
  const [quiet, setQuiet] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [pinning, setPinning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [moving, setMoving] = useState<WorkboardNote | null>(null);
  const [building, setBuilding] = useState<WorkboardNote | null>(null);
  const [unpinning, setUnpinning] = useState<WorkboardNote | null>(null);
  const [editing, setEditing] = useState<WorkboardNote | null>(null);
  const [editText, setEditText] = useState('');
  const [editDetail, setEditDetail] = useState('');

  const load = useCallback(async () => {
    try {
      const board = await listWorkboard();
      setNotes(board.notes); setLimits(board.limits); setQuiet(null);
    } catch (error) {
      setQuiet(error instanceof WorkboardNotInstalled ? NOT_INSTALLED : said(error, 'The board is not answering. Try again in a moment.'));
    }
  }, []);
  // Read again each time she turns to the board: one of us may have pinned
  // something from chat since she last looked.
  useEffect(() => { if (open) void load(); }, [open, load]);

  const swap = (note: WorkboardNote) => setNotes((now) => (now ?? []).map((n) => (n.id === note.id ? note : n)));

  const pin = async () => {
    if (pinning || !draft.trim()) return;
    setPinning(true);
    try {
      const pinned = await pinIdeas(draft);
      setNotes((now) => [...(now ?? []), ...pinned]);
      setDraft('');
    } catch (error) {
      // The draft stays in the slip: an idea is never lost to a bad signal.
      if (error instanceof WorkboardNotInstalled) setQuiet(NOT_INSTALLED);
      else setTrouble(said(error, 'The pin would not hold. Your idea is still in the slip.'));
    } finally { setPinning(false); }
  };

  const act = async (work: () => Promise<void>, close: () => void, fallback: string) => {
    if (busy) return;
    setBusy(true);
    try { await work(); close(); }
    catch (error) { close(); setTrouble(said(error, fallback)); }
    finally { setBusy(false); }
  };

  const moveTo = (where: WorkboardWhere) => {
    const note = moving;
    if (!note) return;
    void act(async () => swap(await changeNote(note.id, { where })), () => setMoving(null), 'That note would not move. It is where it was.');
  };
  const buildConfirm = () => {
    const note = building;
    if (!note) return;
    void act(async () => swap(await changeNote(note.id, { where: 'built' })), () => setBuilding(null), 'That note would not go on the shelf. It is where it was.');
  };
  const unpinConfirm = () => {
    const note = unpinning;
    if (!note) return;
    void act(async () => { await unpinNote(note.id); setNotes((now) => (now ?? []).filter((n) => n.id !== note.id)); }, () => setUnpinning(null), 'That note would not come down. It is still up.');
  };
  const editSave = () => {
    const note = editing;
    if (!note || !editText.trim()) return;
    void act(async () => swap(await changeNote(note.id, { text: editText.trim(), detail: editDetail.trim() })), () => setEditing(null), 'The rewrite did not stick. The note says what it said before.');
  };

  return {
    notes, limits, quiet, names, ownerName,
    draft, pinning, onDraft: setDraft, onPin: () => { void pin(); },
    busy, trouble, onClearTrouble: () => setTrouble(null),
    moving, onMove: setMoving, onMoveTo: moveTo,
    building, onBuild: setBuilding, onBuildConfirm: buildConfirm,
    unpinning, onUnpin: setUnpinning, onUnpinConfirm: unpinConfirm,
    editing, editText, editDetail,
    onEdit: (note) => { setEditing(note); setEditText(note?.text ?? ''); setEditDetail(note?.detail ?? ''); },
    onEditText: setEditText, onEditDetail: setEditDetail, onEditSave: editSave,
  };
}
