import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { ALL_INDIA, REGIONS, nearestRegion, openCityPicker, regionFor, setMyCity, useMyCity } from '../lib/city'
import { CityArt } from './CityArt'
import { Icon } from './Brand'

const ASKED = 'stallspot.city.asked'

/** Pick your city (BookMyShow style): popular cities with their landmark, search, "use my location", or all of India.
 *  Opens at the start of every visit to Discover or Explore; the header city button opens it any time. */
export function CityPicker() {
  const mine = useMyCity()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [onEntry, setOnEntry] = useState(false)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [others, setOthers] = useState<string[]>([])
  useEffect(() => { const h = () => { setOnEntry(false); setOpen(true) }; window.addEventListener('stallspot:city', h); return () => window.removeEventListener('stallspot:city', h) }, [])
  // Ask at the start of every visit (once per browser session), when people land on Discover or Explore.
  // Links straight to an event, a claim link or a workspace aren't interrupted.
  useEffect(() => {
    if (pathname !== '/' && pathname !== '/explore') return
    let asked = false
    try { asked = sessionStorage.getItem(ASKED) === '1'; sessionStorage.setItem(ASKED, '1') } catch { asked = mine !== null }
    if (!asked || mine === null) { setOnEntry(true); setOpen(true) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!open || others.length) return
    void supabase.rpc('public_event_cities').then(({ data }) => {
      const grouped = new Set(REGIONS.flatMap(r => r.cities.map(c => c.toLowerCase())))
      setOthers(((data ?? []) as { city: string }[]).map(c => c.city).filter(c => c && !grouped.has(c.toLowerCase())).sort())
    })
  }, [open, others.length])
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') choose(mine ?? ALL_INDIA) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })
  if (!open) return null
  function choose(name: string) { setMyCity(name); setOpen(false); setQ(''); setMsg(null) }
  const locate = () => {
    if (!navigator.geolocation) { setMsg('Your browser can’t share location. Pick your city below.'); return }
    setLocating(true); setMsg(null)
    navigator.geolocation.getCurrentPosition(p => {
      setLocating(false)
      const r = nearestRegion(p.coords.latitude, p.coords.longitude)
      if (r) choose(r.name); else setMsg('StallSpot isn’t in your area yet. Pick the nearest city, or see all of India.')
    }, () => { setLocating(false); setMsg('We couldn’t get your location. Pick your city below.') }, { timeout: 10000, maximumAge: 600000 })
  }
  const term = q.trim().toLowerCase()
  const pop = REGIONS.filter(r => !term || r.name.toLowerCase().includes(term) || r.cities.some(c => c.toLowerCase().includes(term)))
  const rest = others.filter(c => !term || c.toLowerCase().includes(term))
  const current = regionFor(mine)?.name ?? (mine === ALL_INDIA ? ALL_INDIA : null)
  return (
    <div className="city-picker-back" onClick={e => { if (e.target === e.currentTarget) choose(mine ?? ALL_INDIA) }}>
      <div className="city-picker" role="dialog" aria-modal="true" aria-labelledby="city-h">
        <div className="row between"><h2 id="city-h">{!mine ? 'Where are you?' : onEntry ? 'Still in this city?' : 'Change your city'}</h2>
          <button type="button" className="btn btn-ghost" aria-label="Close" style={{ minWidth: 44 }} onClick={() => choose(mine ?? ALL_INDIA)}>✕</button></div>
        <p className="small muted" style={{ margin: 0 }}>We’ll show markets and events in your city first. You can change it any time from the top of the page.</p>
        {mine && onEntry && <button type="button" className="btn btn-primary" onClick={() => choose(mine)} style={{ alignSelf: 'flex-start' }}><Icon name="pin" size={18} />Continue with {mine === ALL_INDIA ? 'all of India' : (regionFor(mine)?.name ?? mine)}</button>}
        <input type="search" aria-label="Search for your city" placeholder="Search for your city" value={q} onChange={e => setQ(e.target.value)} autoFocus={!mine} />
        <button type="button" className="btn city-locate" onClick={locate} disabled={locating}><Icon name="pin" size={18} />{locating ? 'Finding you…' : 'Use my current location'}</button>
        {msg && <p className="small" role="status" style={{ margin: 0 }}>{msg}</p>}
        {pop.length > 0 && <><h3 className="city-h3">Popular cities</h3>
          <div className="city-grid">{pop.map(r => (
            <button key={r.name} type="button" className={`city-tile ${current === r.name ? 'on' : ''}`} aria-pressed={current === r.name} onClick={() => choose(r.name)}>
              <span className="city-thumb"><CityArt city={r.art} /></span><span>{r.name}</span></button>))}</div></>}
        {rest.length > 0 && <><h3 className="city-h3">Other cities</h3>
          <div className="city-others">{rest.map(c => <button key={c} type="button" className={`pill ${current === c ? 'on' : ''}`} onClick={() => choose(c)}>{c}</button>)}</div></>}
        {term && !pop.length && !rest.length && <p className="small muted">No events in “{q}” yet. Pick a nearby city or see all of India.</p>}
        <button type="button" className={`btn ${mine === ALL_INDIA ? 'btn-dark' : 'btn-ghost'}`} onClick={() => choose(ALL_INDIA)} style={{ alignSelf: 'flex-start' }}>Show all of India</button>
      </div>
    </div>
  )
}

/** Header button: shows the chosen city; tapping it opens the picker. */
export function CityButton({ className = '' }: { className?: string }) {
  const mine = useMyCity()
  const label = mine === null ? 'Choose city' : mine === ALL_INDIA ? 'All India' : (regionFor(mine)?.name ?? mine)
  return <button type="button" className={`city-btn ${className}`.trim()} data-tour="city" onClick={openCityPicker} aria-label={`Your city: ${label}. Change city`}>
    <Icon name="pin" size={16} /><span>{label}</span><span aria-hidden className="city-caret">▾</span></button>
}
