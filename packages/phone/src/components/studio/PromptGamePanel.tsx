import { useState } from 'react';
import { Copy, Dices, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { ThemeColors } from '../../lib/theme';
import { Button } from '../../ui';
import { copyStudioText } from './gallery-utils';
import { studioRequest } from './my-styles';

export function PromptGamePanel({ colors, styleId, onUse, open }: { colors: ThemeColors; styleId: string; onUse: (prompt: string) => void; /** Desktop look: shown already opened, inside its own window. */ open?: boolean }) {
  const [words, setWords] = useState(''), [prompts, setPrompts] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [copied, setCopied] = useState('');
  const copy = async (text: string, label: string) => { try { await copyStudioText(text); setCopied(label); } catch { setError('Clipboard unavailable. You can select and copy the prompt text.'); } };
  const generate = async () => { setBusy(true); setError(''); setCopied(''); try { const result = await studioRequest<{ prompts: string[] }>('prompt-game', 'POST', { words, styleId }); setPrompts(result.prompts); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  if (open) return <div className="dk-game">
    <p className="dk-sprompt dk-tx-hint">Random words in, three short prompts out. It reads your picked style for flavor and never changes it.</p>
    <div className="dk-lrow"><span className="dk-lkey">words</span><input className="dk-lfield" maxLength={4000} value={words} onChange={e => { setWords(e.target.value); setCopied(''); }} placeholder="celadon, lunaria, tarnished silver" aria-label="Random words" onKeyDown={e => { if (e.key === 'Enter' && !busy && words.trim()) void generate(); }} /></div>
    {error && <div className="dk-lerr" role="alert">{error}</div>}
    {prompts.map((prompt, i) => <div key={i} className="dk-game-card">
      <div className="dk-game-head"><b>prompt {i + 1}</b><span><button type="button" className="dk-jbtn" onClick={() => copy(prompt, String(i))}>{copied === String(i) ? 'copied' : 'copy'}</button><button type="button" className="dk-jbtn dk-game-use" onClick={() => onUse(prompt)}>use as scene</button></span></div>
      <textarea aria-label={`Prompt ${i + 1}`} rows={3} maxLength={650} value={prompt} onChange={e => { const text = e.target.value; setPrompts(current => current.map((p, n) => n === i ? text : p)); setCopied(''); }} className="dk-jbody dk-lpage dk-lpaper dk-game-paper" />
    </div>)}
    <div className="dk-ltools">{prompts.length === 3 ? <button type="button" className="dk-jbtn" onClick={() => copy(prompts.join('\n\n'), 'all')}>{copied === 'all' ? 'copied all three' : 'copy all three'}</button> : <span />}
      <button type="button" className="dk-lbig dk-ssmall" disabled={busy || !words.trim()} onClick={generate}>{busy ? 'DEALING…' : 'MAKE THREE ▸'}</button></div>
  </div>;
  return <details open={open || undefined} className={open ? 'dk-sgame' : cn('rounded-2xl border p-4 backdrop-blur-md', colors.panelBg, colors.panelBorder)}>
    <summary className="cursor-pointer font-semibold text-sm"><Dices className="inline h-4 w-4 mr-2" />Prompt Game</summary>
    <div className="space-y-3 mt-3"><p className={cn('text-xs', colors.textMuted)}>Random words → three short, distinct Midjourney-style prompts. No flags. Uses the selected written style as context; never changes it.</p>
      <label className="block text-xs font-medium">Random words<input className={cn('mt-1 w-full rounded-xl border p-3 text-sm', colors.panelBg, colors.panelBorder)} maxLength={4000} value={words} onChange={e => { setWords(e.target.value); setCopied(''); }} placeholder="e.g. celadon, lunaria, tarnished silver" onKeyDown={e => { if (e.key === 'Enter' && !busy && words.trim()) void generate(); }} /></label>
      <Button colors={colors} variant="primary" disabled={busy || !words.trim()} onClick={generate}>{busy && <Loader2 className="inline h-4 w-4 animate-spin mr-1" />}Make three prompts</Button>
      {error && <p role="alert" className="text-xs">{error}</p>}
      {prompts.map((prompt, i) => <div key={i} className={cn('rounded-xl border p-3 space-y-2', colors.panelBorder)}><label className="block text-xs font-medium">Prompt {i + 1}<textarea aria-label={`Prompt ${i + 1}`} rows={3} maxLength={650} value={prompt} onChange={e => { const text = e.target.value; setPrompts(current => current.map((p, n) => n === i ? text : p)); setCopied(''); }} className="mt-1 w-full resize-y rounded-lg bg-transparent p-1 text-sm leading-relaxed outline-none focus:ring-1 focus:ring-[var(--bytelight-accent)]" /></label><div className="flex gap-2"><Button colors={colors} onClick={() => copy(prompt, String(i))}><Copy className="inline h-3.5 w-3.5 mr-1" />{copied === String(i) ? 'Copied' : 'Copy'}</Button><Button colors={colors} onClick={() => onUse(prompt)}>Use as scene</Button></div></div>)}
      {prompts.length === 3 && <Button colors={colors} onClick={() => copy(prompts.join('\n\n'), 'all')}>{copied === 'all' ? 'Copied all three' : 'Copy all three'}</Button>}
    </div>
  </details>;
}
