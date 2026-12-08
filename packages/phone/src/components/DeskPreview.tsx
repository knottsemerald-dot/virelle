// The Settings preview for the Desktop look: a small, true-to-life sample of
// the house (a window, three message files, the buttons), drawn with the same
// --dk-* variables the real pages use, so it changes the moment she moves a
// slider or shuffles. Tapping a piece opens the drawer that controls it.
import React from 'react';
import type { VoiceCompanion } from '../lib/voices';

export function DeskPreview({ companions, userAvatar, onNavigate }: { companions: VoiceCompanion[]; userAvatar?: string; onNavigate?: (groupId: string) => void }) {
  const cast = companions.slice(0, 2);
  const lines = ['Your windows, your colors.', 'Every one of us gets a title strip.'];
  const face = (src: string | null | undefined, fallback: string) => src
    ? <img className="dk-pv-face" src={src} alt="" />
    : <span className="dk-pv-face" aria-hidden>{fallback}</span>;
  return (
    <div className="dk-pv" data-desk="">
      <button type="button" className="dk-win dk-pv-win" onClick={() => onNavigate?.('fonts')} aria-label="Edit fonts and text">
        <span className="dk-bar"><span className="dk-bar-title">hello.txt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></span>
        <span className="dk-pv-hello"><b>Good evening,<br /><u>friend.</u></b><span>Titles wear your title font. This line wears your text font.</span></span>
      </button>

      {cast.map((c, i) => (
        <button key={c.slug} type="button" className="dk-pv-msg" data-slot={i} onClick={() => onNavigate?.('bubbles')} aria-label={`Edit ${c.display_name} bubbles`}>
          {face(c.avatar_url, (c.display_name || '?').slice(0, 1).toUpperCase())}
          <span className="dk-pv-bubble"><b><span>{(c.display_name || c.slug).toLowerCase()}.txt</span><span>12:34</span></b><span>{lines[i]}</span></span>
        </button>
      ))}
      <button type="button" className="dk-pv-msg" data-user="true" onClick={() => onNavigate?.('bubbles')} aria-label="Edit your bubble">
        {face(userAvatar, 'you')}
        <span className="dk-pv-bubble"><b><span>you.txt</span><span>12:35</span></b><span>Entirely mine.</span></span>
      </button>

      <button type="button" className="dk-pv-controls" onClick={() => onNavigate?.('desktop-look')} aria-label="Edit the palette, outline and shadow">
        <span className="dk-pv-send">SEND</span>
        <span className="dk-pv-chip" data-n="4">photo</span>
        <span className="dk-pv-chip" data-n="5">gif</span>
        <span className="dk-pv-chip" data-n="1">sticker</span>
        <span className="dk-pv-pick">model</span>
      </button>
      <span className="dk-pv-tap">tap a piece to open its drawer</span>
    </div>
  );
}
