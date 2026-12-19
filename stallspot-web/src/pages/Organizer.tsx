import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, type Tables } from '../lib/supabase'
import { checkImage, must, ok, rpc, slugify, storagePath, toMarker } from '../lib/api'
import { PlanSummary } from './Plans'
import { ZoomPan } from '../components/ZoomPan'
import { ModeChooser } from '../components/ModeChooser'
import { useSession } from '../lib/session'
import { AccountData } from './Legal'
import { CATEGORIES } from '../lib/categories'
import { Cover } from './Discover'
import { NewPasswordForm } from '../components/Password'
import { openIdCards, type IdCard } from '../lib/idcard'
import { ALLOCATION, ASSIST, BOOKING, EVENT, LEAD, MODE, ORG, PAYMENT, REQUEST, HOST_TYPES, ago, publishedFirst, rsvpLabel, assistCat, label, money, when } from '../lib/labels'
import { StallPicker, loadStalls } from '../components/StallPicker'
import { nextRowPrefix, rowCodes } from '../lib/stalls'
import { Badge, Button, Card, ConfirmButton, Empty, ErrorNote, Field, Loading, Note, Pills, StatusBadge, useAction, useAsync } from '../ui'

type Person = { name: string; business: string | null; phone: string | null; category: string | null }
async function loadPeople(ids: string[]): Promise<Record<string, Person>> {
  const u = [...new Set(ids)]
  if (!u.length) return {}
  const [p, v] = await Promise.all([
    supabase.from('profiles').select('id,full_name,phone').in('id', u),
    supabase.from('vendor_profiles').select('user_id,business_name,contact_phone,category').in('user_id', u),
  ])
  const out: Record<string, Person> = {}
  for (const id of u) {
    const pp = p.data?.find(x => x.id === id); const vv = v.data?.find(x => x.user_id === id)
    out[id] = { name: pp?.full_name || 'Vendor', business: vv?.business_name ?? null, phone: vv?.contact_phone || pp?.phone || null, category: vv?.category ?? null }
  }
  return out
}
const who = (p?: Person) => (p ? (p.business ? `${p.business} · ${p.name}` : p.name) : 'Vendor')
/** Only this organizer's events (RLS also returns public events of others, so always filter). */
const myEvents = async (orgId: string) => must(await supabase.from('events').select('id,title,slug,status,operating_mode,starts_at,ends_at,timezone,city,category,cover_image_path').eq('organizer_id', orgId).order('created_at', { ascending: false }))

function useOrg() {
  const { ws } = useSession()
  return ws!.organizer!
}

/* ---------------- overview ---------------- */
export function OrgOverview() {
  const org = useOrg()
  const oid = org.organizer_id
  const { data, error, loading, reload } = useAsync(async () => {
    const evs = await myEvents(oid)
    const evIds = evs.map(e => e.id)
    const [subs, leads, reqs, allocs, books, help] = await Promise.all([
      supabase.from('organizer_subscriptions').select('*').eq('organizer_id', oid).order('created_at', { ascending: false }).limit(1),
      supabase.from('vendor_leads').select('id,status,lead_type').eq('organizer_id', oid),
      supabase.from('booking_requests').select('id,status').eq('organizer_id', oid),
      evIds.length ? supabase.from('allocation_proposals').select('id,status').in('event_id', evIds) : Promise.resolve({ data: [], error: null }),
      supabase.from('bookings').select('id,status').eq('organizer_id', oid),
      supabase.from('assistance_requests').select('id,status,urgency').eq('organizer_id', oid),
    ])
    return { sub: subs.data?.[0], leads: must(leads), reqs: must(reqs), allocs: must(allocs), books: must(books), help: must(help), evs }
  }, [oid])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const c = (arr: { status: string }[], ...s: string[]) => arr.filter(x => s.includes(x.status)).length
  // [count, label, link, needs your action]
  const stats: [number, string, string, boolean][] = [
    [c(data.books, 'payment_submitted'), 'Payments to verify', '/organizer/payments', true],
    [c(data.reqs, 'requested', 'under_review'), 'Requests to review', '/organizer/bookings', true],
    [data.leads.filter(l => l.lead_type === 'callback' && ['new', 'follow_up_required'].includes(l.status)).length, 'Callbacks to make', '/organizer/leads', true],
    [c(data.leads, 'new'), 'New leads', '/organizer/leads', true],
    [c(data.help, 'new', 'acknowledged', 'assigned', 'in_progress'), 'Open help requests', '/organizer/help', true],
    [c(data.allocs, 'proposed'), 'Waiting on vendors', '/organizer/bookings', false],
    [c(data.books, 'confirmed'), 'Confirmed bookings', '/organizer/bookings', false],
  ]
  return (
    <div className="page">
      <div className="row between"><h1>{org.display_name}</h1><StatusBadge value={label(ORG, org.status)} /></div>
      {org.status === 'pending' && <Note tone="warn">StallSpot is reviewing your organizer account. You can build events as drafts; publishing unlocks after approval.</Note>}
      {org.status === 'suspended' && <Note tone="bad">Your organizer account is suspended. Contact StallSpot support.</Note>}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {stats.map(([n, l, to, act]) => <Link key={l} to={to} className={`metric ${act && n > 0 ? 'metric-due' : n === 0 ? 'metric-zero' : ''}`}><b>{n}</b><span className="small">{l}</span>{act && n > 0 && <span className="sr-only"> (needs your action)</span>}</Link>)}
      </div>
      <p className="small muted">Highlighted counts need your action. Tap one to open it.</p>
      <PlanSummary sub={data.sub} />
      <BrandPool oid={oid} />
      <div className="row between"><h2>Your events</h2><Link className="btn btn-primary" to="/organizer/events">Manage events</Link></div>
      {data.evs.length === 0 ? <Empty title="No events yet.">Create your first event to start receiving vendors.</Empty> :
        data.evs.slice(0, 4).map(e => <Card key={e.id}><div className="row between"><Link to={`/organizer/events/${e.id}`}><strong>{e.title}</strong></Link><div className="row"><Badge>{MODE[e.operating_mode]}</Badge><StatusBadge value={label(EVENT, e.status)} /></div></div></Card>)}
    </div>
  )
}

/** How many small brands StallSpot has found in the organizer's city (counts only; brands who join appear in Find vendors). */
function BrandPool({ oid }: { oid: string }) {
  const q = useAsync(async () => {
    const o = must(await supabase.from('organizer_profiles').select('city').eq('id', oid).single())
    return { city: o.city, pool: (await rpc('brand_pool', { p_city: o.city ?? undefined })) as unknown as { total: number; market: number; emerging: number; on_stallspot: number; by_category: { category: string; n: number }[] } }
  }, [oid])
  const p = q.data?.pool
  if (!p || (p.total === 0 && p.on_stallspot === 0)) return null
  return (
    <Card tour="brand-pool">
      <div className="row between"><h2>Brands {q.data?.city ? `in ${q.data.city}` : 'across India'}</h2><Link className="btn" to="/organizer/vendors">Find vendors</Link></div>
      <div className="stat-row">
        <div><b style={{ fontSize: 24 }}>{p.on_stallspot}</b><br /><span className="small muted">on StallSpot, open to invites</span></div>
        <div><b style={{ fontSize: 24 }}>{p.market}</b><br /><span className="small muted">sell at markets, invited to join</span></div>
        <div><b style={{ fontSize: 24 }}>{p.emerging}</b><br /><span className="small muted">emerging brands, invited to join</span></div>
      </div>
      {p.by_category.length > 0 && <p className="small">Most common: {p.by_category.slice(0, 5).map(x => `${x.category} (${x.n})`).join(', ')}</p>}
      <p className="small muted">StallSpot finds small brands every day and invites them to create a brand page. Once they join, they appear in Find vendors and you can invite them to your events.</p>
    </Card>
  )
}

/* ---------------- events list + create ---------------- */
export function OrgEvents() {
  const nav = useNavigate()
  const oid = useOrg().organizer_id
  const { data, error, loading, reload } = useAsync(() => myEvents(oid), [oid])
  const [title, setTitle] = useState('')
  const [mode, setMode] = useState<'lead_generation' | 'website_booking' | 'combined'>('combined')
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('other')
  const a = useAction()
  const create = (e: FormEvent) => {
    e.preventDefault()
    a.run('c', async () => {
      const id = await rpc('create_event', { p: { title, slug: `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`, operating_mode: category === 'meetup' ? 'lead_generation' : mode, city: city || null, category } })
      nav(`/organizer/events/${id}`)
    }, 'Draft created')
  }
  return (
    <div className="page">
      <h1>Events</h1>
      <Card strong><form className="stack" onSubmit={create}>
        <h2>New event</h2>
        <div className="grid"><Field label="Event name"><input required minLength={3} maxLength={140} value={title} onChange={e => setTitle(e.target.value)} /></Field>
          <Field label="City"><input maxLength={60} value={city} onChange={e => setCity(e.target.value)} /></Field>
          <Field label="Category" hint="Helps visitors find it on Explore."><select value={category} onChange={e => setCategory(e.target.value)}>{CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field></div>
        {category === 'meetup' ? <MeetupNote /> : <ModeChooser value={mode} onChange={setMode} />}
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'c'} style={{ alignSelf: 'flex-start' }}>Create draft</Button>
      </form></Card>
      {loading && !data && <Loading />}<ErrorNote error={error} onRetry={reload} />
      {data?.length === 0 && <Empty title="No events yet." />}
      {data && publishedFirst(data).map(e => (
        <Card key={e.id}><div className="row between">
          <div><Link to={`/organizer/events/${e.id}`}><strong>{e.title}</strong></Link><p className="small muted">{when(e.starts_at, e.ends_at, e.timezone)}{e.city ? ` · ${e.city}` : ''}</p></div>
          <div className="row"><Badge>{MODE[e.operating_mode]}</Badge><StatusBadge value={label(EVENT, e.status)} /><Link className="btn" to={`/organizer/events/${e.id}`}>Open</Link></div>
        </div></Card>
      ))}
    </div>
  )
}

/* ---------------- event editor ---------------- */
const toLocal = (s?: string | null) => (s ? new Date(new Date(s).getTime() - new Date(s).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')
const fromLocal = (s: string) => (s ? new Date(s).toISOString() : null)

/** `admin`: the StallSpot team editing a prepared event (Admin › Event setup): its own back link, and the
    hand-over panel instead of the publish controls (the organizer publishes after claiming). */
export function OrgEventEditor({ admin }: { admin?: { back: string; backLabel: string; panel: (ev: Tables<'events'>) => ReactNode } } = {}) {
  const { id = '' } = useParams()
  const [tick, setTick] = useState(0)
  const bump = () => setTick(t => t + 1)
  const { data, error, loading, reload } = useAsync(async () => {
    const ev = must(await supabase.from('events').select('*').eq('id', id).single())
    const [cats, stalls, pay, bal] = await Promise.all([
      supabase.from('event_categories').select('*').eq('event_id', id).order('sort_order'),
      supabase.from('event_stalls').select('*').eq('event_id', id).order('sort_order').order('code'),
      supabase.from('event_payment_settings').select('*').eq('event_id', id).maybeSingle(),
      rpc('get_category_balance', { p_event: id }).catch(() => []),
    ])
    return { ev, cats: cats.data ?? [], stalls: stalls.data ?? [], pay: pay.data, bal: bal ?? [] }
  }, [id, tick])
  if (loading && !data) return <div className="page"><Loading what="Loading event" /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const { ev } = data
  const needsStalls = ev.operating_mode !== 'lead_generation'
  return (
    <div className="page">
      <Link to={admin?.back ?? '/organizer/events'} className="small">{admin?.backLabel ?? '← Events'}</Link>
      <div className="row between"><h1>{ev.title}</h1><div className="row"><Badge>{MODE[ev.operating_mode]}</Badge><StatusBadge value={label(EVENT, ev.status)} />
        <a className="btn" href={`/e/${ev.slug}`} target="_blank" rel="noreferrer">{ev.status === 'draft' ? 'Preview event page' : 'View event page'}</a></div></div>
      {admin ? admin.panel(ev) : <StatusPanel ev={ev} onDone={bump} />}
      <CoverForm ev={ev} onDone={bump} />
      <DetailsForm ev={ev} onDone={bump} />
      <Categories ev={ev} cats={data.cats} bal={data.bal} onDone={bump} />
      {needsStalls && <LayoutEditor ev={ev} stalls={data.stalls} reloadKey={tick} onDone={bump} />}
      {needsStalls && <Stalls ev={ev} stalls={data.stalls} cats={data.cats} onDone={bump} />}
      {needsStalls && <PaymentSettings ev={ev} pay={data.pay} onDone={bump} />}
      {needsStalls && <RefundTerms ev={ev} onDone={bump} />}
    </div>
  )
}

function StatusPanel({ ev, onDone }: { ev: Tables<'events'>; onDone: () => void }) {
  const a = useAction()
  const [reason, setReason] = useState('')
  const [declared, setDeclared] = useState(!!ev.compliance_declared_at)
  const booking = ev.operating_mode !== 'lead_generation'
  const publish = () => a.run('pub', async () => {
    if (!ev.compliance_declared_at) await rpc('declare_event_compliance', { p_event: ev.id })
    await rpc('publish_event', { p_event: ev.id })
  }, 'Event published').then(onDone)
  const next: Record<string, [string, string][]> = {
    published: [['registration_closed', 'Close registration'], ['ongoing', 'Mark live (event day)']],
    registration_closed: [['published', 'Reopen registration'], ['ongoing', 'Mark live (event day)']],
    ongoing: [['completed', 'Mark completed']], completed: [['archived', 'Archive']], cancelled: [['archived', 'Archive']], draft: [['archived', 'Archive draft']],
  }
  return (
    <Card strong tour="org-publish">
      <div className="row between"><h2>Status</h2>{ev.status === 'published' && <Link to={`/e/${ev.slug}`} className="small">View public page →</Link>}</div>
      {ev.status === 'published' && booking && <Link className="btn btn-dark" to={`/organizer/vendors?event=${ev.id}`} style={{ alignSelf: 'flex-start' }}>Invite vendors</Link>}
      {ev.status === 'draft' && <><p className="small">Publishing checks: approved organizer, {(ev as { category?: string }).category === 'meetup' ? '' : 'active plan, '}venue and dates{booking ? ', at least one stall, payment instructions and your cancellation & refund terms' : ''}.</p>
        {booking && !ev.cancellation_policy && <Note tone="warn">Add your cancellation & refund terms below before publishing. Vendors see them before they request a stall.</Note>}
        <label className="consent small" data-tour="org-declare">
          <input type="checkbox" checked={declared} onChange={e => setDeclared(e.target.checked)} />
          <span>I confirm I have, or will have before the event, every permission it needs (venue owner, police, fire, municipal, loudspeaker and music licences, and company approval for office events), and that the details and layout are accurate. <Link to="/legal/organizer-terms" target="_blank">Organizer Terms</Link></span>
        </label>
        <Button variant="primary" busy={a.busy === 'pub'} disabled={!declared} style={{ alignSelf: 'flex-start' }} onClick={publish}>Publish event</Button></>}
      <div className="row">{(next[ev.status] ?? []).map(([s, l]) => <Button key={s} busy={a.busy === s} onClick={() => a.run(s, () => rpc('set_event_status', { p_event: ev.id, p_status: s as Tables<'events'>['status'] }), 'Status updated').then(onDone)}>{l}</Button>)}</div>
      {['published', 'registration_closed', 'ongoing'].includes(ev.status) && (
        <div className="row"><input aria-label="Cancellation reason" placeholder="Reason, if cancelling the event" value={reason} onChange={e => setReason(e.target.value)} style={{ flex: '1 1 220px' }} />
          <ConfirmButton label="Cancel event" confirm="Cancel the event and notify all booked vendors? Under the Organizer Terms you must refund their stall fees in full." busy={a.busy === 'cx'} onConfirm={() => a.run('cx', () => rpc('set_event_status', { p_event: ev.id, p_status: 'cancelled', p_reason: reason }), 'Event cancelled').then(onDone)} /></div>
      )}
      <ErrorNote error={a.error} />
    </Card>
  )
}

function CoverForm({ ev, onDone }: { ev: Tables<'events'>; onDone: () => void }) {
  const [err, setErr] = useState<string | null>(null)
  const a = useAction()
  const cover = (ev as { cover_image_path?: string | null }).cover_image_path
  const upload = (file: File) => {
    const bad = checkImage(file, 'event-media'); setErr(bad); if (bad) return
    a.run('up', async () => {
      const path = storagePath(ev.id, file, 'cover')
      const up = await supabase.storage.from('event-media').upload(path, file, { contentType: file.type, upsert: false })
      if (up.error) throw up.error
      await rpc('update_event', { p_event: ev.id, p: { cover_image_path: path } })
      if (cover) await supabase.storage.from('event-media').remove([cover])
    }, 'Cover photo updated').then(onDone)
  }
  return (
    <Card>
      <h2>Cover photo</h2>
      <div className="ev-hero" style={{ aspectRatio: '21 / 8', minHeight: 140 }}><Cover wide row={{ id: ev.id, category: (ev as { category?: string }).category, city: ev.city, cover_image_path: cover }} /></div>
      <p className="small muted">{cover ? 'Shown on your event page and listing cards.' : 'Until you upload a photo, visitors see a StallSpot cover with your city’s landmark (or a pattern for this category).'} Landscape JPG, PNG or WebP up to 5 MB.</p>
      <div className="row">
        <label className="btn" style={{ cursor: 'pointer' }}>{a.busy === 'up' ? 'Uploading…' : cover ? 'Replace photo' : 'Upload photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} /></label>
        {cover && <Button variant="ghost" busy={a.busy === 'rm'} onClick={() => a.run('rm', async () => { await rpc('update_event', { p_event: ev.id, p: { cover_image_path: null } }); await supabase.storage.from('event-media').remove([cover]) }, 'Cover removed').then(onDone)}>Use branded cover</Button>}
      </div>
      {err && <p className="field-error">{err}</p>}<ErrorNote error={a.error} />
    </Card>
  )
}

/* StallSpot Gather: a meetup has no stalls or payments; people RSVP for free. */
function MeetupNote() {
  return <Note tone="info"><strong>Meetup (free RSVP).</strong> No stalls, layout or payments. People RSVP in one tap and get a reminder the day before; RSVPs arrive in <em>Leads</em>, where you or your staff mark who attended. Meetups don’t use a plan credit. <Link to="/help#gather">How meetups work</Link></Note>
}

function DetailsForm({ ev, onDone }: { ev: Tables<'events'>; onDone: () => void }) {
  const [f, setF] = useState({
    title: ev.title, description: ev.description ?? '', venue_name: ev.venue_name ?? '', venue_address: ev.venue_address ?? '', city: ev.city ?? '',
    starts_at: toLocal(ev.starts_at), ends_at: toLocal(ev.ends_at), registration_opens_at: toLocal(ev.registration_opens_at), registration_closes_at: toLocal(ev.registration_closes_at),
    operating_mode: ev.operating_mode, allow_enquiry: ev.allow_enquiry, allow_callback: ev.allow_callback, proposal_hold_hours: ev.proposal_hold_hours?.toString() ?? '',
    rules: ev.rules ?? '', pricing_display: ev.pricing_display ?? '', visibility: ev.visibility,
    category: (ev as { category?: string }).category ?? 'other', capacity: ev.capacity?.toString() ?? '',
  })
  const meetup = f.category === 'meetup'
  const a = useAction()
  const s = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = (e: FormEvent) => {
    e.preventDefault()
    a.run('save', async () => { await rpc('update_event', { p_event: ev.id, p: {
      title: f.title, description: f.description || null, venue_name: f.venue_name || null, venue_address: f.venue_address || null, city: f.city || null,
      starts_at: fromLocal(f.starts_at), ends_at: fromLocal(f.ends_at), registration_opens_at: fromLocal(f.registration_opens_at), registration_closes_at: fromLocal(f.registration_closes_at),
      operating_mode: f.operating_mode, allow_enquiry: f.allow_enquiry, allow_callback: f.allow_callback, proposal_hold_hours: f.proposal_hold_hours ? Number(f.proposal_hold_hours) : null,
      rules: f.rules || null, pricing_display: f.pricing_display || null, visibility: f.visibility, category: f.category,
      ...(meetup ? { operating_mode: 'lead_generation' as const } : {}),
    } })
    if (meetup) await rpc('set_event_capacity', { p_event: ev.id, p_capacity: f.capacity ? Number(f.capacity) : null as unknown as number })
    }, 'Event saved').then(onDone)
  }
  return (
    <Card tour="org-details"><form className="stack" onSubmit={save}>
      <h2>Details</h2>
      <Field label="Event name"><input required minLength={3} maxLength={140} value={f.title} onChange={s('title')} /></Field>
      <Field label="Description"><textarea maxLength={5000} value={f.description} onChange={s('description')} /></Field>
      <div className="grid">
        <Field label="Venue"><input maxLength={160} value={f.venue_name} onChange={s('venue_name')} /></Field>
        <Field label="Address"><input maxLength={400} value={f.venue_address} onChange={s('venue_address')} /></Field>
        <Field label="City"><input maxLength={60} value={f.city} onChange={s('city')} /></Field>
        <Field label="Category"><select value={f.category} onChange={s('category')}>{CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
        <Field label="Starts"><input type="datetime-local" value={f.starts_at} onChange={s('starts_at')} /></Field>
        <Field label="Ends"><input type="datetime-local" value={f.ends_at} onChange={s('ends_at')} /></Field>
        {meetup ? <Field label="Capacity (optional)" hint="Leave empty for no limit. When it’s full, new RSVPs join a waitlist.">
          <input type="number" min={1} max={5000} value={f.capacity} onChange={s('capacity')} /></Field> : <>
        <Field label="Vendor registration opens"><input type="datetime-local" value={f.registration_opens_at} onChange={s('registration_opens_at')} /></Field>
        <Field label="Vendor registration closes"><input type="datetime-local" value={f.registration_closes_at} onChange={s('registration_closes_at')} /></Field>
        <Field label="Price shown on listing" hint="e.g. Stalls from ₹4,500"><input maxLength={200} value={f.pricing_display} onChange={s('pricing_display')} /></Field></>}
      </div>
      {meetup ? <MeetupNote /> : <ModeChooser value={f.operating_mode} onChange={v => setF({ ...f, operating_mode: v })} />}
      {!meetup && ev.status === 'published' && f.operating_mode !== ev.operating_mode && <Note tone="warn">This event is live. Vendors who already enquired or requested a stall keep what they have, but new vendors will only see the new way to join.</Note>}
      {!meetup && f.operating_mode !== 'website_booking' && <div className="row">
        <label className="row small"><input type="checkbox" checked={f.allow_enquiry} onChange={e => setF({ ...f, allow_enquiry: e.target.checked })} /> Allow enquiries</label>
        <label className="row small"><input type="checkbox" checked={f.allow_callback} onChange={e => setF({ ...f, allow_callback: e.target.checked })} /> Allow callback requests</label></div>}
      {!meetup && f.operating_mode !== 'lead_generation' && <div className="grid">
        <Field label="Proposal response deadline (hours, optional)" hint="Leave empty for no hold. If set, unanswered proposals are released automatically.">
          <input type="number" min={1} max={720} value={f.proposal_hold_hours} onChange={s('proposal_hold_hours')} /></Field></div>}
      <Field label="Rules"><textarea maxLength={5000} value={f.rules} onChange={s('rules')} /></Field>
      <Pills label="Visibility" value={f.visibility} onChange={v => setF({ ...f, visibility: v })} options={[['public', 'Listed publicly'], ['unlisted', 'Unlisted (link only)']]} />
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 'save'} style={{ alignSelf: 'flex-start' }}>Save details</Button>
    </form></Card>
  )
}

function Categories({ ev, cats, bal, onDone }: { ev: Tables<'events'>; cats: Tables<'event_categories'>[]; bal: { category_id: string; open_requests: number; proposed: number; confirmed: number; warning: string | null }[]; onDone: () => void }) {
  const [name, setName] = useState(''); const [target, setTarget] = useState(''); const [max, setMax] = useState('')
  const a = useAction()
  const add = (e: FormEvent) => { e.preventDefault(); a.run('add', async () => {
    ok(await supabase.from('event_categories').insert({ event_id: ev.id, name, target_count: target ? +target : null, max_count: max ? +max : null, sort_order: cats.length }))
    setName(''); setTarget(''); setMax('')
  }, 'Category added').then(onDone) }
  return (
    <Card>
      <h2>Categories &amp; balance</h2>
      <p className="small muted">Targets and maximums only produce warnings. Nothing is rejected automatically; you decide.</p>
      {cats.length === 0 && <p className="small muted">No categories yet.</p>}
      {cats.map(c => { const b = bal.find(x => x.category_id === c.id); return (
        <div className="list-item" key={c.id}>
          <div><strong>{c.name}</strong><p className="small muted">target {c.target_count ?? '—'} · max {c.max_count ?? '—'} · {b?.open_requests ?? 0} open · {b?.proposed ?? 0} proposed · {b?.confirmed ?? 0} confirmed</p></div>
          <div className="row">{b?.warning && <Badge tone="warn">{b.warning}</Badge>}
            <Button variant="ghost" onClick={() => a.run(`t${c.id}`, async () => { ok(await supabase.from('event_categories').update({ is_open: !c.is_open }).eq('id', c.id)) }).then(onDone)}>{c.is_open ? 'Close' : 'Reopen'}</Button></div>
        </div>) })}
      <form className="row" onSubmit={add}>
        <input aria-label="Category name" required minLength={2} maxLength={60} placeholder="Category name" value={name} onChange={e => setName(e.target.value)} style={{ flex: '2 1 180px' }} />
        <input aria-label="Target count" type="number" min={0} placeholder="Target" value={target} onChange={e => setTarget(e.target.value)} style={{ flex: '1 1 80px' }} />
        <input aria-label="Maximum count" type="number" min={0} placeholder="Max" value={max} onChange={e => setMax(e.target.value)} style={{ flex: '1 1 80px' }} />
        <Button busy={a.busy === 'add'}>Add</Button>
      </form>
      <ErrorNote error={a.error} />
    </Card>
  )
}

function Stalls({ ev, stalls, cats, onDone }: { ev: Tables<'events'>; stalls: Tables<'event_stalls'>[]; cats: Tables<'event_categories'>[]; onDone: () => void }) {
  const blank = () => ({ zone: '', prefix: nextRowPrefix(stalls.map(s => s.code)), count: '10', start: '1', size: '', price: '', cat: '', incl: '', power: false })
  const [f, setF] = useState(blank)
  const [editing, setEditing] = useState('')
  const a = useAction()
  const codes = useMemo(() => rowCodes(f.prefix, Number(f.count), Number(f.start)), [f.prefix, f.count, f.start])
  const clash = codes.filter(c => stalls.some(s => s.code.toUpperCase() === c))
  const set = (k: keyof ReturnType<typeof blank>) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const add = (e: FormEvent) => { e.preventDefault(); a.run('add', async () => {
    const rows = codes.map((code, i) => ({ event_id: ev.id, code, zone: f.zone.trim() || `Row ${f.prefix.toUpperCase()}`, dimensions: f.size.trim() || null,
      price_amount: f.price ? +f.price : null, has_power: f.power, category_id: f.cat || null, description: f.incl.trim() || null, sort_order: stalls.length + i }))
    ok(await supabase.from('event_stalls').insert(rows))
  }, `${codes.length} stalls added`).then(done => { if (done) { onDone(); setF({ ...blank(), prefix: nextRowPrefix([...stalls.map(s => s.code), ...codes]), size: f.size, price: f.price, incl: f.incl, power: f.power }) } }) }
  return (
    <Card tour="org-stalls">
      <h2>Stalls ({stalls.length})</h2>
      <p className="small muted">Add your stalls one row at a time: how many stalls the row has, their size, price and what’s included. Vendors see them as a stall board under your layout picture. You can edit any stall afterwards.</p>
      <form className="stack note" onSubmit={add}>
        <p className="field-label">Add a row of stalls</p>
        <div className="grid">
          <Field label="Row name" hint="e.g. Row A, Food court"><input maxLength={60} value={f.zone} onChange={set('zone')} placeholder={`Row ${f.prefix}`} /></Field>
          <Field label="Stall code letter"><input required maxLength={8} value={f.prefix} onChange={set('prefix')} /></Field>
          <Field label="Stalls in this row"><input required type="number" min={1} max={200} value={f.count} onChange={set('count')} /></Field>
          <Field label="First stall number"><input required type="number" min={0} max={999} value={f.start} onChange={set('start')} /></Field>
          <Field label="Size" hint="e.g. 3 × 3 m"><input maxLength={40} value={f.size} onChange={set('size')} /></Field>
          <Field label="Price per stall (₹)"><input type="number" min={0} value={f.price} onChange={set('price')} /></Field>
          <Field label="Category"><select value={f.cat} onChange={set('cat')}><option value="">Any category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="What’s included" hint="e.g. 1 table, 2 chairs, canopy"><input maxLength={500} value={f.incl} onChange={set('incl')} /></Field>
        </div>
        <label className="row small"><input type="checkbox" checked={f.power} onChange={e => setF({ ...f, power: e.target.checked })} /> Power point in every stall of this row</label>
        <p className="small muted">{codes.length ? `Creates ${codes.length}: ${codes.slice(0, 4).join(', ')}${codes.length > 4 ? ` … ${codes[codes.length - 1]}` : ''}` : 'Enter a code letter and how many stalls.'}</p>
        {clash.length > 0 && <Note tone="warn">{clash.slice(0, 5).join(', ')}{clash.length > 5 ? '…' : ''} already exist. Change the code letter or first number.</Note>}
        <Button busy={a.busy === 'add'} disabled={!codes.length || clash.length > 0} style={{ alignSelf: 'flex-start' }}>Add {codes.length || ''} stalls</Button>
      </form>
      <ErrorNote error={a.error} />
      {stalls.length > 0 && <div className="scroll"><table className="t"><thead><tr><th>Stall</th><th>Row</th><th>Size</th><th>Price</th><th>Included</th><th>Status</th><th /></tr></thead><tbody>
        {stalls.map(s => editing === s.id
          ? <tr key={s.id}><td colSpan={7}><StallEdit stall={s} cats={cats} onClose={() => setEditing('')} onDone={onDone} /></td></tr>
          : <tr key={s.id}><td className="nowrap"><strong>{s.code}</strong></td><td className="nowrap">{s.zone ?? '—'}</td><td className="nowrap">{s.dimensions ?? '—'}</td><td className="nowrap">{money(s.price_amount)}</td>
            <td className="small" style={{ minWidth: 160 }}>{[s.has_power && 'Power', s.description].filter(Boolean).join(' · ') || '—'}</td>
            <td><Button variant="ghost" onClick={() => a.run(`s${s.id}`, async () => { ok(await supabase.from('event_stalls').update({ base_status: s.base_status === 'available' ? 'unavailable' : 'available' }).eq('id', s.id)) }).then(onDone)}>{s.base_status === 'available' ? 'For sale' : 'Not for sale'}</Button></td>
            <td><div className="row"><Button variant="ghost" onClick={() => setEditing(s.id)}>Edit</Button>
              <ConfirmButton label="Delete" confirm={`Delete ${s.code}?`} onConfirm={() => a.run(`d${s.id}`, async () => { ok(await supabase.from('event_stalls').delete().eq('id', s.id)) }, 'Stall deleted').then(onDone)} /></div></td></tr>)}
      </tbody></table></div>}
    </Card>
  )
}

function StallEdit({ stall, cats, onClose, onDone }: { stall: Tables<'event_stalls'>; cats: Tables<'event_categories'>[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ zone: stall.zone ?? '', size: stall.dimensions ?? '', price: stall.price_amount == null ? '' : String(stall.price_amount), cat: stall.category_id ?? '', incl: stall.description ?? '', power: stall.has_power })
  const a = useAction()
  const save = (e: FormEvent) => { e.preventDefault(); a.run('save', async () => {
    ok(await supabase.from('event_stalls').update({ zone: f.zone.trim() || null, dimensions: f.size.trim() || null, price_amount: f.price ? +f.price : null,
      category_id: f.cat || null, description: f.incl.trim() || null, has_power: f.power }).eq('id', stall.id))
  }, `${stall.code} saved`).then(done => { if (done) { onDone(); onClose() } }) }
  return (
    <form className="stack" onSubmit={save}>
      <p className="field-label">Edit {stall.code}</p>
      <div className="grid">
        <Field label="Row name"><input maxLength={60} value={f.zone} onChange={e => setF({ ...f, zone: e.target.value })} /></Field>
        <Field label="Size"><input maxLength={40} value={f.size} onChange={e => setF({ ...f, size: e.target.value })} /></Field>
        <Field label="Price (₹)"><input type="number" min={0} value={f.price} onChange={e => setF({ ...f, price: e.target.value })} /></Field>
        <Field label="Category"><select value={f.cat} onChange={e => setF({ ...f, cat: e.target.value })}><option value="">Any category</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="What’s included"><input maxLength={500} value={f.incl} onChange={e => setF({ ...f, incl: e.target.value })} /></Field>
      </div>
      <label className="row small"><input type="checkbox" checked={f.power} onChange={e => setF({ ...f, power: e.target.checked })} /> Power point included</label>
      <ErrorNote error={a.error} />
      <div className="row"><Button variant="primary" busy={a.busy === 'save'}>Save</Button><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button></div>
    </form>
  )
}

function LayoutEditor({ ev, stalls, reloadKey, onDone }: { ev: Tables<'events'>; stalls: Tables<'event_stalls'>[]; reloadKey: number; onDone: () => void }) {
  const { data, reload } = useAsync(() => loadStalls(ev.id), [ev.id, reloadKey])
  const [placing, setPlacing] = useState('')
  const [fileErr, setFileErr] = useState<string | null>(null)
  const img = useRef<HTMLImageElement>(null)
  const a = useAction()
  const upload = (file: File) => {
    const err = checkImage(file, 'event-layouts'); setFileErr(err); if (err) return
    a.run('up', async () => {
      const path = storagePath(ev.id, file)
      const up = await supabase.storage.from('event-layouts').upload(path, file, { contentType: file.type })
      if (up.error) throw up.error
      ok(await supabase.from('event_layouts').update({ is_current: false }).eq('event_id', ev.id).eq('is_current', true))
      const dims = file.type === 'application/pdf' ? {} : await new Promise<{ width_px?: number; height_px?: number }>(res => {
        const i = new Image(); i.onload = () => res({ width_px: i.naturalWidth, height_px: i.naturalHeight }); i.onerror = () => res({}); i.src = URL.createObjectURL(file)
      })
      ok(await supabase.from('event_layouts').insert({ event_id: ev.id, storage_path: path, mime_type: file.type, ...dims }))
    }, 'Layout uploaded').then(() => { reload(); onDone() })
  }
  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placing || !img.current || !data?.layout) return
    const r = img.current.getBoundingClientRect()
    const m = toMarker(e.clientX - r.left, e.clientY - r.top, r.width, r.height)
    const layoutId = data.layout.id
    a.run('mk', async () => { ok(await supabase.from('event_stall_markers').upsert({ stall_id: placing, layout_id: layoutId, x: m.x, y: m.y })) }, 'Marker placed')
      .then(() => { setPlacing(''); reload() })
  }
  return (
    <Card tour="org-layout">
      <h2>Layout</h2>
      <p className="small muted">Upload a picture of your venue layout: a drawing, a plan or a photo of a sketch. Vendors see it above your stall board, so they know where each row is. Pinning stalls on the picture is optional.</p>
      <Field label="Layout picture" error={fileErr} hint="JPG, PNG, WebP or PDF, up to 10 MB."><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => e.target.files?.[0] && upload(e.target.files[0])} /></Field>
      {data?.img && (
        <>
          <div className="row"><Field label="Optional: pin a stall on the picture"><select value={placing} onChange={e => setPlacing(e.target.value)}><option value="">Choose a stall, then tap the picture</option>{stalls.map(s => <option key={s.id} value={s.id}>{s.code}{data.stalls.find(x => x.stall_id === s.id)?.marker_x != null ? ' (move)' : ''}</option>)}</select></Field></div>
          <ZoomPan label="Your layout"><div className={`map ${placing ? 'placing' : ''}`} onClick={place}>
            <img ref={img} src={data.img} alt="Event layout" draggable={false} />
            {data.stalls.filter(s => s.marker_x != null).map(s => (
              <span key={s.stall_id} className={`marker ${s.availability} ${placing === s.stall_id ? 'on' : ''}`} style={{ left: `${Number(s.marker_x) * 100}%`, top: `${Number(s.marker_y) * 100}%`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{s.code}</span>
            ))}
          </div></ZoomPan>
        </>
      )}
      {data?.pdf && <a href={data.pdf} target="_blank" rel="noreferrer">Open current layout (PDF). Markers need an image layout.</a>}
      <ErrorNote error={a.error} />
    </Card>
  )
}

function PaymentSettings({ ev, pay, onDone }: { ev: Tables<'events'>; pay: Tables<'event_payment_settings'> | null; onDone: () => void }) {
  const [f, setF] = useState({ instructions: pay?.instructions ?? '', upi_id: pay?.upi_id ?? '', payee_name: pay?.payee_name ?? '' })
  const a = useAction()
  const save = (e: FormEvent) => { e.preventDefault(); a.run('s', async () => {
    ok(await supabase.from('event_payment_settings').upsert({ event_id: ev.id, instructions: f.instructions, upi_id: f.upi_id || null, payee_name: f.payee_name || null, updated_at: new Date().toISOString() }))
  }, 'Payment instructions saved').then(onDone) }
  return (
    <Card tour="org-payment"><form className="stack" onSubmit={save}>
      <h2>Payment instructions</h2>
      <p className="small muted">Shown only to vendors who’ve accepted a stall. Vendors pay you directly; you verify each payment yourself.</p>
      <div className="grid"><Field label="Payee name"><input maxLength={120} value={f.payee_name} onChange={e => setF({ ...f, payee_name: e.target.value })} /></Field>
        <Field label="UPI ID"><input maxLength={80} value={f.upi_id} onChange={e => setF({ ...f, upi_id: e.target.value })} /></Field></div>
      <Field label="Instructions"><textarea required minLength={5} maxLength={2000} value={f.instructions} onChange={e => setF({ ...f, instructions: e.target.value })} placeholder="e.g. Pay within 48 hours of accepting. Add your stall code in the payment note." /></Field>
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 's'} style={{ alignSelf: 'flex-start' }}>Save instructions</Button>
    </form></Card>
  )
}

/* ---------------- leads ---------------- */
export function OrgLeads() {
  const oid = useOrg().organizer_id
  const [filter, setFilter] = useState<'open' | 'all'>('open')
  const { data, error, loading, reload } = useAsync(async () => {
    const leads = must(await supabase.from('vendor_leads').select('*').eq('organizer_id', oid).order('created_at', { ascending: false }))
    const [evs, people, notes] = await Promise.all([myEvents(oid), loadPeople(leads.map(l => l.vendor_user_id)),
      leads.length ? supabase.from('lead_internal_notes').select('*').in('lead_id', leads.map(l => l.id)).order('created_at') : Promise.resolve({ data: [] })])
    return { leads, evs, people, notes: notes.data ?? [] }
  }, [oid])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const list = data.leads.filter(l => filter === 'all' || ['new', 'contacted', 'follow_up_required'].includes(l.status))
  return (
    <div className="page">
      <h1>Leads</h1>
      <p className="muted small">Enquiries, callback requests and meetup RSVPs. Follow up anywhere (phone, WhatsApp), then record the outcome here. Converting a lead doesn’t create a booking.</p>
      <Pills label="Show" value={filter} onChange={setFilter} options={[['open', 'Open'], ['all', 'All']]} />
      {list.length === 0 && <Empty title="No leads here." />}
      {list.map(l => <LeadCard key={l.id} l={l} ev={data.evs.find(e => e.id === l.event_id)?.title ?? ''} p={data.people[l.vendor_user_id]} notes={data.notes.filter(n => n.lead_id === l.id)} onDone={reload} />)}
    </div>
  )
}
function LeadCard({ l, ev, p, notes, onDone }: { l: Tables<'vendor_leads'>; ev: string; p?: Person; notes: Tables<'lead_internal_notes'>[]; onDone: () => void }) {
  const [reply, setReply] = useState(l.vendor_reply ?? '')
  const [note, setNote] = useState('')
  const a = useAction()
  const rsvp = l.lead_type === 'rsvp'
  const go = (status?: Tables<'vendor_leads'>['status']) => a.run(status ?? 'r', () => rpc('update_lead', { p_lead: l.id, p_status: status, p_vendor_reply: reply !== (l.vendor_reply ?? '') ? reply : undefined, p_internal_note: note || undefined }), 'Lead updated').then(ok => { if (ok) { setNote(''); onDone() } })
  return (
    <Card strong>
      <div className="row between"><div><p className="field-label">{rsvp ? 'Meetup RSVP' : l.lead_type === 'interest' ? 'Wants a stall (from your StallSpot listing)' : l.lead_type === 'callback' ? 'Callback request' : 'Enquiry'} · {ev}</p><h2>{who(p)}</h2>
        <p className="small muted">{p?.phone ? `Phone ${p.phone} · ` : ''}{l.lead_type === 'callback' ? `best time ${l.callback_window ?? 'any'} · ` : ''}{ago(l.created_at)}</p></div><StatusBadge value={rsvp ? rsvpLabel(l) : label(LEAD, l.status)} /></div>
      {l.message && <p>“{l.message}”</p>}
      {p?.phone && <p className="small">Call or WhatsApp: <strong>{p.phone}</strong></p>}
      <Field label="Reply the vendor sees"><textarea maxLength={2000} value={reply} onChange={e => setReply(e.target.value)} /></Field>
      <div className="note-private note stack"><span className="field-label">Private notes · only your team sees these</span>
        {notes.map(n => <p key={n.id} className="small">• {n.body} <span className="muted">({ago(n.created_at)})</span></p>)}
        <input aria-label="Add a private note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder="Add a private note" /></div>
      <div className="row">
        <Button busy={a.busy === 'r'} onClick={() => go()}>Save</Button>
        {(rsvp ? ([['converted', 'Mark attended'], ['not_proceeding', 'Remove from list']] as const)
          : ([['contacted', 'Mark contacted'], ['follow_up_required', 'Needs follow-up'], ['converted', 'Converted'], ['not_proceeding', 'Not proceeding'], ['closed', 'Close']] as const))
          .filter(([s]) => s !== l.status && !(rsvp && ['converted', 'not_proceeding', 'closed'].includes(l.status))).map(([s, t]) => <Button key={s} busy={a.busy === s} onClick={() => go(s)}>{t}</Button>)}
      </div>
      <ErrorNote error={a.error} />
    </Card>
  )
}

/* ---------------- bookings ---------------- */
export function OrgBookings({ view = 'bookings' }: { view?: 'bookings' | 'payments' }) {
  const oid = useOrg().organizer_id
  const payView = view === 'payments'
  const [filter, setFilter] = useState<'action' | 'waiting' | 'all'>('action')
  const { data, error, loading, reload } = useAsync(async () => {
    const evs = await myEvents(oid)
    const evIds = evs.length ? evs.map(e => e.id) : ['00000000-0000-0000-0000-000000000000']
    const [reqs, allocs, books, cats] = await Promise.all([
      supabase.from('booking_requests').select('*').eq('organizer_id', oid).order('created_at', { ascending: false }),
      supabase.from('allocation_proposals').select('*').in('event_id', evIds).order('created_at', { ascending: false }),
      supabase.from('bookings').select('*').eq('organizer_id', oid),
      supabase.from('event_categories').select('id,name').in('event_id', evIds),
    ])
    const bookIds = must(books).map(b => b.id)
    const evid = bookIds.length ? await supabase.from('payment_evidence').select('*').in('booking_id', bookIds).order('created_at', { ascending: false }) : { data: [], error: null }
    const R = must(reqs)
    const stallIds = [...new Set([...R.map(r => r.preferred_stall_id), ...must(allocs).map(a => a.stall_id)].filter(Boolean) as string[])]
    const stalls = stallIds.length ? (await supabase.from('event_stalls').select('id,code,zone').in('id', stallIds)).data ?? [] : []
    return { R, A: must(allocs), B: must(books), P: must(evid), evs, cats: cats.data ?? [], stalls, people: await loadPeople(R.map(r => r.vendor_user_id)) }
  }, [oid])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const needs = (r: Tables<'booking_requests'>) => {
    const b = data.B.find(x => x.request_id === r.id && x.status !== 'cancelled')
    return ['requested', 'under_review'].includes(r.status) || b?.status === 'payment_submitted'
  }
  const bookOf = (r: Tables<'booking_requests'>) => data.B.find(x => x.request_id === r.id && x.status !== 'cancelled')
  /** The vendor's move: a stall proposed and not answered, info asked for, or a booking awaiting their payment. */
  const waiting = (r: Tables<'booking_requests'>) => r.status === 'more_info_required' || data.A.some(x => x.request_id === r.id && x.status === 'proposed') || bookOf(r)?.status === 'awaiting_payment'
  const waitingCount = data.R.filter(waiting).length
  const list = payView
    ? data.R.filter(r => { const b = bookOf(r); return b && (filter === 'all' || b.status === 'payment_submitted') })
    : data.R.filter(r => filter === 'all' || (filter === 'waiting' ? waiting(r) : needs(r)))
  const evTitle = (id: string) => data.evs.find(e => e.id === id)?.title ?? 'Event'
  return (
    <div className="page">
      <div><h1>{payView ? 'Payments' : 'Bookings'}</h1><p className="muted">{payView ? 'Vendors pay you directly. Check each reference in your own bank or UPI app before you verify it.' : 'Review stall requests, propose stalls and follow each booking through to confirmation.'}</p></div>
      <Pills label="Show" value={filter} onChange={setFilter} options={payView ? [['action', 'To verify'], ['all', 'All bookings with payments']] : [['action', 'Needs you'], ['waiting', `Waiting for vendor (${waitingCount})`], ['all', 'All requests']]} />
      {list.length === 0 && <Empty title={filter === 'action' ? (payView ? 'No payments waiting for verification.' : 'Nothing needs you right now.') : filter === 'waiting' ? 'Nothing is waiting on vendors.' : (payView ? 'No bookings yet.' : 'No booking requests yet.')} />}
      {list.map(r => <RequestCard key={r.id} r={r} d={data} onDone={reload} />)}
      {payView && data.P.length > 0 && <Card><h2>Payment evidence log</h2><div className="scroll"><table className="t">
        <thead><tr><th>Booking</th><th>Event</th><th>Reference</th><th>Amount</th><th>Received</th><th>Status</th></tr></thead>
        <tbody>{data.P.map(p => { const b = data.B.find(x => x.id === p.booking_id); return (
          <tr key={p.id}><td>{b?.reference ?? '—'}</td><td>{b ? evTitle(b.event_id) : '—'}</td><td>{p.reference}</td><td>{money(p.amount_paid ?? b?.amount_due)}</td><td>{ago(p.created_at)}</td><td><StatusBadge value={label(PAYMENT, p.status)} /></td></tr>) })}</tbody>
      </table></div></Card>}
    </div>
  )
}

type BookingData = { A: Tables<'allocation_proposals'>[]; B: Tables<'bookings'>[]; P: Tables<'payment_evidence'>[]; evs: { id: string; title: string }[]; cats: { id: string; name: string }[]; stalls: { id: string; code: string; zone: string | null }[]; people: Record<string, Person> }
function RequestCard({ r, d, onDone }: { r: Tables<'booking_requests'>; d: BookingData; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [proposing, setProposing] = useState(false)
  const [stall, setStall] = useState('')
  const [price, setPrice] = useState('')
  const [msg, setMsg] = useState('')
  const [tick, setTick] = useState(0)
  const a = useAction()
  const live = d.A.find(x => x.request_id === r.id && ['proposed', 'accepted'].includes(x.status))
  const book = d.B.find(x => x.request_id === r.id && x.status !== 'cancelled') ?? d.B.find(x => x.request_id === r.id)
  const evidence = book ? d.P.filter(p => p.booking_id === book.id) : []
  const pending = evidence.find(p => p.status === 'submitted')
  const code = (id?: string | null) => d.stalls.find(s => s.id === id)?.code ?? '—'
  const p = d.people[r.vendor_user_id]
  const done = (ok: boolean) => { if (ok) { setReason(''); setProposing(false); setTick(t => t + 1); onDone() } }
  const badge = book ? label(BOOKING, book.status) : live ? label(ALLOCATION, live.status) : label(REQUEST, r.status)
  const viewEvidence = (path: string) => a.run('v', async () => {
    const { data, error } = await supabase.storage.from('payment-evidence').createSignedUrl(path, 120)
    if (error) throw error
    window.open(data.signedUrl, '_blank', 'noopener')
  })
  return (
    <Card strong>
      <div className="row between"><div><p className="field-label">{d.evs.find(e => e.id === r.event_id)?.title}</p><h2>{who(p)}</h2>
        <p className="small muted">{d.cats.find(c => c.id === r.category_id)?.name ?? 'No category'} · preferred {code(r.preferred_stall_id)} · power {r.needs_power ? 'yes' : 'no'} · {ago(r.created_at)}</p></div><StatusBadge value={badge} /></div>
      {(r.notes || r.space_needs) && <p className="small">{r.space_needs && <><strong>Space:</strong> {r.space_needs}. </>}{r.notes && <>“{r.notes}”</>}</p>}
      {p?.phone && <p className="small">Contact: <strong>{p.phone}</strong></p>}

      {['requested', 'under_review'].includes(r.status) && !live && (
        <div className="stack">
          {!proposing ? <div className="row">
            {r.preferred_stall_id
              ? <><Button variant="dark" busy={a.busy === 'pref'} onClick={() => a.run('pref', () => rpc('propose_allocation', { p_request: r.id, p_stall: r.preferred_stall_id! }), 'Proposal sent').then(done)}>Offer their pick: Stall {code(r.preferred_stall_id)}</Button>
                <Button onClick={() => { setStall(r.preferred_stall_id ?? ''); setProposing(true) }}>Pick a different stall</Button></>
              : <Button variant="dark" onClick={() => setProposing(true)}>Propose a stall</Button>}
            {r.status === 'requested' && <Button busy={a.busy === 'rv'} onClick={() => a.run('rv', () => rpc('review_booking_request', { p_request: r.id, p_action: 'under_review' }), 'Marked under review').then(done)}>Mark under review</Button>}
          </div> : (
            <div className="note stack">
              <StallPicker eventId={r.event_id} value={stall} onChange={setStall} purpose="propose" reloadKey={tick} />
              <div className="grid"><Field label="Price override (₹, optional)"><input type="number" min={0} value={price} onChange={e => setPrice(e.target.value)} /></Field>
                <Field label="Message to vendor (optional)"><input maxLength={1000} value={msg} onChange={e => setMsg(e.target.value)} /></Field></div>
              <div className="row"><Button variant="primary" disabled={!stall} busy={a.busy === 'pr'} onClick={() => a.run('pr', () => rpc('propose_allocation', { p_request: r.id, p_stall: stall, p_price: price ? +price : undefined, p_message: msg || undefined }), 'Proposal sent').then(ok => { if (!ok) setTick(t => t + 1); done(ok) })}>Send proposal</Button>
                <Button variant="ghost" onClick={() => setProposing(false)}>Cancel</Button></div>
            </div>
          )}
          <div className="row"><input aria-label="Reason" placeholder="Reason (needed to request info or reject)" value={reason} maxLength={1000} onChange={e => setReason(e.target.value)} style={{ flex: 1 }} />
            <Button busy={a.busy === 'info'} onClick={() => a.run('info', () => rpc('review_booking_request', { p_request: r.id, p_action: 'more_info_required', p_reason: reason }), 'Asked the vendor for more info').then(done)}>Request info</Button>
            <ConfirmButton label="Reject" confirm="Reject this request?" busy={a.busy === 'rj'} onConfirm={() => a.run('rj', () => rpc('review_booking_request', { p_request: r.id, p_action: 'rejected', p_reason: reason }), 'Request rejected').then(done)} /></div>
        </div>
      )}
      {r.status === 'more_info_required' && <Note tone="info">Waiting for the vendor: “{r.status_reason}”</Note>}
      {live?.status === 'proposed' && (
        <div className="row between note"><span>Proposed <strong>{code(live.stall_id)}</strong> · {money(live.price_amount)}{live.expires_at ? ` · expires ${new Date(live.expires_at).toLocaleString('en-IN')}` : ''}. Waiting for the vendor.</span>
          <ConfirmButton label="Withdraw proposal" confirm="Release this stall?" busy={a.busy === 'cx'} onConfirm={() => a.run('cx', () => rpc('cancel_allocation', { p_allocation: live.id, p_reason: 'Withdrawn by organizer' }), 'Proposal withdrawn').then(done)} /></div>
      )}
      {book?.status === 'awaiting_payment' && <Note tone="warn">Stall {code(book.stall_id)} accepted {ago(book.created_at)}. Waiting for the vendor’s payment evidence ({money(book.amount_due)}).
        {Date.now() - new Date(book.created_at).getTime() > 3 * 864e5 && <> Still unpaid after 3 days: call them{p?.phone ? ` on ${p.phone}` : ''}, or cancel the booking below with a reason to free the stall.</>}</Note>}
      {pending && book && (
        <div className="note note-warn stack">
          <p className="field-label">Payment evidence · stall {code(book.stall_id)}</p>
          <h2>{money(pending.amount_paid ?? book.amount_due)} · ref {pending.reference}</h2>
          {pending.storage_path && <Button variant="ghost" busy={a.busy === 'v'} onClick={() => viewEvidence(pending.storage_path!)} style={{ alignSelf: 'flex-start' }}>View screenshot (private link)</Button>}
          <p className="small"><strong>Find this reference in your own bank or UPI app first.</strong> A screenshot isn’t proof.</p>
          <div className="row">
            <ConfirmButton variant="dark" label="Verify & confirm booking" confirm="Payment found in your account?" busy={a.busy === 'ok'} onConfirm={() => a.run('ok', () => rpc('review_payment', { p_evidence: pending.id, p_decision: 'verified' }), 'Payment verified. Booking confirmed').then(done)} />
            <input aria-label="Reason" placeholder="Reason if not found" value={reason} onChange={e => setReason(e.target.value)} style={{ flex: '1 1 220px' }} />
            <Button variant="danger" busy={a.busy === 'no'} onClick={() => a.run('no', () => rpc('review_payment', { p_evidence: pending.id, p_decision: 'resubmission_requested', p_reason: reason }), 'Asked vendor to resubmit').then(done)}>Not found · ask to resubmit</Button>
          </div>
        </div>
      )}
      {book?.status === 'confirmed' && <Note tone="good">Confirmed · {book.reference} · stall {code(book.stall_id)} · verified {book.confirmed_at ? ago(book.confirmed_at) : ''}</Note>}
      {book && ['awaiting_payment', 'payment_submitted', 'confirmed'].includes(book.status) && (
        <div className="row"><input aria-label="Cancellation reason" placeholder="Reason, if cancelling this booking" value={reason} onChange={e => setReason(e.target.value)} style={{ flex: '1 1 220px' }} />
          <ConfirmButton label="Cancel booking" confirm="Cancel and release the stall? No refund is processed automatically." busy={a.busy === 'cb'} onConfirm={() => a.run('cb', () => rpc('cancel_booking', { p_booking: book.id, p_reason: reason }), 'Booking cancelled').then(done)} /></div>
      )}
      {evidence.filter(e => e.status !== 'submitted').map(e => <p key={e.id} className="small muted">Earlier evidence {e.reference}: {label(PAYMENT, e.status)[0]}{e.review_reason ? ` (${e.review_reason})` : ''}</p>)}
      <ErrorNote error={a.error} />
    </Card>
  )
}

/* ---------------- event-day help ---------------- */
export function OrgHelp() {
  const org = useOrg()
  const { data, error, loading, reload } = useAsync(async () => {
    const reqs = must(await supabase.from('assistance_requests').select('*').eq('organizer_id', org.organizer_id).order('created_at', { ascending: false }))
    const ids = reqs.map(r => r.id)
    const [msgs, notes, staff, evs, stalls] = await Promise.all([
      ids.length ? supabase.from('assistance_messages').select('*').in('request_id', ids).order('created_at') : Promise.resolve({ data: [] }),
      ids.length ? supabase.from('assistance_internal_notes').select('*').in('request_id', ids).order('created_at') : Promise.resolve({ data: [] }),
      supabase.from('organizer_staff_memberships').select('*').eq('organizer_id', org.organizer_id).eq('status', 'active'),
      myEvents(org.organizer_id),
      reqs.length ? supabase.from('event_stalls').select('id,code,zone').in('id', reqs.map(r => r.stall_id).filter(Boolean) as string[]) : Promise.resolve({ data: [] }),
    ])
    const st = staff.data ?? []
    return { reqs, msgs: msgs.data ?? [], notes: notes.data ?? [], staff: st, evs, stalls: stalls.data ?? [], people: await loadPeople([...reqs.map(r => r.vendor_user_id), ...st.map(s => s.user_id)]) }
  }, [org.organizer_id])
  const [filter, setFilter] = useState<'open' | 'all'>('open')
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const list = data.reqs.filter(r => filter === 'all' || !['resolved', 'closed'].includes(r.status))
  return (
    <div className="page">
      <h1>Event-day help</h1>
      <p className="muted small">Every request for your events lands here. Assign it to staff; you keep oversight.</p>
      <Pills label="Show" value={filter} onChange={setFilter} options={[['open', 'Open'], ['all', 'All']]} />
      {list.length === 0 && <Empty title="No help requests." />}
      {list.map(r => <HelpCard key={r.id} r={r} d={data} onDone={reload} canAssign />)}
    </div>
  )
}

type HelpData = { msgs: Tables<'assistance_messages'>[]; notes: Tables<'assistance_internal_notes'>[]; staff: Tables<'organizer_staff_memberships'>[]; evs: { id: string; title: string }[]; stalls: { id: string; code: string; zone: string | null }[]; people: Record<string, Person> }
export function HelpCard({ r, d, onDone, canAssign }: { r: Tables<'assistance_requests'>; d: HelpData; onDone: () => void; canAssign?: boolean }) {
  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const [staffId, setStaffId] = useState(r.assigned_staff_id ?? '')
  const a = useAction()
  const p = d.people[r.vendor_user_id]
  const stall = d.stalls.find(s => s.id === r.stall_id)
  const assigned = d.staff.find(s => s.id === r.assigned_staff_id)
  const eligible = d.staff.filter(s => s.permissions.includes('assistance') && (!s.event_id || s.event_id === r.event_id))
  const set = (s: Tables<'assistance_requests'>['status'], ok: string) => a.run(s, () => rpc('set_assistance_status', { p_request: r.id, p_status: s }), ok).then(onDone)
  const viewPhoto = () => a.run('ph', async () => {
    const { data, error } = await supabase.storage.from('assistance-attachments').createSignedUrl(r.attachment_path!, 120)
    if (error) throw error
    window.open(data.signedUrl, '_blank', 'noopener')
  })
  return (
    <Card strong>
      <div className="row between"><div><p className="field-label">{d.evs.find(e => e.id === r.event_id)?.title ?? 'Event'} · stall {stall?.code ?? '—'}{r.urgency === 'urgent' ? ' · URGENT' : ''}</p>
        <h2>{assistCat(r.category)}</h2><p className="small muted">{who(p)}{p?.phone ? ` · ${p.phone}` : ''} · {ago(r.created_at)}</p></div>
        <div className="row">{r.urgency === 'urgent' && <Badge tone="bad">Urgent</Badge>}<StatusBadge value={label(ASSIST, r.status)} /></div></div>
      <p>“{r.description}”</p>
      {r.attachment_path && <Button variant="ghost" busy={a.busy === 'ph'} onClick={viewPhoto} style={{ alignSelf: 'flex-start' }}>View photo (private link)</Button>}
      {assigned && <p className="small">Assigned to <strong>{assigned.display_label || d.people[assigned.user_id]?.name}</strong></p>}
      {canAssign && !['resolved', 'closed'].includes(r.status) && (
        <div className="row">
          <select aria-label="Assign to staff" value={staffId} onChange={e => setStaffId(e.target.value)} style={{ flex: '1 1 200px' }}>
            <option value="">{eligible.length ? 'Choose staff' : 'No staff with help-request access'}</option>
            {eligible.map(s => <option key={s.id} value={s.id}>{s.display_label || d.people[s.user_id]?.name}</option>)}
          </select>
          <Button disabled={!staffId || staffId === r.assigned_staff_id} busy={a.busy === 'as'} onClick={() => a.run('as', () => rpc('assign_assistance', { p_request: r.id, p_staff_membership: staffId }), 'Assigned').then(onDone)}>Assign</Button>
          {r.status === 'new' && <Button busy={a.busy === 'acknowledged'} onClick={() => set('acknowledged', 'Acknowledged')}>Acknowledge</Button>}
        </div>
      )}
      {d.msgs.filter(m => m.request_id === r.id).map(m => <Note key={m.id} tone={m.author_side === 'event_team' ? 'good' : 'neutral'}><strong>{m.author_side === 'event_team' ? 'Event team' : 'Vendor'}:</strong> {m.body}</Note>)}
      {r.status !== 'closed' && <div className="row"><input aria-label="Reply the vendor sees" placeholder="Reply the vendor sees" maxLength={2000} value={reply} onChange={e => setReply(e.target.value)} style={{ flex: 1 }} />
        <Button disabled={!reply.trim()} busy={a.busy === 'msg'} onClick={() => a.run('msg', () => rpc('post_assistance_message', { p_request: r.id, p_body: reply }), 'Reply sent').then(ok => { if (ok) { setReply(''); onDone() } })}>Send reply</Button></div>}
      <div className="note note-private stack"><span className="field-label">Internal notes · organizer &amp; assigned staff only</span>
        {d.notes.filter(n => n.request_id === r.id).map(n => <p key={n.id} className="small">• {n.body} <span className="muted">({ago(n.created_at)})</span></p>)}
        <div className="row"><input aria-label="Add an internal note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} placeholder="Add an internal note" style={{ flex: 1 }} />
          <Button disabled={!note.trim()} busy={a.busy === 'note'} onClick={() => a.run('note', () => rpc('add_assistance_internal_note', { p_request: r.id, p_body: note })).then(ok => { if (ok) { setNote(''); onDone() } })}>Add</Button></div></div>
      <div className="row">
        {['acknowledged', 'assigned'].includes(r.status) && <Button busy={a.busy === 'in_progress'} onClick={() => set('in_progress', 'Marked in progress')}>In progress</Button>}
        {!['resolved', 'closed'].includes(r.status) && <Button variant="primary" busy={a.busy === 'resolved'} onClick={() => set('resolved', 'Resolved')}>Mark resolved</Button>}
        {canAssign && r.status === 'resolved' && <><Button busy={a.busy === 'closed'} onClick={() => set('closed', 'Closed')}>Close</Button><Button variant="ghost" busy={a.busy === 'in_progress'} onClick={() => set('in_progress', 'Reopened')}>Reopen</Button></>}
      </div>
      <ErrorNote error={a.error} />
    </Card>
  )
}

/* ---------------- staff ---------------- */
const PERMS: [string, string][] = [['assistance', 'Help requests'], ['leads', 'Leads'], ['bookings_view', 'View bookings'], ['allocate', 'Propose stalls'], ['verify_payment', 'Verify payments']]
export function OrgStaff() {
  const org = useOrg()
  const { data, error, loading, reload } = useAsync(async () => {
    const staff = must(await supabase.from('organizer_staff_memberships').select('*').eq('organizer_id', org.organizer_id).order('created_at', { ascending: false }))
    return { staff, evs: await myEvents(org.organizer_id), people: await loadPeople(staff.map(s => s.user_id)) }
  }, [org.organizer_id])
  const [email, setEmail] = useState(''); const [ev, setEv] = useState(''); const [lbl, setLbl] = useState(''); const [perms, setPerms] = useState<string[]>(['assistance'])
  const a = useAction()
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const card = (s: Tables<'organizer_staff_memberships'>): IdCard => ({ code: s.staff_code, name: data.people[s.user_id]?.name || 'Event staff', title: s.display_label || 'Event staff', org: org.display_name, event: s.event_id ? data.evs.find(e => e.id === s.event_id)?.title : null, team: false })
  const invite = (e: FormEvent) => { e.preventDefault(); a.run('inv', () => rpc('invite_staff', { p_email: email, p_event: ev || undefined, p_permissions: perms, p_label: lbl || undefined }), 'Staff added').then(ok => { if (ok) { setEmail(''); setLbl(''); reload() } }) }
  return (
    <div className="page">
      <div className="row between"><h1>Event staff</h1>{data.staff.some(s => s.status === 'active') && <Button onClick={() => void openIdCards(data.staff.filter(s => s.status === 'active').map(card))}>Print all ID cards</Button>}</div>
      <p className="muted small" data-tour="staff-ids">Staff get only the access you tick. They can’t see your subscription, other events or anything you don’t grant. Each person gets an ID (ES-…) and a card with a QR code that anyone at the gate can scan to check. <Link to="/help#employee-id">How staff IDs work</Link></p>
      <Card strong><form className="stack" onSubmit={invite}>
        <h2>Add staff</h2>
        <div className="grid"><Field label="Their StallSpot email" hint="They need to have signed up already."><input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></Field>
          <Field label="Label"><input maxLength={80} value={lbl} onChange={e => setLbl(e.target.value)} placeholder="e.g. Zone C volunteer" /></Field>
          <Field label="Event"><select value={ev} onChange={e => setEv(e.target.value)}><option value="">All my events</option>{data.evs.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Field></div>
        <fieldset className="pills"><legend className="field-label">Access</legend><div className="row">
          {PERMS.map(([k, l]) => <label key={k} className="row small"><input type="checkbox" checked={perms.includes(k)} onChange={e => setPerms(e.target.checked ? [...perms, k] : perms.filter(p => p !== k))} /> {l}</label>)}</div></fieldset>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'inv'} disabled={!perms.length} style={{ alignSelf: 'flex-start' }}>Add staff member</Button>
      </form></Card>
      {data.staff.length === 0 && <Empty title="No staff yet." />}
      {data.staff.map(s => (
        <Card key={s.id}><div className="row between">
          <div><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><strong>{s.display_label || data.people[s.user_id]?.name}</strong><Badge tone="brand">{s.staff_code}</Badge></div><p className="small muted">{data.people[s.user_id]?.name} · {s.event_id ? data.evs.find(e => e.id === s.event_id)?.title : 'All events'} · {s.permissions.map(p => PERMS.find(x => x[0] === p)?.[1]).join(', ')}</p></div>
          {s.status === 'active' && <Button variant="ghost" onClick={() => void openIdCards([card(s)])}>ID card</Button>}
          {s.status === 'active' ? <ConfirmButton label="Remove access" confirm="Their open help requests return to you." busy={a.busy === s.id} onConfirm={() => a.run(s.id, () => rpc('revoke_staff', { p_membership: s.id }), 'Access removed').then(reload)} /> : <Badge>{s.status}</Badge>}
        </div></Card>
      ))}
    </div>
  )
}

/* ---------------- payments (same records as bookings, payment-first view) ---------------- */
export function OrgPayments() { return <OrgBookings view="payments" /> }

/* ---------------- analytics: real records only, single-measure charts, table view for each ---------------- */
type Datum = { label: string; value: number; note?: string }
function HBars({ title, data, unit = '', max, empty }: { title: string; data: Datum[]; unit?: string; max?: number; empty: string }) {
  const top = max ?? Math.max(1, ...data.map(d => d.value))
  return (
    <Card>
      <h2 className="card-title">{title}</h2>
      {data.length === 0 ? <p className="small muted">{empty}</p> : (
        <div className="chart" role="img" aria-label={`${title}: ${data.map(d => `${d.label} ${d.value}${unit}`).join(', ')}`}>
          {data.map(d => (
            <div key={d.label} className="hbar" title={`${d.label}: ${d.value}${unit}${d.note ? ` (${d.note})` : ''}`}>
              <span className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.label}</span>
              <span className="track"><span className="fill" style={{ display: 'block', width: `${(d.value / top) * 100}%` }} /></span>
              <span className="val">{d.value}{unit}</span>
            </div>
          ))}
        </div>
      )}
      <details><summary className="small">Table view</summary>
        <table className="t"><thead><tr><th>Item</th><th>Value</th><th>Detail</th></tr></thead>
          <tbody>{data.map(d => <tr key={d.label}><td>{d.label}</td><td>{d.value}{unit}</td><td>{d.note ?? ''}</td></tr>)}</tbody></table></details>
    </Card>
  )
}
function Columns({ title, sub, data }: { title: string; sub: string; data: Datum[] }) {
  const top = Math.max(1, ...data.map(d => d.value))
  const total = data.reduce((n, d) => n + d.value, 0)
  return (
    <Card>
      <div><h2 className="card-title">{title}</h2><p className="small muted">{sub}</p></div>
      {total === 0 ? <p className="small muted">No vendor activity in this period yet.</p> : (
        <div role="img" aria-label={`${title}: ${data.map(d => `${d.label} ${d.value}`).join(', ')}`}>
          <div className="cols">{data.map(d => (
            <span key={d.label} className="c" tabIndex={0} style={{ height: `${(d.value / top) * 100}%` }}><span className="tip">{d.label}: {d.value}</span></span>
          ))}</div>
          <div className="cols-x" aria-hidden="true">{data.map(d => <span key={d.label}>{d.label}</span>)}</div>
        </div>
      )}
      <details><summary className="small">Table view</summary>
        <table className="t"><thead><tr><th>Week starting</th><th>Vendor contacts</th></tr></thead><tbody>{data.map(d => <tr key={d.label}><td>{d.label}</td><td>{d.value}</td></tr>)}</tbody></table></details>
    </Card>
  )
}

export function OrgAnalytics() {
  const oid = useOrg().organizer_id
  const [evId, setEvId] = useState('')
  const { data, error, loading, reload } = useAsync(async () => {
    const evs = await myEvents(oid)
    const ids = evs.length ? evs.map(e => e.id) : ['00000000-0000-0000-0000-000000000000']
    const [stalls, reqs, allocs, books, leads] = await Promise.all([
      supabase.from('event_stalls').select('id,event_id,base_status').in('event_id', ids),
      supabase.from('booking_requests').select('id,event_id,status,created_at').eq('organizer_id', oid),
      supabase.from('allocation_proposals').select('id,event_id,status,request_id').in('event_id', ids),
      supabase.from('bookings').select('id,event_id,status,amount_due,request_id').eq('organizer_id', oid),
      supabase.from('vendor_leads').select('id,event_id,status,lead_type,created_at').eq('organizer_id', oid),
    ])
    return { evs, S: must(stalls), R: must(reqs), A: must(allocs), B: must(books), L: must(leads) }
  }, [oid])
  if (loading && !data) return <div className="page"><h1>Analytics</h1><Loading /></div>
  if (error || !data) return <div className="page"><h1>Analytics</h1><ErrorNote error={error} onRetry={reload} /></div>
  const f = <T extends { event_id: string }>(xs: T[]) => (evId ? xs.filter(x => x.event_id === evId) : xs)
  const S = f(data.S), R = f(data.R), A = f(data.A), B = f(data.B), L = f(data.L)
  const confirmed = B.filter(b => b.status === 'confirmed')
  const value = confirmed.reduce((n, b) => n + Number(b.amount_due ?? 0), 0)
  const sellable = S.filter(s => s.base_status !== 'unavailable').length
  const occupancy = data.evs.filter(e => !evId || e.id === evId).map(e => {
    const total = data.S.filter(s => s.event_id === e.id && s.base_status !== 'unavailable').length
    const conf = data.B.filter(b => b.event_id === e.id && b.status === 'confirmed').length
    return { label: e.title, value: total ? Math.round((conf / total) * 100) : 0, note: `${conf} of ${total} stalls confirmed`, total }
  }).filter(d => d.total > 0)
  const reqs = (xs: { request_id: string }[]) => new Set(xs.map(x => x.request_id)).size
  const funnel: Datum[] = [
    // Each step counts stall requests (not proposals or bookings), so a request proposed twice counts once.
    { label: 'Stall requests', value: R.length, note: 'Requests received' },
    { label: 'Stall proposed', value: reqs(A), note: 'Requests that got at least one stall proposal' },
    { label: 'Proposal accepted', value: reqs(B), note: 'Requests where the vendor accepted a stall' },
    { label: 'Payment sent', value: reqs(B.filter(b => ['payment_submitted', 'confirmed'].includes(b.status))), note: 'Vendor sent payment proof' },
    { label: 'Confirmed (verified)', value: reqs(confirmed), note: 'You verified the payment' },
  ]
  const leadOutcomes: Datum[] = Object.entries(L.reduce<Record<string, number>>((m, l) => ({ ...m, [l.status]: (m[l.status] ?? 0) + 1 }), {}))
    .map(([k, v]) => ({ label: label(LEAD, k)[0], value: v })).sort((x, y) => y.value - x.value)
  const weeks: Datum[] = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - start.getDay() - (7 - i) * 7 + 7)
    const end = new Date(start); end.setDate(start.getDate() + 7)
    const inW = (d: string) => { const t = new Date(d).getTime(); return t >= start.getTime() && t < end.getTime() }
    return { label: start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: R.filter(r => inW(r.created_at)).length + L.filter(l => inW(l.created_at)).length }
  })
  const kpis: [string, string, string][] = [
    ['Vendor contacts', String(R.length + L.length), 'Stall requests + enquiries + callbacks'],
    ['Confirmed bookings', String(confirmed.length), 'Payment verified by you'],
    ['Stalls filled', sellable ? `${Math.round((confirmed.length / sellable) * 100)}%` : '—', sellable ? `${confirmed.length} of ${sellable} sellable stalls` : 'No stalls set up'],
    ['Verified booking value', money(value), 'Paid to you directly; StallSpot takes no cut'],
  ]
  return (
    <div className="page">
      <div className="section-head"><div><h1>Analytics</h1><p className="muted">Built from your live records. Nothing here is estimated.</p></div>
        <label className="row"><span className="field-label">Event</span>
          <select value={evId} onChange={e => setEvId(e.target.value)} style={{ width: 'auto', minHeight: 40 }}><option value="">All events</option>{data.evs.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label></div>
      {data.evs.length === 0 ? <Empty title="No events yet.">Analytics appear once you create an event and vendors start responding.</Empty> : <>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))' }}>
          {kpis.map(([t, v, n]) => <div key={t} className="metric"><span className="small muted">{t}</span><b>{v}</b><span className="caption">{n}</span></div>)}
        </div>
        <Columns title="Vendor interest by week" sub="Stall requests, enquiries and callbacks received, last 8 weeks." data={weeks} />
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', alignItems: 'start' }}>
          <HBars title="Booking pipeline" data={funnel} empty="No stall requests yet." />
          <HBars title="Stall occupancy" data={occupancy} unit="%" max={100} empty="Add stalls to an event to track occupancy." />
          <HBars title="Lead outcomes" data={leadOutcomes} empty="No enquiries or callbacks yet." />
        </div>
      </>}
    </div>
  )
}

/* ---------------- settings ---------------- */
export function OrgSettings() {
  const org = useOrg()
  const { refresh } = useSession()
  const oid = org.organizer_id
  const { data, error, loading, reload } = useAsync(async () => ({
    pub: must(await supabase.from('organizer_profiles').select('*').eq('id', oid).single()),
    priv: (await supabase.from('organizer_private_details').select('*').eq('organizer_id', oid).maybeSingle()).data,
    sub: (await supabase.from('organizer_subscriptions').select('*').eq('organizer_id', oid).order('created_at', { ascending: false }).limit(1)).data?.[0],
  }), [oid])
  const [form, setForm] = useState<Record<string, string> | null>(null)
  const a = useAction()
  if (loading && !data) return <div className="page"><h1>Settings</h1><Loading /></div>
  if (error || !data) return <div className="page"><h1>Settings</h1><ErrorNote error={error} onRetry={reload} /></div>
  const f = form ?? { display_name: data.pub.display_name, host_type: data.pub.host_type, city: data.pub.city ?? '', legal_name: data.priv?.legal_name ?? '', contact_phone: data.priv?.contact_phone ?? '', contact_email: data.priv?.contact_email ?? '', gst_number: data.priv?.gst_number ?? '' }
  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...f, [k]: e.target.value })
  const blank = (x: string) => x.trim() || null
  const save = (e: FormEvent) => { e.preventDefault(); a.run('s', async () => {
    ok(await supabase.from('organizer_profiles').update({ display_name: f.display_name.trim(), host_type: f.host_type, city: blank(f.city) }).eq('id', oid))
    if (data.priv) ok(await supabase.from('organizer_private_details').update({ legal_name: blank(f.legal_name), contact_phone: blank(f.contact_phone), contact_email: blank(f.contact_email), gst_number: blank(f.gst_number) }).eq('organizer_id', oid))
    await refresh(); await reload(); setForm(null)
  }, 'Settings saved') }
  return (
    <div className="page" style={{ maxWidth: 820 }}>
      <div><h1>Settings</h1><p className="muted">Your organizer profile and subscription.</p></div>
      <Card strong><form className="stack" onSubmit={save}>
        <div className="row between"><h2>Organizer profile</h2><StatusBadge value={label(ORG, data.pub.status)} /></div>
        <div className="grid">
          <Field label="Name shown publicly"><input required minLength={2} maxLength={120} value={f.display_name} onChange={set('display_name')} /></Field>
          <Field label="City"><input maxLength={60} value={f.city} onChange={set('city')} /></Field>
          <Field label="You host as" hint="Offices and venues are shown as such on your events, and brands nearby are alerted when stalls open."><select value={f.host_type} onChange={set('host_type')}>{HOST_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </div>
        {data.priv && <>
          <Note tone="private">Private details. Only you and StallSpot admins can see these.</Note>
          <div className="grid">
            <Field label="Legal name"><input maxLength={160} value={f.legal_name} onChange={set('legal_name')} /></Field>
            <Field label="Contact phone"><input type="tel" maxLength={20} value={f.contact_phone} onChange={set('contact_phone')} /></Field>
            <Field label="Contact email"><input type="email" maxLength={160} value={f.contact_email} onChange={set('contact_email')} /></Field>
            <Field label="GST number"><input maxLength={20} value={f.gst_number} onChange={set('gst_number')} /></Field>
          </div></>}
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 's'} style={{ alignSelf: 'flex-start' }}>Save settings</Button>
      </form></Card>
      <PlanSummary sub={data.sub} />
      <NewPasswordForm />
      <AccountData />
      <Card><h2>Payment instructions</h2><p className="small muted">Vendors pay you directly. Set UPI or bank instructions on each event, under the event’s Payments section.</p><Link to="/organizer/events" className="btn" style={{ alignSelf: 'flex-start' }}>Go to events</Link></Card>
    </div>
  )
}

/* Organizer's cancellation & refund terms, shown to vendors before they request (E-Commerce Rules). */
function RefundTerms({ ev, onDone }: { ev: Tables<'events'>; onDone: () => void }) {
  const [text, setText] = useState(ev.cancellation_policy ?? '')
  const a = useAction()
  const sample = 'Full refund if you cancel 7 or more days before the event. 50% refund 3–6 days before. No refund within 2 days of the event. If we cancel the event, you get a full refund within 7 days.'
  return (
    <Card tour="org-refunds"><form className="stack" onSubmit={e => { e.preventDefault(); a.run('rt', () => rpc('set_event_cancellation_policy', { p_event: ev.id, p_policy: text }), 'Refund terms saved').then(onDone) }}>
      <h2>Cancellation & refund terms</h2>
      <p className="small muted">Shown on your event page before vendors request a stall. You refund vendors directly, under these terms. Required to publish.</p>
      <Field label="Your terms"><textarea required rows={4} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder={sample} /></Field>
      {!text && <button type="button" className="btn btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setText(sample)}>Start from a sample</button>}
      <ErrorNote error={a.error} />
      <Button busy={a.busy === 'rt'} style={{ alignSelf: 'flex-start' }}>Save terms</Button>
    </form></Card>
  )
}
