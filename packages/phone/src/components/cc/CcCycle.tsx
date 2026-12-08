import React, { useEffect, useState } from 'react';
import { ThemeConfig } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { apiFetch } from '../../bytelight';
import { DeskWin, deskLookOn } from '../DeskBits';
import { FLOW_DROPS, cycleLengths, cycleRing, flowLit, periodDays, shortDay } from '../../lib/cc-desk';
import { todayYmd } from '../../lib/local-date';

const CC_API = '/api/cc';

// Cycle — translated whole from BL main's cc/cycle/+page.svelte: status card
// (phase badge, cycle day, on-period / next-period line, PMS flag), Start/End
// period + Log today, the daily log form (flow / energy / mood / notes),
// Predictions, History, Recent logs. Copy and phase colors verbatim.

interface CcSubPageProps {
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
}

// BL's phase-badge palette (cycle/+page.svelte <style>)
const PHASE_COLORS: Record<string, { bg: string; fg: string }> = {
  menstrual: { bg: 'rgba(224, 82, 82, 0.15)', fg: '#e05252' },
  follicular: { bg: 'rgba(110, 154, 168, 0.15)', fg: '#6e9aa8' },
  ovulation: { bg: 'rgba(212, 160, 48, 0.15)', fg: '#d4a030' },
  luteal: { bg: 'rgba(140, 120, 160, 0.15)', fg: '#8c78a0' },
};

const FLOW_OPTIONS = ['', 'none', 'spotting', 'light', 'medium', 'heavy'];

function daysLabel(n: number | undefined): string {
  if (n === undefined || n === null) return '—';
  return n === 1 ? '1 day' : `${n} days`;
}

export function CcCycle({ themeConfig, themeMode }: CcSubPageProps) {
  const colors = themeConfig[themeMode];
  const [status, setStatus] = useState<any>({});
  const [predict, setPredict] = useState<any>({});
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLog, setShowLog] = useState(false);
  const [logFlow, setLogFlow] = useState('');
  const [logMood, setLogMood] = useState('');
  const [logEnergy, setLogEnergy] = useState(0);
  const [logNotes, setLogNotes] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [sRes, pRes, hRes] = await Promise.all([
        apiFetch(`${CC_API}/cycle/status`),
        apiFetch(`${CC_API}/cycle/predict`),
        apiFetch(`${CC_API}/cycle/history`),
      ]);
      setStatus(await sRes.json());
      setPredict(await pRes.json());
      const hData = await hRes.json();
      setHistory(hData.cycles || []);
    } catch {
      /* quiet */
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startPeriod() {
    await apiFetch(`${CC_API}/cycle/period/start`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    await load();
  }
  async function endPeriod() {
    await apiFetch(`${CC_API}/cycle/period/end`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    await load();
  }
  async function logDaily() {
    await apiFetch(`${CC_API}/cycle/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flow: logFlow || undefined,
        mood: logMood || undefined,
        energy: logEnergy || undefined,
        notes: logNotes || undefined,
      }),
    });
    setShowLog(false);
    setLogFlow('');
    setLogMood('');
    setLogEnergy(0);
    setLogNotes('');
    await load();
  }

  const card = cn('rounded-2xl border p-4 space-y-3', colors.panelBg, colors.panelBorder);
  const sectionTitle = cn('text-[10px] font-bold uppercase tracking-[0.12em]', colors.textMuted);
  const input = cn('flex-1 rounded-lg border px-3 py-2 text-sm bg-transparent', colors.panelBorder, colors.textMain);
  const phase = PHASE_COLORS[status.phase] || { bg: 'rgba(127,127,127,0.15)', fg: undefined as unknown as string };
  const st = status.data ?? status; // route wraps in { ok, ... } sometimes

  // Desktop look (her approved drawing, 2026-12-07): a dial for where she is in the month.
  // Every save says what happened: a failure shows in uh_oh.txt, a success in a line on the window.
  const [asking, setAsking] = useState<null | 'start' | 'end'>(null);
  const [when, setWhen] = useState('');
  const [oops, setOops] = useState('');
  const [said, setSaid] = useState('');
  async function deskSend(path: string, body: Record<string, unknown>, done: string): Promise<boolean> {
    setOops('');
    setSaid('');
    try {
      const res = await apiFetch(`${CC_API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.ok === false) throw new Error(data?.error || `the house answered ${res.status}`);
      await load();
      setSaid(done);
      return true;
    } catch (err) {
      setOops(err instanceof Error ? err.message : 'the house did not answer');
      return false;
    }
  }
  if (deskLookOn()) {
    const day = todayYmd();
    const hasLog = Boolean(logFlow || logEnergy || logMood.trim() || logNotes.trim());
    const savePeriod = async () => {
      const date = when || day;
      const ok = asking === 'end'
        ? await deskSend('/cycle/period/end', { date }, `Period ended ${shortDay(date)}.`)
        : await deskSend('/cycle/period/start', { date }, `Period started ${shortDay(date)}.`);
      if (ok) setAsking(null);
    };
    const saveLog = async () => {
      // The phone's own date goes along, so an evening log lands on today and not on the house's tomorrow.
      const ok = await deskSend('/cycle/log', { date: day, flow: logFlow || undefined, mood: logMood.trim() || undefined, energy: logEnergy || undefined, notes: logNotes.trim() || undefined }, 'Today is logged.');
      if (!ok) return;
      setShowLog(false);
      setLogFlow('');
      setLogMood('');
      setLogEnergy(0);
      setLogNotes('');
    };
    // No cycle yet, or no real answer from the house: never draw a dial from missing numbers.
    const none = Boolean(status.noData || st.noData) || !Number.isFinite(Number(status.cycleDay));
    const ring = cycleRing(status.cycleDay, status.cycleLength, status.settings?.average_period_length);
    const [a, b, c] = ring.stops;
    const lengths = cycleLengths(history);
    const longest = Math.max(1, ...lengths.map((l) => l.days));
    const logs: any[] = status.recentLogs || [];
    const until = Number(status.daysUntilPeriod);
    return (
      <>
        <DeskWin title="cycle.exe" slot={0} right={loading ? 'reading…' : none ? 'no cycle yet' : `day ${status.cycleDay}`}>
          {loading ? <p className="dk-bline">Reading the dial…</p> : none ? (
            <p className="dk-bline">No cycle yet.<small>Tell it when your last period started, today or any day before, and the dial starts turning. You can log a day without that.</small></p>
          ) : (
            <>
              <div className="dk-cc-cyc">
                <div className="dk-cc-ring" role="img" aria-label={`Day ${status.cycleDay} of about ${ring.length}, ${status.phase}`} style={{ ['--a' as string]: `${a}%`, ['--b' as string]: `${b}%`, ['--c' as string]: `${c}%` }}>
                  <span><b>{status.cycleDay}</b><small>of about {ring.length}</small></span>
                  <i style={{ transform: `rotate(${ring.pin}deg) translateY(-52px)` }} aria-hidden />
                </div>
                <div className="dk-cc-side">
                  <b>{status.phase === 'menstrual' ? 'period' : status.phase}</b>
                  <span>{status.onPeriod
                    ? <>On your period since {shortDay(status.periodStarted)}.</>
                    : until < 0 ? <>Period expected about {daysLabel(-until)} ago.</>
                      : until === 0 ? <>Period expected about today.</>
                        : <>Next period in about {daysLabel(until)}.</>}</span>
                  {predict.inFertileWindow && <em className="dk-pill" data-on="">fertile window</em>}
                  {status.inPMSWindow && <em className="dk-pill" data-warn="">pms window</em>}
                </div>
              </div>
              <div className="dk-cc-key"><span><i className="dk-cc-dot" data-tone="hi" aria-hidden />period</span><span><i className="dk-cc-dot" data-tone="2" aria-hidden />follicular</span><span><i className="dk-cc-dot" data-tone="3" aria-hidden />ovulation</span><span><i className="dk-cc-dot" data-tone="1" aria-hidden />luteal</span></div>
            </>
          )}
          {!loading && said && <p className="dk-bline dk-lb-fine dk-cc-said" role="status">{said}</p>}
          {!loading && (
            <div className="dk-ltools dk-ltools-top">
              <button type="button" className="dk-jbtn" aria-expanded={showLog} onClick={() => { setShowLog(!showLog); setAsking(null); }}>log today</button>
              <button type="button" className="dk-lbig" aria-expanded={asking !== null} onClick={() => { setWhen(day); setAsking(asking ? null : status.onPeriod && !none ? 'end' : 'start'); setShowLog(false); }}>{status.onPeriod && !none ? 'PERIOD ENDED' : 'PERIOD STARTED'}</button>
            </div>
          )}
        </DeskWin>

        {oops && (
          <DeskWin title="uh_oh.txt" tilt={1} className="dk-bpop dk-bpop-right dk-cc-pop" style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }} right={<button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setOops('')}>✕</button>}>
            <p className="dk-bline" role="alert">That did not save.<small>{oops}</small></p>
          </DeskWin>
        )}

        {asking && (
          <DeskWin title={asking === 'end' ? 'period_ended.txt' : 'period_started.txt'} tilt={1} slot={0} className="dk-bpop dk-bpop-right dk-cc-pop" right={<button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setAsking(null)}>✕</button>}>
            <div className="dk-lrow"><span className="dk-cc-lab">{asking === 'end' ? 'it ended on' : 'it started on'}</span><input type="date" className="dk-ldate dk-cc-date" value={when} max={day} onChange={(e) => setWhen(e.target.value)} aria-label="The day" /><button type="button" className="dk-lchip" data-on={when === day || undefined} onClick={() => setWhen(day)}>today</button></div>
            <div className="dk-ltools"><button type="button" className="dk-jbtn" onClick={() => setAsking(null)}>cancel</button><button type="button" className="dk-lbig" disabled={!when} onClick={savePeriod}>{asking === 'end' ? 'SAVE THE END ▸' : 'START THE DIAL ▸'}</button></div>
          </DeskWin>
        )}

        {showLog && (
          <DeskWin title="today.log" tilt={0} slot={3} className="dk-bpop dk-cc-pop" right={<button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setShowLog(false)}>✕</button>}>
            <div className="dk-lrow">
              <span className="dk-cc-lab">flow</span>
              <span className="dk-cc-drops" role="group" aria-label="Flow">{FLOW_DROPS.map((f, i) => <button key={f} type="button" data-lit={i < flowLit(logFlow) || undefined} aria-label={f} aria-pressed={logFlow === f} onClick={() => setLogFlow(logFlow === f ? '' : f)} />)}</span>
              <span className="dk-cc-val">{flowLit(logFlow) > 0 ? logFlow : ''}</span>
              <button type="button" className="dk-lchip" data-on={logFlow === 'none' || undefined} aria-pressed={logFlow === 'none'} onClick={() => setLogFlow(logFlow === 'none' ? '' : 'none')}>none</button>
            </div>
            <div className="dk-lrow">
              <span className="dk-cc-lab">energy</span>
              <span className="dk-cc-nrg" role="group" aria-label="Energy, one to five">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" data-lit={n <= logEnergy || undefined} aria-label={`${n}`} aria-pressed={logEnergy === n} onClick={() => setLogEnergy(logEnergy === n ? 0 : n)} />)}</span>
              <span className="dk-cc-val">{logEnergy > 0 ? `${logEnergy} of 5` : ''}</span>
            </div>
            <div className="dk-lrow"><span className="dk-cc-lab">mood</span><input className="dk-lfield" placeholder="How are you feeling?" value={logMood} onChange={(e) => setLogMood(e.target.value)} aria-label="Mood" /></div>
            <textarea className="dk-lb-ruled dk-cc-notes" rows={3} placeholder="Anything else…" value={logNotes} onChange={(e) => setLogNotes(e.target.value)} aria-label="Notes" />
            <div className="dk-ltools dk-ltools-top"><button type="button" className="dk-jbtn" onClick={() => setShowLog(false)}>cancel</button><button type="button" className="dk-lbig" disabled={!hasLog} onClick={saveLog}>SAVE THE DAY ▸</button></div>
          </DeskWin>
        )}

        {!loading && predict.nextPeriod && (
          <DeskWin title="predictions.txt" slot={1} right="best guesses">
            <div className="dk-cc-tiles">
              <div><span>next period</span><b>{shortDay(predict.nextPeriod)}</b></div>
              <div><span>ovulation</span><b>{shortDay(predict.ovulation)}</b></div>
              <div><span>fertile window</span><b>{predict.fertileWindow ? `${shortDay(predict.fertileWindow.start)} – ${shortDay(predict.fertileWindow.end)}` : '—'}</b></div>
              <div><span>pms window</span><b>{predict.pmsWindow ? `${shortDay(predict.pmsWindow.start)} – ${shortDay(predict.pmsWindow.end)}` : '—'}</b></div>
            </div>
          </DeskWin>
        )}

        {!loading && history.length > 0 && (
          <DeskWin title="history.csv" slot={2} right={lengths.length > 0 ? `last ${lengths.length} ${lengths.length === 1 ? 'cycle' : 'cycles'}` : `${history.length} logged`}>
            {lengths.length > 0 && <div className="dk-cc-bars" role="img" aria-label={`Cycle lengths in days: ${lengths.map((l) => l.days).join(', ')}`}>{lengths.map((l) => <i key={l.from} style={{ height: `${Math.round((l.days / longest) * 100)}%` }}>{l.days}</i>)}</div>}
            {history.map((cycle, i) => {
              const days = periodDays(cycle.start_date, cycle.end_date);
              return <div key={i} className="dk-kv"><span>{shortDay(cycle.start_date)} – {cycle.end_date ? shortDay(cycle.end_date) : 'still going'}</span><span>{days ? `${days} ${days === 1 ? 'day' : 'days'} of period` : 'now'}</span></div>;
            })}
          </DeskWin>
        )}

        {!loading && logs.length > 0 && (
          <DeskWin title="days_logged/" slot={4} right="newest first">
            {logs.map((log, i) => (
              <div key={i} className="dk-cc-logrow">
                <b>{shortDay(log.date)}</b>
                {log.flow && <em className="dk-pill">{log.flow}</em>}
                {log.energy ? <span className="dk-cc-nrg" data-small="" role="img" aria-label={`energy ${log.energy} of 5`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} data-lit={n <= log.energy || undefined} />)}</span> : null}
                {log.mood && <span className="dk-cc-mood">{log.mood}</span>}
              </div>
            ))}
          </DeskWin>
        )}
      </>
    );
  }

  if (loading) {
    return <div className={cn('py-10 text-center text-xs', colors.textMuted)}>Loading…</div>;
  }

  if (status.noData || st.noData) {
    return (
      <div className={cn('flex flex-col items-center gap-3 py-10 text-center', colors.textMuted)}>
        <p className="text-sm">No cycle data yet</p>
        <button onClick={startPeriod} className="bytelight-on-accent rounded-full px-4 py-2 text-xs font-bold" style={{ background: colors.accent }}>
          Log period start
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Status */}
      <div data-appearance-card="" className={card}>
        <div className="flex items-center gap-4">
          <span
            className="flex min-h-[36px] shrink-0 items-center rounded-[22px] px-4 py-2 text-sm font-semibold capitalize"
            style={{ background: phase.bg, color: phase.fg }}
          >
            {status.phase}
          </span>
          <div className="flex flex-col">
            <span className={cn('text-xl font-bold', colors.textMain)}>Day {status.cycleDay}</span>
            <span className={cn('text-sm', colors.textMuted)}>
              {status.onPeriod
                ? <>On period (started {status.periodStarted})</>
                : <>Next period in ~{daysLabel(status.daysUntilPeriod)}</>}
            </span>
            {status.inPMSWindow && (
              <span className="mt-0.5 text-xs font-semibold" style={{ color: '#e05252' }}>PMS window</span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {status.onPeriod ? (
            <button onClick={endPeriod} className="bytelight-on-accent rounded-full px-4 py-2 text-xs font-bold" style={{ background: colors.accent }}>
              End period
            </button>
          ) : (
            <button onClick={startPeriod} className="bytelight-on-accent rounded-full px-4 py-2 text-xs font-bold" style={{ background: colors.accent }}>
              Start period
            </button>
          )}
          <button
            onClick={() => setShowLog(!showLog)}
            className={cn('rounded-full border px-4 py-2 text-xs font-bold', colors.panelBorder, colors.textMain)}
          >
            Log today
          </button>
        </div>
      </div>

      {/* Daily log form */}
      {showLog && (
        <div data-appearance-card="" className={card}>
          <label className="flex items-center gap-3">
            <span className={cn('min-w-[4rem] shrink-0 text-sm', colors.textMuted)}>Flow</span>
            <select value={logFlow} onChange={(e) => setLogFlow(e.target.value)} className={input}>
              {FLOW_OPTIONS.map((f) => (
                <option key={f} value={f}>{f === '' ? '--' : f.charAt(0).toUpperCase() + f.slice(1)}</option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-3">
            <span className={cn('min-w-[4rem] shrink-0 text-sm', colors.textMuted)}>Energy</span>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setLogEnergy(logEnergy === n ? 0 : n)}
                  className={cn('h-7 w-7 rounded-full border text-xs font-bold transition-all', colors.panelBorder, n <= logEnergy ? 'bytelight-on-accent' : colors.textMuted)}
                  style={n <= logEnergy ? { background: colors.accent } : undefined}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-3">
            <span className={cn('min-w-[4rem] shrink-0 text-sm', colors.textMuted)}>Mood</span>
            <input type="text" value={logMood} onChange={(e) => setLogMood(e.target.value)} className={input} placeholder="How are you feeling?" />
          </label>
          <label className="flex items-center gap-3">
            <span className={cn('min-w-[4rem] shrink-0 text-sm', colors.textMuted)}>Notes</span>
            <input type="text" value={logNotes} onChange={(e) => setLogNotes(e.target.value)} className={input} placeholder="Anything else..." />
          </label>
          <div className="flex justify-end">
            <button onClick={logDaily} className="bytelight-on-accent rounded-full px-4 py-2 text-xs font-bold" style={{ background: colors.accent }}>
              Save
            </button>
          </div>
        </div>
      )}

      {/* Predictions */}
      {predict.nextPeriod && (
        <div data-appearance-card="" className={card}>
          <span className={sectionTitle}>Predictions</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Next period', predict.nextPeriod],
              ['Ovulation', predict.ovulation],
              ['Fertile window', predict.fertileWindow ? `${predict.fertileWindow.start} - ${predict.fertileWindow.end}` : '—'],
              ['PMS window', predict.pmsWindow ? `${predict.pmsWindow.start} - ${predict.pmsWindow.end}` : '—'],
            ].map(([label, value]) => (
              <div key={label as string} className={cn('flex flex-col rounded-lg border p-3 text-sm', colors.panelBorder)}>
                <span className={cn('mb-1 text-[10px] uppercase', colors.textMuted)}>{label}</span>
                <span className={colors.textMain}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div data-appearance-card="" className={card}>
          <span className={sectionTitle}>History</span>
          {history.map((cycle, i) => (
            <div key={i} className={cn('flex justify-between border-b py-2 text-sm last:border-b-0', colors.panelBorder, colors.textMain)}>
              <span>{cycle.start_date} - {cycle.end_date || 'ongoing'}</span>
              {cycle.end_date && (
                <span className={cn('text-sm', colors.textMuted)}>
                  {Math.round((new Date(cycle.end_date).getTime() - new Date(cycle.start_date).getTime()) / 86400000) + 1}d
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Recent logs */}
      {status.recentLogs?.length > 0 && (
        <div data-appearance-card="" className={card}>
          <span className={sectionTitle}>Recent logs</span>
          {status.recentLogs.map((log: any, i: number) => (
            <div key={i} className="flex items-center gap-3 py-2 text-sm">
              <span className={cn('min-w-[5.5rem] shrink-0', colors.textMuted)}>{log.date}</span>
              {log.flow && (
                <span className={cn('rounded-full border px-2 py-0.5 text-xs', colors.panelBorder, colors.textMain)}>{log.flow}</span>
              )}
              {log.energy ? <span className={cn('rounded px-2 py-0.5 text-xs', colors.textMuted)}>energy: {log.energy}</span> : null}
              {log.mood && <span className={cn('rounded px-2 py-0.5 text-xs', colors.textMuted)}>{log.mood}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
