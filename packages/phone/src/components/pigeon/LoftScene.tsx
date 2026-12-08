// The loft's own little stage: a brass porthole onto the night sky, with the
// loft's name on a plaque, and a bird that crosses the screen whenever one
// leaves or lands. Decoration only: it shows names the owner typed and counts,
// never anything that arrived from another house.
import { useEffect, useState } from 'react';

const css = `
@keyframes pgn-twinkle { 0%,100% { opacity:.25; transform:scale(.8) } 50% { opacity:1; transform:scale(1.15) } }
@keyframes pgn-drift { from { transform:translateX(-8%) } to { transform:translateX(8%) } }
@keyframes pgn-bob { 0%,100% { transform:translateY(0) } 50% { transform:translateY(-1.5px) } }
@keyframes pgn-flap { 0%,100% { transform:scaleY(1) } 50% { transform:scaleY(.25) } }
@keyframes pgn-depart { 0% { transform:translate(0,0) scale(1.5); opacity:0 } 12% { opacity:1 } 100% { transform:translate(46vw,-72vh) scale(.28); opacity:0 } }
@keyframes pgn-arrive { 0% { transform:translate(-46vw,-70vh) scale(.28); opacity:0 } 25% { opacity:1 } 88% { opacity:1 } 100% { transform:translate(0,0) scale(1.4); opacity:0 } }
.pgn-star { position:absolute; width:3px; height:3px; border-radius:50%; background:#fff8e0; box-shadow:0 0 6px 1px #fff3c4; animation:pgn-twinkle 3.4s ease-in-out infinite }
.pgn-flight { position:fixed; left:50%; top:62%; z-index:60; pointer-events:none; color:#f4ecff; filter:drop-shadow(0 0 10px rgba(190,170,255,.8)) }
.pgn-flight svg { animation:pgn-flap .22s ease-in-out infinite; transform-origin:50% 60% }
@media (prefers-reduced-motion: reduce) { .pgn-star, .pgn-cloud, .pgn-perched { animation:none !important } .pgn-flight { display:none } }
`;

// A few fixed, deliberate stars. Never a glitter wash.
const STARS: Array<[number, number, number]> = [[7, 22, 0], [16, 62, 1.1], [27, 14, 2.3], [41, 30, .6], [58, 12, 1.7], [71, 40, 2.8], [83, 18, .3], [92, 58, 1.4], [64, 70, 2.1], [34, 76, .9]];

export function LoftScene({ name, home, away, guests, plain = false }: { name: string; home: number; away: number; guests: number; plain?: boolean }) {
  // plain: just the porthole, centred. The Desktop look writes the name and counts on its own plaque.
  const line = [
    home ? `${home} home` : '',
    away ? `${away} out flying` : '',
    guests ? `${guests} visiting` : '',
  ].filter(Boolean).join(' · ') || 'The perch is empty';
  return <div className="relative overflow-hidden rounded-3xl border" style={{ borderColor: 'color-mix(in srgb, #d7b46a 55%, transparent)', background: 'linear-gradient(180deg,#1b1533 0%,#2a2150 48%,#4a3566 100%)', minHeight: 168 }}>
    <style>{css}</style>
    {STARS.map(([x, y, delay], i) => <span key={i} className="pgn-star" aria-hidden style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }} />)}
    <div className="pgn-cloud absolute inset-x-0 bottom-0 h-16" aria-hidden style={{ background: 'radial-gradient(60% 100% at 30% 100%, rgba(233,155,193,.28), transparent 70%), radial-gradient(50% 90% at 78% 100%, rgba(148,153,220,.3), transparent 70%)', animation: 'pgn-drift 16s ease-in-out infinite alternate' }} />
    <div className={plain ? 'relative flex items-center justify-center p-3' : 'relative flex items-center gap-4 p-4'}>
      <svg width="124" height="124" viewBox="0 0 124 124" role="img" aria-label="A brass porthole onto the night sky" style={{ flex: '0 0 auto' }}>
        <defs>
          <radialGradient id="pgn-sky" cx="50%" cy="38%" r="70%"><stop offset="0%" stopColor="#5a4a96" /><stop offset="60%" stopColor="#2a2150" /><stop offset="100%" stopColor="#120e24" /></radialGradient>
          <linearGradient id="pgn-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#f3dc9c" /><stop offset="45%" stopColor="#c79a48" /><stop offset="100%" stopColor="#7d5a22" /></linearGradient>
          <clipPath id="pgn-glass"><circle cx="62" cy="62" r="43" /></clipPath>
        </defs>
        <circle cx="62" cy="62" r="58" fill="url(#pgn-brass)" />
        <circle cx="62" cy="62" r="47" fill="#3b2a12" />
        <circle cx="62" cy="62" r="43" fill="url(#pgn-sky)" />
        <g clipPath="url(#pgn-glass)">
          <circle cx="82" cy="40" r="13" fill="#fff4cf" /><circle cx="77" cy="36" r="12" fill="#3b2f6e" opacity=".55" />
          <path d="M34 34l1.4 3.8 3.8 1.4-3.8 1.4L34 44.4l-1.4-3.8-3.8-1.4 3.8-1.4z" fill="#fff6d8" />
          <circle cx="48" cy="26" r="1.2" fill="#fff" /><circle cx="58" cy="50" r="1" fill="#fff" opacity=".8" />
          {/* the perch */}
          <rect x="14" y="88" width="96" height="4" rx="2" fill="#c79a48" />
          {home > 0 && <g className="pgn-perched" style={{ animation: 'pgn-bob 3.2s ease-in-out infinite' }}>
            <path d="M44 86c0-11 7-18 16-18 4 0 6 1 8 3l-1 6c4 4 5 9 4 14l-1 3H47c-2-2-3-5-3-8z" fill="#cfc4f2" />
            <circle cx="66" cy="68" r="7.5" fill="#cfc4f2" /><path d="M72.5 67l6 2-6 2z" fill="#e8b86a" /><circle cx="68.5" cy="66.5" r="1.4" fill="#2b2733" />
            <path d="M44 84l-12 6 2 3 13-4z" fill="#a99be0" /><path d="M54 76c5 0 9 3 10 8-4 2-9 2-13-1z" fill="#a99be0" />
          </g>}
          <path d="M19 30a50 50 0 0 1 30-14" stroke="#fff" strokeOpacity=".28" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
        {Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; return <circle key={i} cx={62 + Math.cos(a) * 52.5} cy={62 + Math.sin(a) * 52.5} r="2.6" fill="#7d5a22" stroke="#f3dc9c" strokeWidth=".7" />; })}
      </svg>
      {!plain && <div className="min-w-0 flex-1 text-white">
        <p className="text-[10px] uppercase tracking-[.26em]" style={{ color: '#e9cf8f' }}>Pigeon Post</p>
        <h2 className="mt-1 break-words text-xl font-semibold leading-tight" style={{ textShadow: '0 0 18px rgba(190,170,255,.55)' }}>{name}</h2>
        <p className="mt-2 inline-block rounded-full border px-3 py-1 text-[11px]" style={{ borderColor: 'rgba(233,207,143,.5)', background: 'rgba(18,14,36,.45)' }}>{line}</p>
      </div>}
    </div>
  </div>;
}

/** A bird crossing the screen: up and away for a release, down to the perch for a landing. */
export function FlightOverlay({ flight }: { flight: { kind: 'depart' | 'arrive'; key: number } | null }) {
  const [shown, setShown] = useState<typeof flight>(null);
  useEffect(() => {
    if (!flight) return;
    setShown(flight);
    const timer = setTimeout(() => setShown(null), 1900);
    return () => clearTimeout(timer);
  }, [flight]);
  if (!shown) return null;
  return <div key={shown.key} className="pgn-flight" aria-hidden style={{ animation: `${shown.kind === 'depart' ? 'pgn-depart' : 'pgn-arrive'} 1.8s cubic-bezier(.4,0,.5,1) forwards` }}>
    <style>{css}</style>
    <svg width="72" height="40" viewBox="0 0 72 40" style={{ marginLeft: -36, transform: shown.kind === 'arrive' ? 'scaleX(1)' : undefined }}>
      <path d="M2 24C14 6 26 6 36 20 46 6 58 6 70 24 58 15 46 16 37 28c-1 2-1 2-2 0C26 16 14 15 2 24z" fill="currentColor" />
      <ellipse cx="36" cy="25" rx="5" ry="7" fill="currentColor" />
    </svg>
  </div>;
}
