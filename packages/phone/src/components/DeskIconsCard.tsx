// icons.cfg: the app stickers (rainbow or one color, square or round) and the
// taskbar (names beside its icons, the clock).
import React from 'react';
import type { AppTheme } from '../types';
import { haptic } from '../lib/utils';
import { DeskSeg, DeskSwatch, DeskSwitch } from './DesktopLookCard';
import { dealDesktop, iconColors, iconShape, taskbarClock, taskbarNames, type DeskIconColors, type DeskIconShape, type DeskIcons, type DesktopLook } from '../lib/desktop-look';

const COLORS: ReadonlyArray<{ id: DeskIconColors; text: string }> = [{ id: 'rainbow', text: 'rainbow' }, { id: 'one', text: 'one color' }];
const SHAPES: ReadonlyArray<{ id: DeskIconShape; text: string }> = [{ id: 'square', text: 'square' }, { id: 'round', text: 'round' }];

export function DeskIconsCard({ theme, onThemeChange }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const icons = (patch: DeskIcons) => set({ ...look, icons: { ...look.icons, ...patch } });
  const deal = dealDesktop(look);
  const one = iconColors(look) === 'one';
  return (
    <div className="dk-cfg" data-desk="">
      <div className="dk-srow">
        <div><span>Sticker colors</span><small>{one ? 'every app sticker wears the same color' : 'each sticker gets the next color in your palette'}</small></div>
        <DeskSeg label="Sticker colors" value={iconColors(look)} options={COLORS} onChange={(colors) => icons({ colors })} />
      </div>
      {one && (
        <div className="dk-srow">
          <div><span>The one color</span><small>{look.icons?.one ? 'your pick. Shuffle leaves it alone.' : 'your button color, until you pick one'}</small></div>
          <div className="dk-job">
            <DeskSwatch value={look.icons?.one || deal.button} label="Sticker color" onChange={(c) => icons({ one: c })} />
            <button type="button" className="dk-auto" disabled={!look.icons?.one} aria-label="Sticker color back to the button color" onClick={() => { haptic(35); icons({ one: undefined }); }}>auto</button>
          </div>
        </div>
      )}
      <div className="dk-srow"><div><span>Sticker shape</span><small>folders keep their tab either way</small></div><DeskSeg label="Sticker shape" value={iconShape(look)} options={SHAPES} onChange={(shape) => icons({ shape })} /></div>
      <div className="dk-srow">
        <div><span>Taskbar names</span><small>{taskbarNames(look) ? 'each pinned app shows its name' : 'icons only, so more fit'}</small></div>
        <DeskSwitch on={taskbarNames(look)} onChange={(on) => icons({ names: on ? undefined : false })} label="Taskbar names" />
      </div>
      <div className="dk-srow">
        <div><span>Taskbar clock</span></div>
        <DeskSwitch on={taskbarClock(look)} onChange={(on) => icons({ clock: on ? undefined : false })} label="Taskbar clock" />
      </div>
      <div className="dk-srow"><div><span>Icons</span><small>back to rainbow squares with names and the clock</small></div><button type="button" className="dk-sreset" onClick={() => { haptic(55); set({ ...look, icons: undefined }); }}>reset</button></div>
    </div>
  );
}
