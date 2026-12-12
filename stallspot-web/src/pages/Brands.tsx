import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkImage, must, rpc, storagePath } from '../lib/api'
import { useSession } from '../lib/session'
import { when } from '../lib/labels'
import { NotFound } from '../components/States'
import { Icon } from '../components/Brand'
import { Badge, Button, Card, Empty, ErrorNote, Field, Loading, Note, useAction, useAsync, useTitle } from '../ui'

/**
 * Vendor brand profiles and organizer invites.
 * - Vendors build a brand page (/v/<handle>): logo, cover, up to 8 product photos, price range, stall needs.
 *   Phone and email are never shown; organizers reach them only through invites.
 * - Organizers find vendors open to invites and invite one or many to a published event.
 *   An invite ≠ a stall request ≠ a booking: accepting only sends a stall request; the usual steps follow.
 */
const media = (path?: string | null) => (path ? supabase.storage.from('vendor-media').getPublicUrl(path).data.publicUrl : null)
type Stats = { events_done: number; upcoming: number; invites: number; responded: number }
type Brand = {
  user_id: string; handle: string; business_name: string; tagline: string | null; description: string | null; category: string | null; city: string | null
  instagram: string | null; website: string | null; logo_path: string | null; cover_path: string | null; gallery: string[]; price_range: string | null
  stall_size: string | null; needs_power: boolean; needs_table: boolean; open_to_invites: boolean; food_licensed: boolean; since: string; stats: Stats; is_mine: boolean
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')

function TrustChips({ s, food }: { s: Stats; food?: boolean }) {
  const rate = s.invites >= 3 ? Math.round((s.responded / s.invites) * 100) : null
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
      {s.events_done > 0 ? <Badge tone="good">Sold at {s.events_done} StallSpot event{s.events_done === 1 ? '' : 's'}</Badge> : <Badge tone="neutral">New on StallSpot</Badge>}
      {s.upcoming > 0 && <Badge tone="info">{s.upcoming} upcoming</Badge>}
      {rate != null && <Badge tone={rate >= 70 ? 'good' : 'neutral'}>Answers {rate}% of invites</Badge>}
      {food && <Badge tone="good">FSSAI registered</Badge>}
    </div>
  )
}

/* ---------------- public brand page ---------------- */
export function BrandPage() {
  const { handle = '' } = useParams()
  const { session, ws } = useSession()
  const q = useAsync(async () => (await rpc('brand_profile', { p_handle: handle })) as unknown as Brand | null, [handle, session?.user.id])
  const b = q.data
  useTitle(b ? b.business_name : q.loading ? null : 'Brand not found', b ? [b.tagline, b.category, b.city].filter(Boolean).join(' · ') : null)
  const [zoom, setZoom] = useState<string | null>(null)
  if (q.loading && !b) return <div className="page"><Loading /></div>
  if (q.error) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  if (!b) return <NotFound what="brand" />
  const share = async () => { try { if (navigator.share) await navigator.share({ title: b.business_name, url: location.href }); else await navigator.clipboard.writeText(location.href) } catch { /* cancelled */ } }
  const cover = media(b.cover_path), logo = media(b.logo_path)
  const isOrg = !!ws?.organizer && !b.is_mine
  return (
    <div className="page brand-page">
      <section className="brand-hero glass-strong" data-tour="brand-head">
        <div className="brand-cover">{cover ? <img src={cover} alt="" /> : <div className="brand-cover-art" aria-hidden="true" />}</div>
        <div className="brand-id">
          <div className="brand-logo">{logo ? <img src={logo} alt={`${b.business_name} logo`} /> : <span>{initials(b.business_name)}</span>}</div>
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <h1>{b.business_name}</h1>
            {b.tagline && <p className="brand-tagline">{b.tagline}</p>}
            <p className="small muted">{[b.category, b.city].filter(Boolean).join(' · ')}{b.price_range ? ` · ${b.price_range}` : ''}</p>
          </div>
        </div>
        <div className="brand-actions">
          <TrustChips s={b.stats} food={b.food_licensed} />
          <div className="row">
            {isOrg && b.open_to_invites && <InviteOne vendor={b.user_id} name={b.business_name} />}
            {b.is_mine && <Link className="btn btn-dark" to="/vendor/brand">Edit my page</Link>}
            <button type="button" className="btn btn-ghost" onClick={share}><Icon name="arrow" size={18} /> Share</button>
          </div>
        </div>
      </section>
      <div className="split">
        <div className="main stack">
          {b.gallery.length > 0 ? <Card><h2>Products</h2>
            <div className="brand-gallery">{b.gallery.map(p => <button type="button" key={p} className="brand-shot" onClick={() => setZoom(p)} aria-label="View photo larger"><img src={media(p) ?? ''} alt="" loading="lazy" /></button>)}</div>
          </Card> : b.is_mine && <Note tone="info">Add product photos: brand pages with photos get far more invites. <Link to="/vendor/brand">Add photos</Link></Note>}
          {b.description && <Card><h2>About</h2><p style={{ whiteSpace: 'pre-line' }}>{b.description}</p></Card>}
        </div>
        <aside className="side stack">
          <Card>
            <h3>At a stall</h3>
            <dl className="kv">
              <dt>Space</dt><dd>{b.stall_size || 'Flexible'}</dd>
              <dt>Electricity</dt><dd>{b.needs_power ? 'Needed' : 'Not needed'}</dd>
              <dt>Table</dt><dd>{b.needs_table ? 'Needed' : 'Brings their own setup'}</dd>
              <dt>On StallSpot since</dt><dd>{new Date(b.since).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</dd>
            </dl>
          </Card>
          {(b.instagram || b.website) && <Card><h3>Find them online</h3><div className="row">
            {b.instagram && <a className="btn" href={`https://www.instagram.com/${encodeURIComponent(b.instagram)}/`} target="_blank" rel="noopener noreferrer nofollow">Instagram</a>}
            {b.website && /^https?:\/\//.test(b.website) && <a className="btn" href={b.website} target="_blank" rel="noopener noreferrer nofollow">Website</a>}</div></Card>}
          {!session && <Note tone="info">Organizers: <Link to={`/signin?next=${encodeURIComponent(location.pathname)}`}>sign in</Link> to invite this brand to your event.</Note>}
          {!b.open_to_invites && !b.is_mine && <p className="small muted">This brand isn’t taking invites right now.</p>}
        </aside>
      </div>
      {zoom && <div className="lightbox" role="dialog" aria-label="Photo" onClick={() => setZoom(null)}><img src={media(zoom) ?? ''} alt="" /><button type="button" className="btn" onClick={() => setZoom(null)}>Close</button></div>}
    </div>
  )
}

/* ---------------- vendor: edit my brand page ---------------- */
type BrandForm = { handle: string; tagline: string; description: string; category: string; city: string; instagram: string; website: string; price_range: string; stall_size: string
  needs_power: boolean; needs_table: boolean; open_to_invites: boolean; is_public: boolean; logo_path: string | null; cover_path: string | null; gallery: string[] }
export function BrandEditor() {
  const { session } = useSession()
  const uid = session!.user.id
  useTitle('My brand page')
  const q = useAsync(async () => must(await supabase.from('vendor_profiles').select('*').eq('user_id', uid).single()), [uid])
  const [f, setF] = useState<BrandForm | null>(null)
  const a = useAction()
  const [err, setErr] = useState<string | null>(null)
  if (q.loading && !q.data) return <div className="page"><Loading /></div>
  if (q.error || !q.data) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  const v = q.data
  const cur: BrandForm = f ?? { handle: v.handle ?? '', tagline: v.tagline ?? '', description: v.description ?? '', category: v.category ?? '', city: v.city ?? '', instagram: v.instagram ?? '',
    website: v.website ?? '', price_range: v.price_range ?? '', stall_size: v.stall_size ?? '', needs_power: v.needs_power, needs_table: v.needs_table,
    open_to_invites: v.open_to_invites, is_public: v.is_public, logo_path: v.logo_path, cover_path: v.cover_path, gallery: v.gallery ?? [] }
  const set = <K extends keyof BrandForm>(k: K, val: BrandForm[K]) => setF({ ...cur, [k]: val })
  const upload = (file: File, apply: (path: string) => void) => {
    const bad = checkImage(file, 'vendor-media'); setErr(bad); if (bad) return
    void a.run('up', async () => {
      const path = storagePath(uid, file, 'brand')
      const up = await supabase.storage.from('vendor-media').upload(path, file, { contentType: file.type, upsert: false })
      if (up.error) throw up.error
      apply(path)
    })
  }
  const save = (e: FormEvent) => { e.preventDefault(); void a.run('save', async () => { await rpc('save_brand_profile', { p: cur }); setF(null); await q.reload() }, 'Brand page saved') }
  const done = [cur.logo_path, cur.tagline, cur.gallery.length >= 3, cur.price_range, cur.description].filter(Boolean).length
  const pick = (onFile: (f: File) => void, label: string) => (
    <label className="btn" style={{ cursor: 'pointer' }}>{label}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { const x = e.target.files?.[0]; if (x) onFile(x); e.target.value = '' }} /></label>)
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="section-head"><div><h1>My brand page</h1><p className="muted small">Organizers browse brand pages to invite vendors to their events. Your phone and email are never shown.</p></div>
        {v.handle && <Link className="btn" to={`/v/${v.handle}`}>View my page</Link>}</div>
      <Card tour="brand-progress"><div className="row between"><strong>Page strength</strong><span className="small">{done} of 5</span></div>
        <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={5} aria-valuenow={done}><span style={{ width: `${done * 20}%` }} /></div>
        <p className="small muted">A logo, a one-line tagline, 3+ product photos, a price range and a short story make organizers far more likely to invite you.</p></Card>
      <form className="stack" onSubmit={save}>
        <Card strong>
          <h2>Look</h2>
          <div className="brand-edit-head">
            <div className="brand-logo">{media(cur.logo_path) ? <img src={media(cur.logo_path)!} alt="" /> : <span>{initials(v.business_name)}</span>}</div>
            <div className="stack" style={{ gap: 8 }}>{pick(x => upload(x, p => set('logo_path', p)), cur.logo_path ? 'Change logo' : 'Add logo')}
              {pick(x => upload(x, p => set('cover_path', p)), cur.cover_path ? 'Change cover photo' : 'Add cover photo')}</div>
          </div>
          <p className="field-label">Product photos ({cur.gallery.length}/8)</p>
          <div className="brand-gallery">
            {cur.gallery.map(p => <div key={p} className="brand-shot"><img src={media(p) ?? ''} alt="" /><button type="button" className="icon-btn brand-shot-x" aria-label="Remove photo" onClick={() => set('gallery', cur.gallery.filter(x => x !== p))}>×</button></div>)}
            {cur.gallery.length < 8 && <label className="brand-shot brand-add" style={{ cursor: 'pointer' }}><span>+ Add photo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { const x = e.target.files?.[0]; if (x) upload(x, p => set('gallery', [...cur.gallery, p])); e.target.value = '' }} /></label>}
          </div>
          <p className="small muted">JPG, PNG or WebP up to 5 MB each. Use your own photos only.</p>
          {err && <p className="field-error">{err}</p>}
        </Card>
        <Card>
          <h2>Story</h2>
          <Field label="Tagline" hint="One line, e.g. “Hand-thrown pottery from Pune”"><input maxLength={120} value={cur.tagline} onChange={e => set('tagline', e.target.value)} /></Field>
          <div className="grid">
            <Field label="Category"><input maxLength={60} value={cur.category} onChange={e => set('category', e.target.value)} placeholder="e.g. Handmade jewellery" /></Field>
            <Field label="City"><input maxLength={60} value={cur.city} onChange={e => set('city', e.target.value)} /></Field>
            <Field label="Price range" hint="e.g. ₹200–₹1,500"><input maxLength={40} value={cur.price_range} onChange={e => set('price_range', e.target.value)} /></Field>
            <Field label="Instagram" hint="Your handle, without @"><input maxLength={100} value={cur.instagram} onChange={e => set('instagram', e.target.value)} /></Field>
          </div>
          <Field label="About your brand"><textarea maxLength={2000} value={cur.description} onChange={e => set('description', e.target.value)} placeholder="What you make, what makes it special, where you’ve sold before" /></Field>
        </Card>
        <Card>
          <h2>At a stall</h2>
          <Field label="Space you need" hint="e.g. 3×3 m, or one table"><input maxLength={60} value={cur.stall_size} onChange={e => set('stall_size', e.target.value)} /></Field>
          <label className="row small check"><input type="checkbox" checked={cur.needs_power} onChange={e => set('needs_power', e.target.checked)} /> I need electricity</label>
          <label className="row small check"><input type="checkbox" checked={cur.needs_table} onChange={e => set('needs_table', e.target.checked)} /> I need a table</label>
        </Card>
        <Card tour="brand-switches">
          <h2>Who sees it</h2>
          <Field label="Your page link" hint={`stallspot.in/v/${cur.handle || 'your-brand'} · small letters, numbers and dashes`}><input required pattern="[a-z0-9][a-z0-9-]{1,38}[a-z0-9]" maxLength={40} value={cur.handle} onChange={e => set('handle', e.target.value.toLowerCase())} /></Field>
          <label className="row small check"><input type="checkbox" checked={cur.open_to_invites} onChange={e => set('open_to_invites', e.target.checked)} /> Open to invites: organizers can find me and invite me to their events</label>
          <label className="row small check"><input type="checkbox" checked={cur.is_public} onChange={e => set('is_public', e.target.checked)} /> Public page: anyone with the link can see it (turn off to show it to organizers only)</label>
          <p className="small muted">Invites never book anything or cost you money. <Link to="/help#brand">How brand pages and invites work</Link></p>
        </Card>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'save' || a.busy === 'up'} style={{ alignSelf: 'flex-start' }}>Save brand page</Button>
      </form>
    </div>
  )
}

/* ---------------- organizer: find vendors and invite them ---------------- */
type Found = { user_id: string; handle: string; business_name: string; tagline: string | null; category: string | null; city: string | null; logo_path: string | null
  cover_path: string | null; gallery: string[]; price_range: string | null; needs_power: boolean; food_licensed: boolean; stats: Stats; invited: boolean; requested: boolean; busy: boolean; total_count: number }

function useInvitableEvents() {
  return useAsync(async () => must(await supabase.from('events').select('id,title,city,starts_at,ends_at,timezone,status,operating_mode')
    .eq('status', 'published').neq('operating_mode', 'lead_generation').eq('listing_only', false).gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at')), [])
}

export function FindVendors() {
  useTitle('Find vendors')
  const evs = useInvitableEvents()
  const [params] = useSearchParams()
  const [ev, setEv] = useState(params.get('event') ?? '')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [city, setCity] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const a = useAction()
  const [sentNote, setSentNote] = useState('')
  const evId = (evs.data?.some(e => e.id === ev) ? ev : '') || evs.data?.[0]?.id || ''
  const res = useAsync(async () => ((await rpc('find_vendors', { p_event: evId || undefined, p_q: q.trim() || undefined, p_category: cat.trim() || undefined, p_city: city.trim() || undefined, p_limit: 60 })) ?? []) as unknown as Found[], [evId, q, cat, city])
  const rows = res.data ?? []
  const can = (r: Found) => !r.invited && !r.requested
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  const selectable = rows.filter(can).map(r => r.user_id)
  const allOn = selectable.length > 0 && selectable.every(id => picked.includes(id))
  const send = (ids: string[]) => a.run('send', async () => {
    const r = (await rpc('invite_vendors', { p_event: evId, p_vendors: ids, p_message: msg.trim() || undefined })) as unknown as { sent: number; skipped: number }
    setSentNote(`${r.sent} invite${r.sent === 1 ? '' : 's'} sent${r.skipped ? ` · ${r.skipped} skipped (already invited, already requested, or not taking invites)` : ''}.`)
    setPicked([]); await res.reload()
  }, 'Invites sent')
  const evRow = evs.data?.find(e => e.id === evId)
  return (
    <div className="page">
      <div className="section-head"><div><h1>Find vendors</h1><p className="muted small">Brands open to invites. Invite one, or pick several and invite them together (up to 50 at a time, 200 a day).</p></div></div>
      <ErrorNote error={evs.error} onRetry={evs.reload} />
      {evs.data && evs.data.length === 0 && <Note tone="info">To invite vendors, publish an event that takes stall requests. You can still browse brands below. <Link to="/organizer/events">Your events</Link></Note>}
      <Card tour="find-filters">
        <div className="grid">
          {evs.data && evs.data.length > 0 && <Field label="Invite to"><select value={evId} onChange={e => { setEv(e.target.value); setPicked([]) }}>{evs.data.map(e => <option key={e.id} value={e.id}>{e.title} · {when(e.starts_at, null, e.timezone)}</option>)}</select></Field>}
          <Field label="Search"><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Brand or product" /></Field>
          <Field label="Category"><input value={cat} onChange={e => setCat(e.target.value)} placeholder="e.g. Jewellery, Food" /></Field>
          <Field label="City"><input value={city} onChange={e => setCity(e.target.value)} placeholder={evRow?.city ?? 'Any city'} /></Field>
        </div>
      </Card>
      <ErrorNote error={res.error ?? a.error} onRetry={res.reload} />
      {sentNote && <Note tone="good">{sentNote}</Note>}
      {res.loading && !res.data && <Loading />}
      {res.data && rows.length === 0 && <Empty title="No brands match yet.">Try another category or city. New vendors join every day.</Empty>}
      {rows.length > 0 && evId && <div className="row between" style={{ flexWrap: 'wrap' }}>
        <span className="small">{rows[0].total_count} brand{rows[0].total_count === 1 ? '' : 's'}{cat ? ` in “${cat}”` : ''}</span>
        <Button variant="ghost" onClick={() => setPicked(allOn ? [] : selectable.slice(0, 50))}>{allOn ? 'Clear selection' : `Select all shown (${Math.min(selectable.length, 50)})`}</Button>
      </div>}
      <div className="vendor-grid">
        {rows.map((r, i) => (
          <article key={r.user_id} className={`card vendor-card ${picked.includes(r.user_id) ? 'on' : ''}`} data-tour={i === 0 ? 'vendor-grid-first' : undefined}>
            <div className="vendor-card-cover">{media(r.gallery[0] ?? r.cover_path) ? <img src={media(r.gallery[0] ?? r.cover_path)!} alt="" loading="lazy" /> : <div className="brand-cover-art" aria-hidden="true" />}
              <div className="brand-logo sm">{media(r.logo_path) ? <img src={media(r.logo_path)!} alt="" /> : <span>{initials(r.business_name)}</span>}</div></div>
            <div className="stack" style={{ gap: 6, padding: 14 }}>
              <h3 style={{ margin: 0 }}><Link to={`/v/${r.handle}`}>{r.business_name}</Link></h3>
              {r.tagline && <p className="small" style={{ margin: 0 }}>{r.tagline}</p>}
              <p className="small muted" style={{ margin: 0 }}>{[r.category, r.city, r.price_range].filter(Boolean).join(' · ')}</p>
              <TrustChips s={r.stats} food={r.food_licensed} />
              {r.busy && <Badge tone="warn">Booked elsewhere on these dates</Badge>}
              {evId && <div className="row">
                {r.invited ? <Badge tone="info">Invited</Badge> : r.requested ? <Badge tone="good">Already requested a stall</Badge> : <>
                  <label className="row small check"><input type="checkbox" checked={picked.includes(r.user_id)} onChange={() => toggle(r.user_id)} disabled={!picked.includes(r.user_id) && picked.length >= 50} /> Select</label>
                  <Button busy={a.busy === 'send' && picked.length === 0} onClick={() => void send([r.user_id])}>Invite</Button></>}
              </div>}
            </div>
          </article>))}
      </div>
      {picked.length > 0 && <div className="invite-bar" role="region" aria-label="Invite selected vendors">
        <input aria-label="Message to vendors (optional)" maxLength={500} value={msg} onChange={e => setMsg(e.target.value)} placeholder="Add a message (optional)" style={{ flex: 1, minWidth: 0 }} />
        <button type="button" className="btn btn-primary" disabled={a.busy === 'send'} onClick={() => void send(picked)}>Invite {picked.length}</button>
      </div>}
    </div>
  )
}

/** "Invite to my event" from a brand page: pick one of your published events, optionally suggest a stall. */
function InviteOne({ vendor, name }: { vendor: string; name: string }) {
  const evs = useInvitableEvents()
  const [open, setOpen] = useState(false)
  const [ev, setEv] = useState('')
  const [stall, setStall] = useState('')
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState('')
  const a = useAction()
  const evId = ev || evs.data?.[0]?.id || ''
  const stalls = useAsync(async () => (evId ? must(await supabase.from('event_stalls').select('id,code,price_amount').eq('event_id', evId).eq('base_status', 'available').order('code').limit(200)) : []), [evId])
  if (done) return <Badge tone="good">{done}</Badge>
  if (!open) return <Button variant="primary" onClick={() => setOpen(true)}>Invite to my event</Button>
  if (evs.data && evs.data.length === 0) return <Note tone="info">Publish an event that takes stall requests to invite {name}. <Link to="/organizer/events">Your events</Link></Note>
  const send = (e: FormEvent) => { e.preventDefault(); void a.run('inv', async () => {
    const r = (await rpc('invite_vendors', { p_event: evId, p_vendors: [vendor], p_message: msg.trim() || undefined, p_stall: stall || undefined })) as unknown as { sent: number }
    setDone(r.sent ? 'Invite sent' : 'Already invited or already requested')
  }) }
  return (
    <form className="stack invite-one" onSubmit={send}>
      <Field label="Event"><select value={evId} onChange={e => { setEv(e.target.value); setStall('') }}>{evs.data?.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Field>
      {(stalls.data?.length ?? 0) > 0 && <Field label="Suggest a stall (optional)" hint="A suggestion only; it isn’t held for them"><select value={stall} onChange={e => setStall(e.target.value)}><option value="">No particular stall</option>{stalls.data!.map(s => <option key={s.id} value={s.id}>{s.code}{s.price_amount != null ? ` · ₹${Number(s.price_amount).toLocaleString('en-IN')}` : ''}</option>)}</select></Field>}
      <Field label="Message (optional)"><input maxLength={500} value={msg} onChange={e => setMsg(e.target.value)} /></Field>
      <ErrorNote error={a.error} />
      <div className="row"><Button variant="primary" busy={a.busy === 'inv'}>Send invite</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  )
}

/* ---------------- vendor: invites received (shown in My stall requests) ---------------- */
export function VendorInvites() {
  const { session } = useSession()
  const uid = session!.user.id
  const q = useAsync(async () => {
    const inv = must(await supabase.from('event_vendor_invites').select('*').eq('vendor_user_id', uid).eq('status', 'sent').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }))
    if (!inv.length) return { inv, evs: [], orgs: [], stalls: [] }
    const [evs, orgs, stalls] = await Promise.all([
      supabase.from('events').select('id,title,slug,city,venue_name,starts_at,ends_at,timezone').in('id', [...new Set(inv.map(i => i.event_id))]),
      supabase.from('organizer_profiles').select('id,display_name').in('id', [...new Set(inv.map(i => i.organizer_id))]),
      supabase.from('event_stalls').select('id,code,price_amount').in('id', inv.map(i => i.stall_id).filter((x): x is string => !!x)),
    ])
    return { inv, evs: evs.data ?? [], orgs: orgs.data ?? [], stalls: stalls.data ?? [] }
  }, [uid])
  const a = useAction()
  if (!q.data || q.data.inv.length === 0) return null
  const act = (k: string, fn: () => Promise<unknown>, done: string) => a.run(k, fn, done).then(() => q.reload())
  return (
    <Card strong tour="vendor-invites">
      <h2>Invites from organizers ({q.data.inv.length})</h2>
      <p className="small muted">An invite isn’t a booking. Accepting sends the organizer a stall request with your brand details; they then offer you a stall.</p>
      {q.data.inv.map(i => {
        const ev = q.data!.evs.find(e => e.id === i.event_id), org = q.data!.orgs.find(o => o.id === i.organizer_id), st = q.data!.stalls.find(s => s.id === i.stall_id)
        return (
          <div key={i.id} className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
            <div className="stack" style={{ gap: 2 }}>
              <strong>{ev ? <Link to={`/e/${ev.slug}`}>{ev.title}</Link> : 'Event'}</strong>
              <span className="small muted">{org?.display_name ?? 'Organizer'} · {ev ? when(ev.starts_at, ev.ends_at, ev.timezone) : ''}{ev?.city ? ` · ${ev.city}` : ''}</span>
              {st && <span className="small">Suggested stall <strong>{st.code}</strong>{st.price_amount != null ? ` · ₹${Number(st.price_amount).toLocaleString('en-IN')}` : ''}</span>}
              {i.message && <span className="small">“{i.message}”</span>}
              <span className="caption">Expires {new Date(i.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
            </div>
            <div className="row">
              <Button variant="primary" busy={a.busy === `y${i.id}`} onClick={() => void act(`y${i.id}`, () => rpc('respond_vendor_invite', { p_invite: i.id, p_accept: true }), 'Stall request sent to the organizer')}>Request a stall</Button>
              <Button busy={a.busy === `n${i.id}`} onClick={() => void act(`n${i.id}`, () => rpc('respond_vendor_invite', { p_invite: i.id, p_accept: false }), 'Invite declined')}>Not this time</Button>
              <Button variant="ghost" busy={a.busy === `m${i.id}`} onClick={() => void act(`m${i.id}`, () => rpc('mute_organizer', { p_organizer: i.organizer_id, p_mute: true }), 'You won’t get invites from this organizer')}>Mute organizer</Button>
            </div>
          </div>)
      })}
      <ErrorNote error={a.error ?? q.error} />
    </Card>
  )
}
