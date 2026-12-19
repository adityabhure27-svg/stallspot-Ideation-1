import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { friendlyError, likeText, must, ok } from '../lib/api'
import { useSession } from '../lib/session'
import { MODE, when } from '../lib/labels'
import { BrandLogo, CoverArt, HeroArt, Icon } from '../components/Brand'
import { CATEGORIES, catOf } from '../lib/categories'
import { coverSrcSet } from '../lib/seo'
import { CityArt, cityKey } from '../components/CityArt'
import { PILLARS } from '../lib/family'
import { ALL_INDIA, openCityPicker, regionFor, useMyCity } from '../lib/city'
import { Button, Empty, ErrorNote, useAsync, useTitle, useToast } from '../ui'

export type DiscoverRow = {
  id: string; slug: string; title: string; city: string | null; venue_name: string | null; starts_at: string; ends_at: string | null; timezone: string
  category: string; operating_mode: keyof typeof MODE; status: string; pricing_display: string | null; cover_image_path: string | null
  organizer_name: string | null; min_price: number | null; published_at: string | null; is_saved: boolean; is_original: boolean; capacity: number | null; listing_only?: boolean; stalls_left?: number | null; total_count: number
}
type Query = { q?: string; city?: string; cities?: string[]; category?: string; from?: string; to?: string; sort?: 'soonest' | 'newest'; saved?: boolean; original?: boolean; hosted?: boolean; limit?: number; offset?: number }

export async function discover(p: Query): Promise<DiscoverRow[]> {
  const res = await supabase.rpc('discover_events', {
    p_q: likeText(p.q), p_city: likeText(p.city), p_category: p.category || undefined, p_from: p.from || undefined, p_to: p.to || undefined,
    p_sort: p.sort ?? 'soonest', p_saved_only: p.saved ?? false, ...(p.original ? { p_original: true } : {}), ...(p.hosted !== undefined ? { p_hosted: p.hosted } : {}), p_limit: p.limit ?? 12, p_offset: p.offset ?? 0, ...(p.cities?.length ? { p_cities: p.cities } : {}),
  })
  const rows = must(res) as unknown as DiscoverRow[]
  // Gather meetups have their own page and stay out of event cards (the database does this too, from migration 2600)
  return p.category === 'meetup' || p.saved ? rows : rows.filter(r => r.category !== 'meetup')
}
async function cities() { return must(await supabase.rpc('public_event_cities')) as { city: string; event_count: number }[] }

/** Organizer uploads live in storage; listed markets may use a licensed Unsplash photo, loaded from Unsplash as its terms require. */
const coverUrl = (path?: string | null) => (!path ? null : path.startsWith('https://images.unsplash.com/') ? path : /^https?:/.test(path) ? null : supabase.storage.from('event-media').getPublicUrl(path).data.publicUrl)

/** Date windows in the visitor's local time. */
function dateWindow(kind: string, now = new Date()): { from?: string; to?: string } {
  const start = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
  const end = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x }
  if (kind === 'today') return { from: now.toISOString(), to: end(now).toISOString() }
  if (kind === 'weekend') {
    const day = now.getDay() // 0 Sun … 6 Sat
    const sat = new Date(now); sat.setDate(now.getDate() + ((6 - day + 7) % 7))
    const sun = new Date(sat); sun.setDate(sat.getDate() + 1)
    const from = day === 0 || day === 6 ? now : start(sat)
    return { from: from.toISOString(), to: end(day === 0 ? now : sun).toISOString() }
  }
  if (kind === 'month') { const e = new Date(now); e.setDate(now.getDate() + 30); return { from: now.toISOString(), to: end(e).toISOString() } }
  return {}
}

/** Save / unsave. Signed-out visitors are sent to sign in; RLS limits rows to the caller. */
function useSave(row: { id: string; is_saved: boolean; slug: string }) {
  const { session } = useSession()
  const nav = useNavigate()
  const toast = useToast()
  const [saved, setSaved] = useState(row.is_saved)
  const [busy, setBusy] = useState(false)
  useEffect(() => setSaved(row.is_saved), [row.is_saved])
  const toggle = async () => {
    if (!session) { nav(`/signin?next=${encodeURIComponent(`/e/${row.slug}`)}`); return }
    setBusy(true)
    try {
      if (saved) ok(await supabase.from('saved_events').delete().eq('event_id', row.id).eq('user_id', session.user.id))
      else ok(await supabase.from('saved_events').insert({ event_id: row.id, user_id: session.user.id }))
      setSaved(!saved); toast(saved ? 'Removed from saved' : 'Saved for later')
    } catch { toast('Couldn’t update saved events. Try again.') } finally { setBusy(false) }
  }
  return { saved, busy, toggle }
}

export function SaveButton({ row, className = 'icon-btn save', withText = false }: { row: { id: string; is_saved: boolean; slug: string; title: string }; className?: string; withText?: boolean }) {
  const { saved, busy, toggle } = useSave(row)
  return (
    <button type="button" className={className} disabled={busy} aria-pressed={saved} aria-label={withText ? undefined : `${saved ? 'Unsave' : 'Save'} ${row.title}`}
      onClick={e => { e.preventDefault(); e.stopPropagation(); toggle() }} style={{ color: saved ? 'var(--brand-red)' : 'var(--brand-navy)' }}>
      <Icon name="heart" filled={saved} />{withText && <span style={{ color: 'var(--text-primary)' }}>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  )
}

export function Cover({ row, wide = false }: { row: { id: string; category?: string | null; cover_image_path?: string | null; city?: string | null }; wide?: boolean }) {
  const url = coverUrl(row.cover_image_path)
  // Phones get a 400–800 px copy instead of the 1200 px original (cards are ~360 px wide).
  return url ? <img src={url} srcSet={coverSrcSet(url)} sizes={wide ? '(max-width: 900px) 100vw, 900px' : '(max-width: 640px) 92vw, 380px'} alt="" loading="lazy" decoding="async" /> : cityKey(row.city) ? <CityArt city={row.city} wide={wide} /> : <CoverArt seed={row.id} category={row.category} wide={wide} />
}

export function EventCard({ e }: { e: DiscoverRow }) {
  const cat = catOf(e.category)
  const price = e.listing_only ? null : e.category === 'meetup' ? 'Free · RSVP' : e.min_price != null ? `Stalls from ₹${Number(e.min_price).toLocaleString('en-IN')}` : e.pricing_display
  // Hosted = an approved (verified) organizer takes stall requests on StallSpot. Listed = StallSpot copied public facts; book with the organizer.
  const bookable = !e.listing_only && e.category !== 'meetup' && e.operating_mode !== 'lead_generation'
  return (
    <article className="card ev-card" style={{ position: 'relative' }}>
      <div className="ev-cover">
        <Cover row={e} />
        <span className="badge tag" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span>
        {e.is_original ? <span className="badge original-tag">StallSpot Original</span>
          : e.listing_only ? <span className="badge listed-tag">Listed · info only</span>
          : bookable ? <span className="badge book-tag">Book on StallSpot</span> : null}
        <SaveButton row={e} />
      </div>
      <div className="ev-body">
        <h3><Link to={`/e/${e.slug}`} style={{ textDecoration: 'none' }} className="stretch">{e.title}</Link></h3>
        <p className="ev-meta"><Icon name="calendar" size={16} />{when(e.starts_at, e.ends_at, e.timezone)}</p>
        <p className="ev-meta"><Icon name="pin" size={16} />{[e.venue_name, e.city].filter(Boolean).join(', ') || 'Venue to be announced'}</p>
        <div style={{ flex: 1 }} />
        <div className="row between small" style={{ marginTop: 6 }}>
          {e.listing_only ? <span className="muted">Book with the organizer</span>
            : <span className="verified">{e.organizer_name && <><Icon name="shield" size={14} />Verified · {e.organizer_name}</>}</span>}
          {price && <strong>{price}</strong>}
        </div>
        {bookable && e.stalls_left != null && <p className={`small stalls-left ${e.stalls_left <= 5 ? 'few' : ''}`}>{e.stalls_left === 0 ? 'All stalls taken · join the waitlist on the event page' : `${e.stalls_left} stall${e.stalls_left === 1 ? '' : 's'} left`}</p>}
      </div>
    </article>
  )
}

function Rail({ title, sub, rows, more, loading, error, reload, empty, hideEmpty, tour }: { title: string; sub?: string; rows: DiscoverRow[] | null; more: string; loading: boolean; error: string | null; reload: () => void; empty: string; hideEmpty?: boolean; tour?: string }) {
  // A row that hides when empty also waits for its results, so the page doesn't jump (and Back keeps your place)
  if (hideEmpty && (!rows || rows.length === 0) && !error) return null
  return (
    <section className="stack" aria-label={title} data-tour={tour}>
      <div className="section-head"><div><h2>{title}</h2>{sub && <p className="muted small">{sub}</p>}</div><Link to={more} className="btn btn-ghost">See all <Icon name="arrow" size={18} /></Link></div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !rows && <div className="rail">{[0, 1, 2, 3].map(i => <div key={i} className="skeleton" />)}</div>}
      {rows && rows.length === 0 && <Empty title={empty}>Try another city or date, or browse everything.</Empty>}
      {rows && rows.length > 0 && <div className="rail">{rows.map(e => <EventCard key={e.id} e={e} />)}</div>}
    </section>
  )
}

function SearchBar({ initial, cityList, compact = false }: { initial?: { q?: string; city?: string; date?: string }; cityList: string[]; compact?: boolean }) {
  const nav = useNavigate()
  const [q, setQ] = useState(initial?.q ?? '')
  const [city, setCity] = useState(initial?.city ?? '')
  const [date, setDate] = useState(initial?.date ?? '')
  const go = (e: FormEvent) => {
    e.preventDefault()
    const p = new URLSearchParams()
    if (q.trim()) p.set('q', q.trim()); if (city) p.set('city', city); if (date) p.set('date', date)
    nav(`/explore${p.size ? `?${p}` : ''}`)
  }
  return (
    <form className="searchbar" role="search" onSubmit={go} style={compact ? { boxShadow: 'var(--shadow-1)' } : undefined}>
      <SearchWhat q={q} setQ={setQ} cityList={cityList} />
      <label className="seg"><span>Where</span>
        <select value={city} onChange={e => setCity(e.target.value)}><option value="">Any city</option>{cityList.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
      <label className="seg"><span>When</span>
        <select value={date} onChange={e => setDate(e.target.value)}><option value="">Any date</option><option value="today">Today</option><option value="weekend">This weekend</option><option value="month">Next 30 days</option></select></label>
      <Button variant="primary"><Icon name="search" size={18} />Search</Button>
    </form>
  )
}

type Sugg = { key: string; label: string; hint?: string; icon: string; to: string }
/** "What" field with a suggestions dropdown: popular choices when empty, then matching events, cities and categories as you type. */
function SearchWhat({ q, setQ, cityList }: { q: string; setQ: (v: string) => void; cityList: string[] }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [events, setEvents] = useState<DiscoverRow[]>([])
  const myRegion = regionFor(useMyCity())
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const term = q.trim()
  // The list is positioned on screen (fixed), so the hero's rounded clipping never cuts it off.
  useEffect(() => {
    if (!open) return
    const place = () => { const r = box.current?.getBoundingClientRect(); if (r) setPos({ top: r.bottom + 10, left: Math.max(16, Math.min(r.left, window.innerWidth - Math.min(440, window.innerWidth - 32) - 16)) }) }
    place(); window.addEventListener('scroll', place, true); window.addEventListener('resize', place)
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place) }
  }, [open])
  useEffect(() => {
    if (term.length < 2) { setEvents([]); return }
    let stale = false
    const t = setTimeout(() => { discover({ q: term, limit: 5 }).then(r => { if (!stale) setEvents(r) }).catch(() => { if (!stale) setEvents([]) }) }, 220)
    return () => { stale = true; clearTimeout(t) }
  }, [term])
  useEffect(() => {
    const out = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', out); return () => document.removeEventListener('pointerdown', out)
  }, [])
  const low = term.toLowerCase()
  const cats = CATEGORIES.filter(c => c.key !== 'other' && c.key !== 'meetup')
  const items: Sugg[] = term.length < 2 ? [
    { key: 'weekend', label: myRegion ? `This weekend in ${myRegion.name}` : 'This weekend', hint: 'Everything on in the next few days', icon: 'calendar', to: '/explore?date=weekend' },
    ...cats.slice(0, 4).map(c => ({ key: `c-${c.key}`, label: c.label, icon: c.icon, to: `/explore?category=${c.key}` })),
    ...cityList.slice(0, 4).map(c => ({ key: `city-${c}`, label: `Markets in ${c}`, icon: 'pin', to: `/explore?city=${encodeURIComponent(c)}` })),
  ] : [
    ...events.map(e => ({ key: `e-${e.id}`, label: e.title, hint: [e.city, when(e.starts_at, e.ends_at, e.timezone)].filter(Boolean).join(' · '), icon: catOf(e.category).icon, to: `/e/${e.slug}` })),
    ...cityList.filter(c => c.toLowerCase().includes(low)).slice(0, 3).map(c => ({ key: `city-${c}`, label: `Markets in ${c}`, icon: 'pin', to: `/explore?city=${encodeURIComponent(c)}` })),
    ...cats.filter(c => c.label.toLowerCase().includes(low)).slice(0, 2).map(c => ({ key: `c-${c.key}`, label: c.label, icon: c.icon, to: `/explore?category=${c.key}` })),
    { key: 'all', label: `Search all for “${term}”`, icon: 'search', to: `/explore?q=${encodeURIComponent(term)}` },
  ]
  const pick = (it: Sugg) => { setOpen(false); setActive(-1); nav(it.to) }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(items.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(-1, a - 1)) }
    else if (e.key === 'Escape') { setOpen(false); setActive(-1) }
    else if (e.key === 'Enter' && open && active >= 0 && items[active]) { e.preventDefault(); pick(items[active]) }
  }
  return (
    <div className="seg suggest-wrap" ref={box}>
      <label htmlFor="search-what"><span>What</span></label>
      <input id="search-what" type="search" enterKeyHint="search" value={q} maxLength={80} placeholder="Search events" autoComplete="off"
        role="combobox" aria-expanded={open} aria-controls="search-suggest" aria-autocomplete="list" aria-label="Search events by name, city or venue"
        aria-activedescendant={open && active >= 0 ? `sugg-${active}` : undefined}
        onChange={e => { setQ(e.target.value); setOpen(true); setActive(-1) }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
      {open && items.length > 0 && <ul id="search-suggest" className="suggest" role="listbox" aria-label="Suggestions" style={pos ? { top: pos.top, left: pos.left } : undefined}>
        {term.length < 2 && <li className="suggest-head" role="presentation">Popular</li>}
        {items.map((it, i) => (
          <li key={it.key} id={`sugg-${i}`} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
            onPointerDown={e => e.preventDefault()} onClick={() => pick(it)} onPointerEnter={() => setActive(i)}>
            <Icon name={it.icon} size={18} /><span className="suggest-text"><strong>{it.label}</strong>{it.hint && <small>{it.hint}</small>}</span>
          </li>))}
      </ul>}
    </div>
  )
}

function CategoryGrid({ active }: { active?: string }) {
  const items = [...CATEGORIES.filter(c => c.key !== 'other' && c.key !== 'meetup'), { key: '', label: 'All Events', icon: 'grid', bg: '#10172A', fg: '#FECF03' }]
  return (
    <nav className="cats" aria-label="Browse by category">
      {items.map(c => (
        <Link key={c.key || 'all'} to={c.key ? `/explore?category=${c.key}` : '/explore'} className={`glass cat ${active === c.key ? 'on' : ''}`} aria-current={active === c.key ? 'page' : undefined}>
          <span className="ic" style={{ background: c.bg, color: c.fg }}><Icon name={c.icon} size={24} /></span>{c.label}
        </Link>
      ))}
    </nav>
  )
}

export function Home() {
  useTitle(null)
  const mine = useMyCity()
  const region = regionFor(mine)
  const city = region?.name ?? ''
  const inCity = region?.cities
  const cityQ = useAsync(cities, [])
  const cityList = (cityQ.data ?? []).map(c => c.city)
  const hosted = useAsync(() => discover({ cities: inCity, hosted: true, limit: 8 }), [city])
  const near = useAsync(() => discover({ cities: inCity, hosted: false, limit: 8 }), [city])
  const wk = dateWindow('weekend')
  const weekend = useAsync(() => discover({ ...wk, cities: inCity, limit: 8 }), [city])
  const fresh = useAsync(() => discover({ sort: 'newest', cities: inCity, limit: 8 }), [city])
  const where = city ? ` in ${city}` : ''
  return (
    <>
      <div className="page" style={{ paddingBottom: 24 }}>
        <section className="hero">
          <HeroArt />
          <div className="hero-copy">
            <span className="badge badge-brand" style={{ alignSelf: 'flex-start' }}>Markets · Festivals · Pop-ups · Experiences</span>
            <h1>Find your next reason to <em>step out.</em></h1>
            <p style={{ fontSize: 17, maxWidth: 480, color: '#334155' }}>Discover markets, festivals, pop-ups and experiences around you.</p>
            <div data-tour="search"><SearchBar cityList={cityList} /></div>
          </div>
        </section>

        <section className="stack" aria-label="Categories" data-tour="categories"><h2>Explore by category</h2><CategoryGrid /></section>

        <Rail tour="bookable" title={`Book a stall on StallSpot${where}`} sub="Verified organizers. See the stall map, request a stall and pay the organizer directly." rows={hosted.data} loading={hosted.loading}
          error={hosted.error} reload={hosted.reload} more="/explore?hosted=1" empty="" hideEmpty />

        <section className="stack" data-tour="soon">
          <div className="section-head">
            <div><h2>{city ? `More markets in ${city}` : 'More markets'}</h2><p className="muted small">{city || mine === ALL_INDIA ? 'Listed by StallSpot from organizers’ public pages: dates and places only. Book these stalls with the organizer.' : 'Pick your city to see what’s on near you.'}</p></div>
            <div className="row">
              <button type="button" className="btn" onClick={openCityPicker}><Icon name="pin" size={18} />{city ? 'Change city' : 'Choose city'}</button>
              <Link to="/explore?hosted=0" className="btn btn-ghost">See all <Icon name="arrow" size={18} /></Link>
            </div>
          </div>
          <ErrorNote error={near.error} onRetry={near.reload} />
          {near.loading && !near.data && <div className="rail">{[0, 1, 2, 3].map(i => <div key={i} className="skeleton" />)}</div>}
          {near.data && near.data.length === 0 && <Empty title={city ? `Nothing listed in ${city} yet.` : 'No upcoming events yet.'}>{city ? <>New markets are added every day. <Link to="/explore?india=1">See what’s on across India</Link>.</> : 'Check back soon.'}</Empty>}
          {near.data && near.data.length > 0 && <div className="rail">{near.data.map(e => <EventCard key={e.id} e={e} />)}</div>}
        </section>

        <Rail title={`This weekend${where}`} sub="Plans for Saturday and Sunday." rows={weekend.data} loading={weekend.loading} error={weekend.error} reload={weekend.reload} more="/explore?date=weekend" empty="Nothing on this weekend yet." />
        <GrowRow />

        <Rail title={`Newly announced${where}`} sub="Just published by organizers." rows={fresh.data} loading={fresh.loading} error={fresh.error} reload={fresh.reload} more="/explore?sort=newest" empty="No new events right now." />

        {cityQ.data && cityQ.data.length > 0 && (
          <section className="stack" aria-label="Explore by city">
            <h2>Explore by city</h2>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))' }}>
              {cityQ.data.map((c, i) => (
                <Link key={c.city} to={`/explore?city=${encodeURIComponent(c.city)}`} className="city-card" style={{ background: ['#10172A', '#B01D24', '#1E5A4C', '#1E2A44'][i % 4] }}>
                  <svg aria-hidden="true" viewBox="0 0 200 80" style={{ position: 'absolute', right: -10, top: -6, width: 180, opacity: .25 }}>
                    {Array.from({ length: 6 }, (_, k) => <path key={k} d={`M${k * 34} 0h34v40q-17 14-34 0Z`} fill={k % 2 ? '#FECF03' : '#FF8A65'} />)}
                  </svg>
                  <b>{c.city}</b><span>{c.event_count} upcoming event{c.event_count === 1 ? '' : 's'}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="glass" style={{ padding: 'clamp(20px, 4vw, 36px)', display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="stack" style={{ maxWidth: 560, gap: 8 }}>
            <span className="eyebrow">For vendors and organizers</span>
            <h2>Discover. Book. Grow.</h2>
            <p className="muted">Vendors find the right events and request stalls in a few taps. Organizers publish events, manage stall requests and verify payments in one workspace.</p>
          </div>
          <div className="row"><Link to="/signup" className="btn btn-primary">Join as a vendor</Link><Link to="/start" className="btn btn-dark">List your event</Link></div>
        </section>
      </div>
    </>
  )
}

/* Vendor-facing row of what's coming from the StallSpot family: small cards that scroll sideways on phones. */
function GrowRow() {
  return (
    <section className="stack" aria-labelledby="grow-h" data-tour="grow">
      <div className="section-head"><div><span className="eyebrow">For vendors · coming soon</span><h2 id="grow-h">Grow beyond your stall</h2>
        <p className="small muted">More ways to sell, get seen and meet other vendors with StallSpot.</p></div>
        <Link to="/family" className="btn btn-ghost">See all <Icon name="arrow" size={18} /></Link></div>
      <div className="grow-row">
        {PILLARS.filter(p => p.ask).map(p => (
          <Link key={p.key} to={`/family/${p.key}`} className="glass grow-card">
            <img src={`/brand/family/${p.key}.webp`} alt={p.name} loading="lazy" width={560} height={300} />
            <b>{p.ask}</b>
            <span className="small muted">{p.pitch}</span>
            <span className="row between grow-more"><span className="small">{p.live ? 'Open now →' : 'See how it works →'}</span><span className={`badge ${p.live ? 'badge-good' : 'badge-neutral'}`}>{p.live ? 'Open' : 'Coming soon'}</span></span>
          </Link>
        ))}
      </div>
    </section>
  )
}

export function Explore({ savedOnly = false }: { savedOnly?: boolean }) {
  const [sp, setSp] = useSearchParams()
  const { session } = useSession()
  const q = sp.get('q') ?? '', city = sp.get('city') ?? '', category = sp.get('category') ?? '', date = sp.get('date') ?? '', originals = sp.get('originals') === '1'
  const hostedParam = sp.get('hosted'), hostedOnly = hostedParam === '1' ? true : hostedParam === '0' ? false : undefined
  const india = sp.get('india') === '1'
  const mine = useMyCity()
  // Your city applies unless the link names a city, asks for all of India, or this is the Saved list.
  const region = !savedOnly && !city && !india ? regionFor(mine) : null
  useTitle(savedOnly ? 'Saved events' : category || city ? `${category ? catOf(category).label : 'Markets, festivals and pop-ups'}${city ? ` in ${city}` : ''}` : 'Explore events')  // same wording as the server-rendered title (lib/seo.ts)
  const sort = (sp.get('sort') === 'newest' ? 'newest' : 'soonest') as 'soonest' | 'newest'
  const cityQ = useAsync(cities, [])
  const [rows, setRows] = useState<DiscoverRow[] | null>(null)
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const PAGE = 12
  const load = async (offset: number) => {
    setBusy(true); setError(null)
    try {
      const r = await discover({ q, city, cities: region?.cities, category, ...dateWindow(date), sort, saved: savedOnly, original: originals, hosted: savedOnly ? undefined : hostedOnly, limit: PAGE, offset })
      setRows(prev => (offset === 0 ? r : [...(prev ?? []), ...r])); setTotal(r[0]?.total_count ?? (offset === 0 ? 0 : total))
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setRows(null); load(0) }, [q, city, category, date, sort, savedOnly, originals, hostedParam, session?.user.id, region?.name])
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }) }
  const active = [hostedOnly === true && 'Bookable on StallSpot', hostedOnly === false && 'Listed markets', originals && 'StallSpot Originals', q && `“${q}”`, city, category && catOf(category).label, date && { today: 'Today', weekend: 'This weekend', month: 'Next 30 days' }[date]].filter(Boolean)

  if (savedOnly && !session) return <div className="page"><Empty title="Sign in to see saved events">Save events you like and find them here later.</Empty><Link to="/signin?next=/saved" className="btn btn-primary" style={{ alignSelf: 'center' }}>Sign in</Link></div>
  return (
    <>
      <div className="page">
        <div className="stack" style={{ gap: 6 }}>
          <h1>{savedOnly ? 'Saved events' : 'Explore events'}</h1>
          <p className="muted">{savedOnly ? 'Events you’ve saved. Past events drop off automatically.' : 'Markets, festivals, pop-ups and experiences across India.'}</p>
        </div>
        {!savedOnly && <Link to="/family" className="family-strip small" data-tour="family-strip"><span><strong>New:</strong> StallSpot meetups, Originals and Community groups · Gifting and Spotlight coming soon</span><span aria-hidden="true">→</span></Link>}
        {!savedOnly && <div className="city-strip" role="status">
          <Icon name="pin" size={18} />
          <span>{city ? <>Showing <strong>{city}</strong></> : region ? <>Showing events in <strong>{region.name}</strong></> : <>Showing <strong>all of India</strong></>}</span>
          <button type="button" className="linklike" onClick={openCityPicker}>Change city</button>
          {(region || city) && <button type="button" className="linklike" onClick={() => { const n = new URLSearchParams(sp); n.delete('city'); n.set('india', '1'); setSp(n, { replace: true }) }}>See all of India</button>}
          {india && region === null && mine && mine !== ALL_INDIA && <button type="button" className="linklike" onClick={() => { const n = new URLSearchParams(sp); n.delete('india'); setSp(n, { replace: true }) }}>Back to {regionFor(mine)?.name}</button>}
        </div>}
        {!savedOnly && <SearchBar key={`${q}|${city}|${date}`} initial={{ q, city, date }} cityList={(cityQ.data ?? []).map(c => c.city)} compact />}
        {!savedOnly && (
          <div className="pill-row" role="group" aria-label="Category">
            <button className={`pill ${!category ? 'on' : ''}`} aria-pressed={!category} onClick={() => set('category', '')}>All</button>
            <button className={`pill ${hostedOnly === true ? 'on' : ''}`} aria-pressed={hostedOnly === true} onClick={() => set('hosted', hostedOnly === true ? '' : '1')} data-tour="bookable-filter">Bookable on StallSpot</button>
            <button className={`pill ${originals ? 'on' : ''}`} aria-pressed={originals} onClick={() => set('originals', originals ? '' : '1')}>StallSpot Originals</button>
            {CATEGORIES.filter(c => c.key !== 'meetup').map(c => <button key={c.key} className={`pill ${category === c.key ? 'on' : ''}`} aria-pressed={category === c.key} onClick={() => set('category', c.key)}>{c.label}</button>)}
          </div>
        )}
        <div className="row between">
          <p className="small" aria-live="polite">{rows ? `${total} event${total === 1 ? '' : 's'}` : 'Loading…'}{active.length ? ` · ${active.join(' · ')}` : ''}
            {active.length > 0 && <> · <button className="btn-ghost" style={{ background: 'none', border: 0, textDecoration: 'underline', cursor: 'pointer', padding: '0 4px', minHeight: 40, font: 'inherit' }} onClick={() => setSp(new URLSearchParams(), { replace: true })}>Clear filters</button></>}</p>
          <label className="row small"><span className="field-label">Sort</span>
            <select value={sort} onChange={e => set('sort', e.target.value === 'newest' ? 'newest' : '')} style={{ width: 'auto', minHeight: 40 }}>
              <option value="soonest">Happening soonest</option><option value="newest">Newly announced</option>
            </select></label>
        </div>
        <ErrorNote error={error} onRetry={() => load(0)} />
        {!rows && !error && <div className="grid">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="skeleton" />)}</div>}
        {rows && rows.length === 0 && (savedOnly
          ? <Empty title="No saved events yet.">Tap the heart on any event to keep it here.</Empty>
          : <Empty title="No events match these filters.">Try a different city, date or category.</Empty>)}
        {!savedOnly && <p className="caption">Events you can book on StallSpot come first, then markets StallSpot lists from public pages; each group is ordered by {sort === 'newest' ? 'when it was announced' : 'start date'}. No organizer pays for placement.</p>}
        {rows && rows.length > 0 && (savedOnly
          ? <section aria-labelledby="results-h"><h2 id="results-h" className="sr-only">Your saved events</h2><div className="grid">{rows.map(e => <EventCard key={e.id} e={e} />)}</div></section>
          : <>
            {rows.some(e => !e.listing_only) && <section aria-labelledby="hosted-h" className="stack"><h2 id="hosted-h">Book on StallSpot</h2><p className="small muted" style={{ margin: 0 }}>Verified organizers: live stall map, request a stall here, pay the organizer directly. <Link to="/help#hosted-vs-listed">Why this matters</Link></p>
              <div className="grid">{rows.filter(e => !e.listing_only).map(e => <EventCard key={e.id} e={e} />)}</div></section>}
            {rows.some(e => e.listing_only) && <section aria-labelledby="listed-h" className="stack"><h2 id="listed-h">More markets{city ? ` in ${city}` : region ? ` in ${region.name}` : ''}</h2><p className="small muted" style={{ margin: 0 }}>Listed by StallSpot from organizers’ public pages: dates and places only. Book these stalls with the organizer. <Link to="/help#listed">What “listed” means</Link></p>
              <div className="grid">{rows.filter(e => e.listing_only).map(e => <EventCard key={e.id} e={e} />)}</div></section>}
          </>)}
        {rows && rows.length < total && <Button busy={busy} onClick={() => load(rows.length)} style={{ alignSelf: 'center' }}>Load more events</Button>}
        {savedOnly && <Link to="/explore" className="btn" style={{ alignSelf: 'center' }}>Explore events</Link>}
      </div>
    </>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-in">
        <div className="stack">
          <BrandLogo variant="dark" height={48} />
          <p className="footer-tagline">Explore more.<br />Live <span>more.</span></p>
          <p className="footer-sub">Discover · Book · Grow</p>
        </div>
        <div><h2 className="footer-h">Discover</h2><ul><li><Link to="/explore">All events</Link></li><li><Link to="/explore?date=weekend">This weekend</Link></li><li><Link to="/explore?sort=newest">Newly announced</Link></li><li><Link to="/saved">Saved events</Link></li></ul></div>
        <div><h2 className="footer-h">Categories</h2><ul>{CATEGORIES.slice(0, 4).map(c => <li key={c.key}><Link to={`/explore?category=${c.key}`}>{c.label}</Link></li>)}</ul></div>
        <div><h2 className="footer-h">Vendors</h2><ul><li><Link to="/signup">Join as a vendor</Link></li><li><Link to="/vendor">Vendor dashboard</Link></li></ul></div>
        <div><h2 className="footer-h">Organizers</h2><ul><li><Link to="/start">List your event</Link></li><li><Link to="/organizer">Organizer workspace</Link></li></ul></div>
        <div><h2 className="footer-h">Legal</h2><ul><li><Link to="/support">Support</Link></li><li><Link to="/help">Help &amp; FAQ</Link></li><li><Link to="/legal/terms">Terms of Use</Link></li><li><Link to="/legal/privacy">Privacy Policy</Link></li><li><Link to="/legal/refunds">Refunds & Cancellation</Link></li><li><Link to="/legal/grievance">Grievances & Contact</Link></li><li><Link to="/legal">All legal pages</Link></li><li><Link to="/delete-account">Delete account</Link></li><li><Link to="/admin/login">Team sign-in</Link></li></ul></div>
      </div>
      <div style={{ borderTop: '1px solid rgba(255,255,255,.12)' }}><p className="small" style={{ maxWidth: 1200, margin: '0 auto', padding: '14px 20px', color: '#AEB6C7' }}>© {new Date().getFullYear()} StallSpot. Payments are made directly to organizers; StallSpot doesn’t hold or process money.</p></div>
    </footer>
  )
}

