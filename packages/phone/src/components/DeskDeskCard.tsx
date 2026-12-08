// desk.cfg: what is drawn behind every window. Six patterns (one of them her own
// picture), the pattern's size and line color, and whether the desk color fades.
import React from 'react';
import type { AppTheme } from '../types';
import { haptic } from '../lib/utils';
import { DeskSeg, DeskSlider, DeskSwatch, DeskSwitch, usePictureLibrary } from './DesktopLookCard';
import {
  DESK_PATTERNS, DESKTOP_DEFAULT_GRID, dealDesktop, deskFade, deskPictureFit, deskPictureId, deskPictureSoften, deskPictureTile,
  desktopGrid, desktopPattern, patternLayers, type DeskBgFit, type DeskPaper, type DeskPattern, type DesktopLook,
} from '../lib/desktop-look';

const FIT: ReadonlyArray<{ id: DeskBgFit; text: string }> = [{ id: 'fill', text: 'one picture' }, { id: 'tile', text: 'pattern' }];
const NAMES: Record<DeskPattern, string> = { grid: 'grid', dots: 'dots', stripes: 'stripes', checkers: 'checkers', plain: 'plain', picture: 'my picture' };

export function DeskDeskCard({ theme, onThemeChange }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const paper = (patch: DeskPaper) => set({ ...look, desk: { ...look.desk, ...patch } });
  const deal = dealDesktop(look);
  const pattern = desktopPattern(look);
  const size = desktopGrid(look) || DESKTOP_DEFAULT_GRID;
  const pictureId = deskPictureId(look);
  const lib = usePictureLibrary('Added and hung on the desk.');
  const drawn = pattern !== 'plain' && pattern !== 'picture';
  // Choosing a drawn pattern also wakes the lines up if an older look had them switched off.
  const pick = (p: DeskPattern) => { haptic(35); set({ ...look, grid: p !== 'plain' && look.grid === 0 ? undefined : look.grid, desk: { ...look.desk, pattern: p } }); };
  const tile = (p: DeskPattern): React.CSSProperties => {
    if (p === 'picture') {
      const hung = lib.assets.find((a) => a.id === pictureId);
      return hung ? { backgroundImage: `url(${JSON.stringify(hung.url)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: deal.gridTop };
    }
    return { background: [...patternLayers(p, deal.ink, 14), `linear-gradient(${deal.gridTop}, ${deal.gridTop})`].join(', ') };
  };
  return (
    <div className="dk-cfg" data-desk="">
      <div className="dk-srow"><div><span>Pattern</span><small>what is drawn on the desk, behind every window</small></div></div>
      <div className="dk-pats" role="group" aria-label="Desk pattern">
        {DESK_PATTERNS.map((p) => (
          <button key={p} type="button" className="dk-pat" aria-pressed={pattern === p} onClick={() => pick(p)}>
            <i aria-hidden style={tile(p)}>{p === 'picture' && !pictureId ? '+' : ''}</i>
            <span>{NAMES[p]}</span>
          </button>
        ))}
      </div>
      {drawn && <div className="dk-srow"><span>Pattern size</span><DeskSlider label="Pattern size" value={size} min={16} max={64} onChange={(grid) => set({ ...look, grid })} /><em>{size}px</em></div>}
      {drawn && (
        <div className="dk-srow">
          <div><span>Line color</span><small>{look.gridColor ? 'your pick. Shuffle leaves it alone.' : 'pale paper lines, like always'}</small></div>
          <div className="dk-job">
            <DeskSwatch value={look.gridColor || deal.paper} label="Desk line color" onChange={(gridColor) => set({ ...look, gridColor })} />
            <button type="button" className="dk-auto" disabled={!look.gridColor} aria-label="Lines back to pale paper" onClick={() => { haptic(35); set({ ...look, gridColor: undefined }); }}>auto</button>
          </div>
        </div>
      )}
      {pattern === 'picture' && (
        <>
          <div className="dk-srow">
            <div><span>Your picture</span><small>{pictureId ? 'tap it again to take it down' : 'pick one, or add a new one with +'}</small></div>
            {pictureId && <DeskSeg label="Picture fit" value={deskPictureFit(look)} options={FIT} onChange={(fit) => paper({ fit })} />}
          </div>
          <div className="dk-ovpick">
            {lib.assets.map((a) => {
              const on = a.id === pictureId;
              return <button key={a.id} type="button" className="dk-ovtile" aria-pressed={on} aria-label={`${on ? 'Take down' : 'Hang'} ${a.name}`} style={{ backgroundImage: `url(${JSON.stringify(a.url)})` }} onClick={() => { haptic(35); paper({ picture: on ? undefined : a.id }); }} />;
            })}
            <button type="button" className="dk-ovtile dk-ovtile-add" aria-label="Upload a picture" disabled={lib.busy} onClick={() => lib.fileRef.current?.click()}>+</button>
          </div>
          {pictureId && deskPictureFit(look) === 'tile' && <div className="dk-srow"><span>Tile size</span><DeskSlider label="Desk picture tile size" value={deskPictureTile(look)} min={24} max={400} step={8} onChange={(s) => paper({ size: s })} /><em>{deskPictureTile(look)}px</em></div>}
          {pictureId && <div className="dk-srow"><span>Soften</span><DeskSlider label="Soften the desk picture" value={deskPictureSoften(look)} min={0} max={80} step={5} onChange={(soften) => paper({ soften })} /><em>{deskPictureSoften(look) === 0 ? 'off' : `${deskPictureSoften(look)}%`}</em></div>}
          <input ref={lib.fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Upload a desk picture" onChange={(e) => void lib.upload(e, (asset) => paper({ picture: asset.id }))} />
          {lib.note && <p className="dk-set-hint" role="status">{lib.note}</p>}
        </>
      )}
      <div className="dk-srow">
        <div><span>Color fade</span><small>{pattern === 'picture' && pictureId && deskPictureFit(look) === 'fill' ? 'hidden behind your picture' : deskFade(look) ? 'two of your colors, fading top to bottom' : 'one flat color'}</small></div>
        <DeskSwitch on={deskFade(look)} onChange={(on) => paper({ fade: on ? undefined : false })} label="Color fade" />
      </div>
      <div className="dk-srow"><div><span>Desk</span><small>back to grid paper with pale lines and the fade</small></div><button type="button" className="dk-sreset" onClick={() => { haptic(55); set({ ...look, desk: undefined, grid: undefined, gridColor: undefined }); }}>reset</button></div>
    </div>
  );
}
