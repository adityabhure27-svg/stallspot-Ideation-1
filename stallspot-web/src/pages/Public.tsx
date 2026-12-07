import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { idem, maybe, rpc, safeNext } from '../lib/api'
import { useSession } from '../lib/session'
import { MODE, when } from '../lib/labels'
import { StallPicker } from '../components/StallPicker'
import { BrandLogo, catOf, Icon } from '../components/Brand'
import { Cover, Footer, SaveButton } from './Discover'
import { NewPasswordForm } from '../components/Password'
import { Badge, Button, Card, ErrorNote, Field, Loading, Note, Pills, useAction, useAsync, useTitle } from '../ui'


async function loadEvent(slug: string, uid?: string) {
  const ev = maybe(await supabase.from('events').select('*').eq('slug', slug).maybeSingle())
  if (!ev) return null
  const [org, cats, saved] = await Promise.all([
    supabase.from('organizer_profiles').select('display_name,city').eq('id', ev.organizer_id).maybeSingle(),
    supabase.from('event_categories').select('*').eq('event_id', ev.id).order('sort_order'),
    uid ? supabase.from('saved_events').select('event_id').eq('event_id', ev.id).eq('user_id', uid).maybeSingle() : Promise.resolve({ data: null }),
  ])
  return { ev, org: org.data, cats: cats.data ?? [], isSaved: !!saved.data }
}

type Action = null | 'enquiry' | 'callback' | 'book'

/** What each operating mode lets a vendor do, in plain words. Enquiry ≠ request ≠ reservation ≠ confirmed booking. */
const MODE_STEPS: Record<string, string[]> = {
  lead_generation: ['Send an enquiry or ask for a callback', 'The organizer contacts you', 'Stall and payment are agreed with them directly'],
  website_booking: ['Request a stall (not a reservation)', 'Organizer proposes a stall to you', 'Accept it and pay the organizer directly', 'Booking is confirmed once they verify payment'],
  combined: ['Request a stall, or just ask a question', 'Organizer proposes a stall to you', 'Accept it and pay the organizer directly', 'Booking is confirmed once they verify payment'],
}

export function EventPage() {
  const { slug = '' } = useParams()
  const { session, available } = useSession()
  const { data, error, loading, reload } = useAsync(() => loadEvent(slug, session?.user.id), [slug, session?.user.id])
  const [action, setAction] = useState<Action>(null)
  const [pref, setPref] = useState('')
  const [leadMsg, setLeadMsg] = useState('')
  const nav = useNavigate()
  const formRef = useRef<HTMLDivElement>(null)
  const ev0 = data?.ev
  useTitle(ev0 ? ev0.title : loading ? null : 'Event not found',
    ev0 ? [when(ev0.starts_at, ev0.ends_at, ev0.timezone), [ev0.venue_name, ev0.city].filter(Boolean).join(', '), ev0.description].filter(Boolean).join(' · ') : null)
  // Bring the form into view when a vendor starts an action (it lives below the event details).
  useEffect(() => {
    if (!action || !formRef.current) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    formRef.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    formRef.current.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }, [action])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  if (!data) return <div className="page"><h1>Event not found</h1><p className="muted">It may have been unpublished or the link is wrong.</p><Link className="btn btn-primary" to="/explore" style={{ alignSelf: 'flex-start' }}>Explore events</Link></div>
  const { ev, org, cats, isSaved } = data
  const cat = catOf((ev as { category?: string }).category)
  const canLead = ev.operating_mode !== 'website_booking'
  const canBook = ev.operating_mode !== 'lead_generation' && ev.status === 'published'
  const gate = () => {
    const back = `/e/${ev.slug}`
    if (!session) { nav(`/signin?next=${encodeURIComponent(back)}`); return false }
    if (!isVendor) { nav(`/start?next=${encodeURIComponent(back)}`); return false }
    return true
  }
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
        <nav aria-label="Breadcrumb" className="small crumbs"><Link to="/explore">Explore</Link> / <Link to={`/explore?category=${cat.key}`}>{cat.label}</Link></nav>
        <div className="ev-hero"><Cover wide row={{ id: ev.id, category: cat.key, cover_image_path: (ev as { cover_image_path?: string | null }).cover_image_path }} /></div>
        <section className="glass-strong ev-title" style={{ padding: 'clamp(18px, 3vw, 28px)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="row"><span className="badge" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span><Badge tone="info">{MODE[ev.operating_mode]}</Badge>
            {ev.status === 'registration_closed' && <Badge tone="warn">Vendor registration closed</Badge>}{ev.status === 'ongoing' && <Badge tone="good">Happening now</Badge>}</div>
          <h1>{ev.title}</h1>
          <div className="facts">
            <div className="fact"><Icon name="calendar" /><span>{when(ev.starts_at, ev.ends_at, ev.timezone)}</span></div>
            <div className="fact"><Icon name="pin" /><span>{place || 'Venue to be announced'}{mapsUrl && <> · <a href={mapsUrl} target="_blank" rel="noreferrer">Directions</a></>}</span></div>
            <div className="fact"><Icon name="store" /><span>By {org?.display_name ?? 'Organizer'}</span></div>
          </div>
          <div className="row">
            <SaveButton row={{ id: ev.id, slug: ev.slug, title: ev.title, is_saved: isSaved }} className="btn" withText />
            <Button onClick={share}><Icon name="arrow" size={18} />Share</Button>
          </div>
        </section>
        <div className="split">
          <div className="main stack">
            {ev.description && <Card><h2>About this event</h2><p style={{ whiteSpace: 'pre-line' }}>{ev.description}</p></Card>}
            <Card tour="event-details">
              <h2>Details</h2>
              <dl className="kv">
                <dt>Venue</dt><dd>{venueLine(ev.venue_name, ev.venue_address, ev.city) || '—'}</dd>
                {ev.registration_closes_at && <><dt>Vendor registration closes</dt><dd>{when(ev.registration_closes_at, null, ev.timezone)}</dd></>}
                {ev.pricing_display && <><dt>Stall pricing</dt><dd>{ev.pricing_display}</dd></>}
              </dl>
              {cats.length > 0 && <><p className="field-label">Vendor categories</p><div className="row">{cats.map(c => <Badge key={c.id} tone={c.is_open ? 'good' : 'neutral'}>{c.name}{c.is_open ? ' · open' : ' · closed'}</Badge>)}</div></>}
            </Card>
            {ev.rules && <Card><h2>Vendor rules</h2><p style={{ whiteSpace: 'pre-line' }}>{ev.rules}</p></Card>}
            {ev.operating_mode !== 'lead_generation' && <Card tour="stall-layout"><h2>Stall layout</h2><p className="small muted">Availability is live. Choosing a stall marks it as your preference only; it isn’t held for you.</p><StallPicker eventId={ev.id} value={pref} purpose="prefer" onChange={id => {
              if (!gate()) return
              setPref(id); if (canBook) setAction('book')
            }} onAsk={canLead && ev.allow_callback ? st => {
              if (!gate()) return
              setLeadMsg(`About stall ${st.code}${st.zone ? ` (${st.zone})` : ''}: `); setAction('callback')
            } : undefined} />
            {!session && <p className="small muted">Sign in as a vendor to pick a stall.</p>}</Card>}
          </div>
          <aside className="side">
            <div className="glass-strong cta-panel" data-tour="vendor-panel" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span className="eyebrow">For vendors</span>
              <h3>{canBook ? 'Want a stall here?' : 'Interested in selling here?'}</h3>
              {!session && <><p className="small">Sign in as a vendor to {canBook ? 'request a stall or ' : ''}contact the organizer.</p><Link className="btn btn-primary" to={`/signin?next=${encodeURIComponent(`/e/${ev.slug}`)}`}>Sign in to continue</Link><Link className="btn" to={`/signup?next=${encodeURIComponent(`/e/${ev.slug}`)}`}>Create a free account</Link></>}
              {session && !isVendor && <><p className="small">Set up your vendor profile first. It takes a minute.</p><Link className="btn btn-primary" to={`/start?next=${encodeURIComponent(`/e/${ev.slug}`)}`}>Set up vendor profile</Link></>}
              {session && isVendor && (
                <>
                  {canBook && <Button variant="primary" onClick={() => setAction('book')}>Request a stall</Button>}
                  {canLead && ev.allow_enquiry && <Button onClick={() => setAction('enquiry')}>Ask the organizer</Button>}
                  {canLead && ev.allow_callback && <Button onClick={() => setAction('callback')}>Request a callback</Button>}
                  {!canBook && !canLead && <p className="small muted">This event isn’t taking requests right now.</p>}
                </>
              )}
              <div className="stack" style={{ gap: 6 }}>
                <p className="field-label">How it works</p>
                <ol className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>{(MODE_STEPS[ev.operating_mode] ?? []).map(s => <li key={s}>{s}</li>)}</ol>
              </div>
              <Note tone="info">{ev.operating_mode === 'lead_generation' ? 'An enquiry is a conversation, not a booking. The organizer arranges stalls directly with you.' : 'A stall request doesn’t reserve a stall. Uploading payment proof doesn’t confirm it either: your booking is confirmed only after the organizer verifies payment.'}</Note>
            </div>
          </aside>
        </div>
        <div ref={formRef} style={{ scrollMarginTop: 90 }}>
          {session && isVendor && action === 'book' && <BookForm eventId={ev.id} cats={cats.filter(c => c.is_open)} pref={pref} setPref={setPref} onDone={() => setAction(null)} />}
          {session && isVendor && (action === 'enquiry' || action === 'callback') && <LeadForm key={`${action}-${leadMsg}`} eventId={ev.id} type={action} initial={leadMsg} onDone={() => { setAction(null); setLeadMsg('') }} />}
        </div>
      </div>
      <Footer />
    </>
  )
}

/** "Hall, Hall, Baner, Pune, Pune" → "Hall, Baner, Pune": each part once, in order. */
function venueLine(...parts: (string | null)[]) {
  const seen = new Set<string>()
  return parts.flatMap(p => (p ?? '').split(',')).map(x => x.trim()).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).join(', ')
}

function LeadForm({ eventId, type, initial = '', onDone }: { eventId: string; type: 'enquiry' | 'callback'; initial?: string; onDone: () => void }) {
  const nav = useNavigate()
  const [key] = useState(idem)
  const [msg, setMsg] = useState(initial)
  const [win, setWin] = useState<'Morning 9–12' | 'Afternoon 12–5' | 'Evening 5–8'>('Evening 5–8')
  const a = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('send', () => rpc('submit_lead', { p_event: eventId, p_type: type, p_message: msg || undefined, p_callback_window: type === 'callback' ? win : undefined, p_idempotency_key: key }),
      type === 'callback' ? 'Callback requested' : 'Enquiry sent').then(ok => ok && nav('/vendor'))
  }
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
        <Button variant="primary" busy={a.busy === 'send'} style={{ alignSelf: 'flex-start' }}>{type === 'callback' ? 'Request callback' : 'Send enquiry'}</Button>
      </form>
    </Card>
  )
}

function BookForm({ eventId, cats, pref, setPref, onDone }: { eventId: string; cats: { id: string; name: string }[]; pref: string; setPref: (id: string) => void; onDone: () => void }) {
  const nav = useNavigate()
  const [key] = useState(idem)
  const [cat, setCat] = useState(cats[0]?.id ?? '')
  const [power, setPower] = useState<'yes' | 'no'>('no')
  const [space, setSpace] = useState('')
  const [notes, setNotes] = useState('')
  const a = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('send', () => rpc('submit_booking_request', {
      p_event: eventId, p_category: cat || undefined, p_preferred_stall: pref || undefined, p_needs_power: power === 'yes',
      p_space_needs: space || undefined, p_notes: notes || undefined, p_idempotency_key: key, p_source: 'web',
    }), 'Request sent to the organizer').then(ok => ok && nav('/vendor'))
  }
  return (
    <Card strong>
      <form className="stack" onSubmit={submit}>
        <div className="row between"><h2 tabIndex={-1}>Request a stall</h2><Button type="button" variant="ghost" onClick={onDone}>Close</Button></div>
        {cats.length > 0 && <Pills label="Category" value={cat} onChange={setCat} options={cats.map(c => [c.id, c.name] as [string, string])} />}
        <StallPicker eventId={eventId} value={pref} onChange={setPref} purpose="prefer" compact />
        <Pills label="Do you need electricity?" value={power} onChange={setPower} options={[['yes', 'Yes'], ['no', 'No']]} />
        <Field label="Space needs (optional)"><input maxLength={200} value={space} onChange={e => setSpace(e.target.value)} placeholder="e.g. 3×3 m, corner preferred" /></Field>
        <Field label="Notes for the organizer (optional)"><textarea maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'send'} style={{ alignSelf: 'flex-start' }}>Send request</Button>
      </form>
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
  const [sent, setSent] = useState<string | null>(null)
  const a = useAction()
  const next = safeNext(params.get('next'))
  const carry = next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  useTitle(mode === 'signup' ? 'Join StallSpot' : 'Sign in')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('go', async () => {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: `${location.origin}/start${carry}` } })
        if (error) throw error
        if (!data.session) { setSent('Check your email to confirm your account, then sign in.'); return }
        await refresh(); nav(`/start${carry}`)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        await refresh(); nav(next)
      }
    })
  }
  const magic = () => a.run('magic', async () => {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}${next}` } })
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
          <Field label="Email"><input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field>
          <Field label="Password" hint={mode === 'signup' ? 'At least 8 characters.' : undefined}>
            <input type="password" required minLength={mode === 'signup' ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
          </Field>
          <ErrorNote error={a.error} />
          <Button variant="primary" busy={a.busy === 'go'}>{mode === 'signup' ? 'Create account' : 'Sign in'}</Button>
          {mode === 'signin' && <Button type="button" variant="ghost" busy={a.busy === 'magic'} disabled={!email} onClick={magic}>Email me a sign-in link instead</Button>}
          {mode === 'signin' && <Button type="button" variant="ghost" busy={a.busy === 'forgot'} disabled={!email} onClick={forgot}>Forgot password?</Button>}
          {mode === 'signin' && !email && <p className="caption" style={{ textAlign: 'center' }}>Enter your email above to get a sign-in or reset link.</p>}
        </form>
      )}
      <p className="small">{mode === 'signup' ? <>Already have an account? <Link to={`/signin${carry}`}>Sign in</Link></> : <>New here? <Link to={`/signup${carry}`}>Create an account</Link></>}</p>
    </Card></div>
  )
}

/** Separate, protected admin entry. Admin membership is provisioned server-side only. */
export function AdminLogin() {
  const nav = useNavigate()
  useTitle('Admin sign-in')
  const { refresh } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const a = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('go', async () => {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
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
          <Field label="Work email"><input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></Field>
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
  const { session, ws, refresh, setCurrent } = useSession()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const carry = next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  useTitle('Set up your workspace')
  const [tab, setTab] = useState<'vendor' | 'organizer'>('vendor')
  const [v, setV] = useState({ business: '', category: '', city: '', phone: '', desc: '' })
  const [o, setO] = useState({ name: '', city: '', legal: '', phone: '', email: '', gst: '' })
  const a = useAction()
  if (!session) return <div className="page"><h1>Sign in first</h1><Link className="btn btn-primary" to={`/signin?next=${encodeURIComponent(`/start${carry}`)}`} style={{ alignSelf: 'flex-start' }}>Sign in</Link></div>
  const doVendor = (e: FormEvent) => { e.preventDefault(); a.run('v', async () => {
    await rpc('become_vendor', { p_business_name: v.business, p_category: v.category || undefined, p_city: v.city || undefined, p_contact_phone: v.phone || undefined, p_description: v.desc || undefined })
    await refresh(); setCurrent('vendor'); nav(next)
  }, 'Vendor profile ready') }
  const doOrg = (e: FormEvent) => { e.preventDefault(); a.run('o', async () => {
    await rpc('apply_as_organizer', { p_display_name: o.name, p_city: o.city || undefined, p_legal_name: o.legal || undefined, p_contact_phone: o.phone || undefined, p_contact_email: o.email || undefined, p_gst_number: o.gst || undefined })
    await refresh(); setCurrent('organizer'); nav('/organizer')
  }, 'Organizer application sent') }
  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <h1>Set up your workspace</h1>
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
          <div className="grid"><Field label="City"><input maxLength={60} value={o.city} onChange={e => setO({ ...o, city: e.target.value })} /></Field>
            <Field label="Legal name (private)"><input maxLength={160} value={o.legal} onChange={e => setO({ ...o, legal: e.target.value })} /></Field>
            <Field label="Contact phone (private)"><input type="tel" maxLength={20} value={o.phone} onChange={e => setO({ ...o, phone: e.target.value })} /></Field>
            <Field label="Contact email (private)"><input type="email" maxLength={160} value={o.email} onChange={e => setO({ ...o, email: e.target.value })} /></Field>
            <Field label="GST number (optional, private)"><input maxLength={20} value={o.gst} onChange={e => setO({ ...o, gst: e.target.value })} /></Field></div>
          <ErrorNote error={a.error} /><Button variant="primary" busy={a.busy === 'o'} style={{ alignSelf: 'flex-start' }}>Apply as organizer</Button>
        </form></Card>
      )}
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
        ? <NewPasswordForm title="Choose a new password" submitLabel="Save new password" onDone={() => nav('/')} />
        : <Card><p>This link has expired or was already used.</p><Link className="btn btn-primary" to="/signin" style={{ alignSelf: 'flex-start' }}>Back to sign in</Link>
            <p className="small muted">On the sign-in page, enter your email and choose “Forgot password?” to get a new link.</p></Card>}
    </div></div>
  )
}
