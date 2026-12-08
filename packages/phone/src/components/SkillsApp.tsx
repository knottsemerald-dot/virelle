import React, { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, Loader2 } from 'lucide-react';
import { AppShell } from './AppShell';
import { ThemeConfig } from '../lib/theme';
import { cn } from '../lib/utils';
import { apiFetch } from '../bytelight';
import { DeskWin, deskLookOn, deskSlug } from './DeskBits';

interface SkillsAppProps {
  onClose: () => void;
  themeConfig: ThemeConfig;
  themeMode: 'light' | 'dark';
  embedded?: boolean;
}

interface Skill {
  name: string;
  description: string;
}

export function SkillsApp({ onClose, themeConfig, themeMode, embedded }: SkillsAppProps) {
  const colors = themeConfig[themeMode];
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/skills');
      if (!res.ok) throw new Error('Failed to fetch skills');
      const data = await res.json();
      setSkills(data.skills || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load skills');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Desktop look, to her approved Agent drawing: every skill a file, opened in a crooked reader.
  const [reading, setReading] = useState<string | null>(null);
  if (deskLookOn()) {
    const open = skills.find((k) => k.name === reading) ?? null;
    return (
      <AppShell embedded={embedded} title="Skills" icon={Sparkles} onClose={onClose} themeConfig={themeConfig} themeMode={themeMode}>
        <DeskWin title="skills/" slot={3} right={<>{loading ? 'reading…' : `${skills.length} ${skills.length === 1 ? 'file' : 'files'}`} <button type="button" className="dk-qbar-link" aria-label="Refresh" onClick={() => load()}>↻</button></>}>
          {loading ? <p className="dk-bline">reading the shelf…</p>
            : error ? <p className="dk-bline" role="alert">{error}</p>
              : skills.length === 0 ? <p className="dk-bline">No skills found in the agent workspace.</p>
                : skills.map((skill, i) => (
                  <div key={skill.name} className="dk-sk-file">
                    <span className="dk-sk-doc" data-c={i % 4} aria-hidden>S</span>
                    <span className="dk-sk-name"><b>{deskSlug(skill.name, 40) || skill.name}.skill</b>{skill.description && <small>{skill.description}</small>}</span>
                    {skill.description && <button type="button" className="dk-jbtn" aria-expanded={reading === skill.name} onClick={() => setReading(reading === skill.name ? null : skill.name)}>{reading === skill.name ? 'close' : 'read ▸'}</button>}
                  </div>
                ))}
        </DeskWin>
        {open && (
          <DeskWin title={`${deskSlug(open.name, 30) || open.name}.skill`} tilt={0} slot={3} className="dk-bpop dk-sk-read" right={<button type="button" className="dk-apps-back" aria-label="Close" onClick={() => setReading(null)}>✕</button>}>
            <p className="dk-sk-text"><b>{open.name}</b>{open.description}</p>
          </DeskWin>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell
      embedded={embedded}
      title="Skills"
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
      {loading ? (
        <div className={cn('text-xs py-6 text-center', colors.textMuted)}>Loading skills…</div>
      ) : error ? (
        <div className="text-xs py-6 text-center" style={{ color: colors.accent, opacity: 0.8 }}>{error}</div>
      ) : skills.length === 0 ? (
        <div className={cn('text-xs py-6 text-center', colors.textMuted)}>No skills found in the agent workspace.</div>
      ) : (
        <div className="space-y-2">
          {skills.map((skill) => (
            <div
              key={skill.name}
              data-appearance-card=""
              className={cn('rounded-2xl border border-l-[3px] p-3', colors.panelBg, colors.panelBorder)}
              style={{ borderLeftColor: colors.accent }}
            >
              <div className={cn('text-sm font-semibold tracking-wide mb-1', colors.textMain)}>{skill.name}</div>
              {skill.description && (
                <p className={cn('text-xs leading-relaxed', colors.textMuted)}>{skill.description}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
