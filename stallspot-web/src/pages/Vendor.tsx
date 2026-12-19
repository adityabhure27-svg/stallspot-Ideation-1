import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, type Tables } from '../lib/supabase'
import { checkImage, idem, maybe, must, ok, rpc, storagePath } from '../lib/api'
import { useSession } from '../lib/session'
import { AccountData } from './Legal'
import { Icon } from '../components/Brand'
import { CATEGORIES } from '../lib/categories'
import { NewPasswordForm } from '../components/Password'
import { VendorInvites } from './Brands'
import { ALLOCATION, ASSIST, ASSIST_CATS, BOOKING, LEAD, PAYMENT, REQUEST, ago, rsvpLabel, assistCat, label, money, when } from '../lib/labels'
import { Badge, Button, Card, Empty, ErrorNote, Field, Loading, Note, Pills, StatusBadge, useAction, useAsync } from '../ui'

async function loadActivity(uid: string) {
  const [leads, reqs, allocs, books, evid, assists] = await Promise.all([
    supabase.from('vendor_leads').select('*').eq('vendor_user_id', uid).order('created_at', { ascending: false }),
    supabase.from('booking_requests').select('*').eq('vendor_user_id', uid).order('created_at', { ascending: false }),
    supabase.from('allocation_proposals').select('*').eq('vendor_user_id', uid).order('created_at', { ascending: false }),
    supabase.from('bookings').select('*').eq('vendor_user_id', uid).order('created_at', { ascending: false }),
    supabase.from('payment_evidence').select('*').eq('vendor_user_id', uid).order('created_at', { ascending: false }),
    supabase.from('assistance_requests').select('*').eq('vendor_user_id', uid).order('created_at', { ascending: false }),
  ])
  const L = must(leads), R = must(reqs), A = must(allocs), B = must(books), P = must(evid), H = must(assists)
  const evIds = [...new Set([...L, ...R, ...H].map(x => x.event_id))]
  const stallIds = [...new Set([...A.map(a => a.stall_id), ...R.map(r => r.preferred_stall_id).filter(Boolean) as string[]])]
  const [events, stalls, pay, msgs] = await Promise.all([
    evIds.length ? supabase.from('events').select('id,title,slug,status').in('id', evIds) : Promise.resolve({ data: [], error: null }),
    stallIds.length ? supabase.from('event_stalls').select('id,code,zone,has_power,dimensions').in('id', stallIds) : Promise.resolve({ data: [], error: null }),
    supabase.from('event_payment_settings').select('*'),
    H.length ? supabase.from('assistance_messages').select('*').in('request_id', H.map(h => h.id)).order('created_at') : Promise.resolve({ data: [], error: null }),
  ])
  return { L, R, A, B, P, H, events: events.data ?? [], stalls: stalls.data ?? [], pay: pay.data ?? [], msgs: msgs.data ?? [] }
}

const STEPS = ['Requested', 'Under review', 'Stall proposed', 'Awaiting payment', 'Verifying', 'Confirmed']
function stepOf(req: Tables<'booking_requests'>, alloc?: Tables<'allocation_proposals'>, book?: Tables<'bookings'>) {
  if (book) return book.status === 'confirmed' ? 5 : book.status === 'payment_submitted' ? 4 : 3
  if (alloc?.status === 'proposed') return 2
  return req.status === 'requested' ? 0 : 1
}

export type VendorSection = 'overview' | 'requests' | 'bookings' | 'payments' | 'help'
const TITLES: Record<VendorSection, [string, string]> = {
  overview: ['Overview', 'What needs your attention across your events.'],
  requests: ['My stall requests', 'Requests and enquiries. A request is not a reservation until the organizer proposes a stall.'],
  bookings: ['My bookings', 'Stalls you’ve accepted. A booking is confirmed only after the organizer verifies your payment.'],
  payments: ['Payments', 'Pay organizers directly, then send your reference here for them to verify.'],
  help: ['Event assistance', 'Ask the event team for help on event day. This isn’t live chat.'],
}

export function VendorActivity({ section = 'overview' }: { section?: VendorSection }) {
  const { session } = useSession()
  const uid = session!.user.id
  const { data, error, loading, reload } = useAsync(() => loadActivity(uid), [uid])
  const a = useAction()
  const [title, sub] = TITLES[section]
  if (loading && !data) return <div className="page"><h1>{title}</h1><Loading what="Loading your activity" /></div>
  if (error || !data) return <div className="page"><h1>{title}</h1><ErrorNote error={error} onRetry={reload} /></div>
  const evName = (id: string) => data.events.find(e => e.id === id)?.title ?? 'Event'
  const stall = (id?: string | null) => data.stalls.find(s => s.id === id)
  const act = (k: string, fn: () => Promise<unknown>, ok: string) => a.run(k, fn, ok).then(() => reload())
  const bookingOf = (reqId: string) => data.B.find(b => b.request_id === reqId && b.status !== 'cancelled') ?? data.B.find(b => b.request_id === reqId)
  const reqCard = (req: Tables<'booking_requests'>) => {
        const allocs = data.A.filter(x => x.request_id === req.id)
        const live = allocs.find(x => x.status === 'proposed' || x.status === 'accepted')
        const book = data.B.find(b => b.request_id === req.id && b.status !== 'cancelled') ?? data.B.find(b => b.request_id === req.id)
        const ev = data.events.find(e => e.id === req.event_id)
        const step = stepOf(req, live, book)
        const pay = data.pay.find(p => p.event_id === req.event_id)
        const evidence = book ? data.P.filter(p => p.booking_id === book.id) : []
        const lastRejected = evidence.find(p => p.status === 'rejected' || p.status === 'resubmission_requested')
        const st = live ? stall(live.stall_id) : null
        const badge = book ? label(BOOKING, book.status) : live?.status === 'proposed' ? label(ALLOCATION, 'proposed') : label(REQUEST, req.status)
        return (
          <Card key={req.id} strong>
            <div className="row between"><div><p className="field-label">Booking request</p><h2>{evName(req.event_id)}</h2>
              <p className="small muted">Preferred {stall(req.preferred_stall_id)?.code ?? 'none'} · power {req.needs_power ? 'yes' : 'no'} · sent {ago(req.created_at)}</p></div><StatusBadge value={badge} /></div>
            {!['rejected', 'withdrawn', 'expired'].includes(req.status) && (
              <ol className="timeline" aria-label="Progress">{STEPS.map((s, i) => <li key={s} className={i < step || (i === 5 && step === 5) ? 'done' : i === step ? 'now' : ''}><span className="bar" />{i < step || (i === 5 && step === 5) ? '✓' : i === step ? '●' : '○'} {s}</li>)}</ol>
            )}
            {req.status === 'rejected' && <Note tone="bad">Not selected{req.status_reason ? `: ${req.status_reason}` : '.'}</Note>}
            {req.status === 'more_info_required' && <InfoReply req={req} onDone={reload} />}
            {['requested', 'under_review'].includes(req.status) && !live && (
              <div className="row between"><p className="small">Waiting for the organizer to review. No stall is reserved yet.</p>
                <Button variant="ghost" busy={a.busy === `w${req.id}`} onClick={() => act(`w${req.id}`, () => rpc('withdraw_booking_request', { p_request: req.id }), 'Request withdrawn')}>Withdraw request</Button></div>
            )}
            {live?.status === 'proposed' && (
              <div className="note note-warn stack">
                <p className="field-label">Stall proposed{live.expires_at ? ` · respond by ${new Date(live.expires_at).toLocaleString('en-IN')}` : ''}</p>
                <h2>Stall {st?.code} · {money(live.price_amount)}</h2>
                <p className="small">{[st?.zone, st?.dimensions, st?.has_power ? 'power' : null].filter(Boolean).join(' · ')}</p>
                {live.organizer_message && <p className="small">“{live.organizer_message}”</p>}
                {req.preferred_stall_id && req.preferred_stall_id !== live.stall_id && <p className="small muted">You preferred {stall(req.preferred_stall_id)?.code}. Only the organizer can change the stall.</p>}
                <div className="row">
                  <Button variant="primary" busy={a.busy === `acc${live.id}`} onClick={() => act(`acc${live.id}`, () => rpc('respond_to_allocation', { p_allocation: live.id, p_accept: true }), 'Accepted. Next: pay the organizer')}>Accept {st?.code}</Button>
                  <Button busy={a.busy === `dec${live.id}`} onClick={() => act(`dec${live.id}`, () => rpc('respond_to_allocation', { p_allocation: live.id, p_accept: false }), 'Declined. The stall was released')}>Decline</Button>
                </div>
              </div>
            )}
            {book?.status === 'awaiting_payment' && (
              <PaymentForm booking={book} pay={pay} rejected={lastRejected} onDone={reload} />
            )}
            {book?.status === 'payment_submitted' && <Note tone="warn">Payment reference sent. <strong>Not verified yet</strong>: the organizer checks it against their own account.</Note>}
            {book?.status === 'confirmed' && (
              <div className="card" style={{ background: 'var(--brand-navy)', color: '#fff', border: 0 }}>
                <p className="field-label" style={{ color: 'var(--brand-yellow)' }}>Confirmed booking · {book.reference}</p>
                <h2>Stall {st?.code ?? stall(book.stall_id)?.code}</h2>
                <p className="small" style={{ color: '#E7E2D8' }}>Paid {money(book.amount_due)} · verified by the organizer</p>
                {ev && !['completed', 'cancelled', 'archived'].includes(ev.status) && <Link className="btn" to={`/vendor/help/${req.event_id}`} style={{ alignSelf: 'flex-start' }}>Request event-day help</Link>}
              </div>
            )}
            {book?.status === 'cancelled' && <Note tone="bad">Booking cancelled{book.cancelled_reason ? `: ${book.cancelled_reason}` : ''}.</Note>}
          </Card>
        )
  }
  const openReqs = data.R.filter(r => !bookingOf(r.id))
  const booked = data.R.filter(r => bookingOf(r.id))
  const proposed = data.A.filter(x => x.status === 'proposed')
  const awaitingPay = data.B.filter(b => b.status === 'awaiting_payment')
  const verifying = data.B.filter(b => b.status === 'payment_submitted')
  const confirmed = data.B.filter(b => b.status === 'confirmed')
  const needInfo = data.R.filter(r => r.status === 'more_info_required')
  const openHelp = data.H.filter(h => h.status !== 'closed' && h.status !== 'resolved')
  const bookedEvents = [...new Map(confirmed.map(b => { const r = data.R.find(x => x.id === b.request_id); return [r?.event_id ?? '', r?.event_id ?? ''] })).values()].filter(Boolean)
  const head = <div className="section-head"><div><h1>{title}</h1><p className="muted">{sub}</p></div><Link to="/explore" className="btn">Find events</Link></div>
  if (section === 'overview') {
    const todo = [
      ...needInfo.map(r => ({ k: r.id, t: `Organizer needs more info · ${evName(r.event_id)}`, d: r.status_reason ?? 'Reply to keep your request moving.', to: '/vendor/requests', tone: 'info' as const })),
      ...awaitingPay.map(b => ({ k: b.id, t: `Pay ${money(b.amount_due)} · ${evName(data.R.find(r => r.id === b.request_id)?.event_id ?? '')}`, d: 'Pay the organizer directly, then send your reference.', to: '/vendor/payments', tone: 'warn' as const })),
    ]
    return (
      <div className="page">
        {head}
        <ErrorNote error={a.error} />
        <Card>
          <h2>Needs your attention</h2>
          {proposed.map(x => (
            <div key={x.id} className="list-item offer-item" data-tour="offer-inline">
              <div className="stack" style={{ gap: 2, flex: 1 }}>
                <strong>Stall {stall(x.stall_id)?.code ?? ''} offered · {evName(x.event_id)}</strong>
                <span className="small muted">{money(x.price_amount)}{x.expires_at ? ` · answer by ${when(x.expires_at)}` : ''}. Accepting means you’ll pay the organizer directly; it’s confirmed after they check your payment.</span>
              </div>
              <div className="row">
                <Button variant="dark" busy={a.busy === `acc${x.id}`} onClick={() => act(`acc${x.id}`, () => rpc('respond_to_allocation', { p_allocation: x.id, p_accept: true }), 'Accepted. Next: pay the organizer and send your reference')}>Accept</Button>
                <Link className="btn btn-ghost" to="/vendor/requests">Details</Link>
              </div>
            </div>))}
          {todo.length === 0 && proposed.length === 0 ? <p className="muted">You’re all caught up.</p> : todo.map(t => (
            <Link key={t.k} to={t.to} className="list-item" style={{ textDecoration: 'none' }}>
              <div className="stack" style={{ gap: 2, flex: 1 }}><strong>{t.t}</strong><span className="small muted">{t.d}</span></div><Badge tone={t.tone}>Action needed</Badge>
            </Link>))}
        </Card>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 150px), 1fr))' }}>
          <Link className="metric" to="/vendor/requests"><span className="small muted">Open requests</span><b>{openReqs.filter(r => !['rejected', 'withdrawn', 'expired'].includes(r.status)).length}</b></Link>
          <Link className={`metric ${proposed.length ? 'metric-due' : 'metric-zero'}`} to="/vendor/requests"><span className="small muted">Stall offers to answer</span><b>{proposed.length}</b></Link>
          <Link className={`metric ${awaitingPay.length ? 'metric-due' : 'metric-zero'}`} to="/vendor/payments"><span className="small muted">Awaiting your payment</span><b>{awaitingPay.length}</b></Link>
          <Link className="metric" to="/vendor/payments"><span className="small muted">Being verified</span><b>{verifying.length}</b></Link>
          <Link className="metric" to="/vendor/bookings"><span className="small muted">Confirmed bookings</span><b>{confirmed.length}</b></Link>
        </div>
        {data.L.length === 0 && data.R.length === 0 && <Empty title="You haven’t contacted any events yet.">Explore events to enquire, request a callback or request a stall.</Empty>}
        {confirmed.length > 0 && <Card><h2>Confirmed stalls</h2>{confirmed.map(b => { const r = data.R.find(x => x.id === b.request_id); return (
          <div key={b.id} className="list-item"><div className="stack" style={{ gap: 2 }}><strong>{evName(r?.event_id ?? '')}</strong><span className="small muted">Stall {stall(b.stall_id)?.code ?? '—'} · {b.reference}</span></div><StatusBadge value={label(BOOKING, b.status)} /></div>) })}</Card>}
      </div>
    )
  }
  if (section === 'requests') return (
    <div className="page">{head}<ErrorNote error={a.error} />
      <VendorInvites />
      {openReqs.length === 0 && data.L.length === 0 && <Empty title="No requests yet.">Open an event to request a stall or ask the organizer a question.</Empty>}
      {openReqs.map(reqCard)}
      {data.L.length > 0 && <Card><h2>Enquiries, callbacks &amp; meetups</h2>{data.L.map(l => (
        <div className="list-item" key={l.id}>
          <div className="stack" style={{ gap: 4, flex: 1 }}><strong>{evName(l.event_id)}</strong>
            <span className="small muted">{l.lead_type === 'rsvp' ? 'Meetup RSVP' : l.lead_type === 'interest' ? 'You want a stall here' : l.lead_type === 'callback' ? `Callback · ${l.callback_window ?? 'any time'}` : 'Enquiry'} · {ago(l.created_at)}{l.lead_type === 'rsvp' ? '' : ' · not a booking'}</span>
            {l.message && <span className="small">“{l.message}”</span>}
            {l.vendor_reply && <Note tone="good"><strong>Organizer:</strong> {l.vendor_reply}</Note>}</div>
          <StatusBadge value={l.lead_type === 'rsvp' ? rsvpLabel(l) : label(LEAD, l.status)} />
        </div>))}</Card>}
    </div>
  )
  if (section === 'bookings') return (
    <div className="page">{head}<ErrorNote error={a.error} />
      {proposed.length > 0 && <Note tone="warn">You have {proposed.length === 1 ? 'a stall offer' : `${proposed.length} stall offers`} waiting. <Link to="/vendor/requests">Accept or decline it in Requests</Link>.</Note>}
      {booked.length === 0 ? <Empty title="No bookings yet.">When you accept a stall the organizer proposes, it shows up here.</Empty> : booked.map(reqCard)}
    </div>
  )
  if (section === 'payments') return (
    <div className="page">{head}<ErrorNote error={a.error} />
      <Note tone="info">StallSpot doesn’t collect or hold money. Uploading proof means <strong>sent for verification</strong>, not confirmed.</Note>
      {awaitingPay.length === 0 && <Empty title="Nothing to pay right now.">Payments appear here after you accept a proposed stall.</Empty>}
      {awaitingPay.map(b => { const r = data.R.find(x => x.id === b.request_id)!; return <Card key={b.id} strong><h2>{evName(r?.event_id ?? '')} · Stall {stall(b.stall_id)?.code ?? ''}</h2>
        <PaymentForm booking={b} pay={data.pay.find(p => p.event_id === r?.event_id)} rejected={data.P.find(p => p.booking_id === b.id && (p.status === 'rejected' || p.status === 'resubmission_requested'))} onDone={reload} /></Card> })}
      {data.P.length > 0 && <Card><h2>Payment history</h2><div className="scroll"><table className="t">
        <thead><tr><th>Event</th><th>Reference</th><th>Amount</th><th>Sent</th><th>Status</th></tr></thead>
        <tbody>{data.P.map(p => { const b = data.B.find(x => x.id === p.booking_id); const r = data.R.find(x => x.id === b?.request_id); return (
          <tr key={p.id}><td>{evName(r?.event_id ?? '')}</td><td>{p.reference}</td><td>{money(p.amount_paid ?? b?.amount_due)}</td><td>{ago(p.created_at)}</td><td><StatusBadge value={label(PAYMENT, p.status)} /></td></tr>) })}</tbody>
      </table></div></Card>}
    </div>
  )
  return (
    <div className="page">{head}<ErrorNote error={a.error} />
      {bookedEvents.length > 0 && <Card><h2>Ask for help</h2><p className="small muted">Available for events where your booking is confirmed.</p>
        <div className="row">{bookedEvents.map(id => <Link key={id} className="btn" to={`/vendor/help/${id}`}><Icon name="help" size={18} />{evName(id)}</Link>)}</div></Card>}
      {data.H.length === 0 ? <Empty title="No help requests.">{bookedEvents.length ? 'Pick an event above if you need anything on the day.' : 'Once a booking is confirmed you can ask the event team for help here.'}</Empty>
        : <>{openHelp.length > 0 && <p className="small"><strong>{openHelp.length}</strong> open</p>}<Card><h2>Event-day help</h2>{data.H.map(h => (
        <HelpThread key={h.id} h={h} event={evName(h.event_id)} msgs={data.msgs.filter(m => m.request_id === h.id)} onDone={reload} />
      ))}</Card></>}
    </div>
  )
}

function InfoReply({ req, onDone }: { req: Tables<'booking_requests'>; onDone: () => void }) {
  const [notes, setNotes] = useState(req.notes ?? '')
  const a = useAction()
  return (
    <div className="note note-info stack">
      <p><strong>The organizer asked:</strong> {req.status_reason}</p>
      <Field label="Your reply / updated notes"><textarea maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={!!a.busy} style={{ alignSelf: 'flex-start' }} onClick={() => a.run('s', () => rpc('vendor_update_request', { p_request: req.id, p_notes: notes }), 'Sent back to the organizer').then(onDone)}>Send &amp; resubmit</Button>
    </div>
  )
}

function PaymentForm({ booking, pay, rejected, onDone }: { booking: Tables<'bookings'>; pay?: Tables<'event_payment_settings'>; rejected?: Tables<'payment_evidence'>; onDone: () => void }) {
  const [ref, setRef] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileErr, setFileErr] = useState<string | null>(null)
  const a = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('pay', async () => {
      let path: string | undefined
      if (file) {
        path = storagePath(booking.id, file)
        const up = await supabase.storage.from('payment-evidence').upload(path, file, { contentType: file.type, upsert: false })
        if (up.error) throw up.error
      }
      await rpc('submit_payment_evidence', { p_booking: booking.id, p_reference: ref, p_amount: booking.amount_due ?? undefined, p_storage_path: path })
    }, 'Payment reference sent for verification').then(onDone)
  }
  return (
    <form className="split" onSubmit={submit}>
      <div className="main note stack">
        <p className="field-label">Organizer’s payment instructions</p>
        <p>Pay <strong>{money(booking.amount_due)}</strong> directly to {pay?.payee_name ?? 'the organizer'}.</p>
        {pay ? <><p style={{ whiteSpace: 'pre-line' }}>{pay.instructions}</p>{pay.upi_id && <p>UPI: <strong>{pay.upi_id}</strong></p>}</> : <p className="small muted">Instructions will appear here.</p>}
        <p className="small muted">StallSpot doesn’t collect or hold this money.</p>
      </div>
      <div className="side stack">
        {rejected && <Note tone="bad">Couldn’t verify your last reference: {rejected.review_reason}</Note>}
        <Field label="UPI / UTR / bank reference"><input required minLength={4} maxLength={60} value={ref} onChange={e => setRef(e.target.value)} /></Field>
        <Field label="Screenshot (optional)" error={fileErr} hint="JPG, PNG, WebP or PDF up to 5 MB. Only you and the organizer can see it.">
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => { const f = e.target.files?.[0] ?? null; const err = f ? checkImage(f, 'payment-evidence') : null; setFileErr(err); setFile(err ? null : f) }} />
        </Field>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'pay'}>Submit payment evidence</Button>
      </div>
    </form>
  )
}

function HelpThread({ h, event, msgs, onDone }: { h: Tables<'assistance_requests'>; event: string; msgs: Tables<'assistance_messages'>[]; onDone: () => void }) {
  const [body, setBody] = useState('')
  const a = useAction()
  return (
    <div className="list-item">
      <div className="stack" style={{ gap: 6, flex: 1 }}>
        <strong>{assistCat(h.category)}{h.urgency === 'urgent' ? ' · urgent' : ''} · {event}</strong>
        <span className="small">“{h.description}”</span>
        {msgs.map(m => <Note key={m.id} tone={m.author_side === 'event_team' ? 'good' : 'neutral'}><strong>{m.author_side === 'event_team' ? 'Event team' : 'You'}:</strong> {m.body}</Note>)}
        {h.status !== 'closed' && <div className="row"><input aria-label="Reply" value={body} maxLength={2000} onChange={e => setBody(e.target.value)} placeholder="Add a reply" style={{ flex: 1 }} />
          <Button disabled={!body.trim()} busy={!!a.busy} onClick={() => a.run('m', () => rpc('post_assistance_message', { p_request: h.id, p_body: body })).then(() => { setBody(''); onDone() })}>Send</Button></div>}
        <ErrorNote error={a.error} />
      </div>
      <StatusBadge value={label(ASSIST, h.status)} />
    </div>
  )
}

export function VendorHelp() {
  const { eventId = '' } = useParams()
  const { session } = useSession()
  const nav = useNavigate()
  const [key] = useState(idem)
  const [cat, setCat] = useState('electricity')
  const [urg, setUrg] = useState<'normal' | 'urgent'>('normal')
  const [desc, setDesc] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileErr, setFileErr] = useState<string | null>(null)
  const ev = useAsync(async () => maybe(await supabase.from('events').select('id,title').eq('id', eventId).maybeSingle()), [eventId])
  const a = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    a.run('go', async () => {
      let path: string | undefined
      if (file) {
        path = storagePath(eventId, file, session!.user.id)
        const up = await supabase.storage.from('assistance-attachments').upload(path, file, { contentType: file.type })
        if (up.error) throw up.error
      }
      await rpc('create_assistance_request', { p_event: eventId, p_category: cat, p_description: desc, p_urgency: urg, p_attachment_path: path, p_idempotency_key: key })
    }, 'Sent to the organizer').then(ok => ok && nav('/vendor/help'))
  }
  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <Link to="/vendor/help" className="small">← Event assistance</Link>
      <h1>Request event-day help</h1>
      {ev.data && <p className="muted">{ev.data.title}</p>}
      <Card strong><form className="stack" onSubmit={submit}>
        <Pills label="What do you need?" value={cat} onChange={setCat} options={ASSIST_CATS} />
        <Pills label="Urgency" value={urg} onChange={setUrg} options={[['normal', 'Normal'], ['urgent', 'Urgent']]} />
        <Field label="Describe it"><textarea required minLength={3} maxLength={1000} value={desc} onChange={e => setDesc(e.target.value)} /></Field>
        <Field label="Photo (optional)" error={fileErr}><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const f = e.target.files?.[0] ?? null; const err = f ? checkImage(f, 'assistance-attachments') : null; setFileErr(err); setFile(err ? null : f) }} /></Field>
        <p className="small muted">Goes to this event’s organizer, who may pass it to their event staff. It isn’t live chat: you’ll see status and replies under Event assistance.</p>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'go'} style={{ alignSelf: 'flex-start' }}>Send request</Button>
      </form></Card>
    </div>
  )
}

export function VendorProfile() {
  const { session, refresh } = useSession()
  const uid = session!.user.id
  const { data, error, loading, reload } = useAsync(async () => ({
    v: must(await supabase.from('vendor_profiles').select('*').eq('user_id', uid).single()),
    p: must(await supabase.from('profiles').select('*').eq('id', uid).single()),
  }), [uid])
  const [form, setForm] = useState<Record<string, string> | null>(null)
  const a = useAction()
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const f = form ?? { business_name: data.v.business_name, category: data.v.category ?? '', city: data.v.city ?? '', contact_phone: data.v.contact_phone ?? '',
    instagram: data.v.instagram ?? '', website: data.v.website ?? '', fssai_number: data.v.fssai_number ?? '', description: data.v.description ?? '', full_name: data.p.full_name ?? '' }
  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...f, [k]: e.target.value })
  const save = (e: FormEvent) => { e.preventDefault(); a.run('s', async () => {
    const { full_name, business_name, category, city, contact_phone, instagram, website, description, fssai_number } = f
    const blank = (x: string) => x.trim() || null
    ok(await supabase.from('vendor_profiles').update({ business_name, category: blank(category), city: blank(city), contact_phone: blank(contact_phone),
      instagram: blank(instagram), website: blank(website), description: blank(description), fssai_number: blank(fssai_number) }).eq('user_id', uid))
    ok(await supabase.from('profiles').update({ full_name: full_name.trim() || null }).eq('id', uid))
    await refresh(); await reload(); setForm(null)
  }, 'Profile saved') }
  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <h1>Vendor profile</h1>
      <p className="muted small">Organizers see your phone and these private details only for events you’ve enquired about, requested or booked.</p>
      <Note tone="info">Want organizers to find and invite you? Build your <Link to="/vendor/brand">brand page</Link>: logo, product photos and what you need at a stall.</Note>
      <Card strong><form className="stack" onSubmit={save}>
        <Field label="Your name"><input maxLength={120} value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Business name"><input required minLength={2} maxLength={120} value={f.business_name} onChange={set('business_name')} /></Field>
        <div className="grid">
          <Field label="Category"><input maxLength={60} value={f.category} onChange={set('category')} /></Field>
          <Field label="City"><input maxLength={60} value={f.city} onChange={set('city')} /></Field>
          <Field label="Contact phone"><input type="tel" maxLength={20} value={f.contact_phone} onChange={set('contact_phone')} /></Field>
          <Field label="Instagram"><input maxLength={100} value={f.instagram} onChange={set('instagram')} /></Field>
          <Field label="Website"><input maxLength={200} value={f.website} onChange={set('website')} /></Field>
          <Field label="FSSAI number (food vendors)" hint="14 digits. Food stalls need FSSAI registration; organizers may ask for it."><input inputMode="numeric" pattern="[0-9]{14}" maxLength={14} value={f.fssai_number} onChange={set('fssai_number')} /></Field>
        </div>
        <Field label="What you sell"><textarea maxLength={2000} value={f.description} onChange={set('description')} /></Field>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 's'} style={{ alignSelf: 'flex-start' }}>Save</Button>
      </form></Card>
      <NewPasswordForm />
      <Note>Payment evidence and help-request photos are stored privately. <span className="muted">{PAYMENT.submitted[0]} means you’ve sent it but the organizer hasn’t checked it yet.</span></Note>
      <StallAlerts city={data.v.city} />
      <AccountData />
    </div>
  )
}

/* Brand alerts: tell me when stalls open at events in my cities (offices, cafeterias, venues, markets). */
function StallAlerts({ city }: { city: string | null }) {
  const { data, reload } = useAsync(async () => (await supabase.from('vendor_alerts').select('*').maybeSingle()).data, [])
  const [f, setF] = useState<{ on: boolean; cities: string; cats: string[] } | null>(null)
  const a = useAction()
  const cur = f ?? { on: data?.is_on ?? true, cities: (data?.cities ?? []).join(', '), cats: data?.categories ?? [] }
  const toggle = (k: string) => setF({ ...cur, cats: cur.cats.includes(k) ? cur.cats.filter(x => x !== k) : [...cur.cats, k] })
  const save = (e: FormEvent) => { e.preventDefault(); a.run('al', () => rpc('set_vendor_alerts', { p_on: cur.on, p_cities: cur.cities.split(',').map(x => x.trim()).filter(Boolean), p_categories: cur.cats }), 'Alerts saved').then(done => { if (done) { setF(null); reload() } }) }
  const where = cur.cities.trim() || city || 'your city'
  return (
    <Card><form className="stack" onSubmit={save}>
      <div className="row between"><h2>Stall alerts</h2><label className="row small" style={{ gap: 8, minHeight: 44 }}><input type="checkbox" checked={cur.on} onChange={e => setF({ ...cur, on: e.target.checked })} style={{ width: 22, height: 22 }} /> Notify me</label></div>
      <p className="small muted">{cur.on ? `We’ll notify you when stalls open at new events in ${where}${cur.cats.length ? ' of the types you picked' : ''}, including office and cafeteria brand days.` : 'You won’t get alerts about new events.'}</p>
      {cur.on && <>
        <Field label="Cities" hint={city ? `Leave empty to use your profile city (${city}). Separate cities with commas.` : 'Separate cities with commas.'}><input maxLength={400} value={cur.cities} onChange={e => setF({ ...cur, cities: e.target.value })} placeholder="e.g. Pune, Mumbai" /></Field>
        <div className="stack" style={{ gap: 6 }}><p className="field-label">Event types (none picked = all)</p>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{CATEGORIES.map(c => <button type="button" key={c.key} className={`pill ${cur.cats.includes(c.key) ? 'on' : ''}`} aria-pressed={cur.cats.includes(c.key)} onClick={() => toggle(c.key)}>{c.label}</button>)}</div></div>
      </>}
      <ErrorNote error={a.error} />
      <Button busy={a.busy === 'al'} style={{ alignSelf: 'flex-start' }}>Save alerts</Button>
    </form></Card>
  )
}
