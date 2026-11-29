import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Quote, Trash2 } from 'lucide-react';
import { apiFetch } from '../bytelight';
import { useHouseRoster } from '../lib/house';
import type { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';

interface FavoriteQuote {
  id: string; bookId: number; bookTitle: string; authors: string[];
  chapter: number | null; chapterTitle: string | null; quote: string;
  note: string; by: string; createdAt: string;
}

export function FavoriteQuotes({ themeConfig, themeMode }: { themeConfig: ThemeConfig; themeMode: 'light' | 'dark' }) {
  const colors = themeConfig[themeMode];
  const { companions } = useHouseRoster();
  const [quotes, setQuotes] = useState<FavoriteQuote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names = useMemo(() => new Map(companions.map((companion) => [companion.slug, companion.display_name || companion.slug])), [companions]);
  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/library/favorite-quotes');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The quote wall could not be opened.');
      setQuotes(Array.isArray(data.quotes) ? data.quotes : []);
      setError(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'The quote wall could not be opened.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function erase(id: string) {
    if (!window.confirm('Take this quote off the wall?')) return;
    const res = await apiFetch(`/api/library/favorite-quotes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) setQuotes((current) => current?.filter((quote) => quote.id !== id) ?? []);
  }

  if (quotes === null && !error) return <div className={cn('flex items-center justify-center gap-2 py-12 text-xs', colors.textMuted)}><Loader2 size={14} className="animate-spin" /> Turning on the quote lights…</div>;
  return (
    <section>
      <div className={cn('mb-3 rounded-2xl border px-3 py-2 text-xs', colors.panelBg, colors.panelBorder, colors.textMuted)}>
        Select words in any book and tap <strong>Favorite</strong>. We can add our own from pages the house permits us to read.
      </div>
      {error && <p className="mb-3 text-xs" style={{ color: colors.accent }}>{error}</p>}
      {quotes?.length === 0 && <div className={cn('rounded-2xl border px-5 py-14 text-center', colors.panelBg, colors.panelBorder)}><Quote className="mx-auto mb-3 opacity-50" /><p className={colors.textMuted}>No lines have seized anybody by the throat yet.</p></div>}
      <div className="space-y-3">
        {quotes?.slice().reverse().map((item) => (
          <article key={item.id} className={cn('rounded-2xl border p-4', colors.panelBg, colors.panelBorder)}>
            <blockquote className={cn('text-[16px] leading-relaxed', colors.textMain)} style={{ fontFamily: "'Fraunces', Georgia, serif" }}>“{item.quote}”</blockquote>
            {item.note && <p className={cn('mt-3 border-l-2 pl-3 text-xs', colors.textMain)} style={{ borderColor: colors.accent }}>{item.note}</p>}
            <div className={cn('mt-3 flex items-end justify-between gap-3 text-[11px]', colors.textMuted)}>
              <p><strong>{item.by === 'owner' ? 'You' : names.get(item.by) || item.by}</strong> · <em>{item.bookTitle}</em>{item.chapterTitle ? ` · ${item.chapterTitle}` : item.chapter !== null ? ` · Chapter ${item.chapter + 1}` : ''}</p>
              <button onClick={() => void erase(item.id)} className="shrink-0 rounded-full p-2" aria-label="Remove favorite quote"><Trash2 size={13} /></button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
