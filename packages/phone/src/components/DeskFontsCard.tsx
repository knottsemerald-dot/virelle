// fonts.cfg (her ask, 2026-12-06): the font drawer, simplified and drawn in the
// Desktop look. Two picks (title, text) from one list of every font she has,
// two sizes, one upload, one reset. Lettering color is the ink, so the old
// color pickers, message/code fonts and tagging are not shown here; whatever
// she set before stays in effect until she presses reset.
import React, { useEffect, useRef, useState } from 'react';
import type { AppTheme } from '../types';
import { BUILTIN_FONTS, DEFAULT_TEXT, effectiveType, isFontFile, type TypeSettings } from '../lib/fonts';
import { useUserFonts } from '../lib/font-store';
import { fontStack } from '../lib/theme';
import { deleteThemeAsset, listThemeAssets, uploadThemeAsset, type ThemeAsset } from '../bytelight/theme-assets';
import { collectThemeAssetIds } from '@bytelight/shared';
import { haptic } from '../lib/utils';
import { DeskSlider } from './DesktopLookCard';
import { desktopTextScale, desktopTitleScale } from '../lib/desktop-look';

type Role = 'title' | 'text';
const SLOT: Record<Role, 'heading' | 'body'> = { title: 'heading', text: 'body' };
const safeFace = (a: ThemeAsset) => /^ThemeFont_[A-Za-z0-9_]+$/.test(a.fontFamily || '') && /^\/api\/theme-assets\/[A-Za-z0-9_-]+\/file$/.test(a.url);
/** "My_Font-Bold.ttf" reads as "My Font Bold" on its chip. */
export const fontLabel = (name: string): string => name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'font';

export function DeskFontsCard({ theme, legacySystemFont, onThemeChange }: { theme: AppTheme; legacySystemFont?: string | null; onThemeChange: (patch: Partial<AppTheme>) => void }) {
  const deviceFonts = useUserFonts();
  const [assets, setAssets] = useState<ThemeAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    let live = true;
    listThemeAssets().then((all) => { if (live) setAssets(all.filter((a) => a.kind === 'font')); }).catch(() => { if (live) setNote('Could not load your font library. Close this drawer and open it again.'); });
    return () => { live = false; };
  }, []);

  const t = effectiveType(theme.type, theme.typography, legacySystemFont);
  const typo = theme.appearance?.typography;
  const withTypo = (typography: NonNullable<typeof typo>) => ({ ...theme.appearance, version: 1 as const, typography });

  const pickFamily = (role: Role, family: string | null) => {
    haptic(35);
    const slot = SLOT[role];
    onThemeChange({ type: { ...t, [role]: family } as TypeSettings, appearance: withTypo({ ...typo, [slot]: { ...typo?.[slot], assetId: undefined, font: undefined } }) });
  };
  const pickAsset = async (role: Role, asset: ThemeAsset) => {
    haptic(35);
    setNote('');
    try {
      if (typeof FontFace === 'undefined' || !asset.fontFamily) throw new Error('no FontFace');
      document.fonts.add(await new FontFace(asset.fontFamily, `url(${JSON.stringify(asset.url)})`).load());
    } catch {
      setNote(`${fontLabel(asset.name)} is in your library, but this phone could not load it. Your font is unchanged.`);
      return;
    }
    const slot = SLOT[role];
    onThemeChange({ appearance: withTypo({ ...typo, [slot]: { ...typo?.[slot], assetId: asset.id } }) });
  };
  // Sizes are a percent of the house's own sizes, so every window, button and message follows.
  const setScale = (key: 'titleScale' | 'textScale', value: number) => {
    const slot = key === 'titleScale' ? 'title' : 'body';
    const stale = typo?.[slot]?.size !== undefined;
    onThemeChange({ desktopLook: { ...theme.desktopLook, [key]: value === 100 ? undefined : value }, ...(stale ? { appearance: withTypo({ ...typo, [slot]: { ...typo?.[slot], size: undefined } }) } : {}) });
  };

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || busy) return;
    setBusy(true);
    setNote('');
    const added: string[] = [];
    const problems: string[] = [];
    for (const file of files) {
      if (!isFontFile(file.name)) { problems.push(`${file.name} isn't a font file (.ttf, .otf, .woff, .woff2).`); continue; }
      try {
        const asset = await uploadThemeAsset(file, 'font');
        setAssets((cur) => [...cur.filter((a) => a.id !== asset.id), asset]);
        added.push(fontLabel(asset.name));
      } catch (cause) {
        problems.push(`${file.name}: ${cause instanceof Error ? cause.message : 'upload failed'}.`);
      }
    }
    setBusy(false);
    setNote([added.length ? `Added ${added.join(', ')}. Tap it in a list above to wear it.` : '', ...problems].filter(Boolean).join(' '));
  };

  const remove = async (asset: ThemeAsset) => {
    if (busy) return;
    const label = fontLabel(asset.name);
    if (collectThemeAssetIds(theme.appearance).includes(asset.id)) { setNote(`${label} is being worn right now. Pick a different font first, then remove it.`); return; }
    if (!window.confirm(`Remove "${label}" from your font library? Saved looks that use it are protected.`)) return;
    setBusy(true);
    setNote('');
    try {
      await deleteThemeAsset(asset.id);
      setAssets((cur) => cur.filter((a) => a.id !== asset.id));
      setNote(`Removed ${label}.`);
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : `${label} could not be removed.`);
    }
    setBusy(false);
  };

  const chips = (role: Role) => {
    const slot = SLOT[role];
    const assetOn = typo?.[slot]?.assetId;
    const picked = assetOn ? null : t[role] ?? null;
    const builtin = BUILTIN_FONTS.filter((f) => f.roles.includes(role)).map((f) => f.family);
    const mine = deviceFonts.map((f) => f.family).filter((f) => !builtin.includes(f));
    const families = role === 'text' ? [DEFAULT_TEXT, ...builtin.filter((f) => f !== DEFAULT_TEXT), ...mine] : [...builtin, ...mine];
    const isDefault = !assetOn && !picked;
    return (
      <div className="dk-fchips" role="group" aria-label={`${role} font`}>
        {role === 'title' && <button type="button" className="dk-fchip" aria-pressed={isDefault} onClick={() => pickFamily(role, null)}>default</button>}
        {families.map((f) => {
          const on = !assetOn && (picked === f || (role === 'text' && isDefault && f === DEFAULT_TEXT));
          return <button key={f} type="button" className="dk-fchip" aria-pressed={on} style={{ fontFamily: fontStack(f) }} onClick={() => pickFamily(role, role === 'text' && f === DEFAULT_TEXT ? null : f)}>{f}</button>;
        })}
        {assets.map((a) => (
          <button key={a.id} type="button" className="dk-fchip" aria-pressed={assetOn === a.id} style={{ fontFamily: a.fontFamily ? `"${a.fontFamily}"` : undefined }} onClick={() => void pickAsset(role, a)}>{fontLabel(a.name)}</button>
        ))}
      </div>
    );
  };

  const titleSize = desktopTitleScale(theme.desktopLook);
  const textSize = desktopTextScale(theme.desktopLook);
  return (
    <div className="dk-cfg" data-desk="">
      <style>{assets.filter(safeFace).map((a) => `@font-face{font-family:"${a.fontFamily}";src:url("${a.url}");font-display:swap}`).join('')}</style>
      <div className="dk-srow"><div><span>Title font</span><small>window names, headings, buttons</small></div></div>
      {chips('title')}
      <div className="dk-srow"><div><span>Text font</span><small>everything you read</small></div></div>
      {chips('text')}
      <div className="dk-srow"><span>Title size</span><DeskSlider label="Title size" value={titleSize} min={80} max={160} step={5} onChange={(v) => setScale('titleScale', v)} /><em>{titleSize}%</em></div>
      <div className="dk-srow"><span>Text size</span><DeskSlider label="Text size" value={textSize} min={80} max={140} step={5} onChange={(v) => setScale('textScale', v)} /><em>{textSize}%</em></div>
      <div className="dk-srow">
        <div><span>Add a font</span><small>.ttf, .otf, .woff or .woff2. It joins both lists.</small></div>
        <button type="button" className="dk-sreset" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'adding…' : 'upload'}</button>
        <input ref={fileRef} type="file" multiple hidden accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" aria-label="Upload a font" onChange={upload} />
      </div>
      {assets.length > 0 && (
        <div className="dk-srow">
          <div><span>Remove a font</span><small>{removing ? 'tap one to take it out of your library' : 'only the ones you uploaded'}</small></div>
          <button type="button" className="dk-sreset" onClick={() => setRemoving((r) => !r)}>{removing ? 'done' : 'choose'}</button>
        </div>
      )}
      {removing && (
        <div className="dk-fchips" role="group" aria-label="Remove a font">
          {assets.map((a) => <button key={a.id} type="button" className="dk-fchip" disabled={busy} style={{ fontFamily: a.fontFamily ? `"${a.fontFamily}"` : undefined }} onClick={() => void remove(a)}>{fontLabel(a.name)} ✕</button>)}
        </div>
      )}
      {note && <p className="dk-set-hint" role="status">{note}</p>}
      <div className="dk-srow">
        <div><span>Fonts</span><small>back to the house fonts and sizes. Your uploaded fonts stay in the library.</small></div>
        <button type="button" className="dk-sreset" onClick={() => onThemeChange({ type: {}, typography: null, appearance: { ...theme.appearance, version: 1, typography: undefined }, desktopLook: { ...theme.desktopLook, textScale: undefined, titleScale: undefined } })}>reset</button>
      </div>
    </div>
  );
}
