// sparkle.cfg: a star on every title bar, how a pressed button moves, and
// whether finishing a quest sets off fireworks.
import React from 'react';
import type { AppTheme } from '../types';
import { haptic } from '../lib/utils';
import { DeskSeg, DeskSwitch } from './DesktopLookCard';
import { sparkleFireworks, sparklePress, sparkleStars, type DeskPress, type DeskSparkle, type DeskStars, type DesktopLook } from '../lib/desktop-look';

const STARS: ReadonlyArray<{ id: DeskStars; text: string }> = [{ id: 'off', text: 'none' }, { id: 'on', text: 'still' }, { id: 'twinkle', text: 'twinkle' }];
const PRESS: ReadonlyArray<{ id: DeskPress; text: string }> = [{ id: 'sink', text: 'sink' }, { id: 'squish', text: 'squish' }, { id: 'soft', text: 'soft' }];
const PRESS_HINT: Record<DeskPress, string> = {
  sink: 'the button drops onto its shadow',
  squish: 'the button shrinks a little where it sits',
  soft: 'the button stays put and only its shadow tucks in',
};

export function DeskSparkleCard({ theme, onThemeChange }: { theme: AppTheme; onThemeChange: (updates: Partial<AppTheme>) => void }) {
  const look: DesktopLook = theme.desktopLook ?? {};
  const set = (next: DesktopLook) => onThemeChange({ desktopLook: next });
  const sparkle = (patch: DeskSparkle) => set({ ...look, sparkle: { ...look.sparkle, ...patch } });
  const stars = sparkleStars(look);
  const press = sparklePress(look);
  return (
    <div className="dk-cfg" data-desk="">
      <div className="dk-srow">
        <div><span>Title stars</span><small>{stars === 'off' ? 'no star on the title bars' : stars === 'on' ? 'a small star before every window name' : 'the stars slowly twinkle'}</small></div>
        <DeskSeg label="Title stars" value={stars} options={STARS} onChange={(v) => sparkle({ stars: v === 'off' ? undefined : v })} />
      </div>
      <div className="dk-srow">
        <div><span>When you press a button</span><small>{PRESS_HINT[press]}</small></div>
        <DeskSeg label="When you press a button" value={press} options={PRESS} onChange={(v) => sparkle({ press: v === 'sink' ? undefined : v })} />
      </div>
      <div className="dk-srow"><div><span>Try it</span><small>press and hold</small></div><button type="button" className="dk-jbtn dk-sparkle-try" onClick={() => haptic(35)}>press me</button></div>
      <div className="dk-srow">
        <div><span>Quest fireworks</span><small>{sparkleFireworks(look) ? 'finishing a quest sets them off' : 'just the XP banner, no fireworks and no bangs'}</small></div>
        <DeskSwitch on={sparkleFireworks(look)} onChange={(on) => sparkle({ fireworks: on ? undefined : false })} label="Quest fireworks" />
      </div>
      <div className="dk-srow"><div><span>Sparkle</span><small>back to no stars, sinking buttons and fireworks on</small></div><button type="button" className="dk-sreset" onClick={() => { haptic(55); set({ ...look, sparkle: undefined }); }}>reset</button></div>
    </div>
  );
}
