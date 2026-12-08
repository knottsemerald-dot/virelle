// taskbar.cfg (2026-12-06): what used to be the Home drawer. In the Desktop
// look the only thing left in it that does anything is which apps sit on the
// taskbar, so that is the whole drawer. Same list the Apps page pins to.
import React from 'react';
import { APPS, DOCK_CAP, migrateAppIds, togglePin } from '../lib/apps';
import { haptic } from '../lib/utils';

export function DeskTaskbarCard({ dockAppIds, onChange }: { dockAppIds?: string[]; onChange: (ids: string[]) => void }) {
  const current = migrateAppIds(dockAppIds ?? APPS.filter((a) => a.dock).map((a) => a.id)).slice(0, DOCK_CAP);
  const full = current.length >= DOCK_CAP;
  const apps = [...APPS].filter((a) => a.id !== 'settings').sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="dk-cfg" data-desk="">
      <div className="dk-srow"><div><span>On your taskbar</span><small>{current.length} of {DOCK_CAP}. Tap an app to pin it or take it off. start and home are always there.</small></div></div>
      <div className="dk-fchips dk-tchips" role="group" aria-label="Taskbar apps">
        {apps.map((app) => {
          const on = current.includes(app.id);
          return (
            <button key={app.id} type="button" className="dk-fchip" aria-pressed={on} disabled={!on && full} onClick={() => { const next = togglePin(current, app.id); if (next) { haptic(35); onChange(next); } }}>
              <app.icon size={14} aria-hidden />{app.name}
            </button>
          );
        })}
      </div>
      {full && <p className="dk-set-hint">The taskbar is full. Take one off to pin another.</p>}
      <div className="dk-srow"><div><span>Taskbar</span><small>back to the four the house started with</small></div><button type="button" className="dk-sreset" onClick={() => onChange(APPS.filter((a) => a.dock).map((a) => a.id).slice(0, DOCK_CAP))}>reset</button></div>
    </div>
  );
}
