import type { ReactNode } from 'react'

/**
 * City covers: when an event has no photo, its card shows its city's landmark in StallSpot's warm, friendly style,
 * with market stalls and bunting in front: India Gate for Delhi, Charminar for Hyderabad, Gateway of India for Mumbai…
 * Drawn here (no photos), decorative only. Cities without a drawing fall back to the category pattern (CoverArt).
 */
type City = { sky: [string, string]; draw: () => ReactNode }
const G = 172 // ground line

const arch = (x: number, w: number, top: number, fill: string) =>
  <path d={`M${x} ${G}V${top + w / 2}Q${x} ${top} ${x + w / 2} ${top - w * 0.15}Q${x + w} ${top} ${x + w} ${top + w / 2}V${G}Z`} fill={fill} />
const dome = (cx: number, base: number, r: number, fill: string) =>
  <><path d={`M${cx - r} ${base}Q${cx - r} ${base - r * 1.5} ${cx} ${base - r * 1.9}Q${cx + r} ${base - r * 1.5} ${cx + r} ${base}Z`} fill={fill} /><path d={`M${cx} ${base - r * 1.9}v-5`} stroke={fill} strokeWidth="1.5" /></>
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

const CITIES: Record<string, City> = {
  delhi: { sky: ['#FFD3A6', '#FFF3E0'], draw: () => <>   {/* India Gate */}
    <rect x="108" y="160" width="104" height="12" fill="#9E5332" />
    <rect x="122" y="64" width="76" height="96" fill="#B9653B" />
    <rect x="116" y="58" width="88" height="9" fill="#9E5332" />
    <rect x="128" y="42" width="64" height="16" fill="#B9653B" />
    <path d="M138 42Q160 22 182 42Z" fill="#9E5332" />
    {arch(146, 28, 104, '#FFE7CC')}
    <rect x="122" y="92" width="76" height="3" fill="#E9A77C" />
    <rect x="126" y="70" width="6" height="86" fill="#A85A34" /><rect x="188" y="70" width="6" height="86" fill="#A85A34" />
    <path d="M150 160h20l-3-14h-14Z" fill="#FFB347" opacity=".8" /></> },
  hyderabad: { sky: ['#FFE1B5', '#FFF7ED'], draw: () => <>   {/* Charminar */}
    <rect x="116" y="96" width="88" height="76" fill="#D9B97F" />
    <path d="M140 172V132Q140 112 160 104Q180 112 180 132V172Z" fill="#FFF1DA" />
    <rect x="112" y="88" width="96" height="9" fill="#B88D55" />
    <rect x="128" y="72" width="64" height="16" fill="#D9B97F" />
    {range(5).map(i => <path key={i} d={`M${133 + i * 12} 88v-8q3-5 6 0v8Z`} fill="#B88D55" />)}
    {[104, 202].map(x => <g key={x}>
      <rect x={x} y="44" width="14" height="128" fill="#C9A26A" />
      {[66, 96, 128].map(y => <rect key={y} x={x - 4} y={y} width="22" height="5" fill="#B88D55" />)}
      {dome(x + 7, 44, 9, '#B88D55')}</g>)}</> },
  mumbai: { sky: ['#CFE4F5', '#FFF7ED'], draw: () => <>   {/* Gateway of India */}
    <rect x="-400" y="164" width="1200" height="40" fill="#6FB0DA" />
    {range(14).map(i => <path key={i} d={`M${-60 + i * 34} 182q8-5 16 0`} stroke="#fff" strokeWidth="1.6" fill="none" opacity=".7" />)}
    <rect x="94" y="106" width="30" height="62" fill="#C49A6C" /><rect x="196" y="106" width="30" height="62" fill="#C49A6C" />
    <rect x="122" y="74" width="76" height="94" fill="#D4AB7C" />
    <path d="M144 168V114Q144 96 160 90Q176 96 176 114V168Z" fill="#FFF4E2" />
    <rect x="118" y="70" width="84" height="7" fill="#A97E52" />
    {[124, 142, 168, 186].map(x => <g key={x}><rect x={x} y="58" width="10" height="13" fill="#C49A6C" />{dome(x + 5, 58, 6, '#A97E52')}</g>)}
    {[100, 202].map(x => <g key={x}>{arch(x + 5, 14, 132, '#FFF4E2')}</g>)}</> },
  bengaluru: { sky: ['#D6EEE4', '#FFF7ED'], draw: () => <>   {/* Vidhana Soudha */}
    <rect x="52" y="124" width="216" height="48" fill="#DCD2B9" />
    {range(18).map(i => <rect key={i} x={58 + i * 12} y="130" width="3" height="38" fill="#B9AD8E" />)}
    <rect x="126" y="108" width="68" height="64" fill="#E6DEC8" />
    <path d="M120 110L160 92L200 110Z" fill="#B9AD8E" />
    {range(6).map(i => <rect key={i} x={132 + i * 11} y="112" width="4" height="56" fill="#B9AD8E" />)}
    <rect x="144" y="78" width="32" height="16" fill="#DCD2B9" />
    <path d="M140 80Q140 50 160 46Q180 50 180 80Z" fill="#C9BB97" /><path d="M160 46v-10" stroke="#8C7F5E" strokeWidth="2" /><circle cx="160" cy="34" r="2.5" fill="#E2B800" />
    {[84, 236].map(x => <g key={x}>{dome(x, 124, 9, '#C9BB97')}</g>)}</> },
  kolkata: { sky: ['#FFD4C2', '#FFF1E6'], draw: () => {   /* Howrah Bridge */
    const top = (x: number) => (x < 91 ? 128 - (x / 91) * 64 : x < 160 ? 64 + ((x - 91) / 69) * 30 : x < 229 ? 94 - ((x - 160) / 69) * 30 : 64 + ((x - 229) / 91) * 64)
    const xs = range(17).map(i => -8 + i * 21)
    return <>
      <rect x="-400" y="148" width="1200" height="60" fill="#8DB3D6" />
      <path d="M-400 140H800" stroke="#4B5B73" strokeWidth="7" />
      <path d={`M-8 ${top(-8)}${xs.map(x => `L${x} ${top(x)}`).join('')}`} stroke="#4B5B73" strokeWidth="4" fill="none" />
      {xs.slice(0, -1).map((x, i) => <path key={x} d={`M${x} ${i % 2 ? 140 : top(x)}L${xs[i + 1]} ${i % 2 ? top(xs[i + 1]) : 140}M${x} ${top(x)}V140`} stroke="#5E6F88" strokeWidth="2" />)}
      {[86, 224].map(x => <rect key={x} x={x} y="58" width="10" height="100" fill="#3D4A5E" />)}
      {range(10).map(i => <path key={i} d={`M${-20 + i * 36} 168q9-4 18 0`} stroke="#fff" strokeWidth="1.5" fill="none" opacity=".6" />)}
    </> } },
  jaipur: { sky: ['#FFD6DC', '#FFF5F0'], draw: () => {   /* Hawa Mahal */
    const tiers: [number, number, number][] = [[180, 140, 32], [150, 114, 26], [122, 92, 22], [94, 74, 18], [66, 60, 14], [40, 48, 12]]
    return <>{tiers.map(([w, y, h], t) => <g key={t}>
      <rect x={160 - w / 2} y={y} width={w} height={h} fill={t % 2 ? '#E8897A' : '#DE7363'} />
      {range(Math.floor(w / 13)).map(i => <path key={i} d={`M${160 - w / 2 + 5 + i * 13} ${y + h - 4}v-${h - 12}q3.5-5 7 0v${h - 12}Z`} fill="#FFD9CE" />)}
      {t > 0 && [160 - w / 2 + 4, 160 + w / 2 - 4].map(x => <g key={x}>{dome(x, y, 5, '#C95D4E')}</g>)}</g>)}
      {dome(160, 48, 8, '#C95D4E')}</> } },
  pune: { sky: ['#FFE4A8', '#FFF7ED'], draw: () => <>   {/* Shaniwar Wada */}
    <rect x="34" y="110" width="252" height="62" fill="#B47645" />
    {range(21).map(i => <rect key={i} x={36 + i * 12} y="103" width="7" height="8" fill="#B47645" />)}
    {[110, 180].map(x => <g key={x}><rect x={x} y="88" width="30" height="84" fill="#9C5F33" />{range(3).map(i => <rect key={i} x={x + i * 11} y="81" width="8" height="8" fill="#9C5F33" />)}</g>)}
    <path d="M144 172V130Q144 114 160 108Q176 114 176 130V172Z" fill="#5B3A1E" />
    {range(4).map(r => range(3).map(c => <circle key={`${r}${c}`} cx={151 + c * 9} cy={134 + r * 9} r="1.6" fill="#E2B800" />))}
    <path d="M160 108V58" stroke="#5B3A1E" strokeWidth="2" />
    <path d="M161 60L186 67L168 72L186 78L161 84Z" fill="#FF8C1A" /></> },
  chennai: { sky: ['#FFE0A3', '#FFF7ED'], draw: () => {   /* Kapaleeshwarar gopuram */
    const cols = ['#E2563B', '#F2B33D', '#3A8F7B', '#E2563B', '#F2B33D', '#3A8F7B', '#E2563B']
    return <>
      <rect x="118" y="142" width="84" height="30" fill="#D8C3A0" /><path d="M152 172V154q8-8 16 0V172Z" fill="#5B3A1E" />
      {cols.map((c, i) => { const y = 142 - i * 13, w0 = 80 - i * 6.5, w1 = w0 - 6.5
        return <g key={i}><path d={`M${160 - w0 / 2} ${y}L${160 - w1 / 2} ${y - 13}H${160 + w1 / 2}L${160 + w0 / 2} ${y}Z`} fill={c} />
          {range(Math.floor(w1 / 8)).map(k => <circle key={k} cx={160 - w1 / 2 + 5 + k * 8} cy={y - 6.5} r="1.6" fill="#FFF7ED" opacity=".8" />)}</g> })}
      <path d="M138 51Q138 36 160 34Q182 36 182 51Z" fill="#E2563B" />
      {range(5).map(i => <path key={i} d={`M${146 + i * 7} 35v-7`} stroke="#E2B800" strokeWidth="2.4" strokeLinecap="round" />)}
    </> } },
  ahmedabad: { sky: ['#FFEBB8', '#FFF7ED'], draw: () => <>   {/* Teen Darwaza + Uttarayan kites */}
    <rect x="66" y="100" width="188" height="72" fill="#C98A5A" />
    <rect x="62" y="94" width="196" height="8" fill="#A96E42" />
    {range(16).map(i => <path key={i} d={`M${66 + i * 12} 94v-6q4-5 8 0v6Z`} fill="#A96E42" />)}
    {[84, 145, 206].map(x => <path key={x} d={`M${x} 172V134Q${x} 116 ${x + 15} 110Q${x + 30} 116 ${x + 30} 134V172Z`} fill="#FFF1DC" />)}
    {[[52, 40, '#DE252D', -12], [250, 30, '#1D4E89', 10], [210, 64, '#2E7D6B', -6]].map(([x, y, c, r]) => <g key={String(x)} transform={`rotate(${r} ${x} ${y})`}>
      <path d={`M${x} ${Number(y) - 12}L${Number(x) + 10} ${y}L${x} ${Number(y) + 12}L${Number(x) - 10} ${y}Z`} fill={String(c)} />
      <path d={`M${x} ${Number(y) + 12}q4 10-3 20`} stroke={String(c)} strokeWidth="1.4" fill="none" /></g>)}</> },
  goa: { sky: ['#C9E8F6', '#FFF4DC'], draw: () => <>   {/* Panaji church + palms */}
    <rect x="-400" y="166" width="1200" height="40" fill="#F3D9A4" />
    {range(6).map(i => <rect key={i} x={112 + i * 6} y={160 + i * 2} width={96 - i * 12} height="2" fill="#E5E9EF" />)}
    <rect x="124" y="84" width="72" height="78" fill="#FFFFFF" stroke="#B7C6D8" />
    {[124, 178].map(x => <g key={x}><rect x={x} y="58" width="18" height="28" fill="#FFFFFF" stroke="#B7C6D8" /><path d={`M${x} 58L${x + 9} 46L${x + 18} 58Z`} fill="#DDE7F1" stroke="#B7C6D8" /><path d={`M${x + 6} 74v-6q3-4 6 0v6Z`} fill="#5C7EA3" /></g>)}
    <path d="M142 84L160 62L178 84Z" fill="#FFFFFF" stroke="#B7C6D8" /><circle cx="160" cy="76" r="4" fill="#E2B800" /><path d="M160 62v-10M156 56h8" stroke="#8C9BB0" strokeWidth="1.6" />
    <path d="M150 162V136q10-12 20 0V162Z" fill="#5C7EA3" />
    {[[56, 1], [270, -1]].map(([x, d]) => <g key={x}><path d={`M${x} 172q${d * 6}-40 ${d * -2}-82`} stroke="#8A5A2B" strokeWidth="5" fill="none" />
      {[-60, -20, 20, 60, 100].map(a => <path key={a} d={`M${x + d * -2} 90q${Math.cos((a * Math.PI) / 180) * 18} ${Math.sin((a * Math.PI) / 180) * 8 - 6} ${Math.cos((a * Math.PI) / 180) * 30} ${Math.sin((a * Math.PI) / 180) * 12 + 10}`} stroke="#2E7D6B" strokeWidth="4" fill="none" strokeLinecap="round" />)}</g>)}</> },
  kochi: { sky: ['#CDE9F2', '#FFF7ED'], draw: () => <>   {/* Chinese fishing nets */}
    <rect x="-400" y="148" width="1200" height="60" fill="#7FB7CF" />
    {range(10).map(i => <path key={i} d={`M${-20 + i * 36} 170q9-4 18 0`} stroke="#fff" strokeWidth="1.5" fill="none" opacity=".6" />)}
    <rect x="96" y="140" width="80" height="10" fill="#8C6A4E" />
    <path d="M120 142L214 48M136 142L84 60" stroke="#5A3E2B" strokeWidth="4" strokeLinecap="round" />
    <path d="M196 60L232 60L226 112Q212 124 196 112Z" fill="none" stroke="#5A3E2B" strokeWidth="1.5" />
    {range(4).map(i => <path key={i} d={`M${198 + i * 8} 60L${200 + i * 7} 116M196 ${72 + i * 12}H${230 - i * 2}`} stroke="#5A3E2B" strokeWidth=".9" />)}
    <path d="M84 60L60 110" stroke="#5A3E2B" strokeWidth="1.5" />{range(4).map(i => <circle key={i} cx={66 - i * 2} cy={96 + i * 6} r="3.4" fill="#8C8C8C" />)}</> },
  ncr: { sky: ['#DCE6F7', '#F6F8FF'], draw: () => <>   {/* Gurugram / Noida skyline + metro */}
    {[[40, 70, 34], [80, 46, 30], [116, 84, 26], [146, 30, 34], [186, 60, 28], [218, 40, 36], [258, 76, 30]].map(([x, y, w]) => <g key={x}>
      <rect x={x} y={y} width={w} height={150 - y} fill="#47628A" />
      {range(Math.floor((140 - y) / 10)).map(r => <rect key={r} x={x + 4} y={y + 6 + r * 10} width={w - 8} height="3" fill="#9DB4D6" opacity=".7" />)}</g>)}
    <rect x="-400" y="148" width="1200" height="8" fill="#2E3E58" />
    {range(9).map(i => <rect key={i} x={10 + i * 40} y="156" width="6" height="16" fill="#2E3E58" />)}
    <rect x="120" y="138" width="60" height="10" rx="3" fill="#E2B800" /><rect x="180" y="138" width="40" height="10" rx="3" fill="#F2C94C" /></> },
  chandigarh: { sky: ['#E1F0DA', '#FFF7ED'], draw: () => <>   {/* Shivalik hills over Sukhna Lake */}
    <path d="M-400 120L20 70L90 104L160 56L240 100L300 66L720 120V172H-400Z" fill="#8DB38A" />
    <path d="M-400 136L60 104L150 128L230 98L720 136V172H-400Z" fill="#6E9B6B" />
    <rect x="-400" y="150" width="1200" height="30" fill="#8FC1D6" />
    {[[110, 156], [196, 160]].map(([x, y]) => <path key={x} d={`M${x} ${y}h22l-4 5h-14Z M${x + 9} ${y}v-12l8 10Z`} fill="#DE252D" />)}</> },
}

const ALIASES: Record<string, string> = {
  'new delhi': 'delhi', delhi: 'delhi', faridabad: 'delhi', hyderabad: 'hyderabad', secunderabad: 'hyderabad',
  mumbai: 'mumbai', bombay: 'mumbai', 'navi mumbai': 'mumbai', thane: 'mumbai', bengaluru: 'bengaluru', bangalore: 'bengaluru',
  kolkata: 'kolkata', calcutta: 'kolkata', howrah: 'kolkata', jaipur: 'jaipur', pune: 'pune', 'pimpri-chinchwad': 'pune',
  chennai: 'chennai', madras: 'chennai', ahmedabad: 'ahmedabad', gandhinagar: 'ahmedabad', goa: 'goa', panaji: 'goa', panjim: 'goa',
  anjuna: 'goa', margao: 'goa', madgaon: 'goa', mapusa: 'goa', vasco: 'goa', kochi: 'kochi', cochin: 'kochi', ernakulam: 'kochi',
  gurugram: 'ncr', gurgaon: 'ncr', noida: 'ncr', 'greater noida': 'ncr', ghaziabad: 'ncr', chandigarh: 'chandigarh', mohali: 'chandigarh', panchkula: 'chandigarh',
}
export const cityKey = (city?: string | null) => ALIASES[(city ?? '').split(',')[0].trim().toLowerCase()] ?? null

/** Stalls and bunting in front of the landmark: StallSpot's market, in that city. */
function Market({ wide }: { wide: boolean }) {
  const xs = wide ? [-250, -190, -130, 400, 460, 520] : [-6, 262]
  const cols = [['#FECF03', '#DE252D'], ['#10172A', '#FECF03'], ['#DE252D', '#FFF7ED']]
  return <>
    {xs.map((x, i) => { const [a, b] = cols[i % 3]; return <g key={x}>
      <rect x={x + 6} y="150" width="52" height="22" fill="#FFF7ED" stroke="#10172A" strokeOpacity=".15" />
      {range(4).map(k => <path key={k} d={`M${x + k * 16} 136h16v12q-8 6-16 0Z`} fill={k % 2 ? a : b} />)}
      <rect x={x + 4} y="148" width="2.5" height="24" fill="#10172A" opacity=".5" /><rect x={x + 57} y="148" width="2.5" height="24" fill="#10172A" opacity=".5" /></g> })}
    <path d={wide ? 'M-270 14Q160 40 590 14' : 'M-10 14Q160 40 330 14'} stroke="#10172A" strokeOpacity=".35" strokeWidth="1" fill="none" />
    {range(wide ? 30 : 12).map(i => { const x = (wide ? -262 : -2) + i * 29; const t = (x - (wide ? -270 : -10)) / (wide ? 860 : 340); const y = 14 + 4 * 26 * t * (1 - t)
      return <path key={i} d={`M${x} ${y}l7 11 7-11Z`} fill={['#DE252D', '#FECF03', '#2E7D6B', '#FF8A65'][i % 4]} /> })}
  </>
}

export function CityArt({ city, wide = false }: { city?: string | null; wide?: boolean }) {
  const k = cityKey(city)
  if (!k) return null
  const c = CITIES[k]
  const id = `sky-${k}`
  return (
    <svg viewBox={wide ? '-270 0 860 200' : '0 0 320 200'} preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="city-art">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c.sky[0]} /><stop offset="1" stopColor={c.sky[1]} /></linearGradient></defs>
      <rect x="-400" y="-10" width="1200" height="220" fill={`url(#${id})`} />
      <circle cx={wide ? 420 : 262} cy="58" r="26" fill="#FECF03" opacity=".55" />
      <rect x="-400" y={G} width="1200" height="40" fill="#F4C9A0" />
      {c.draw()}
      <Market wide={wide} />
    </svg>
  )
}
