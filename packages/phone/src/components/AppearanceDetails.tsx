import React, { useEffect, useMemo, useState } from 'react';
import { collectThemeAssetIds, normalizeThemeAppearance, type AppearanceSurface, type ThemeAppearance, type AppearanceControlState } from '@bytelight/shared';
import type { AppTheme } from '../types';
import type { ThemeColors } from '../lib/theme';
import type { VoiceCompanion } from '../lib/voices';
import { APPEARANCE_SECTIONS } from '../lib/apps';
import { cn } from '../lib/utils';
import { listThemeAssets, type ThemeAsset } from '../bytelight/theme-assets';
import { AppearanceFields, SurfaceAppearanceEditor, TextAppearanceEditor, appearanceBoolean as bool, appearanceChoice as choice, appearanceColor as color, appearanceNumber as num } from './AppearanceFields';
import { ThemeAssetPicker } from './ThemeAssetPicker';
function targetSurface(appearance: ThemeAppearance, target: string): AppearanceSurface {
  if (target === 'cards') return appearance.cards || {};
  if (target === 'buttons' || target === 'tabs') return appearance.controls?.[target] || {};
  const state = /^(buttonState|tabState):(hover|pressed|selected|disabled)$/.exec(target);
  if (state) return appearance.controls?.[state[1] === 'buttonState' ? 'buttonStates' : 'tabStates']?.[state[2] as AppearanceControlState] || {};
  if (target.startsWith('section:')) return appearance.sectionOverrides?.[target.slice(8)] || {};
  if (target === 'chat:defaults' || target === 'chat:user') return appearance.chat?.[target.slice(5) as 'defaults' | 'user'] || {};
  if (target.startsWith('companion:')) return appearance.chat?.companions?.[target.slice(10)] || {};
  return {};
}
function replaceSurface(appearance: ThemeAppearance, target: string, value: AppearanceSurface | undefined): ThemeAppearance {
  if (target === 'cards') return { ...appearance, cards: value };
  if (target === 'buttons' || target === 'tabs') return { ...appearance, controls: { ...appearance.controls, [target]: value } };
  const state = /^(buttonState|tabState):(hover|pressed|selected|disabled)$/.exec(target);
  if (state) {
    const key = state[1] === 'buttonState' ? 'buttonStates' : 'tabStates';
    return { ...appearance, controls: { ...appearance.controls, [key]: { ...appearance.controls?.[key], [state[2]]: value } } };
  }
  if (target.startsWith('section:')) return { ...appearance, sectionOverrides: { ...appearance.sectionOverrides, [target.slice(8)]: value } };
  if (target === 'chat:defaults' || target === 'chat:user') return { ...appearance, chat: { ...appearance.chat, [target.slice(5)]: value } };
  if (target.startsWith('companion:')) return { ...appearance, chat: { ...appearance.chat, companions: { ...appearance.chat?.companions, [target.slice(10)]: value } } };
  return appearance;
}

type Category = 'surfaces' | 'bubbles' | 'type' | 'wallpaper' | 'motion' | 'details';
interface Props {
 theme: AppTheme; colors: ThemeColors; companions: VoiceCompanion[];
 category: Category; onThemeChange: (patch: Partial<AppTheme>) => void;
}
export function AppearanceDetails({theme, colors, companions, category, onThemeChange}: Props) {
 const choices: Record<Category, [string,string][]> = {
  surfaces: [['cards','All cards'], ...APPEARANCE_SECTIONS.map(s => ['section:'+s.id,s.name] as [string,string]), ['buttons','Buttons'], ['tabs','Tabs']],
  bubbles: [['chat:defaults','All messages'],['chat:user','Your messages'], ...companions.map(c => ['companion:'+c.slug,c.display_name] as [string,string])],
  type: [['type:heading','Headings'],['type:body','Body text'],['type:mono','Code']],
  wallpaper: [['wallpaper','Wallpaper']],
  motion: [['motion','Motion']],
  details: [['icons','Icons'],['details','Dividers & highlights']]
 };
 const [target,setTarget] = useState(choices[category][0][0]);
 const [assets,setAssets] = useState<ThemeAsset[]>([]);
 const [error,setError] = useState('');
 useEffect(() => {
  let cancelled=false;
  listThemeAssets().then(items=>{if(!cancelled)setAssets(items)}).catch(()=>{if(!cancelled)setError('Could not load image library. Existing settings are unchanged.')});
  return ()=>{cancelled=true};
 },[]);
 const appearance=useMemo(()=>normalizeThemeAppearance(theme.appearance),[theme.appearance]);
 const protectedIds=useMemo(()=>collectThemeAssetIds(appearance),[appearance]);
 const library={colors,assets,onAssetsChange:setAssets,protectedIds};
 const button=cn('rounded-xl border px-3 py-2 text-xs',colors.panelBorder,colors.textMain);
 const editAppearance=(change:(current:ThemeAppearance)=>ThemeAppearance) =>
  onThemeChange({ appearance: normalizeThemeAppearance(change(appearance)) });
 const bubble=target.startsWith('chat:') || target.startsWith('companion:');
 const surface=['cards','buttons','tabs'].includes(target)||target.startsWith('section:')||bubble;
 return <div data-theme-editor="" className="space-y-4">
  {error && <p role="alert" className="text-xs text-amber-400">{error}</p>}
  {choices[category].length>1 && <label className={cn('block space-y-2 text-xs',colors.textMain)}>
   <span>Customize</span>
   <select aria-label={category+' target'} value={target} onChange={event=>setTarget(event.target.value)} className={cn('w-full rounded-xl border bg-transparent p-3',colors.panelBorder)}>
    {choices[category].map(([value,label])=><option key={value} value={value}>{label}</option>)}
   </select>
  </label>}
      {surface && <>
        <button type="button" className={button} onClick={() => editAppearance((current) => replaceSurface(current, target, undefined))}>Reset this section</button>
        <SurfaceAppearanceEditor key={target} {...library} value={targetSurface(appearance, target)} bubble={bubble}
          onChange={(next) => editAppearance((current) => replaceSurface(current, target, next))} />
      </>}
      {target.startsWith('type:') && <TextAppearanceEditor key={target} {...library} value={appearance.typography?.[target.slice(5) as 'heading' | 'body' | 'mono'] || {}}
        onChange={(next) => editAppearance((current) => ({ ...current, typography: { ...current.typography, [target.slice(5)]: next } }))} />}
      {target === 'wallpaper' && <div className="space-y-4">
        <ThemeAssetPicker {...library} kind="image" label="Wallpaper from library" value={appearance.wallpaper?.assetId}
          onChange={(assetId) => editAppearance((current) => ({ ...current, wallpaper: { ...current.wallpaper, assetId } }))} />
        <AppearanceFields colors={colors} value={appearance.wallpaper || {}} onChange={(next) => editAppearance((current) => ({ ...current, wallpaper: next }))} fields={[
          num('opacity', 'Opacity', 0, 100, 80, 1, '%'), num('blur', 'Blur', 0, 40, 0, 1, 'px'), num('dim', 'Dim', 0, 100, 0, 1, '%'), num('zoom', 'Zoom', 50, 300, 100, 5, '%'), num('positionX', 'Horizontal position', 0, 100, 50, 1, '%'), num('positionY', 'Vertical position', 0, 100, 50, 1, '%'), choice('fit', 'Image fit', ['cover', 'contain', 'stretch']), choice('repeat', 'Repeat', ['none', 'repeat', 'repeat-x', 'repeat-y']), choice('blend', 'Blend', ['normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light']), color('colorWash.color', 'Color wash'), num('colorWash.opacity', 'Wash opacity', 0, 100, 0, 1, '%'), num('slideshowInterval', 'Slideshow interval', 2, 120, 10, 1, 'sec'), num('transitionDuration', 'Crossfade duration', 0, 5, 0.5, 0.1, 'sec'),
        ]} />
      </div>}
      {target === 'motion' && <AppearanceFields colors={colors} value={appearance.motion || {}} onChange={(next) => editAppearance((current) => ({ ...current, motion: next }))} fields={[
        bool('enabled', 'Animations enabled'), num('scale', 'Motion scale', 0, 200, 100, 5, '%'), num('duration', 'Transition duration', 0, 2000, 200, 25, 'ms'), bool('reduceMotion', 'Reduce motion'), bool('hover', 'Hover movement'), bool('press', 'Press movement'), bool('entrance', 'Message entrance'), bool('wallpaper', 'Wallpaper animation'),
      ]} />}
      {target === 'icons' && <><ThemeAssetPicker {...library} kind="image" label="Icon overlay" value={appearance.controls?.icons?.overlay?.assetId} onChange={(assetId) => editAppearance(current => ({...current,controls:{...current.controls,icons:{...current.controls?.icons,overlay:{...current.controls?.icons?.overlay,assetId}}}}))} /><AppearanceFields colors={colors} value={appearance.controls?.icons?.overlay || {}} onChange={(overlay) => editAppearance(current => ({...current,controls:{...current.controls,icons:{...current.controls?.icons,overlay}}}))} fields={[num('opacity','Icon texture opacity',0,100,100,1,'%'),num('scale','Icon texture scale',10,400,100,5,'%')]} /><AppearanceFields colors={colors} value={appearance.controls?.icons || {}} onChange={(next) => editAppearance((current) => ({ ...current, controls: { ...current.controls, icons: next } }))} fields={[
        num('size', 'Icon size', 12, 48, 20, 1, 'px'), color('color', 'Icon color'), num('opacity', 'Icon opacity', 0, 100, 100, 1, '%'), num('strokeWidth', 'Icon stroke width', 0.5, 4, 2, 0.25),
      ]} /></>}
      {target === 'details' && <AppearanceFields colors={colors} value={appearance.details || {}} onChange={(next) => editAppearance((current) => ({ ...current, details: next }))} fields={[
        color('dividerColor', 'Divider color'), num('dividerWidth', 'Divider width', 0, 8, 1, 1, 'px'), color('scrollbarColor', 'Scrollbar color'), num('scrollbarWidth', 'Scrollbar width', 0, 24, 6, 1, 'px'), color('focusColor', 'Focus ring'), num('focusWidth', 'Focus width', 0, 8, 2, 1, 'px'), color('unreadColor', 'Unread indicators'), color('loadingColor', 'Loading indicators'), color('selectionColor', 'Selected text'),
      ]} />}
 </div>;
}
