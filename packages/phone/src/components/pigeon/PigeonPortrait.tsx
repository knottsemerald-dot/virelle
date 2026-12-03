// A pigeon drawn from its traits, so every house draws the same bird from the
// same few words and no picture ever has to travel between houses.
// Trait values arrive from other houses: they are only ever looked up in the
// fixed tables below, never placed into markup.
export type PigeonTraits = { plumage: string; marking: string; sheen: string; eye: string; quirks: [string, string] | string[]; seed: string; look?: string };

/** Where the loft serves a painted portrait from. The key is made by this house, never by another. */
export const portraitUrl = (key: string) => `/api/pigeon-post/portraits/${encodeURIComponent(key)}`;

const PLUMAGE: Record<string, [string, string]> = {
  blush: ['#eeb7c6', '#d58fa6'], periwinkle: ['#a9b4ec', '#7f8cd3'], lavender: ['#c9b3e6', '#a48ad0'], sage: ['#b5c7a8', '#8ea77f'],
  slate: ['#9aa3b5', '#6f788c'], cream: ['#f1e6d2', '#d8c7a8'], soot: ['#6b6672', '#47434f'], rust: ['#cf9274', '#ac6c50'],
  pearl: ['#ecebf2', '#c9c7d8'], storm: ['#7f8fa6', '#57677f'],
};
const SHEEN: Record<string, string> = { violet: '#b07be0', teal: '#58c2b8', rose: '#ef86ad', gold: '#e6bf62', green: '#7ccf8a' };
const EYE: Record<string, [string, string]> = { amber: ['#e8a33a', '#e8a33a'], ruby: ['#d9475c', '#d9475c'], ink: ['#2b2733', '#2b2733'], 'pale gold': ['#efd98a', '#efd98a'], 'one of each': ['#e8a33a', '#6fb7e6'] };

export function PigeonPortrait({ traits, size = 80, away = false, portrait, mystery = false }: { traits: PigeonTraits; size?: number; away?: boolean; portrait?: string | null; mystery?: boolean }) {
  // A painted portrait wins. It is only ever used as the source of an image.
  if (portrait) return <img src={portraitUrl(portrait)} alt="" width={size} height={size} loading="lazy" decoding="async"
    style={{ flex: '0 0 auto', width: size, height: size, objectFit: 'cover', borderRadius: '28%', opacity: away ? 0.45 : 1, boxShadow: '0 0 0 1px var(--bytelight-hairline)' }} />;
  // A dreamt stray has not been painted yet: a shape in the dusk, nothing more.
  if (mystery) return <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="a stray in the dusk" style={{ flex: '0 0 auto' }}>
    <circle cx="50" cy="50" r="46" fill="#2a2440" opacity=".55" />
    <path d="M30 66 10 78l4 6 22-8z" fill="#15121f" /><path d="M30 58c0-17 12-28 27-28 6 0 10 2 13 5l-2 10c6 6 8 14 6 22-3 11-13 17-25 17-12 0-19-11-19-26z" fill="#15121f" /><circle cx="66" cy="30" r="12" fill="#15121f" /><path d="M77 29l10 3-10 3z" fill="#15121f" />
    <circle cx="70" cy="28" r="2.2" fill="#f6d98a" /><path d="M22 24l1.6 4.4L28 30l-4.4 1.6L22 36l-1.6-4.4L16 30l4.4-1.6z" fill="#fff6d8" opacity=".9" />
  </svg>;
  const [body, shade] = PLUMAGE[traits.plumage] ?? PLUMAGE.slate;
  const sheen = SHEEN[traits.sheen];
  const [eye] = EYE[traits.eye] ?? EYE.amber;
  const uid = `pg-${(traits.seed || 'x').replace(/[^a-z0-9]/gi, '').slice(0, 12)}-${size}`;
  const m = traits.marking;
  return <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`${traits.marking} ${traits.plumage} pigeon`} style={{ flex: '0 0 auto', opacity: away ? 0.45 : 1 }}>
    <defs>
      <radialGradient id={`${uid}-halo`} cx="50%" cy="45%" r="55%"><stop offset="0%" stopColor={body} stopOpacity=".38" /><stop offset="100%" stopColor={body} stopOpacity="0" /></radialGradient>
      <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor={body} /><stop offset="100%" stopColor={shade} /></linearGradient>
      <clipPath id={`${uid}-clip`}><path d="M30 58c0-17 12-28 27-28 6 0 10 2 13 5l-2 10c6 6 8 14 6 22-3 11-13 17-25 17-12 0-19-11-19-26z" /></clipPath>
    </defs>
    <circle cx="50" cy="50" r="48" fill={`url(#${uid}-halo)`} />
    {/* tail */}
    <path d="M30 66 10 78l4 6 22-8z" fill={shade} />
    {/* body and head as one silhouette */}
    <path d="M30 58c0-17 12-28 27-28 6 0 10 2 13 5l-2 10c6 6 8 14 6 22-3 11-13 17-25 17-12 0-19-11-19-26z" fill={`url(#${uid}-body)`} />
    <circle cx="66" cy="30" r="12" fill={`url(#${uid}-body)`} />
    <g clipPath={`url(#${uid}-clip)`}>
      {m === 'speckled' && [[40, 52], [48, 62], [56, 54], [44, 70], [58, 68], [50, 46], [62, 60]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#fff" opacity=".7" />)}
      {m === 'barred' && [52, 60, 68].map((y) => <path key={y} d={`M30 ${y}q22 -8 46 0`} stroke={shade} strokeWidth="3.5" fill="none" opacity=".9" />)}
      {m === 'bibbed' && <ellipse cx="62" cy="54" rx="11" ry="13" fill="#fff" opacity=".75" />}
      {m === 'pied' && <><ellipse cx="42" cy="66" rx="12" ry="9" fill="#fff" opacity=".8" /><ellipse cx="60" cy="48" rx="7" ry="6" fill="#fff" opacity=".8" /></>}
      {m === 'frosted' && <path d="M28 40h50v14q-25 -8 -50 0z" fill="#fff" opacity=".55" />}
    </g>
    {m === 'capped' && <path d="M55 27a12 12 0 0 1 22 -2q-11 -4 -22 2z" fill={shade} />}
    {m === 'masked' && <path d="M60 28q8 -5 17 0q-8 6 -17 0z" fill={shade} opacity=".9" />}
    {/* neck sheen */}
    {sheen && <path d="M57 40q9 5 12 -1l-1 9q-7 4 -13 -1z" fill={sheen} opacity=".75" />}
    {/* wing */}
    <path d="M36 56c8-8 22-8 30 2-4 12-16 18-28 14-4-4-5-10-2-16z" fill={shade} opacity=".85" />
    <path d="M40 62q10 4 22 -2M41 68q9 3 18 -1" stroke={body} strokeWidth="1.4" fill="none" opacity=".7" />
    {/* beak, cere, eye */}
    <path d="M77 29l10 3-10 3z" fill="#e3a36a" />
    <circle cx="77" cy="28" r="2" fill="#f4eee6" />
    <circle cx="70" cy="28" r="3.4" fill={eye} /><circle cx="70" cy="28" r="1.6" fill="#1d1a22" /><circle cx="70.8" cy="27.2" r=".6" fill="#fff" />
    {/* feet */}
    <path d="M46 83v8m-4 0h8M58 83v8m-4 0h8" stroke="#e08a8a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    {/* one localized twinkle */}
    <path d="M22 24l1.6 4.4L28 30l-4.4 1.6L22 36l-1.6-4.4L16 30l4.4-1.6z" fill="#fff6d8" opacity=".9" />
  </svg>;
}
