/* Admin › Support & sales desk (migration 3400): Customers (find anyone, see everything, fix details, account
   help), Support inbox, Sales pipeline and Event setup (the team builds an event, then sends the organizer a
   claim link). Every change goes through an admin-only database function and lands in the audit log. */
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, type Tables } from '../lib/supabase'
import { must, rpc, slugify } from '../lib/api'
import { CATEGORIES, catOf } from '../lib/categories'
import { ago, publishedFirst, when } from '../lib/labels'
import { AdminHead, Badge, Button, Card, Empty, ErrorNote, Field, Loading, Note, Pills, useAction, useAsync, useTitle } from '../ui'
import { OrgEventEditor } from './Organizer'

type Tone = 'neutral' | 'info' | 'warn' | 'good' | 'bad' | 'brand'
const TOPICS: [string, string][] = [['account', 'Account & sign-in'], ['event_setup', 'Event setup'], ['stalls_bookings', 'Stalls & bookings'], ['payments', 'Payments'], ['plans', 'Plans'], ['technical', 'Something broken'], ['sales', 'Sales'], ['other', 'Other']]
const CHANNELS: [string, string][] = [['whatsapp', 'WhatsApp'], ['phone', 'Phone call'], ['email', 'Email'], ['in_app', 'In the app'], ['instagram', 'Instagram'], ['in_person', 'In person'], ['other', 'Other']]
const TICKET: Record<string, [string, Tone]> = { open: ['Open', 'warn'], waiting: ['Waiting on customer', 'info'], resolved: ['Resolved', 'good'] }
const STAGES: [string, string][] = [['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['demo', 'Demo / meeting'], ['signed_up', 'Signed up'], ['active', 'Active'], ['lost', 'Lost']]
const STAGE_TONE: Record<string, Tone> = { new: 'neutral', contacted: 'info', interested: 'brand', demo: 'brand', signed_up: 'good', active: 'good', lost: 'bad' }
const KINDS: [string, string][] = [['organizer', 'Organizer'], ['vendor', 'Vendor'], ['venue', 'Venue'], ['partner', 'Partner'], ['other', 'Other']]
const SOURCES: [string, string][] = [['referral', 'Referral'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['walk_in', 'Met at a market'], ['website', 'Website'], ['event', 'Event'], ['cold_call', 'Cold call'], ['listed_market', 'Listed market'], ['other', 'Other']]
const nameOf = (list: [string, string][], k?: string | null) => list.find(([v]) => v === k)?.[1] ?? k ?? '—'
/** datetime-local value ↔ ISO */
const toLocal = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)
const overdue = (iso?: string | null) => !!iso && new Date(iso).getTime() <= Date.now()
const waLink = (phone?: string | null) => { const d = (phone ?? '').replace(/\D/g, ''); return d.length >= 10 ? `https://wa.me/${d.length === 10 ? '91' + d : d}` : null }

/** The founders who can be assigned tickets and leads. */
function useAdmins() {
  return useAsync(async () => {
    const ids = must(await supabase.from('user_role_memberships').select('user_id').eq('role', 'admin').eq('status', 'active')).map(r => r.user_id)
    if (!ids.length) return [] as { id: string; name: string }[]
    return must(await supabase.from('profiles').select('id, full_name').in('id', ids)).map(p => ({ id: p.id, name: p.full_name || 'Admin' }))
  }, [])
}

function Contact({ phone, email }: { phone?: string | null; email?: string | null }) {
  const wa = waLink(phone)
  return (
    <span className="row small" style={{ flexWrap: 'wrap', gap: 10 }}>
      {phone && <a href={`tel:${phone}`}>{phone}</a>}
      {wa && <a href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}
      {email && <a href={`mailto:${email}`}>{email}</a>}
    </span>
  )
}

/* ---------------- Customers ---------------- */

type Found = { user_id: string; full_name: string | null; email: string; phone: string | null; roles: string[]; organizer_name: string | null; vendor_business: string | null; created_at: string; last_sign_in_at: string | null; email_confirmed: boolean }

export function AdminCustomers() {
  useTitle('Customers')
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const res = useAsync(async () => (term.trim().length >= 2 ? ((await rpc('admin_find_customers', { p_q: term })) as unknown as Found[]) : null), [term])
  const [creating, setCreating] = useState(false)
  return (
    <div className="page">
      <AdminHead section="Support & sales" title="Customers" action={<Button variant="primary" onClick={() => setCreating(c => !c)}>{creating ? 'Close' : 'Create an account'}</Button>}>
        Find any vendor or organizer by name, email, phone, business or organizer name. Open them to see their events, requests, bookings, payments and tickets, fix their details or send a password link.
      </AdminHead>
      {creating && <CreateAccount />}
      <form className="row" onSubmit={e => { e.preventDefault(); setTerm(q) }} data-tour="admin-customer-search">
        <input aria-label="Search customers" placeholder="Name, email, phone or business" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
        <Button>Search</Button>
      </form>
      <ErrorNote error={res.error} onRetry={res.reload} />
      {res.loading && <Loading what="Searching" />}
      {res.data && (res.data.length === 0 ? <Empty title="No one found.">Try part of their email, the last 5 digits of their phone, or their business name.</Empty> :
        <div className="stack">{res.data.map(c => (
          <Link key={c.user_id} to={`/admin/customers/${c.user_id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="row between" style={{ flexWrap: 'wrap' }}>
              <strong>{c.full_name || c.email}</strong>
              <span className="row" style={{ gap: 6 }}>{c.roles.map(r => <Badge key={r} tone={r === 'admin' ? 'brand' : 'neutral'}>{r}</Badge>)}{!c.email_confirmed && <Badge tone="warn">Email not confirmed</Badge>}</span>
            </div>
            <p className="small muted" style={{ margin: '4px 0 0' }}>{[c.vendor_business, c.organizer_name, c.email, c.phone].filter(Boolean).join(' · ')}</p>
            <p className="small muted" style={{ margin: 0 }}>Joined {ago(c.created_at)} · {c.last_sign_in_at ? `last signed in ${ago(c.last_sign_in_at)}` : 'never signed in'}</p>
          </Link>))}</div>)}
    </div>
  )
}

/** Calls the admin-account function (password links, confirmation emails, invites). */
async function accountAction(action: string, email: string, extra: { user_id?: string; full_name?: string } = {}) {
  const { data, error } = await supabase.functions.invoke('admin-account', { body: { action, email, site: location.origin, ...extra } })
  if (error) {
    let msg = error.message
    try { const b = await (error as { context?: Response }).context?.json(); if (b?.error) msg = b.error } catch { /* keep message */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as { ok: boolean; link: string | null }
}

function ShareLink({ link, who }: { link: string; who: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Note tone="warn">
      <p style={{ margin: 0 }}><strong>Send this link only to {who}</strong>, on their own WhatsApp or email. It signs them in to set a password, works once and expires.</p>
      <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
        <Button onClick={() => { void navigator.clipboard.writeText(link).then(() => setCopied(true)) }}>{copied ? 'Copied' : 'Copy link'}</Button>
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`Here is your StallSpot link to set your password: ${link}`)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      </div>
    </Note>
  )
}

function CreateAccount() {
  const [f, setF] = useState({ name: '', email: '' })
  const [link, setLink] = useState<string | null>(null)
  const a = useAction()
  const go = (mode: 'account_invited' | 'invite_link') => a.run(mode, async () => { const r = await accountAction(mode, f.email, { full_name: f.name }); setLink(r.link) },
    mode === 'account_invited' ? 'Invite email sent' : 'Account created')
  return (
    <Card>
      <h2>Create an account for someone</h2>
      <p className="small muted">They get a link to set their own password; on first sign-in they accept the Terms (18+) and choose vendor or organizer. You never see or set their password.</p>
      <div className="grid">
        <Field label="Their name"><input maxLength={120} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Their email"><input type="email" required value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Button variant="primary" busy={a.busy === 'account_invited'} disabled={!f.email} onClick={() => go('account_invited')}>Create and email the link</Button>
        <Button busy={a.busy === 'invite_link'} disabled={!f.email} onClick={() => go('invite_link')}>Create and get a link to share</Button>
      </div>
      <ErrorNote error={a.error} />
      {link && <ShareLink link={link} who={f.name || f.email} />}
    </Card>
  )
}

type Customer = {
  account: { id: string; email: string; email_confirmed_at: string | null; created_at: string; last_sign_in_at: string | null; full_name: string | null; phone: string | null }
  roles: { role: string; status: string; since: string }[]; legal: { version: string; accepted_at: string } | null; team: { employee_code: string; status: string } | null
  organizer: null | { profile: Tables<'organizer_profiles'>; private: { legal_name: string | null; contact_phone: string | null; contact_email: string | null; gst_number: string | null } | null
    plan: { name: string; status: string; ends_at: string | null; event_quota: number } | null; events: { id: string; slug: string; title: string; status: string; starts_at: string | null; city: string | null; stalls: number; open_requests: number; confirmed: number }[] }
  vendor: null | { business_name: string; category: string | null; city: string | null; contact_phone: string | null; handle: string | null; is_public: boolean
    requests: { id: string; event: string; slug: string; status: string; created_at: string }[]; bookings: { id: string; event: string; slug: string; status: string; amount_due: number | null; stall: string | null; payment: string | null }[] }
  tickets: { id: string; ref: string; subject: string; status: string; created_at: string }[]; leads: { id: string; name: string; stage: string; kind: string }[]
  activity: { action: string; at: string; from: string | null; to: string | null; reason: string | null; by_admin: boolean }[]
}

export function AdminCustomer() {
  const { id = '' } = useParams()
  const q = useAsync(async () => (await rpc('admin_customer', { p_user: id })) as unknown as Customer, [id])
  const c = q.data
  useTitle(c ? c.account.full_name || c.account.email : 'Customer')
  if (q.loading && !c) return <div className="page"><Loading /></div>
  if (q.error || !c) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  const acc = c.account
  return (
    <div className="page">
      <Link to="/admin/customers" className="small">← Customers</Link>
      <h1>{acc.full_name || acc.email}</h1>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {c.roles.filter(r => r.status === 'active').map(r => <Badge key={r.role} tone={r.role === 'admin' ? 'brand' : 'neutral'}>{r.role}</Badge>)}
        {c.team && <Badge tone="brand">{c.team.employee_code}</Badge>}
        {acc.email_confirmed_at ? <Badge tone="good">Email confirmed</Badge> : <Badge tone="warn">Email not confirmed</Badge>}
        {c.legal ? <Badge tone="good">Terms accepted {when(c.legal.accepted_at)}</Badge> : <Badge tone="warn">Terms not accepted yet</Badge>}
      </div>
      <Card>
        <h2>Account</h2>
        <dl className="kv">
          <dt>Email</dt><dd>{acc.email}</dd>
          <dt>Phone</dt><dd>{acc.phone ? <Contact phone={acc.phone} /> : '—'}</dd>
          <dt>Joined</dt><dd>{when(acc.created_at)}</dd>
          <dt>Last signed in</dt><dd>{acc.last_sign_in_at ? ago(acc.last_sign_in_at) : 'Never'}</dd>
        </dl>
        <AccountHelp email={acc.email} userId={acc.id} confirmed={!!acc.email_confirmed_at} name={acc.full_name || acc.email} />
      </Card>
      <FixDetails c={c} onDone={q.reload} />
      {c.organizer && (
        <Card>
          <h2>Organizer: {c.organizer.profile.display_name}</h2>
          <p className="small muted">{[c.organizer.profile.status, c.organizer.profile.city, c.organizer.private?.legal_name].filter(Boolean).join(' · ')}</p>
          {c.organizer.private && <Contact phone={c.organizer.private.contact_phone} email={c.organizer.private.contact_email} />}
          <p className="small">{c.organizer.plan ? `Plan: ${c.organizer.plan.name} (${c.organizer.plan.status}${c.organizer.plan.ends_at ? `, until ${when(c.organizer.plan.ends_at)}` : ''})` : 'No plan yet.'}</p>
          {c.organizer.events.length === 0 ? <p className="small muted">No events yet. <Link to="/admin/setup">Prepare one for them</Link>.</p> :
            <div className="scroll"><table className="t"><thead><tr><th>Event</th><th>Status</th><th>Stalls</th><th>To review</th><th>Confirmed</th></tr></thead><tbody>
              {c.organizer.events.map(e => <tr key={e.id}><td><a href={`/e/${e.slug}`} target="_blank" rel="noreferrer">{e.title}</a><div className="small muted">{e.starts_at ? when(e.starts_at) : '—'}</div></td><td>{e.status}</td><td>{e.stalls}</td><td>{e.open_requests}</td><td>{e.confirmed}</td></tr>)}
            </tbody></table></div>}
        </Card>)}
      {c.vendor && (
        <Card>
          <h2>Vendor: {c.vendor.business_name}</h2>
          <p className="small muted">{[c.vendor.category && catOf(c.vendor.category).label, c.vendor.city, c.vendor.is_public ? 'public brand page' : null].filter(Boolean).join(' · ')}
            {c.vendor.handle && c.vendor.is_public && <> · <a href={`/v/${c.vendor.handle}`} target="_blank" rel="noreferrer">/v/{c.vendor.handle}</a></>}</p>
          {c.vendor.contact_phone && <Contact phone={c.vendor.contact_phone} />}
          <h3>Stall requests</h3>
          {c.vendor.requests.length === 0 ? <p className="small muted">None yet.</p> : <ul className="small">{c.vendor.requests.map(r => <li key={r.id}><a href={`/e/${r.slug}`} target="_blank" rel="noreferrer">{r.event}</a>: {r.status.replace(/_/g, ' ')} · {ago(r.created_at)}</li>)}</ul>}
          <h3>Bookings</h3>
          {c.vendor.bookings.length === 0 ? <p className="small muted">None yet.</p> : <ul className="small">{c.vendor.bookings.map(b => <li key={b.id}>{b.event}{b.stall ? `, stall ${b.stall}` : ''}: {b.status.replace(/_/g, ' ')}{b.payment ? ` · payment ${b.payment.replace(/_/g, ' ')}` : ''}</li>)}</ul>}
        </Card>)}
      {!c.organizer && !c.vendor && <Note>They haven’t set up a vendor or organizer workspace yet. On their next sign-in they choose one on the Start page.</Note>}
      <Card>
        <div className="row between"><h2>Support tickets</h2><Link className="btn" to={`/admin/support?new=${acc.id}`}>Log a ticket</Link></div>
        {c.tickets.length === 0 ? <p className="small muted">None.</p> : <ul className="small">{c.tickets.map(t => <li key={t.id}><Link to={`/admin/support/${t.id}`}>{t.ref}: {t.subject}</Link> · {TICKET[t.status]?.[0] ?? t.status} · {ago(t.created_at)}</li>)}</ul>}
        {c.leads.length > 0 && <><h3>In the sales pipeline</h3><ul className="small">{c.leads.map(l => <li key={l.id}><Link to={`/admin/sales/${l.id}`}>{l.name}</Link> · {nameOf(STAGES, l.stage)}</li>)}</ul></>}
      </Card>
      <Card>
        <h2>Recent activity</h2>
        {c.activity.length === 0 ? <p className="small muted">Nothing recorded yet.</p> :
          <ul className="small">{c.activity.map((x, i) => <li key={i}>{ago(x.at)}: {x.action.replace(/[._]/g, ' ')}{x.to ? ` → ${x.to}` : ''}{x.by_admin ? ' (by StallSpot)' : ''}{x.reason ? `: “${x.reason}”` : ''}</li>)}</ul>}
      </Card>
    </div>
  )
}

function AccountHelp({ email, userId, confirmed, name }: { email: string; userId: string; confirmed: boolean; name: string }) {
  const a = useAction()
  const [link, setLink] = useState<string | null>(null)
  const run = (action: string, ok: string) => a.run(action, async () => { const r = await accountAction(action, email, { user_id: userId }); setLink(r.link) }, ok)
  return (
    <div className="stack" data-tour="admin-account-help">
      <p className="field-label" style={{ margin: 0 }}>Account help</p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Button busy={a.busy === 'password_email'} onClick={() => run('password_email', 'Password link emailed')}>Email a password link</Button>
        <Button busy={a.busy === 'password_link'} onClick={() => run('password_link', 'Link ready')}>Get a link to share</Button>
        {!confirmed && <Button busy={a.busy === 'confirmation_email'} onClick={() => run('confirmation_email', 'Confirmation email sent')}>Resend confirmation email</Button>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>They set their own password on the link. Every send is in the audit log.</p>
      <ErrorNote error={a.error} />
      {link && <ShareLink link={link} who={name} />}
    </div>
  )
}

function FixDetails({ c, onDone }: { c: Customer; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const init = () => ({
    full_name: c.account.full_name ?? '', phone: c.account.phone ?? '', reason: '',
    v_business: c.vendor?.business_name ?? '', v_category: c.vendor?.category ?? '', v_city: c.vendor?.city ?? '', v_phone: c.vendor?.contact_phone ?? '',
    o_name: c.organizer?.profile.display_name ?? '', o_city: c.organizer?.profile.city ?? '', o_legal: c.organizer?.private?.legal_name ?? '',
    o_phone: c.organizer?.private?.contact_phone ?? '', o_email: c.organizer?.private?.contact_email ?? '',
  })
  const [f, setF] = useState(init)
  const a = useAction()
  const set = (k: keyof ReturnType<typeof init>) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = (e: FormEvent) => { e.preventDefault(); a.run('fix', async () => {
    const p: Record<string, unknown> = { full_name: f.full_name, phone: f.phone }
    if (c.vendor) p.vendor = { business_name: f.v_business, category: f.v_category, city: f.v_city, contact_phone: f.v_phone }
    if (c.organizer) p.organizer = { display_name: f.o_name, city: f.o_city, legal_name: f.o_legal, contact_phone: f.o_phone, contact_email: f.o_email }
    await rpc('admin_update_customer', { p_user: c.account.id, p: p as never, p_reason: f.reason })
  }, 'Details saved').then(ok => { if (ok) { setOpen(false); onDone() } }) }
  if (!open) return <Button onClick={() => { setF(init()); setOpen(true) }} style={{ alignSelf: 'flex-start' }}>Fix their details</Button>
  return (
    <Card>
      <form className="stack" onSubmit={save}>
        <h2>Fix their details</h2>
        <div className="grid">
          <Field label="Name"><input maxLength={120} value={f.full_name} onChange={set('full_name')} /></Field>
          <Field label="Phone"><input maxLength={20} value={f.phone} onChange={set('phone')} /></Field>
        </div>
        {c.vendor && <><p className="field-label">Vendor</p><div className="grid">
          <Field label="Business name"><input maxLength={120} value={f.v_business} onChange={set('v_business')} /></Field>
          <Field label="Category"><select value={f.v_category} onChange={set('v_category')}><option value="">—</option>{CATEGORIES.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</select></Field>
          <Field label="City"><input maxLength={80} value={f.v_city} onChange={set('v_city')} /></Field>
          <Field label="Contact phone"><input maxLength={20} value={f.v_phone} onChange={set('v_phone')} /></Field>
        </div></>}
        {c.organizer && <><p className="field-label">Organizer</p><div className="grid">
          <Field label="Public name"><input maxLength={120} value={f.o_name} onChange={set('o_name')} /></Field>
          <Field label="City"><input maxLength={80} value={f.o_city} onChange={set('o_city')} /></Field>
          <Field label="Legal name (private)"><input maxLength={160} value={f.o_legal} onChange={set('o_legal')} /></Field>
          <Field label="Contact phone (private)"><input maxLength={20} value={f.o_phone} onChange={set('o_phone')} /></Field>
          <Field label="Contact email (private)"><input type="email" maxLength={160} value={f.o_email} onChange={set('o_email')} /></Field>
        </div></>}
        <Field label="Why are you changing this?" hint="Required, e.g. “Asked on WhatsApp to fix the spelling”. Saved in the audit log with the old and new values.">
          <input required minLength={5} maxLength={300} value={f.reason} onChange={set('reason')} />
        </Field>
        <ErrorNote error={a.error} />
        <div className="row"><Button variant="primary" busy={a.busy === 'fix'}>Save details</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>
    </Card>
  )
}

/* ---------------- Support inbox ---------------- */

type Ticket = Tables<'support_tickets'>

export function AdminSupport() {
  useTitle('Support inbox')
  const [view, setView] = useState<'open' | 'mine' | 'due' | 'waiting' | 'resolved'>('open')
  const params = new URLSearchParams(location.search)
  const [creating, setCreating] = useState(!!params.get('new'))
  const me = useAsync(async () => (await supabase.auth.getUser()).data.user?.id ?? null, [])
  const q = useAsync(async () => {
    let s = supabase.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(200)
    if (view === 'resolved') s = s.eq('status', 'resolved'); else if (view === 'waiting') s = s.eq('status', 'waiting'); else s = s.neq('status', 'resolved')
    return must(await s) as Ticket[]
  }, [view])
  const rows = (q.data ?? []).filter(t => view === 'mine' ? t.assigned_to === me.data : view === 'due' ? overdue(t.follow_up_at) : view === 'open' ? t.status === 'open' : true)
  return (
    <div className="page">
      <AdminHead section="Support & sales" title="Support inbox" action={<Button variant="primary" onClick={() => setCreating(c => !c)}>{creating ? 'Close' : 'Log a ticket'}</Button>}>
        Every call, WhatsApp, email or in-app request in one list. Log it, note what you did, reply in the app when they have an account, and set a follow-up so nothing is forgotten. Legal complaints stay in <Link to="/admin/reports">Reports</Link>.
      </AdminHead>
      {creating && <NewTicket userId={params.get('new')} onDone={() => { setCreating(false); q.reload() }} />}
      <Pills label="Show" value={view} onChange={setView} options={[['open', 'Open'], ['mine', 'Mine'], ['due', 'Follow-up due'], ['waiting', 'Waiting on customer'], ['resolved', 'Resolved']]} />
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.loading && !q.data ? <Loading /> : rows.length === 0 ? <Empty title="Nothing here.">{view === 'open' ? 'No open tickets. New in-app requests arrive here with a notification.' : 'Try another filter.'}</Empty> :
        <div className="stack">{rows.map(t => (
          <Link key={t.id} to={`/admin/support/${t.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="row between" style={{ flexWrap: 'wrap' }}><strong>{t.subject}</strong>
              <span className="row" style={{ gap: 6 }}>{t.priority === 'urgent' && <Badge tone="bad">Urgent</Badge>}<Badge tone={TICKET[t.status][1]}>{TICKET[t.status][0]}</Badge></span></div>
            <p className="small muted" style={{ margin: '4px 0 0' }}>{t.ref} · {nameOf(CHANNELS, t.channel)} · {nameOf(TOPICS, t.topic)} · {[t.contact_name, t.contact_phone].filter(Boolean).join(' ') || 'no contact'} · {ago(t.created_at)}</p>
            {t.follow_up_at && t.status !== 'resolved' && <p className="small" style={{ margin: 0, color: overdue(t.follow_up_at) ? 'var(--bad, #B01D24)' : undefined }}>Follow up {when(t.follow_up_at)}{overdue(t.follow_up_at) ? ' (due)' : ''}</p>}
          </Link>))}</div>}
    </div>
  )
}

function NewTicket({ userId, onDone }: { userId: string | null; onDone: () => void }) {
  const nav = useNavigate()
  const [f, setF] = useState({ subject: '', channel: 'whatsapp', topic: 'other', priority: 'normal', contact_name: '', contact_phone: '', contact_email: '', note: '', follow_up_at: '' })
  const a = useAction()
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = (e: FormEvent) => { e.preventDefault(); a.run('new', async () => {
    const id = await rpc('admin_save_ticket', { p: { ...f, follow_up_at: fromLocal(f.follow_up_at), user_id: userId || null } as never })
    nav(`/admin/support/${id}`)
  }, 'Ticket logged').then(ok => { if (ok) onDone() }) }
  return (
    <Card>
      <form className="stack" onSubmit={save}>
        <h2>Log a ticket</h2>
        {userId && <Note>This ticket is linked to the customer you came from, so you can reply to them in the app.</Note>}
        <Field label="What do they need?"><input required minLength={2} maxLength={140} value={f.subject} onChange={set('subject')} placeholder="e.g. Can’t see the stall layout" /></Field>
        <div className="grid">
          <Field label="How did they reach us?"><select value={f.channel} onChange={set('channel')}>{CHANNELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Topic"><select value={f.topic} onChange={set('topic')}>{TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Priority"><select value={f.priority} onChange={set('priority')}><option value="normal">Normal</option><option value="urgent">Urgent (event today or money stuck)</option></select></Field>
          <Field label="Follow up on" hint="Optional reminder"><input type="datetime-local" value={f.follow_up_at} onChange={set('follow_up_at')} /></Field>
          {!userId && <>
            <Field label="Their name"><input maxLength={120} value={f.contact_name} onChange={set('contact_name')} /></Field>
            <Field label="Their phone"><input maxLength={20} value={f.contact_phone} onChange={set('contact_phone')} /></Field>
            <Field label="Their email"><input type="email" maxLength={160} value={f.contact_email} onChange={set('contact_email')} /></Field>
          </>}
        </div>
        <Field label="Notes" hint="What they said and what you did"><textarea rows={3} maxLength={4000} value={f.note} onChange={set('note')} /></Field>
        <ErrorNote error={a.error} />
        <Button variant="primary" busy={a.busy === 'new'} style={{ alignSelf: 'flex-start' }}>Save ticket</Button>
      </form>
    </Card>
  )
}

export function AdminTicket() {
  const { id = '' } = useParams()
  const admins = useAdmins()
  const q = useAsync(async () => {
    const t = must(await supabase.from('support_tickets').select('*').eq('id', id).single()) as Ticket
    const notes = must(await supabase.from('support_ticket_notes').select('*').eq('ticket_id', id).order('created_at')) as Tables<'support_ticket_notes'>[]
    const ids = [...new Set(notes.map(n => n.author_id).filter(Boolean))] as string[]
    const people = ids.length ? must(await supabase.from('profiles').select('id, full_name').in('id', ids)) : []
    const ev = t.event_id ? (await supabase.from('events').select('title, slug').eq('id', t.event_id).maybeSingle()).data : null
    return { t, notes, people, ev }
  }, [id])
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const a = useAction()
  const d = q.data
  useTitle(d ? `${d.t.ref}: ${d.t.subject}` : 'Ticket')
  if (q.loading && !d) return <div className="page"><Loading /></div>
  if (q.error || !d) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  const t = d.t
  const save = (p: Record<string, unknown>, ok: string) => a.run('save', () => rpc('admin_save_ticket', { p: p as never, p_id: t.id }), ok).then(q.reload)
  const note = (reply: boolean) => a.run(reply ? 'reply' : 'note', () => rpc('admin_add_ticket_note', { p_ticket: t.id, p_body: body, p_reply: reply }), reply ? 'Reply sent' : 'Note added').then(ok => { if (ok) { setBody(''); q.reload() } })
  const linkAccount = () => a.run('link', async () => {
    const found = (await rpc('admin_find_customers', { p_q: link })) as unknown as Found[]
    if (found.length !== 1) throw new Error(found.length ? `${found.length} accounts match. Type their full email.` : 'No account matches. Check the email.')
    await rpc('admin_save_ticket', { p: { user_id: found[0].user_id } as never, p_id: t.id })
  }, 'Linked to their account').then(q.reload)
  return (
    <div className="page">
      <Link to="/admin/support" className="small">← Support inbox</Link>
      <div className="row between" style={{ flexWrap: 'wrap' }}><h1>{t.subject}</h1><Badge tone={TICKET[t.status][1]}>{TICKET[t.status][0]}</Badge></div>
      <p className="small muted">{t.ref} · {nameOf(CHANNELS, t.channel)} · {nameOf(TOPICS, t.topic)} · opened {ago(t.created_at)}{d.ev ? <> · about <a href={`/e/${d.ev.slug}`} target="_blank" rel="noreferrer">{d.ev.title}</a></> : null}</p>
      <Card>
        <h2>Customer</h2>
        <p style={{ margin: 0 }}>{t.contact_name || '—'}</p>
        <Contact phone={t.contact_phone} email={t.contact_email} />
        {t.user_id ? <Link to={`/admin/customers/${t.user_id}`} className="small">Open their account</Link> :
          <div className="row" style={{ flexWrap: 'wrap' }}><input aria-label="Their email" placeholder="Their account email" value={link} onChange={e => setLink(e.target.value)} style={{ flex: 1, minWidth: 0 }} /><Button busy={a.busy === 'link'} disabled={link.trim().length < 3} onClick={linkAccount}>Link account</Button></div>}
      </Card>
      <Card>
        <h2>Conversation and notes</h2>
        {d.notes.length === 0 ? <p className="small muted">No notes yet.</p> : d.notes.map(n => {
          const who = n.author_id === t.user_id ? (t.contact_name || 'Customer') : d.people.find(p => p.id === n.author_id)?.full_name || 'StallSpot'
          return <div key={n.id} className={n.is_reply ? 'note' : 'note note-private'} style={{ marginBottom: 8 }}>
            <p className="small muted" style={{ margin: 0 }}>{who} · {ago(n.created_at)} · {n.author_id === t.user_id ? 'from customer' : n.is_reply ? 'reply (customer sees it)' : 'internal note'}</p>
            <p style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{n.body}</p></div>
        })}
        <Field label="Write a note or reply"><textarea rows={3} maxLength={4000} value={body} onChange={e => setBody(e.target.value)} /></Field>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Button busy={a.busy === 'note'} disabled={!body.trim()} onClick={() => note(false)}>Add internal note</Button>
          <Button variant="primary" busy={a.busy === 'reply'} disabled={!body.trim() || !t.user_id} onClick={() => note(true)}>Reply in the app</Button>
          {waLink(t.contact_phone) && <a className="btn" href={`${waLink(t.contact_phone)}?text=${encodeURIComponent(body)}`} target="_blank" rel="noreferrer">Reply on WhatsApp</a>}
        </div>
        {!t.user_id && <p className="small muted">Link their account to reply in the app. WhatsApp replies aren’t saved here: add an internal note of what you said.</p>}
      </Card>
      <Card>
        <h2>Status and follow-up</h2>
        <div className="grid">
          <Field label="Status"><select value={t.status} onChange={e => save({ status: e.target.value }, 'Status updated')}>{Object.entries(TICKET).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Priority"><select value={t.priority} onChange={e => save({ priority: e.target.value }, 'Saved')}><option value="normal">Normal</option><option value="urgent">Urgent</option></select></Field>
          <Field label="Assigned to"><select value={t.assigned_to ?? ''} onChange={e => save({ assigned_to: e.target.value || null }, 'Assigned')}><option value="">Nobody</option>{(admins.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Follow up on"><input type="datetime-local" defaultValue={toLocal(t.follow_up_at)} onBlur={e => { if (e.target.value !== toLocal(t.follow_up_at)) save({ follow_up_at: fromLocal(e.target.value) }, 'Follow-up set') }} /></Field>
        </div>
        <ErrorNote error={a.error} />
      </Card>
    </div>
  )
}

/* ---------------- Sales pipeline ---------------- */

type Lead = Tables<'sales_leads'>

export function AdminSales() {
  useTitle('Sales pipeline')
  const [stage, setStage] = useState<string>('active_pipeline')
  const [adding, setAdding] = useState(false)
  const q = useAsync(async () => must(await supabase.from('sales_leads').select('*').order('follow_up_at', { ascending: true, nullsFirst: false }).order('updated_at', { ascending: false }).limit(500)) as Lead[], [])
  const all = q.data ?? []
  const open = all.filter(l => l.stage !== 'active' && l.stage !== 'lost')
  const rows = stage === 'active_pipeline' ? open : stage === 'due' ? open.filter(l => overdue(l.follow_up_at)) : all.filter(l => l.stage === stage)
  const count = (s: string) => all.filter(l => l.stage === s).length
  return (
    <div className="page">
      <AdminHead section="Support & sales" title="Sales pipeline" action={<Button variant="primary" onClick={() => setAdding(x => !x)}>{adding ? 'Close' : 'Add a lead'}</Button>}>
        Organizers, vendors and venues you’re talking to, from first contact to their first live event. Set the next step and a follow-up date on every lead. Researched invite lists stay in <Link to="/admin/partners">Organizer &amp; venue leads</Link> and <Link to="/admin/brands">Brands</Link>.
      </AdminHead>
      {adding && <NewLead onDone={() => { setAdding(false); q.reload() }} />}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))' }} data-tour="admin-sales-stages">
        {STAGES.map(([s, l]) => <button key={s} type="button" className={`metric ${stage === s ? 'metric-due' : ''}`} onClick={() => setStage(s)}><span className="small muted">{l}</span><b>{count(s)}</b></button>)}
      </div>
      <Pills label="Show" value={stage} onChange={setStage} options={[['active_pipeline', `In progress (${open.length})`], ['due', `Follow-up due (${open.filter(l => overdue(l.follow_up_at)).length})`], ...STAGES]} />
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.loading && !q.data ? <Loading /> : rows.length === 0 ? <Empty title="No leads here.">Add organizers, vendors or venues you meet or hear about.</Empty> :
        <div className="stack">{rows.map(l => (
          <Link key={l.id} to={`/admin/sales/${l.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="row between" style={{ flexWrap: 'wrap' }}><strong>{l.business || l.name}</strong><Badge tone={STAGE_TONE[l.stage]}>{nameOf(STAGES, l.stage)}</Badge></div>
            <p className="small muted" style={{ margin: '4px 0 0' }}>{[nameOf(KINDS, l.kind), l.business ? l.name : null, l.city, nameOf(SOURCES, l.source)].filter(Boolean).join(' · ')}</p>
            {l.next_step && <p className="small" style={{ margin: 0 }}>Next: {l.next_step}</p>}
            {l.follow_up_at && <p className="small" style={{ margin: 0, color: overdue(l.follow_up_at) ? 'var(--bad, #B01D24)' : undefined }}>Follow up {when(l.follow_up_at)}{overdue(l.follow_up_at) ? ' (due)' : ''}</p>}
          </Link>))}</div>}
    </div>
  )
}

const leadFields = (l?: Lead) => ({ kind: l?.kind ?? 'organizer', name: l?.name ?? '', business: l?.business ?? '', phone: l?.phone ?? '', email: l?.email ?? '', city: l?.city ?? '',
  category: l?.category ?? '', instagram: l?.instagram ?? '', source: l?.source ?? 'other', next_step: l?.next_step ?? '', follow_up_at: toLocal(l?.follow_up_at) })
function LeadForm({ f, setF }: { f: ReturnType<typeof leadFields>; setF: (v: ReturnType<typeof leadFields>) => void }) {
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="grid">
      <Field label="Type"><select value={f.kind} onChange={set('kind')}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Person’s name"><input required minLength={2} maxLength={120} value={f.name} onChange={set('name')} /></Field>
      <Field label="Business or market"><input maxLength={120} value={f.business} onChange={set('business')} /></Field>
      <Field label="Phone"><input maxLength={20} value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Email"><input type="email" maxLength={160} value={f.email} onChange={set('email')} /></Field>
      <Field label="City"><input maxLength={80} value={f.city} onChange={set('city')} /></Field>
      <Field label="Category"><select value={f.category} onChange={set('category')}><option value="">—</option>{CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
      <Field label="Instagram"><input maxLength={120} value={f.instagram} onChange={set('instagram')} placeholder="@handle" /></Field>
      <Field label="Where we found them"><select value={f.source} onChange={set('source')}>{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Next step"><input maxLength={200} value={f.next_step} onChange={set('next_step')} placeholder="e.g. Call Monday to book a demo" /></Field>
      <Field label="Follow up on"><input type="datetime-local" value={f.follow_up_at} onChange={set('follow_up_at')} /></Field>
    </div>
  )
}

function NewLead({ onDone }: { onDone: () => void }) {
  const nav = useNavigate()
  const [f, setF] = useState(leadFields())
  const [note, setNote] = useState('')
  const a = useAction()
  const save = (e: FormEvent) => { e.preventDefault(); a.run('add', async () => {
    const id = await rpc('admin_save_sales_lead', { p: { ...f, follow_up_at: fromLocal(f.follow_up_at), note } as never }); nav(`/admin/sales/${id}`)
  }, 'Lead added').then(ok => { if (ok) onDone() }) }
  return (
    <Card><form className="stack" onSubmit={save}>
      <h2>Add a lead</h2>
      <LeadForm f={f} setF={setF} />
      <Field label="Notes"><textarea rows={2} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} /></Field>
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 'add'} style={{ alignSelf: 'flex-start' }}>Add lead</Button>
    </form></Card>
  )
}

export function AdminLead() {
  const { id = '' } = useParams()
  const admins = useAdmins()
  const q = useAsync(async () => {
    const l = must(await supabase.from('sales_leads').select('*').eq('id', id).single()) as Lead
    const notes = must(await supabase.from('sales_lead_notes').select('*').eq('lead_id', id).order('created_at', { ascending: false }))
    const ids = [...new Set(notes.map(n => n.author_id).filter(Boolean))] as string[]
    const people = ids.length ? must(await supabase.from('profiles').select('id, full_name').in('id', ids)) : []
    return { l, notes, people }
  }, [id])
  const [editing, setEditing] = useState(false)
  const [f, setF] = useState(leadFields())
  const [note, setNote] = useState('')
  const [lost, setLost] = useState('')
  const [acct, setAcct] = useState('')
  const a = useAction()
  const d = q.data
  useTitle(d ? d.l.business || d.l.name : 'Lead')
  if (q.loading && !d) return <div className="page"><Loading /></div>
  if (q.error || !d) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  const l = d.l
  const save = (p: Record<string, unknown>, ok: string) => a.run('save', () => rpc('admin_save_sales_lead', { p: p as never, p_id: l.id }), ok).then(done => { if (done) q.reload(); return done })
  const linkAccount = () => a.run('link', async () => {
    const found = (await rpc('admin_find_customers', { p_q: acct })) as unknown as Found[]
    if (found.length !== 1) throw new Error(found.length ? `${found.length} accounts match. Type their full email.` : 'No account matches yet. Create one in Customers.')
    await rpc('admin_save_sales_lead', { p: { linked_user_id: found[0].user_id, stage: ['new', 'contacted', 'interested', 'demo'].includes(l.stage) ? 'signed_up' : l.stage } as never, p_id: l.id })
  }, 'Linked to their account').then(q.reload)
  return (
    <div className="page">
      <Link to="/admin/sales" className="small">← Sales pipeline</Link>
      <div className="row between" style={{ flexWrap: 'wrap' }}><h1>{l.business || l.name}</h1><Badge tone={STAGE_TONE[l.stage]}>{nameOf(STAGES, l.stage)}</Badge></div>
      <p className="small muted">{[nameOf(KINDS, l.kind), l.business ? l.name : null, l.city, l.category && catOf(l.category).label, nameOf(SOURCES, l.source)].filter(Boolean).join(' · ')}</p>
      <Contact phone={l.phone} email={l.email} />
      {l.instagram && <a className="small" href={`https://instagram.com/${l.instagram.replace(/^@/, '')}`} target="_blank" rel="noreferrer">{l.instagram}</a>}
      <Card>
        <h2>Stage</h2>
        <div className="row" style={{ flexWrap: 'wrap' }} data-tour="admin-lead-stage">
          {STAGES.filter(([s]) => s !== 'lost').map(([s, label]) => <Button key={s} variant={l.stage === s ? 'primary' : 'default'} onClick={() => save({ stage: s }, `Moved to ${label}`)}>{label}</Button>)}
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}><input aria-label="Why was it lost?" placeholder="Why lost? (required to mark lost)" value={lost} onChange={e => setLost(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
          <Button variant="danger" disabled={lost.trim().length < 3} onClick={() => save({ stage: 'lost', lost_reason: lost }, 'Marked lost')}>Mark lost</Button></div>
        {l.lost_reason && <p className="small muted">Lost because: {l.lost_reason}</p>}
        <div className="grid">
          <Field label="Owner"><select value={l.owner_id ?? ''} onChange={e => save({ owner_id: e.target.value || null }, 'Owner set')}><option value="">Nobody</option>{(admins.data ?? []).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Next step"><input defaultValue={l.next_step ?? ''} maxLength={200} onBlur={e => { if (e.target.value !== (l.next_step ?? '')) save({ next_step: e.target.value }, 'Next step saved') }} /></Field>
          <Field label="Follow up on"><input type="datetime-local" defaultValue={toLocal(l.follow_up_at)} onBlur={e => { if (e.target.value !== toLocal(l.follow_up_at)) save({ follow_up_at: fromLocal(e.target.value) }, 'Follow-up set') }} /></Field>
        </div>
        <ErrorNote error={a.error} />
      </Card>
      <Card>
        <h2>Get them started</h2>
        {l.linked_user_id ? <p className="small">Linked to <Link to={`/admin/customers/${l.linked_user_id}`}>their StallSpot account</Link>.</p> : <>
          <p className="small muted">Once they have an account, link it here. No account yet? <Link to="/admin/customers">Create one in Customers</Link>.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}><input aria-label="Their account email" placeholder="Their account email" value={acct} onChange={e => setAcct(e.target.value)} style={{ flex: 1, minWidth: 0 }} /><Button busy={a.busy === 'link'} disabled={acct.trim().length < 3} onClick={linkAccount}>Link account</Button></div></>}
        {(l.kind === 'organizer' || l.kind === 'venue') && <Link className="btn" to={`/admin/setup?for=${encodeURIComponent(l.business || l.name)}&city=${encodeURIComponent(l.city ?? '')}&lead=${l.id}`} style={{ alignSelf: 'flex-start' }}>Prepare their first event</Link>}
      </Card>
      <Card>
        <h2>Notes</h2>
        <Field label="Add a note"><textarea rows={2} maxLength={4000} value={note} onChange={e => setNote(e.target.value)} /></Field>
        <Button busy={a.busy === 'note'} disabled={!note.trim()} onClick={() => a.run('note', () => rpc('admin_add_sales_note', { p_lead: l.id, p_body: note }), 'Note added').then(ok => { if (ok) { setNote(''); q.reload() } })} style={{ alignSelf: 'flex-start' }}>Add note</Button>
        {d.notes.map(n => <div key={n.id} className="note note-private"><p className="small muted" style={{ margin: 0 }}>{d.people.find(p => p.id === n.author_id)?.full_name || 'StallSpot'} · {ago(n.created_at)}</p><p style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{n.body}</p></div>)}
      </Card>
      {editing ? <Card><form className="stack" onSubmit={e => { e.preventDefault(); void save({ ...f, follow_up_at: fromLocal(f.follow_up_at) }, 'Lead saved').then(ok => { if (ok) setEditing(false) }) }}>
        <h2>Edit lead</h2><LeadForm f={f} setF={setF} /><div className="row"><Button variant="primary" busy={a.busy === 'save'}>Save</Button><Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div></form></Card>
        : <Button onClick={() => { setF(leadFields(l)); setEditing(true) }} style={{ alignSelf: 'flex-start' }}>Edit details</Button>}
    </div>
  )
}

/* ---------------- Event setup (prepared events + claim links) ---------------- */

type Prepared = { event_id: string; slug: string; title: string; city: string | null; category: string; starts_at: string | null; status: string; claimed: boolean; organizer_name: string | null; stalls: number; invite_status: string | null; contact_name: string | null; invite_created_at: string | null; updated_at: string }

export function AdminSetup() {
  useTitle('Event setup')
  const params = new URLSearchParams(location.search)
  const q = useAsync(async () => (await rpc('admin_prepared_events', {})) as unknown as Prepared[], [])
  const rows = publishedFirst(q.data ?? [])
  return (
    <div className="page">
      <AdminHead section="Support & sales" title="Event setup">
        Build an event for an organizer: details, stalls, layout, UPI and refund terms. Then send them a claim link; it becomes their draft to review, declare permissions and publish. Only events you prepare here can be edited by the team, and only until they’re claimed.
      </AdminHead>
      <PrepareForm forWhom={params.get('for') ?? ''} city={params.get('city') ?? ''} lead={params.get('lead')} />
      <ErrorNote error={q.error} onRetry={q.reload} />
      <h2>Prepared events</h2>
      {q.loading && !q.data ? <Loading /> : rows.length === 0 ? <Empty title="None yet.">Prepared events appear here until the organizer claims them.</Empty> :
        <div className="stack">{rows.map(r => (
          <Link key={r.event_id} to={r.claimed ? `/e/${r.slug}` : `/admin/setup/${r.event_id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="row between" style={{ flexWrap: 'wrap' }}><strong>{r.title}</strong>
              {r.claimed ? <Badge tone="good">Claimed by {r.organizer_name}</Badge> : r.invite_status ? <Badge tone="info">Claim link {r.invite_status}</Badge> : <Badge tone="warn">Being set up</Badge>}</div>
            <p className="small muted" style={{ margin: '4px 0 0' }}>{[catOf(r.category).label, r.city, r.starts_at ? when(r.starts_at) : null, `${r.stalls} stalls`, r.contact_name ? `for ${r.contact_name}` : null].filter(Boolean).join(' · ')} · updated {ago(r.updated_at)}</p>
          </Link>))}</div>}
    </div>
  )
}

function PrepareForm({ forWhom, city, lead }: { forWhom: string; city: string; lead: string | null }) {
  const nav = useNavigate()
  const [f, setF] = useState({ title: '', city, category: 'flea_market', mode: 'website_booking', starts: '', ends: '', for_whom: forWhom })
  const a = useAction()
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = (e: FormEvent) => { e.preventDefault(); a.run('prep', async () => {
    const id = await rpc('admin_prepare_event', { p: { title: f.title, slug: `${slugify(f.title)}-${Math.random().toString(36).slice(2, 6)}`, city: f.city, category: f.category,
      operating_mode: f.category === 'meetup' ? 'lead_generation' : f.mode, starts_at: fromLocal(f.starts), ends_at: fromLocal(f.ends), for_whom: f.for_whom } as never })
    if (lead) await rpc('admin_save_sales_lead', { p: { event_id: id } as never, p_id: lead })
    nav(`/admin/setup/${id}`)
  }, 'Event prepared') }
  return (
    <Card><form className="stack" onSubmit={save} data-tour="admin-prepare-event">
      <h2>Prepare an event</h2>
      <div className="grid">
        <Field label="Event name"><input required minLength={3} maxLength={140} value={f.title} onChange={set('title')} /></Field>
        <Field label="For which organizer?" hint="For your records; they claim it with the link"><input maxLength={120} value={f.for_whom} onChange={set('for_whom')} /></Field>
        <Field label="City"><input required maxLength={80} value={f.city} onChange={set('city')} /></Field>
        <Field label="Category"><select value={f.category} onChange={set('category')}>{CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></Field>
        <Field label="How vendors join"><select value={f.mode} onChange={set('mode')} disabled={f.category === 'meetup'}><option value="website_booking">Book stalls online</option><option value="combined">Both: booking and enquiries</option><option value="lead_generation">Collect leads</option></select></Field>
        <Field label="Starts"><input type="datetime-local" value={f.starts} onChange={set('starts')} /></Field>
        <Field label="Ends"><input type="datetime-local" value={f.ends} onChange={set('ends')} /></Field>
      </div>
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 'prep'} style={{ alignSelf: 'flex-start' }}>Create and set it up</Button>
    </form></Card>
  )
}

/** The organizer's own event editor, opened by the team for a prepared event, with the claim-link panel on top. */
export function AdminSetupEvent() {
  return <OrgEventEditor admin={{ back: '/admin/setup', backLabel: '← Event setup', panel: ev => <ClaimPanel ev={ev} /> }} />
}

function ClaimPanel({ ev }: { ev: Tables<'events'> }) {
  const [f, setF] = useState({ name: '', email: '', channel: 'whatsapp' })
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const a = useAction()
  const make = () => a.run('claim', async () => {
    const tok = await rpc('admin_create_claim_invite', { p_event: ev.id, p_contact_email: f.email || undefined, p_contact_name: f.name || undefined, p_channel: f.channel })
    setLink(`${location.origin}/claim/${tok}`); setCopied(false)
  }, 'Claim link ready')
  const msg = (l: string) => `Hi${f.name ? ` ${f.name}` : ''}, we’ve set up ${ev.title} on StallSpot for you, with your stalls and layout. Open this link, sign in (or sign up as an organizer) and it becomes your draft to check and publish: ${l}`
  return (
    <Card strong>
      <h2>Hand it over</h2>
      <p className="small">When the details, stalls, layout, UPI and refund terms look right, make a claim link and send it to the organizer. They sign in as an organizer, claim it, tick the permissions declaration and publish. The link works once and expires in 30 days.</p>
      <div className="grid">
        <Field label="Organizer’s name"><input maxLength={120} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Their email" hint="Optional, for your records"><input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="You’ll send it by"><select value={f.channel} onChange={e => setF({ ...f, channel: e.target.value })}><option value="whatsapp">WhatsApp</option><option value="email">Email</option><option value="phone">Phone / SMS</option></select></Field>
      </div>
      <Button variant="primary" busy={a.busy === 'claim'} onClick={make} style={{ alignSelf: 'flex-start' }}>Make a claim link</Button>
      <ErrorNote error={a.error} />
      {link && <Note tone="good">
        <p style={{ margin: 0, wordBreak: 'break-all' }}>{link}</p>
        <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
          <Button onClick={() => { void navigator.clipboard.writeText(msg(link)).then(() => setCopied(true)) }}>{copied ? 'Copied' : 'Copy message'}</Button>
          <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(msg(link))}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
          {f.email && <a className="btn" href={`mailto:${f.email}?subject=${encodeURIComponent(`${ev.title} is ready on StallSpot`)}&body=${encodeURIComponent(msg(link))}`}>Email it</a>}
        </div>
        <p className="small muted" style={{ margin: '6px 0 0' }}>This link is shown once. Make a new one if it’s lost; older links stop working when the event is claimed.</p>
      </Note>}
    </Card>
  )
}
