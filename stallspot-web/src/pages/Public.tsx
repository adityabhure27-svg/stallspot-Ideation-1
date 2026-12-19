import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { NotFound } from '../components/States'
import { idem, maybe, ok, rpc, safeNext } from '../lib/api'
import { useSession } from '../lib/session'
import { HOST_TYPES, JOIN_HOW, hostLabel, money, when } from '../lib/labels'
import { StallPicker } from '../components/StallPicker'
import { ConsentBox, consentMeta } from '../components/Consent'
import { ReportEvent, SellerCard } from './Legal'
import { QuickJoin, savePending, takePending } from '../components/QuickJoin'
import { BrandLogo, Icon } from '../components/Brand'
import { catOf } from '../lib/categories'
import { HostVsListed } from '../components/HostVsListed'
import { eventSummary, THIN_DESCRIPTION, type SeoEvent } from '../lib/seo'
import { Cover, SaveButton } from './Discover'
import { NewPasswordForm } from '../components/Password'
import { Badge, Button, Card, ErrorNote, Field, Loading, Note, Pills, useAction, useAsync, useTitle } from '../ui'


async function loadEvent(slug: string, uid?: string) {
  const ev = maybe(await supabase.from('events').select('*').eq('slug', slug).maybeSingle())
  if (!ev) return null
  const [org, cats, saved] = await Promise.all([
    ev.organizer_id ? supabase.from('organizer_profiles').select('display_name,city,host_type,status').eq('id', ev.organizer_id).maybeSingle() : Promise.resolve({ data: null }),  // listed markets have no organizer
    supabase.from('event_categories').select('*').eq('event_id', ev.id).order('sort_order'),
    uid ? supabase.from('saved_events').select('event_id').eq('event_id', ev.id).eq('user_id', uid).maybeSingle() : Promise.resolve({ data: null }),
  ])
  return { ev, org: org.data, cats: cats.data ?? [], isSaved: !!saved.data }
}

/** The organizer's description, led by a factual one-line summary when the description is short
    (built only from the event's own fields, so visitors and search engines get a readable overview). */
function About({ ev, heading }: { ev: object; heading: string }) {
  const e = ev as SeoEvent
  const desc = (e.description ?? '').trim()
  return (
    <Card>
      <h2>{heading}</h2>
      {desc.length < THIN_DESCRIPTION && <p>{eventSummary(e)}</p>}
      {desc && <p style={{ whiteSpace: 'pre-line' }}>{desc}</p>}
    </Card>
  )
}

type Action = null | 'enquiry' | 'callback' | 'book'

/** What each operating mode lets a vendor do, in plain words. Enquiry ≠ request ≠ reservation ≠ confirmed booking. */
const MODE_STEPS: Record<string, string[]> = {
  lead_generation: ['Send an enquiry or ask for a callback', 'The organizer contacts you', 'Stall and payment are agreed with them directly'],
  website_booking: ['Request a stall (not a reservation)', 'Organizer proposes a stall to you', 'Accept it and pay the organizer directly', 'Booking is confirmed once they verify payment'],
  meetup: ['RSVP in one tap (it’s free)', 'Get a reminder the day before', 'Come along and meet other vendors'],
  combined: ['Request a stall, or just ask a question', 'Organizer proposes a stall to you', 'Accept it and pay the organizer directly', 'Booking is confirmed once they verify payment'],
}

export function EventPage() {
  const { slug = '' } = useParams()
  const { session, available } = useSession()
  const { data, error, loading, reload } = useAsync(() => loadEvent(slug, session?.user.id), [slug, session?.user.id])
  const [action, setAction] = useState<Action>(null)
  const [pref, setPref] = useState('')
  const [leadMsg, setLeadMsg] = useState('')
  const [opened, setOpened] = useState('')
  const formRef = useRef<HTMLDivElement>(null)
  const ev0 = data?.ev
  useTitle(ev0 ? ev0.title : loading ? null : 'Event not found',
    ev0 ? [when(ev0.starts_at, ev0.ends_at, ev0.timezone), [ev0.venue_name, ev0.city].filter(Boolean).join(', '), ev0.description].filter(Boolean).join(' · ') : null)
  const stallsQ = useAsync(() => (ev0 && ev0.operating_mode !== 'lead_generation' ? rpc('get_stall_availability', { p_event: ev0.id }) : Promise.resolve(null)), [ev0?.id])
  const resume = useAction()
  useEffect(() => {
    if (!session || !available.includes('vendor')) return
    const p = takePending(slug); if (!p) return
    const call = rpc as unknown as (fn: string, args: unknown) => Promise<unknown>
    void resume.run('resume', () => call(p.fn, p.args), p.fn === 'rsvp_meetup' ? 'Your RSVP is in' : p.fn === 'want_stall' ? 'Noted: we’ll tell the organizer' : p.fn === 'submit_lead' ? 'Your message was sent to the organizer' : 'Your stall request was sent to the organizer')
  }, [session, available, slug]) // eslint-disable-line react-hooks/exhaustive-deps
  // Bring the form into view when a vendor starts an action (it lives below the event details).
  useEffect(() => {
    if (!action || !formRef.current) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    formRef.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    formRef.current.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }, [action])
  // One yellow button per screen: the phone bottom bar steps aside while the page's own main button is on screen.
  const [barHidden, setBarHidden] = useState(true)
  useEffect(() => {
    let raf = 0
    const check = () => { raf = 0
      const H = window.innerHeight
      const seen = (el: Element | null, min: number) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.height > 0 && Math.min(r.bottom, H - 86) - Math.max(r.top, 70) > min }
      // the bar steps aside while the page's own button is on screen, or while the stall map fills the screen
      setBarHidden([...document.querySelectorAll('.choose-cta, .stall-detail .btn-primary')].some(el => seen(el, 0)) || (() => { const m = document.getElementById('layout')?.getBoundingClientRect(); return !!m && m.top < H - 86 && m.bottom > H * 0.45 })())
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(check) }
    check(); const t = window.setInterval(check, 700)
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); window.clearInterval(t); if (raf) cancelAnimationFrame(raf) }
  }, [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  if (!data) return <NotFound what="event" />
  const { ev, org, cats, isSaved } = data
  if (ev.listing_only) return <ListedEvent ev={ev} isSaved={isSaved} />
  const cat = catOf((ev as { category?: string }).category)
  const isMeetup = cat.key === 'meetup'
  const canLead = ev.operating_mode !== 'website_booking' && !isMeetup
  const canBook = ev.operating_mode !== 'lead_generation' && ev.status === 'published'
  const stalls = stallsQ.data ?? []
  const free = stalls.filter(x => x.availability === 'available')
  const from = free.reduce<number | null>((m, x) => (x.price_amount != null && (m == null || x.price_amount < m) ? x.price_amount : m), null)
  const chosen = stalls.find(x => x.stall_id === pref) ?? stalls.find(x => x.stall_id === opened && x.availability === 'available')
  // booking events open on their stall map (seat-picker style); enquiry-only events lead with the details
  const stallFirst = ev.operating_mode !== 'lead_generation'
  const toLayout = () => document.getElementById('layout')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const jump = (id: string) => (e: MouseEvent) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  const leadAction: Action = ev.allow_callback ? 'callback' : ev.allow_enquiry ? 'enquiry' : null
  const isVendor = available.includes('vendor')
  const place = [ev.venue_name, ev.city].filter(Boolean).join(', ')
  const mapsUrl = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueLine(ev.venue_name, ev.venue_address, ev.city))}` : null
  const share = async () => {
    const url = location.href
    try { if (navigator.share) await navigator.share({ title: ev.title, url }); else { await navigator.clipboard.writeText(url) } } catch { /* cancelled */ }
  }
  return (
    <>
      <div className="page">
        {!['published', 'registration_closed', 'ongoing', 'completed'].includes(ev.status) && (
          <Note tone="warn"><strong>Preview only.</strong> This event is {ev.status === 'draft' ? 'a draft' : ev.status} and isn’t visible to the public. Only you and your event team can see this page.</Note>
        )}
        <div className="row between ev-crumbs">
          <nav aria-label="Breadcrumb" className="small crumbs"><Link to="/explore">Explore</Link> / <Link to={`/explore?category=${cat.key}`}>{cat.label}</Link></nav>
          <div className="row" style={{ gap: 4 }}>
            <SaveButton row={{ id: ev.id, slug: ev.slug, title: ev.title, is_saved: isSaved }} className="icon-btn save" />
            <button type="button" className="icon-btn" aria-label="Share this event" onClick={share}><Icon name="arrow" size={20} /></button>
          </div>
        </div>
        {/* Stall-first: a compact header, then the stall map straight away (like picking seats); details follow below. */}
        <section className={`glass-strong ev-head ${stallFirst ? 'ev-head-compact' : ''}`} data-tour="event-head">
          <div className="ev-thumb"><Cover wide row={{ id: ev.id, category: cat.key, city: ev.city, cover_image_path: (ev as { cover_image_path?: string | null }).cover_image_path }} /></div>
          <div className="ev-head-text">
            {(!stallFirst || ev.is_original || ['registration_closed', 'ongoing'].includes(ev.status)) && <div className="row">
              {ev.is_original && <Link to="/family/originals" className="badge original-inline">StallSpot Original</Link>}
              {!stallFirst && <><span className="badge" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span><Badge tone="info">{isMeetup ? 'Free · RSVP' : JOIN_HOW[ev.operating_mode]}</Badge></>}
              {ev.status === 'registration_closed' && <Badge tone="warn">Vendor registration closed</Badge>}{ev.status === 'ongoing' && <Badge tone="good">Happening now</Badge>}</div>}
            <h1>{ev.title}</h1>
            {org?.status === 'approved' && <p className="row small" style={{ margin: 0, flexWrap: 'wrap', gap: 8 }} data-tour="event-hosted">
              {!isMeetup && ev.operating_mode !== 'lead_generation' && <span className="badge book-inline">Book on StallSpot</span>}
              <span className="verified" style={{ whiteSpace: 'normal' }}><Icon name="shield" size={14} />Verified organizer · {org.display_name}</span>
              <Link to="/help#hosted-vs-listed" className="small">What this means</Link></p>}
            <div className="facts">
              <div className="fact"><Icon name="calendar" /><span>{when(ev.starts_at, ev.ends_at, ev.timezone)}</span></div>
              <div className="fact"><Icon name="pin" /><span>{place || 'Venue to be announced'}{mapsUrl && <> · <a href={mapsUrl} target="_blank" rel="noreferrer">Directions</a></>}</span></div>
              {!stallFirst && <div className="fact"><Icon name="store" /><span>Hosted by {org?.display_name ?? 'Organizer'}{hostLabel(org?.host_type) ? <span className="muted"> · {hostLabel(org?.host_type)}</span> : null}</span></div>}
            </div>
            {stallFirst && stalls.length > 0 && <p className="small ev-avail"><strong>{free.length} of {stalls.length} stalls free</strong>{from != null ? ` · from ${money(from)}` : ''} · {JOIN_HOW[ev.operating_mode]}</p>}
            {isMeetup && <div className="choose-cta"><RsvpPanel ev={ev} compact /></div>}
            {!canBook && canLead && leadAction && <div className="choose-cta"><button type="button" className="btn btn-primary" onClick={() => setAction(leadAction)}>{leadAction === 'callback' ? 'Request a callback' : 'Ask the organizer'}</button><span className="small">The organizer arranges stalls with you directly.</span></div>}
          </div>
        </section>
        <nav className="ev-tabs" aria-label="On this page" data-tour="ev-tabs">
          {stallFirst && <a href="#layout" onClick={jump('layout')}>Stalls</a>}
          <a href="#about" onClick={jump('about')}>About</a>
          <a href="#terms" onClick={jump('terms')}>Rules{ev.operating_mode !== 'lead_generation' ? ' & refunds' : ''}</a>
          <a href="#organizer" onClick={jump('organizer')}>Organizer</a>
        </nav>
        <div className="split ev-split">
          <div className="main stack">
            {stallFirst && <div id="layout" className="ev-anchor"><Card tour="stall-layout"><h2>Choose your stall</h2><p className="small muted">Availability is live. Choosing a stall marks it as your preference only; it isn’t held for you.</p><StallPicker eventId={ev.id} value={pref} purpose="prefer" onOpen={setOpened} onChange={id => {
              setPref(id); if (canBook) setAction('book')
            }} onAsk={canLead && ev.allow_callback ? st => {
              setLeadMsg(`About stall ${st.code}${st.zone ? ` (${st.zone})` : ''}: `); setAction('callback')
            } : undefined} /></Card></div>}
            <div id="about" className="ev-anchor stack">
              <About ev={ev} heading="About this event" />
              <Card>
                <h2>Details</h2>
                <dl className="kv">
                  <dt>Venue</dt><dd>{venueLine(ev.venue_name, ev.venue_address, ev.city) || '—'}</dd>
                  {stallFirst && <><dt>Hosted by</dt><dd>{org?.display_name ?? 'Organizer'}{hostLabel(org?.host_type) ? ` · ${hostLabel(org?.host_type)}` : ''}</dd></>}
                  {ev.registration_closes_at && <><dt>Vendor registration closes</dt><dd>{when(ev.registration_closes_at, null, ev.timezone)}</dd></>}
                  {ev.pricing_display && <><dt>Stall pricing</dt><dd>{ev.pricing_display}</dd></>}
                </dl>
                {cats.length > 0 && <><p className="field-label">Vendor categories</p><div className="row">{cats.map(c => <Badge key={c.id} tone={c.is_open ? 'good' : 'neutral'}>{c.name}{c.is_open ? ' · open' : ' · closed'}</Badge>)}</div></>}
              </Card>
            </div>
            <div id="terms" className="ev-anchor stack">
              {ev.rules && <Card><h2>{isMeetup ? 'Good to know' : 'Vendor rules'}</h2><p style={{ whiteSpace: 'pre-line' }}>{ev.rules}</p></Card>}
              {ev.operating_mode !== 'lead_generation' && <Card tour="refund-terms"><h2>Cancellation & refunds</h2>
                {ev.cancellation_policy ? <p style={{ whiteSpace: 'pre-line' }}>{ev.cancellation_policy}</p> : <p className="small">This organizer hasn’t published refund terms. Ask them before you pay.</p>}
                <p className="caption">Set by the organizer, who refunds stall fees. See <Link to="/legal/refunds">how refunds work</Link>.</p></Card>}
              {!ev.rules && ev.operating_mode === 'lead_generation' && <p className="small muted">No special rules listed. Ask the organizer if you need anything.</p>}
            </div>
            <div id="organizer" className="ev-anchor stack">
              <SellerCard eventId={ev.id} />
              <ReportEvent eventId={ev.id} />
            </div>
          </div>
          <aside className="side">
            <div className="glass-strong cta-panel" data-tour="vendor-panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span className="eyebrow">{isMeetup ? 'StallSpot Gather' : 'For vendors'}</span>
              <h3>{isMeetup ? 'Join this meetup' : canBook ? 'Want a stall here?' : 'Interested in selling here?'}</h3>
              {isMeetup && <RsvpPanel ev={ev} />}
              {canBook && <Button variant="dark" onClick={() => setAction('book')}>Request a stall</Button>}
              {canLead && ev.allow_enquiry && <Button onClick={() => setAction('enquiry')}>Ask the organizer</Button>}
              {canLead && ev.allow_callback && <Button onClick={() => setAction('callback')}>Request a callback</Button>}
              {!canBook && !canLead && !isMeetup && <p className="small muted">This event isn’t taking requests right now.</p>}
              {!session && (canBook || canLead) && <p className="small muted">No account needed to look around. You’ll add your details in one short step when you send a request. <Link to={`/signin?next=${encodeURIComponent(`/e/${ev.slug}`)}`}>Already a vendor? Sign in</Link></p>}
              <div className="stack" style={{ gap: 6 }}>
                <p className="field-label">How it works</p>
                <ol className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>{(MODE_STEPS[isMeetup ? 'meetup' : ev.operating_mode] ?? []).map(s => <li key={s}>{s}</li>)}</ol>
              </div>
              <Note tone="info">{isMeetup ? 'Free to attend. If it’s full, you join the waitlist and we tell you as soon as a spot opens.' : ev.operating_mode === 'lead_generation' ? 'An enquiry is a conversation, not a booking. The organizer arranges stalls directly with you.' : 'A stall request doesn’t reserve a stall. Uploading payment proof doesn’t confirm it either: your booking is confirmed only after the organizer verifies payment.'}</Note>
            </div>
          </aside>
        </div>
        <div ref={formRef} style={{ scrollMarginTop: 90 }}>
          {action === 'book' && <BookForm eventId={ev.id} slug={ev.slug} city={ev.city} ready={!!session && isVendor} cats={cats.filter(c => c.is_open)} pref={pref} setPref={setPref} onDone={() => setAction(null)} />}
          {(action === 'enquiry' || action === 'callback') && <LeadForm key={`${action}-${leadMsg}`} eventId={ev.id} slug={ev.slug} city={ev.city} ready={!!session && isVendor} type={action} initial={leadMsg} onDone={() => { setAction(null); setLeadMsg('') }} />}
        </div>
        {!action && (canBook || canLead) && <div className={`ev-bar ${barHidden ? 'ev-bar-off' : ''}`} role="region" aria-label="Next step" aria-hidden={barHidden || undefined}>
          {canBook && chosen ? <><span className="small"><strong>Stall {chosen.code}</strong> · {money(chosen.price_amount)}</span><button type="button" className="btn btn-primary" onClick={() => { setPref(chosen.stall_id); setAction('book') }}>Request this stall</button></>
            : canBook && stalls.length > 0 ? <><span className="small"><strong>{free.length} stalls free</strong>{from != null ? ` · from ${money(from)}` : ''}</span><button type="button" className="btn btn-primary" onClick={toLayout}>Choose a stall</button></>
            : canBook ? <><span className="small">Want a stall here?</span><button type="button" className="btn btn-primary" onClick={() => setAction('book')}>Request a stall</button></>
            : leadAction && <><span className="small">Interested in selling here?</span><button type="button" className="btn btn-primary" onClick={() => setAction(leadAction)}>{leadAction === 'callback' ? 'Request a callback' : 'Ask the organizer'}</button></>}
        </div>}
      </div>
    </>
  )
}

/**
 * A market StallSpot listed from its organizer's public page ("Listed by StallSpot"): facts and a link to the organizer,
 * no stall booking. Vendors tap "I want a stall here" (that demand is what we show the organizer when we invite them);
 * the organizer can ask to claim the listing or take it down.
 */
type ListedEv = { booking_info: string | null; pricing_display: string | null; cover_image_path: string | null; cover_credit: string | null; id: string; slug: string; title: string; city: string | null; venue_name: string | null; venue_address: string | null; category: string; starts_at: string | null; ends_at: string | null; timezone: string; description: string | null; external_url: string | null }
function ListedEvent({ ev, isSaved }: { ev: ListedEv; isSaved: boolean }) {
  const cat = catOf(ev.category)
  // One view per browser session: a daily total only, shown to the organizer on their invite link as insights.
  useEffect(() => { const k = `stallspot.viewed.${ev.id}`; try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1') } catch { /* private mode: still count */ } void rpc('record_listing_view', { p_event: ev.id }) }, [ev.id])
  const place = [ev.venue_name, ev.city].filter(Boolean).join(', ')
  const mapsUrl = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueLine(ev.venue_name, ev.venue_address, ev.city))}` : null
  return (
    <div className="page">
      <div className="row between ev-crumbs">
        <nav aria-label="Breadcrumb" className="small crumbs"><Link to="/explore">Explore</Link> / <Link to={`/explore?category=${cat.key}`}>{cat.label}</Link></nav>
        <SaveButton row={{ id: ev.id, slug: ev.slug, title: ev.title, is_saved: isSaved }} className="icon-btn save" />
      </div>
      <section className="glass-strong ev-head" data-tour="event-head">
        <div className="ev-thumb"><Cover wide row={{ id: ev.id, category: cat.key, city: ev.city, cover_image_path: ev.cover_image_path }} /></div>
        <div className="ev-head-text">
          <div className="row"><span className="badge" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span><Badge tone="neutral">Listed by StallSpot</Badge></div>
          <h1>{ev.title}</h1>
          <div className="facts">
            <div className="fact"><Icon name="calendar" /><span>{when(ev.starts_at, ev.ends_at, ev.timezone)}</span></div>
            <div className="fact"><Icon name="pin" /><span>{place || 'Venue to be announced'}{mapsUrl && <> · <a href={mapsUrl} target="_blank" rel="noreferrer">Directions</a></>}</span></div>
          </div>
          {ev.cover_credit && <p className="caption">Illustrative photo: {ev.cover_credit} on Unsplash</p>}
          <p className="small">This organizer doesn’t take stall bookings on StallSpot yet. We listed their market so you can find it. <Link to="/help#listed">What “Listed” means</Link></p>
        </div>
      </section>
      <div className="split ev-split">
        <div className="main stack">
          <About ev={ev} heading="About this market" />
          <Card>
            <h2>Book a stall with the organizer</h2>
            {(ev.pricing_display || ev.booking_info) && <dl className="kv">
              {ev.pricing_display && <><dt>Stall price</dt><dd>{ev.pricing_display}</dd></>}
              {ev.booking_info && <><dt>How to get a stall</dt><dd style={{ whiteSpace: 'pre-line' }}>{ev.booking_info}</dd></>}
            </dl>}
            <p className="small">Stalls, prices and payment are handled by the organizer, not StallSpot. This link is where we found the market; check the organizer’s own terms before you pay anyone.</p>
            {ev.external_url && <a className="btn btn-dark" href={ev.external_url} target="_blank" rel="noopener noreferrer nofollow" style={{ alignSelf: 'flex-start' }}>Where to find details <Icon name="arrow" size={18} /></a>}
          </Card>
          <OrganizerAsk eventId={ev.id} />
        </div>
        <aside className="side">
          <div className="glass-strong cta-panel" data-tour="want-stall" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="eyebrow">For vendors</span>
            <h3>Want a stall here?</h3>
            <WantStall ev={ev} />
          </div>
        </aside>
      </div>
    </div>
  )
}

/** Listed markets: vendors only register interest or ask StallSpot to call them. StallSpot shows organizers how many
    vendors are interested (counts only) when inviting them to claim the market; vendor details are never shared. */
function WantStall({ ev }: { ev: { id: string; slug: string; city: string | null } }) {
  const { session } = useSession()
  const q = useAsync(async () => (await rpc('listing_status', { p_event: ev.id })) as unknown as { interested: number; mine: boolean } | null, [ev.id, session?.user.id])
  const a = useAction()
  const [join, setJoin] = useState<null | 'interest' | 'call'>(null)
  const n = q.data?.interested ?? 0
  const send = (call: boolean) => a.run(call ? 'call' : 'want', () => rpc('want_stall', { p_event: ev.id, p_help: call, p_note: call ? 'Call me' : undefined }), call ? 'Done: we’ll call you' : 'Added to the interested list').then(() => q.reload())
  const undo = () => a.run('undo', () => rpc('withdraw_stall_interest', { p_event: ev.id }), 'Removed').then(() => q.reload())
  const pick = (call: boolean) => (session ? void send(call) : setJoin(call ? 'call' : 'interest'))
  return (
    <div className="stack" style={{ gap: 8 }}>
      {n > 0 && <span className="small"><strong>{n} vendor{n === 1 ? ' is' : 's are'}</strong> interested in a stall here</span>}
      {q.data?.mine ? <>
        <Note tone="good">You’re on the interested list. When this organizer starts taking bookings on StallSpot, you’ll hear first. If you asked for a call, someone from StallSpot will ring you.</Note>
        <Button variant="ghost" busy={a.busy === 'undo'} onClick={undo} style={{ alignSelf: 'flex-start' }}>Take me off the list</Button>
      </> : <>
        <p className="small muted">This organizer isn’t on StallSpot yet. Tell us you’re interested and we’ll invite them, showing how many vendors want stalls (never your name or number). Free, and not a booking.</p>
        {!join && <div className="row" style={{ flexWrap: 'wrap' }}>
          <Button variant="primary" busy={a.busy === 'want'} onClick={() => pick(false)}>I’m interested</Button>
          <Button busy={a.busy === 'call'} onClick={() => pick(true)}>Request a call</Button>
        </div>}
        {join && !session && <QuickJoin city={ev.city} next={`/e/${ev.slug}`} verb={join === 'call' ? 'request a call' : 'add me'} onReady={() => void send(join === 'call')} onPending={() => savePending({ slug: ev.slug, fn: 'want_stall', args: { p_event: ev.id, p_help: join === 'call', ...(join === 'call' ? { p_note: 'Call me' } : {}) } })} />}
      </>}
      <ErrorNote error={a.error ?? q.error} />
    </div>
  )
}

/** "Are you the organizer?": claim the listing (we send a private claim link) or ask us to take it down. No sign-in needed. */
function OrganizerAsk({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<'claim' | 'remove'>('claim')
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [done, setDone] = useState(false)
  const a = useAction()
  const send = (e: FormEvent) => { e.preventDefault(); void a.run('send', () => rpc('listing_contact_request', { p_event: eventId, p_kind: kind, p_contact: contact, p_note: note || undefined }), 'Sent to StallSpot').then(ok => ok && setDone(true)) }
  return (
    <Card tour="organizer-ask">
      <h2>Are you the organizer?</h2>
      <p className="small">Claim this listing to take stall requests and payments here, free for your first event. Or ask us to take it down; we remove it within 2 working days.</p>
      {done ? <Note tone="good">{kind === 'claim' ? 'Thanks. We’ll check it’s you and send your private claim link.' : 'Thanks. We’ll confirm it’s you and remove the listing.'}</Note>
        : !open ? <Button onClick={() => setOpen(true)} style={{ alignSelf: 'flex-start' }}>I run this market</Button>
        : <form className="stack" onSubmit={send}>
            <Pills label="I’d like to" value={kind} onChange={setKind} options={[['claim', 'Claim it'], ['remove', 'Take it down']]} />
            <Field label="Your email or phone" hint="So we can confirm it’s you"><input required maxLength={160} value={contact} onChange={e => setContact(e.target.value)} /></Field>
            <Field label="Anything else? (optional)"><textarea maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></Field>
            <ErrorNote error={a.error} />
            <Button variant="primary" busy={a.busy === 'send'} style={{ alignSelf: 'flex-start' }}>Send</Button>
          </form>}
    </Card>
  )
}

/** StallSpot Gather: RSVP to a free meetup. Full → waitlist; cancelling frees the spot for the next person. */
type MeetupStatus = { going: number; capacity: number | null; mine: { id: string; waitlisted: boolean; status: string } | null }
function RsvpPanel({ ev, compact = false }: { ev: { id: string; slug: string; city: string | null; status: string; starts_at: string | null }; compact?: boolean }) {
  const { session } = useSession()
  const q = useAsync(async () => (await rpc('meetup_status', { p_event: ev.id })) as unknown as MeetupStatus | null, [ev.id, session?.user.id])
  const a = useAction()
  const [join, setJoin] = useState(false)
  const st = q.data
  const started = !!ev.starts_at && new Date(ev.starts_at).getTime() < Date.now()
  const open = ev.status === 'published' && !started
  const left = st?.capacity != null ? Math.max(st.capacity - st.going, 0) : null
  // Both RSVP boxes on the page (header and side panel) refresh together.
  useEffect(() => { const on = () => q.reload(); window.addEventListener('ss:rsvp', on); return () => window.removeEventListener('ss:rsvp', on) }, [q.reload])
  const changed = () => window.dispatchEvent(new Event('ss:rsvp'))
  const rsvp = () => a.run('rsvp', () => rpc('rsvp_meetup', { p_event: ev.id }), 'Your RSVP is in').then(changed)
  const cancel = () => a.run('cancel', () => rpc('cancel_rsvp', { p_event: ev.id }), 'RSVP cancelled').then(changed)
  const count = st ? <span className="small">{st.going} going{left != null ? ` · ${left ? `${left} spot${left === 1 ? '' : 's'} left` : 'full: waitlist open'}` : ''}</span> : null
  return (
    <div className="stack rsvp" style={{ gap: 8 }} data-tour="rsvp">
      {count}
      {st?.mine ? <>
        <Note tone={st.mine.waitlisted ? 'warn' : 'good'}>{st.mine.status === 'converted' ? 'You attended this meetup.' : st.mine.waitlisted ? 'You’re on the waitlist. We’ll tell you if a spot opens.' : 'You’re going. We’ll remind you the day before.'}</Note>
        {open && st.mine.status !== 'converted' && <Button variant="ghost" busy={a.busy === 'cancel'} onClick={cancel} style={{ alignSelf: 'flex-start' }}>Cancel my RSVP</Button>}
      </> : open ? <>
        {!join && <Button variant={compact ? 'primary' : 'dark'} busy={a.busy === 'rsvp'} onClick={() => (session ? void rsvp() : setJoin(true))} style={{ alignSelf: 'flex-start' }}>{left === 0 ? 'Join the waitlist' : 'RSVP, it’s free'}</Button>}
        {join && !session && <QuickJoin city={ev.city} next={`/e/${ev.slug}`} verb="RSVP" onReady={() => void rsvp()} onPending={() => savePending({ slug: ev.slug, fn: 'rsvp_meetup', args: { p_event: ev.id } })} />}
      </> : <p className="small muted">{started ? 'This meetup has started.' : 'RSVPs are closed.'}</p>}
      <ErrorNote error={a.error ?? q.error} />
    </div>
  )
}

/** "Hall, Hall, Baner, Pune, Pune" → "Hall, Baner, Pune": each part once, in order. */
function venueLine(...parts: (string | null)[]) {
  const seen = new Set<string>()
  return parts.flatMap(p => (p ?? '').split(',')).map(x => x.trim()).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).join(', ')
}

function LeadForm({ eventId, slug, city, ready, type, initial = '', onDone }: { eventId: string; slug: string; city: string | null; ready: boolean; type: 'enquiry' | 'callback'; initial?: string; onDone: () => void }) {
  const [join, setJoin] = useState(false)
  const nav = useNavigate()
  const [key] = useState(idem)
  const [msg, setMsg] = useState(initial)
  const [win, setWin] = useState<'Morning 9–12' | 'Afternoon 12–5' | 'Evening 5–8'>('Evening 5–8')
  const a = useAction()
  const args = { p_event: eventId, p_type: type, p_message: msg || undefined, p_callback_window: type === 'callback' ? win : undefined, p_idempotency_key: key }
  const send = () => a.run('send', () => rpc('submit_lead', args), type === 'callback' ? 'Callback requested' : 'Enquiry sent').then(ok => ok && nav('/vendor'))
  const submit = (e: FormEvent) => { e.preventDefault(); if (ready) void send(); else setJoin(true) }
  return (
    <Card strong>
      <form className="stack" onSubmit={submit}>
        <div className="row between"><h2 tabIndex={-1}>{type === 'callback' ? 'Request a callback' : 'Ask the organizer'}</h2><Button type="button" variant="ghost" onClick={onDone}>Close</Button></div>
        {type === 'callback' && <Pills label="Best time to call" value={win} onChange={setWin} options={[['Morning 9–12', 'Morning 9–12'], ['Afternoon 12–5', 'Afternoon 12–5'], ['Evening 5–8', 'Evening 5–8']]} />}
        <Field label={type === 'callback' ? 'What would you like to discuss? (optional)' : 'Your question'}>
          <textarea required={type === 'enquiry'} maxLength={2000} value={msg} onChange={e => setMsg(e.target.value)} />
        </Field>
        <p className="small muted">This is an enquiry, not a booking. The organizer may reply here or contact you by phone.</p>
        <ErrorNote error={a.error} />
        {!join && <Button variant="primary" busy={a.busy === 'send'} style={{ alignSelf: 'flex-start' }}>{type === 'callback' ? 'Request callback' : 'Send enquiry'}</Button>}
      </form>
      {join && !ready && <QuickJoin city={city} next={`/e/${slug}`} verb={type === 'callback' ? 'request the callback' : 'send it'} onReady={() => void send()} onPending={() => savePending({ slug, fn: 'submit_lead', args })} />}
    </Card>
  )
}

function BookForm({ eventId, slug, city, ready, cats, pref, setPref, onDone }: { eventId: string; slug: string; city: string | null; ready: boolean; cats: { id: string; name: string }[]; pref: string; setPref: (id: string) => void; onDone: () => void }) {
  const [join, setJoin] = useState(false)
  const nav = useNavigate()
  const [key] = useState(idem)
  const [cat, setCat] = useState(cats[0]?.id ?? '')
  const [power, setPower] = useState<'yes' | 'no'>('no')
  const [space, setSpace] = useState('')
  const [notes, setNotes] = useState('')
  const a = useAction()
  const args = { p_event: eventId, p_category: cat || undefined, p_preferred_stall: pref || undefined, p_needs_power: power === 'yes',
    p_space_needs: space || undefined, p_notes: notes || undefined, p_idempotency_key: key, p_source: 'web' }
  const send = () => a.run('send', () => rpc('submit_booking_request', args), 'Request sent to the organizer').then(ok => ok && nav('/vendor'))
  const submit = (e: FormEvent) => { e.preventDefault(); if (ready) void send(); else setJoin(true) }
  return (
    <Card strong>
      <form className="stack" onSubmit={submit}>
        <div className="row between"><h2 tabIndex={-1}>Request a stall</h2><Button type="button" variant="ghost" onClick={onDone}>Close</Button></div>
        <p className="small muted">A request doesn’t book the stall yet: the organizer offers it, you pay them, they confirm. <Link to="/help#how-book">How booking works</Link></p>
        {cats.length > 0 && <Pills label="Category" value={cat} onChange={setCat} options={cats.map(c => [c.id, c.name] as [string, string])} />}
        <StallPicker eventId={eventId} value={pref} onChange={setPref} purpose="prefer" compact />
        <Pills label="Do you need electricity?" value={power} onChange={setPower} options={[['yes', 'Yes'], ['no', 'No']]} />
        <Field label="Space needs (optional)"><input maxLength={200} value={space} onChange={e => setSpace(e.target.value)} placeholder="e.g. 3×3 m, corner preferred" /></Field>
        <Field label="Notes for the organizer (optional)"><textarea maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
        <ErrorNote error={a.error} />
        <p className="caption">By sending, you agree to this organizer’s <a href="#layout" onClick={e => { e.preventDefault(); document.querySelector('[data-tour="refund-terms"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }}>cancellation & refund terms</a>. You pay the organizer directly once they offer you a stall.</p>
        {!join && <Button variant="primary" busy={a.busy === 'send'} style={{ alignSelf: 'flex-start' }}>Send request</Button>}
      </form>
      {join && !ready && <QuickJoin city={city} next={`/e/${slug}`} verb="send request" onReady={() => void send()} onPending={() => savePending({ slug, fn: 'submit_booking_request', args })} />}
    </Card>
  )
}

export function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { refresh } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [agree, setAgree] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const a = useAction()
  const next = safeNext(params.get('next'))
  const carry = next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  useTitle(mode === 'signup' ? 'Join StallSpot' : 'Sign in')
  // Sign-in takes an email or a mobile number. Mobile sign-in works for StallSpot team records (admin-phone-login).
  const isPhone = mode === 'signin' && /^[+\d][\d\s-]{8,}$/.test(email.trim()) && !email.includes('@')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('go', async () => {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name, ...consentMeta }, emailRedirectTo: `${location.origin}/start${carry}` } })
        if (error) throw error
        if (!data.session) { setSent('Check your email to confirm your account, then sign in.'); return }
        await refresh(); nav(`/start${carry}`)
      } else if (isPhone) {
        const { data, error } = await supabase.functions.invoke('admin-phone-login', { body: { phone: email.trim(), password } })
        const msg = (data as { error?: string } | null)?.error
        if (error || msg || !data?.access_token) throw new Error('That mobile number and password don’t match. Mobile sign-in is for the StallSpot team; vendors and organizers, please sign in with your email.')
        const set = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
        if (set.error) throw set.error
        await refresh(); nav(next === '/' ? '/admin' : next)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        await refresh(); nav(next)
      }
    })
  }
  const magic = () => a.run('magic', async () => {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}${next}` } })
    if (error) throw error
    setSent('We emailed you a sign-in link.')
  })
  // Same message whether or not the address has an account, so the form can't be used to discover accounts.
  const forgot = () => a.run('forgot', async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/reset-password` })
    if (error) throw error
    setSent('If there’s a StallSpot account for that email, we’ve sent a link to set a new password. It works once and expires after an hour.')
  })
  return (
    <div className="page"><Card strong className="auth">
      <BrandLogo height={38} />
      <h1>{mode === 'signup' ? 'Join StallSpot' : 'Sign in'}</h1>
      <p className="muted small">One account works for vendor and organizer workspaces.</p>
      {sent ? <Note tone="good">{sent}</Note> : (
        <form className="stack" onSubmit={submit}>
          {mode === 'signup' && <Field label="Your name"><input required maxLength={120} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></Field>}
          {mode === 'signin'
            ? <Field label="Email or mobile number"><input type="text" inputMode={isPhone ? 'tel' : 'email'} required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" placeholder="you@example.com or 98765 43210" /></Field>
            : <Field label="Email"><input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field>}
          <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
            <input type="password" required minLength={mode === 'signup' ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
          </Field>
          {mode === 'signup' && <ConsentBox checked={agree} onChange={setAgree} />}
          <ErrorNote error={a.error} />
          <Button variant="primary" busy={a.busy === 'go'} disabled={mode === 'signup' && !agree}>{mode === 'signup' ? 'Create account' : 'Sign in'}</Button>
          {mode === 'signin' && <Button type="button" variant="ghost" busy={a.busy === 'magic'} disabled={!email || isPhone} onClick={magic}>Email me a sign-in link instead</Button>}
          {mode === 'signin' && <Button type="button" variant="ghost" busy={a.busy === 'forgot'} disabled={!email || isPhone} onClick={forgot}>Forgot password?</Button>}
          {mode === 'signin' && (!email || isPhone) && <p className="caption" style={{ textAlign: 'center' }}>{isPhone ? 'Sign-in and reset links go by email: enter your email to use them.' : 'Enter your email above to get a sign-in or reset link.'}</p>}
        </form>
      )}
      <p className="small">{mode === 'signup' ? <>Already have an account? <Link to={`/signin${carry}`}>Sign in</Link></> : <>New here? <Link to={`/signup${carry}`}>Create an account</Link></>}</p>
      {mode === 'signin' && <p className="small muted">StallSpot team? <Link to="/admin/login">Team sign-in</Link> (email or mobile number)</p>}
    </Card></div>
  )
}

/** Separate, protected admin entry. Admin membership is provisioned server-side only. */
/** The edge function answers errors as JSON; read its message when supabase-js wraps it. */
async function phoneError(e: unknown) {
  try { const r = (e as { context?: Response })?.context; return r ? ((await r.json()) as { error?: string }).error : undefined } catch { return undefined }
}

export function AdminLogin() {
  const nav = useNavigate()
  useTitle('Admin sign-in')
  const { refresh } = useSession()
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const a = useAction()
  const isPhone = /^[+\d][\d\s-]{8,}$/.test(id.trim()) && !id.includes('@')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('go', async () => {
      if (isPhone) {
        const { data, error } = await supabase.functions.invoke('admin-phone-login', { body: { phone: id.trim(), password } })
        const msg = (data as { error?: string } | null)?.error
        if (error || msg || !data?.access_token) throw new Error(msg || await phoneError(error) || 'That mobile number and password don’t match an admin account.')
        const set = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
        if (set.error) throw set.error
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: id.trim(), password })
        if (error) throw error
      }
      const ws = (await rpc('my_workspaces', {})) as unknown as { admin: boolean }
      if (!ws.admin) { await supabase.auth.signOut(); throw new Error('This account isn’t a StallSpot admin.') }
      await refresh(); nav('/admin')
    })
  }
  return (
    <main id="main" className="admin-gate">
      <div className="card">
        <BrandLogo variant="light" height={40} /><h1 style={{ fontSize: 24 }}>Admin sign-in</h1>
        <p className="small muted">Admin accounts are provisioned by StallSpot. There’s no public signup.</p>
        <form className="stack" onSubmit={submit}>
          <Field label="Work email or mobile number" hint="Mobile works once it’s saved on your Team & IDs record."><input type="text" inputMode={isPhone ? 'tel' : 'email'} required value={id} onChange={e => setId(e.target.value)} autoComplete="username" placeholder="Email or 98765 43210" /></Field>
          <Field label="Password"><input type="password" required value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></Field>
          <ErrorNote error={a.error} />
          <Button variant="primary" busy={a.busy === 'go'}>Sign in to admin</Button>
        </form>
        <Link to="/" className="small">← Back to StallSpot</Link>
      </div>
    </main>
  )
}

/** Onboarding: become a vendor and/or apply as an organizer. Same identity for both. */
export function Start() {
  const { session, ws, refresh, setCurrent, available } = useSession()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const carry = next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  useTitle('Set up your workspace')
  const [tab, setTab] = useState<'vendor' | 'organizer'>(params.get('as') === 'organizer' || next.startsWith('/claim/') ? 'organizer' : 'vendor')
  const [v, setV] = useState({ business: '', category: '', city: '', phone: '', desc: '' })
  const [o, setO] = useState({ name: '', city: '', legal: '', phone: '', email: '', gst: '', host: 'event_organizer' })
  const a = useAction()
  if (!session) return <div className="page"><h1>Sign in first</h1><Link className="btn btn-primary" to={`/signin?next=${encodeURIComponent(`/start${carry}`)}`} style={{ alignSelf: 'flex-start' }}>Sign in</Link></div>
  const doVendor = (e: FormEvent) => { e.preventDefault(); a.run('v', async () => {
    await rpc('become_vendor', { p_business_name: v.business, p_category: v.category || undefined, p_city: v.city || undefined, p_contact_phone: v.phone || undefined, p_description: v.desc || undefined })
    await refresh(); setCurrent('vendor'); nav(next)
  }, 'Vendor profile ready') }
  const doOrg = (e: FormEvent) => { e.preventDefault(); a.run('o', async () => {
    const oid = await rpc('apply_as_organizer', { p_display_name: o.name, p_city: o.city || undefined, p_legal_name: o.legal || undefined, p_contact_phone: o.phone || undefined, p_contact_email: o.email || undefined, p_gst_number: o.gst || undefined })
    if (o.host !== 'event_organizer') ok(await supabase.from('organizer_profiles').update({ host_type: o.host }).eq('id', oid))
    await refresh(); setCurrent('organizer'); nav(next !== '/' ? next : '/organizer')
  }, 'Organizer application sent') }
  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <h1>Set up your workspace</h1>
      {available.includes('admin')
        ? <Card><p>You’re on the StallSpot team. You don’t need a vendor or organizer workspace.</p><Link className="btn btn-primary" to="/admin" style={{ alignSelf: 'flex-start' }}>Open Admin</Link></Card>
        : <p className="small muted">On the StallSpot team? Skip this: ask a founder to link your login in Team &amp; IDs, then open <Link to="/admin/login">Admin sign-in</Link>.</p>}
      <Pills label="I want to" value={tab} onChange={setTab} options={[['vendor', 'Sell at events (vendor)'], ['organizer', 'Run events (organizer)']]} />
      {tab === 'vendor' ? (
        <Card strong><form className="stack" onSubmit={doVendor}>
          {ws?.vendor && <Note tone="good">You already have a vendor profile. Saving updates it.</Note>}
          <Field label="Business name"><input required minLength={2} maxLength={120} value={v.business} onChange={e => setV({ ...v, business: e.target.value })} /></Field>
          <div className="grid"><Field label="Category"><input maxLength={60} value={v.category} onChange={e => setV({ ...v, category: e.target.value })} placeholder="e.g. Handmade crafts" /></Field>
            <Field label="City"><input maxLength={60} value={v.city} onChange={e => setV({ ...v, city: e.target.value })} /></Field></div>
          <Field label="Contact phone"><input type="tel" maxLength={20} value={v.phone} onChange={e => setV({ ...v, phone: e.target.value })} /></Field>
          <Field label="What you sell (optional)"><textarea maxLength={2000} value={v.desc} onChange={e => setV({ ...v, desc: e.target.value })} /></Field>
          <ErrorNote error={a.error} /><Button variant="primary" busy={a.busy === 'v'} style={{ alignSelf: 'flex-start' }}>Save vendor profile</Button>
        </form></Card>
      ) : ws?.organizer ? (
        <Card><p>You already have an organizer profile: <strong>{ws.organizer.display_name}</strong>.</p><Link className="btn btn-primary" to="/organizer" style={{ alignSelf: 'flex-start' }}>Open organizer workspace</Link></Card>
      ) : (
        <Card strong><form className="stack" onSubmit={doOrg}>
          <Note tone="warn">StallSpot reviews new organizers before they can publish events. You can set up drafts meanwhile.</Note>
          <Field label="Organizer name (shown publicly)"><input required minLength={2} maxLength={120} value={o.name} onChange={e => setO({ ...o, name: e.target.value })} /></Field>
          <Field label="You host as" hint="Companies can host brand days in their cafeteria or campus."><select value={o.host} onChange={e => setO({ ...o, host: e.target.value })}>{HOST_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <div className="grid"><Field label="City"><input maxLength={60} value={o.city} onChange={e => setO({ ...o, city: e.target.value })} /></Field>
            <Field label="Legal name (private)"><input maxLength={160} value={o.legal} onChange={e => setO({ ...o, legal: e.target.value })} /></Field>
            <Field label="Contact phone (private)"><input type="tel" maxLength={20} value={o.phone} onChange={e => setO({ ...o, phone: e.target.value })} /></Field>
            <Field label="Contact email (private)"><input type="email" maxLength={160} value={o.email} onChange={e => setO({ ...o, email: e.target.value })} /></Field>
            <Field label="GST number (optional, private)"><input maxLength={20} value={o.gst} onChange={e => setO({ ...o, gst: e.target.value })} /></Field></div>
          <ErrorNote error={a.error} /><Button variant="primary" busy={a.busy === 'o'} style={{ alignSelf: 'flex-start' }}>Apply as organizer</Button>
        </form></Card>
      )}
      {tab === 'organizer' && <><HostVsListed /><PlanPrices /></>}
    </div>
  )
}

/** Landing page for the "set a new password" email link. Supabase signs the user in from the link first. */
export function ResetPassword() {
  const { session, ready } = useSession()
  const nav = useNavigate()
  useTitle('Set a new password')
  return (
    <div className="page"><div className="auth stack">
      <BrandLogo height={38} />
      <h1>Set a new password</h1>
      {!ready ? <Loading /> : session
        ? <NewPasswordForm main title="Choose a new password" submitLabel="Save new password" onDone={() => nav('/')} />
        : <Card><p>This link has expired or was already used.</p><Link className="btn btn-primary" to="/signin" style={{ alignSelf: 'flex-start' }}>Back to sign in</Link>
            <p className="small muted">On the sign-in page, enter your email and choose “Forgot password?” to get a new link.</p></Card>}
    </div></div>
  )
}

/* Organizer prices, shown before they apply. Same plans they later buy in Plans & billing. */
function PlanPrices() {
  const { data } = useAsync(async () => ((await rpc('public_plans', {})) ?? []), [])
  if (!data?.length) return null
  return (
    <Card>
      <h2>Organizer plans</h2>
      <p className="small">Vendors always join free. Organizers pay per pack of events, in rupees, with no commission on stall bookings.</p>
      <ul className="plan-prices">
        {data.map(p => <li key={p.id}><strong>{p.name}</strong><span>{money(p.price_amount)}</span><span className="small muted">{p.event_quota} event{p.event_quota > 1 ? 's' : ''} · {Math.round(p.duration_days / 30)} months</span></li>)}
      </ul>
      <Note tone="good">Launch offers: your first event free with <strong>FIRSTEVENT</strong>, or 50% off any plan with <strong>LAUNCH50</strong>.</Note>
    </Card>
  )
}
