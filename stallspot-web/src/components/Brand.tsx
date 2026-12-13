import type { ReactNode } from 'react'

/** The official StallSpot logo (owner-supplied master, Dec 2026). Never typed text.
 *  light = black/red/yellow for white & cream · dark = white/red/yellow for navy · original = black/red/white rays for yellow.
 *  IN USE (the path is built from `variant`, so search tools miss it; never delete): public/brand/stallspot-logo-light.png,
 *  public/brand/stallspot-logo-dark.png, public/brand/stallspot-logo-original.png */
const LOGO_RATIO = 331 / 120
export function BrandLogo({ variant = 'light', height = 34, className = '' }: { variant?: 'light' | 'dark' | 'original'; height?: number; className?: string }) {
  const width = Math.round(height * LOGO_RATIO)
  return <img src={`/brand/stallspot-logo-${variant}.png`} alt="StallSpot" width={width} height={height} decoding="async" style={{ ['--logo-h' as string]: `${height}px`, alignSelf: 'flex-start', flex: 'none' }} className={`brand-logo ${className}`.trim()} />
}

/* ---------- icons: 24px stroke, currentColor ---------- */
const P: Record<string, ReactNode> = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />,
  bag: <><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></>,
  food: <><path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10" /><path d="M16 3c-1.7 1-2.5 3-2.5 6v3H17V3Z" /><path d="M17 12v9" /></>,
  palette: <><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.5-2.2-.6-1.4.3-2.8 1.8-2.8H18a2.5 2.5 0 0 0 2.5-2.5A8.5 8.5 0 0 0 12 3.5Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7.5" r="1" /><circle cx="15" cy="8" r="1" /></>,
  music: <><path d="M9 18V5l11-2v13" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>,
  lotus: <><path d="M12 19c-4 0-8-2-9-6 3 0 5 1 6 2.5M12 19c4 0 8-2 9-6-3 0-5 1-6 2.5" /><path d="M12 19c-2-2.5-3-5-3-7.5S10.5 6 12 4.5c1.5 1.5 3 4.5 3 7S14 16.5 12 19Z" /></>,
  easel: <><rect x="4" y="4" width="16" height="11" rx="1.5" /><path d="M8 21l2-6M16 21l-2-6M12 15v6" /></>,
  sparkle: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7L19 16Z" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  home: <><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></>,
  ticket: <><path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4Z" /><path d="M14 6v12" strokeDasharray="2 2" /></>,
  wallet: <><rect x="3.5" y="6" width="17" height="13" rx="2.5" /><path d="M16 12.5h4.5M3.5 9.5h17" /></>,
  help: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01" /></>,
  user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  chart: <><path d="M4 20V4M4 20h16" /><rect x="7" y="12" width="3" height="5" rx="1" /><rect x="12" y="8" width="3" height="9" rx="1" /><rect x="17" y="5" width="3" height="12" rx="1" /></>,
  users: <><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="16.5" cy="9.5" r="2.5" /><path d="M15 14.2a4.6 4.6 0 0 1 6 4.3" /></>,
  inbox: <><path d="M4 13 6.5 5h11L20 13v6H4Z" /><path d="M4 13h4.5l1 2h5l1-2H20" /></>,
  store: <><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5.5 11.5V20h13v-8.5M10 20v-5h4v5" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z" /></>,
  shield: <path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6l-7-3Z" />,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  logout: <><path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15" /><path d="M10 16l-4-4 4-4M6 12h10" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  book: <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20M9 8h7M9 12h5" />,
}
export function Icon({ name, size = 20, filled = false, label }: { name: keyof typeof P | string; size?: number; filled?: boolean; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>{P[name] ?? P.sparkle}</svg>
  )
}

/* ---------- categories ---------- */
export const CATEGORIES: { key: string; label: string; icon: string; bg: string; fg: string }[] = [
  { key: 'flea_market', label: 'Flea Markets', icon: 'bag', bg: '#FFF3B0', fg: '#7A5B00' },
  { key: 'food_festival', label: 'Food Festivals', icon: 'food', bg: '#FDE4E6', fg: '#B01D24' },
  { key: 'art_craft', label: 'Art & Craft', icon: 'palette', bg: '#E2ECF8', fg: '#1D4E89' },
  { key: 'music', label: 'Music', icon: 'music', bg: '#EFEAFB', fg: '#4B3592' },
  { key: 'spiritual', label: 'Spiritual', icon: 'lotus', bg: '#FFE6DC', fg: '#8A3417' },
  { key: 'exhibition', label: 'Exhibitions', icon: 'easel', bg: '#DDF0EA', fg: '#1E5A4C' },
  { key: 'lifestyle', label: 'Lifestyle', icon: 'sparkle', bg: '#FFF0D9', fg: '#7A4A00' },
  { key: 'corporate', label: 'Office & Cafeteria Days', icon: 'store', bg: '#E8F1EE', fg: '#1E5A4C' },
  { key: 'meetup', label: 'Meetups', icon: 'users', bg: '#E6F0FF', fg: '#1D4E89' },
  { key: 'other', label: 'Other', icon: 'grid', bg: '#F3F4F6', fg: '#374151' },
]
export const catOf = (k?: string | null) => CATEGORIES.find(c => c.key === k) ?? CATEGORIES[CATEGORIES.length - 1]

/* ---------- branded cover art (used until an organizer uploads a photo) ---------- */
const PALETTES = [
  ['#FECF03', '#DE252D', '#10172A', '#FFF7ED'], ['#DE252D', '#FECF03', '#10172A', '#FFE6DC'],
  ['#10172A', '#FECF03', '#FF8A65', '#1E2A44'], ['#FF8A65', '#10172A', '#FECF03', '#FFF3B0'],
  ['#2E7D6B', '#FECF03', '#FFF7ED', '#DDF0EA'],
]
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return Math.abs(h) }

/** Deterministic festival-canopy pattern per event; the category icon sits on it. Decorative. */
export function CoverArt({ seed, category, wide = false }: { seed: string; category?: string | null; wide?: boolean }) {
  const h = hash(seed)
  const [a, b, c, d] = PALETTES[h % PALETTES.length]
  const cat = catOf(category)
  const W = wide ? 840 : 320
  const stripes = Math.round((6 + (h % 4)) * (W / 320))
  const w = W / stripes
  const flags = Math.ceil(W / 40)
  return (
    <svg viewBox={`0 0 ${W} 200`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width={W} height="200" fill={d} />
      <circle cx={W - 60 - (h % 60)} cy={150} r="80" fill="#fff" opacity=".28" />
      {Array.from({ length: stripes }, (_, i) => (
        <path key={i} d={`M${i * w} 0h${w}v58q-${w / 2} 20-${w} 0Z`} fill={i % 2 ? a : c} />
      ))}
      <path d={`M0 92 Q${W / 2} 106 ${W} 92`} stroke={c} strokeWidth="1.5" fill="none" opacity=".6" />
      {Array.from({ length: flags }, (_, i) => <path key={`f${i}`} d={`M${i * 40 + 6} 94l14 20 14-20Z`} fill={i % 2 ? b : a} opacity=".9" />)}
      <g transform={`translate(${W / 2 - 30} 128) scale(2.5)`} stroke={d === '#1E2A44' ? '#FECF03' : '#10172A'} strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round">{P[cat.icon]}</g>
    </svg>
  )
}

/** Hero: a stylised market ground (canopies, bunting, string lights). Decorative, no text on it.
 *  The viewBox frames the four stalls; `meet` keeps them whole at every size, and the bunting, lights
 *  and ground run far past the frame so wider or taller boxes fill with scene instead of empty space. */
export function HeroArt() {
  const tents = [
    { x: 520, c1: '#FECF03', c2: '#DE252D', w: 150 }, { x: 680, c1: '#10172A', c2: '#FECF03', w: 170 },
    { x: 860, c1: '#DE252D', c2: '#FFF7ED', w: 150 }, { x: 1020, c1: '#FF8A65', c2: '#10172A', w: 170 },
  ]
  const spans = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(k => 560 + k * 640) // repeating 640-wide strings
  const sag = (t: number) => Math.sin(t * Math.PI)
  return (
    <svg className="hero-art" viewBox="440 40 830 440" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <defs>
        <radialGradient id="sun" cx="900" cy="90" r="420" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#FECF03" stopOpacity=".55" /><stop offset="1" stopColor="#FECF03" stopOpacity="0" /></radialGradient>
        <linearGradient id="ground" x1="0" y1="380" x2="0" y2="480" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#FFE2C6" /><stop offset="1" stopColor="#FFC9A8" /></linearGradient>
      </defs>
      <rect x="-2400" y="-600" width="6000" height="1080" fill="url(#sun)" />
      {spans.map(x0 => (
        <g key={x0}>
          <path d={`M${x0} -10 Q ${x0 + 320} 60 ${x0 + 640} -10`} stroke="#10172A" strokeOpacity=".25" fill="none" />
          {Array.from({ length: 9 }, (_, i) => { const t = (i + 0.5) / 9; return <circle key={i} cx={x0 + t * 640} cy={-10 + sag(t) * 35 + 5} r="4.5" fill={i % 3 === 0 ? '#FECF03' : i % 3 === 1 ? '#FF8A65' : '#fff'} /> })}
          <path d={`M${x0} 70 Q ${x0 + 320} 170 ${x0 + 640} 70`} stroke="#10172A" strokeOpacity=".35" fill="none" />
          {Array.from({ length: 15 }, (_, i) => { const t = (i + 0.5) / 15; return <circle key={i} cx={x0 + t * 640} cy={70 + sag(t) * 50 + 6} r="5" fill={i % 3 === 0 ? '#FECF03' : i % 3 === 1 ? '#FF8A65' : '#fff'} /> })}
          <path d={`M${x0 - 40} 120 Q ${x0 + 280} 210 ${x0 + 600} 120`} stroke="#10172A" strokeOpacity=".3" fill="none" />
          {Array.from({ length: 13 }, (_, i) => { const t = (i + 0.5) / 13; const x = x0 - 40 + t * 640; const y = 120 + sag(t) * 45; return <path key={i} d={`M${x - 16} ${y}l16 26 16-26Z`} fill={['#DE252D', '#FECF03', '#10172A', '#FF8A65'][i % 4]} /> })}
        </g>
      ))}
      <rect x="-2400" y="380" width="6000" height="600" fill="url(#ground)" />
      {tents.map((t, i) => (
        <g key={i} transform={`translate(${t.x} ${232 + (i % 2) * 14})`}>
          <rect x="10" y="60" width={t.w - 20} height="96" fill="#FFF7ED" />
          <rect x="10" y="118" width={t.w - 20} height="38" fill={t.c2} opacity=".85" />
          <path d={`M0 60 L${t.w / 2} 0 L${t.w} 60Z`} fill={t.c1} />
          {Array.from({ length: 6 }, (_, k) => <path key={k} d={`M${(k * t.w) / 6} 60h${t.w / 6}v14q-${t.w / 12} 10-${t.w / 6} 0Z`} fill={k % 2 ? t.c1 : t.c2} />)}
          <rect x="8" y="60" width="4" height="96" fill="#10172A" opacity=".7" /><rect x={t.w - 12} y="60" width="4" height="96" fill="#10172A" opacity=".7" />
        </g>
      ))}
      {[600, 780, 960, 1120].map((x, i) => (
        <g key={i} transform={`translate(${x} ${392 - (i % 2) * 6})`} fill="#10172A" opacity=".85">
          <circle cx="0" cy="-34" r="9" /><rect x="-9" y="-24" width="18" height="34" rx="8" />
        </g>
      ))}
    </svg>
  )
}
