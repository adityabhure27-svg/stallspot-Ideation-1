import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LegalSettings } from './Legal'
import type { LegalInfo } from '../lib/legal'
import { supabase, type Tables } from '../lib/supabase'
import { must, rpc } from '../lib/api'
import { AdminCoupons } from './Plans'
import { EVENT, ORG, SUB, ago, label, money, publishedFirst, when } from '../lib/labels'
import { AdminHead, Badge, Button, Card, ConfirmButton, Empty, ErrorNote, Field, Loading, Note, Pills, StatusBadge, useAction, useAsync } from '../ui'

type Due = { n: number; label: string; to: string; hint?: string; warn?: string }
const DueGrid = ({ items }: { items: Due[] }) => (
  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
    {items.map(d => <Link key={d.label} to={d.to} className={`metric ${d.n > 0 ? 'metric-due' : 'metric-zero'}`}><span className="small muted">{d.label}</span><b>{d.n}</b>{d.warn && <Badge tone="bad">{d.warn}</Badge>}{d.hint && <span className="metric-hint">{d.hint}</span>}</Link>)}
  </div>
)
const Stat = ({ n, label, to, hint }: { n: number | string; label: string; to?: string; hint?: string }) => {
  const body = <><span className="small muted">{label}</span><b>{n}</b>{hint && <span className="metric-hint">{hint}</span>}</>
  return to ? <Link to={to} className="metric">{body}</Link> : <div className="metric">{body}</div>
}

/** Founders' home: everything that needs a person today, then the growth funnel and the marketplace, each linking to its page. */
export function AdminOverview() {
  const core = useAsync(async () => {
    const [orgs, evs, subs, books, help, leads, orders, reports, vendors, reqs] = await Promise.all([
      supabase.from('organizer_profiles').select('status'), supabase.from('events').select('status,listing_only'),
      supabase.from('organizer_subscriptions').select('status'), supabase.from('bookings').select('status'),
      supabase.from('assistance_requests').select('status'), supabase.from('vendor_leads').select('id', { count: 'exact', head: true }),
      supabase.from('plan_orders').select('status'), supabase.from('reports').select('status,created_at'),
      supabase.from('vendor_profiles').select('id', { count: 'exact', head: true }), supabase.from('booking_requests').select('id', { count: 'exact', head: true }),
    ])
    return { orgs: must(orgs), evs: must(evs), subs: must(subs), books: must(books), help: must(help), leads: leads.count ?? 0, orders: must(orders), reports: must(reports), vendors: vendors.count ?? 0, reqs: reqs.count ?? 0 }
  }, [])
  const grow = useAsync(async () => {
    const week = new Date(Date.now() - 7 * 864e5).toISOString()
    const [out, census, partners, asks, last] = await Promise.all([
      rpc('admin_outreach_overview', {}), rpc('admin_brand_census', {}), rpc('admin_partner_census', {}),
      supabase.from('audit_logs').select('id', { count: 'exact', head: true }).in('action', ['listing.claim_requested', 'listing.remove_requested']).gte('created_at', week),
      supabase.from('brand_prospects').select('last_checked').order('last_checked', { ascending: false }).limit(1),
    ])
    return { out: ((out ?? []) as unknown as OutreachRow[]), census: census as unknown as Census, partners: partners as unknown as PartnerCensus, asks: asks.count ?? 0, last: last.data?.[0]?.last_checked ?? null }
  }, [])
  const desk = useAsync(async () => (await rpc('admin_desk_counts', {})) as unknown as Record<string, number>, [])
  const d = core.data, g = grow.data
  const c = (a: { status: string }[], ...s: string[]) => a.filter(x => s.includes(x.status)).length
  const now = Date.now(), H = 36e5
  const openReports = d ? d.reports.filter(r => r.status === 'open' || r.status === 'acknowledged') : []
  const overdue = openReports.filter(r => (r.status === 'open' && now - new Date(r.created_at).getTime() > 24 * H) || now - new Date(r.created_at).getTime() > 15 * 24 * H).length
  const listed = g?.out.filter(r => r.listing_only) ?? []
  const sum = (rows: OutreachRow[], k: 'interested' | 'wants_help') => rows.reduce((n, r) => n + Number(r[k]), 0)
  const bs = g?.census?.by_status ?? {}
  const ps = g?.partners?.by_status ?? {}
  const platform: Due[] = d ? [
    { n: c(d.orgs, 'pending'), label: 'Organizers to approve', to: '/admin/organizers' },
    { n: c(d.orders, 'payment_submitted'), label: 'Plan payments to verify', to: '/admin/payments' },
    { n: openReports.length, label: 'Open reports', to: '/admin/reports', warn: overdue ? `${overdue} overdue` : undefined, hint: 'Acknowledge in 24\u00a0h' },
  ] : []
  const growth: Due[] = g ? [
    { n: sum(listed, 'wants_help'), label: 'Vendors asking for a call', to: '/admin/outreach', hint: 'Call them back' },
    { n: g.asks, label: 'Organizer claim or take-down asks', to: '/admin/outreach', hint: 'Last 7 days' },
    { n: g.out.filter(r => r.invite_status === 'draft').length, label: 'Claim links not sent yet', to: '/admin/outreach' },
    { n: g.census?.invites_ready ?? 0, label: 'Brand invites to send', to: '/admin/brands', hint: 'Gmail drafts or DMs' },
    { n: (bs.replied ?? 0) + (ps.replied ?? 0), label: 'Replies to answer', to: (bs.replied ?? 0) ? '/admin/brands' : '/admin/partners', hint: `${bs.replied ?? 0} brands · ${ps.replied ?? 0} organizers & venues` },
    { n: g.partners?.invites_ready ?? 0, label: 'Organizer & venue invites to send', to: '/admin/partners', hint: 'Review, edit, send' },
  ] : []
  const k = desk.data
  const support: Due[] = k ? [
    { n: k.tickets_open, label: 'Open support tickets', to: '/admin/support' },
    { n: k.tickets_due, label: 'Ticket follow-ups due', to: '/admin/support', hint: 'Filter: Follow-up due' },
    { n: k.leads_due, label: 'Sales follow-ups due', to: '/admin/sales' },
    { n: k.prepared_unclaimed, label: 'Prepared events not claimed', to: '/admin/setup', hint: 'Send or chase the claim link' },
  ] : []
  const due = [...platform, ...support, ...growth].reduce((n, x) => n + x.n, 0)
  return (
    <div className="page">
      <AdminHead section="Founders’ home" title="Today" action={<Button onClick={() => { core.reload(); grow.reload(); desk.reload() }}>Refresh</Button>}>
        {core.loading || grow.loading ? 'Counting…' : due ? `${due} ${due === 1 ? 'thing needs' : 'things need'} a founder. Each card opens the page where you act on it.` : 'Nothing waiting. Everything below is live from the database.'}
      </AdminHead>

      <section className="today-section" aria-labelledby="t-action">
        <h2 id="t-action">Needs action</h2>
        <p className="small muted" style={{ margin: 0 }}>Run the platform</p>
        <ErrorNote error={core.error} onRetry={core.reload} />
        {core.loading && !d ? <Loading /> : <DueGrid items={platform} />}
        <p className="small muted" style={{ margin: '6px 0 0' }}>Support &amp; sales</p>
        <ErrorNote error={desk.error} onRetry={desk.reload} />
        {desk.loading && !k ? <Loading /> : <DueGrid items={support} />}
        <p className="small muted" style={{ margin: '6px 0 0' }}>Growth &amp; marketing</p>
        <ErrorNote error={grow.error} onRetry={grow.reload} />
        {grow.loading && !g ? <Loading /> : <DueGrid items={growth} />}
      </section>

      <section className="today-section" aria-labelledby="t-brands">
        <h2 id="t-brands">Brand pipeline</h2>
        <p className="small muted" style={{ margin: 0 }}>Small brands found twice a day, invited by a founder, then joining as vendors or hosting their own pop-ups.{g?.last ? ` Last census update ${ago(g.last)}.` : ''}</p>
        {g?.census && <div className="funnel">
          <Stat n={g.census.total} label="Found" to="/admin/brands" hint={`${g.census.market} at markets · ${g.census.emerging} emerging`} />
          <Stat n={g.census.invites_ready} label="Invite ready" to="/admin/brands" />
          <Stat n={(bs.sent ?? 0) + (bs.replied ?? 0)} label="Invited" to="/admin/brands" />
          <Stat n={bs.replied ?? 0} label="Replied" to="/admin/brands" />
          <Stat n={g.census.joined} label="Joined StallSpot" to="/admin/brands" />
        </div>}
      </section>

      <section className="today-section" aria-labelledby="t-partners">
        <h2 id="t-partners">Organizer &amp; venue pipeline</h2>
        <p className="small muted" style={{ margin: 0 }}>Market organizers, venues that host stall markets and brands that run their own, found in the evening census and invited to list their markets.</p>
        {g?.partners && <div className="funnel">
          <Stat n={g.partners.total} label="Found" to="/admin/partners" hint={`${g.partners.organizer} organizers · ${g.partners.venue} venues · ${g.partners.brand_host} brand hosts`} />
          <Stat n={g.partners.invites_ready} label="Invite ready" to="/admin/partners" hint={`${g.partners.with_email} with email`} />
          <Stat n={(ps.sent ?? 0) + (ps.replied ?? 0)} label="Invited" to="/admin/partners" />
          <Stat n={ps.replied ?? 0} label="Replied" to="/admin/partners" />
          <Stat n={g.partners.joined} label="Joined StallSpot" to="/admin/partners" />
        </div>}
      </section>

      <section className="today-section" aria-labelledby="t-markets">
        <h2 id="t-markets">Market pipeline</h2>
        <p className="small muted" style={{ margin: 0 }}>Markets StallSpot lists from public pages, vendor demand on them, and organizers claiming them.</p>
        {g && <div className="funnel">
          <Stat n={listed.length} label="Listed by StallSpot" to="/admin/outreach" />
          <Stat n={sum(listed, 'interested')} label="Vendor “I want a stall” taps" to="/admin/outreach" />
          <Stat n={g.out.filter(r => r.invite_status && ['sent', 'opened'].includes(r.invite_status)).length} label="Claim links out" to="/admin/outreach" />
          <Stat n={g.out.filter(r => !r.listing_only).length} label="Claimed by organizers" to="/admin/outreach" />
        </div>}
      </section>

      <section className="today-section" aria-labelledby="t-market">
        <h2 id="t-market">Marketplace</h2>
        <p className="small muted" style={{ margin: 0 }}>Who is on StallSpot and what they are doing.</p>
        {d && <div className="funnel four">
          <Stat n={d.vendors} label="Vendors" />
          <Stat n={c(d.orgs, 'approved')} label="Approved organizers" to="/admin/organizers" />
          <Stat n={c(d.subs, 'active')} label="Active subscriptions" to="/admin/plans" />
          <Stat n={d.evs.filter(e => !e.listing_only && ['published', 'registration_closed', 'ongoing'].includes(e.status)).length} label="Live bookable events" />
          <Stat n={d.leads} label="Enquiries (all time)" />
          <Stat n={d.reqs} label="Stall requests (all time)" />
          <Stat n={c(d.books, 'confirmed')} label="Confirmed bookings" />
          <Stat n={c(d.help, 'new', 'acknowledged', 'assigned', 'in_progress')} label="Open event-assistance asks" hint="Handled by organizers" />
        </div>}
      </section>

      <section className="today-section" aria-labelledby="t-auto">
        <h2 id="t-auto">What runs on its own</h2>
        <Card>
          <dl className="kv">
            <dt>9:17 and 19:17</dt><dd>Census: new small brands every run, organizers, venues and brand hosts in the evening run; an invite drafted for each (never sent automatically)</dd>
            <dt>7:40 and 8:10</dt><dd>Market sweep (Buzz tracker), then listing sync, stall info, claim-link drafts for organizers</dd>
            <dt>8:41</dt><dd>Founder brief and health check of the site</dd>
            <dt>10:13</dt><dd>Daily reel drafted for approval</dd>
          </dl>
          <p className="small muted" style={{ marginTop: 8 }}>Anything that goes out to a person (emails, DMs, posts) waits for a founder. Admin oversees the platform; stall allocation and payment verification stay with each organizer.</p>
        </Card>
      </section>
    </div>
  )
}

export function AdminOrganizers() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [orgs, priv, subs, plans] = await Promise.all([
      supabase.from('organizer_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('organizer_private_details').select('*'),
      supabase.from('organizer_subscriptions').select('*').order('created_at', { ascending: false }),
      supabase.from('subscription_plans').select('*').eq('is_active', true).order('name'),
    ])
    return { orgs: must(orgs), priv: must(priv), subs: must(subs), plans: must(plans) }
  }, [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  return (
    <div className="page">
      <AdminHead section="Run the platform" title="Organizers">Approve new organizers, suspend if needed, and start their plan once StallSpot has their payment.</AdminHead>
      {data.orgs.length === 0 && <Empty title="No organizers yet." />}
      {data.orgs.map(o => <OrgRow key={o.id} o={o} p={data.priv.find(x => x.organizer_id === o.id)} subs={data.subs.filter(s => s.organizer_id === o.id)} plans={data.plans} onDone={reload} />)}
    </div>
  )
}
function OrgRow({ o, p, subs, plans, onDone }: { o: Tables<'organizer_profiles'>; p?: Tables<'organizer_private_details'>; subs: Tables<'organizer_subscriptions'>[]; plans: Tables<'subscription_plans'>[]; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [plan, setPlan] = useState('')
  const [note, setNote] = useState('')
  const a = useAction()
  const status = (s: Tables<'organizer_profiles'>['status'], ok: string) => a.run(s, () => rpc('admin_set_organizer_status', { p_organizer: o.id, p_status: s, p_reason: reason || undefined }), ok).then(onDone)
  const active = subs.find(s => s.status === 'active')
  return (
    <Card strong>
      <div className="row between"><div><h2>{o.display_name}</h2><p className="small muted">{o.city ?? '—'} · applied {ago(o.created_at)}</p></div><StatusBadge value={label(ORG, o.status)} /></div>
      {p && <dl className="kv"><dt>Legal name</dt><dd>{p.legal_name || '—'}</dd><dt>Phone</dt><dd>{p.contact_phone || '—'}</dd><dt>Email</dt><dd>{p.contact_email || '—'}</dd><dt>GST</dt><dd>{p.gst_number || '—'}</dd>{p.status_reason && <><dt>Last reason</dt><dd>{p.status_reason}</dd></>}</dl>}
      <div className="row">
        <input aria-label="Reason" placeholder="Reason (required to reject or suspend)" value={reason} onChange={e => setReason(e.target.value)} style={{ flex: '1 1 220px' }} />
        {o.status !== 'approved' && <Button variant="dark" busy={a.busy === 'approved'} onClick={() => status('approved', o.status === 'suspended' ? 'Reactivated' : 'Approved')}>{o.status === 'suspended' ? 'Reactivate' : 'Approve'}</Button>}
        {o.status === 'pending' && <Button variant="danger" busy={a.busy === 'rejected'} onClick={() => status('rejected', 'Rejected')}>Reject</Button>}
        {o.status === 'approved' && <ConfirmButton label="Suspend" confirm="Suspend this organizer?" busy={a.busy === 'suspended'} onConfirm={() => status('suspended', 'Suspended')} />}
      </div>
      <div className="note stack">
        <div className="row between"><span className="field-label">Subscription</span>{active ? <StatusBadge value={label(SUB, 'active')} /> : <Badge>None active</Badge>}</div>
        {active && <p className="small">{(active.plan_snapshot as { name?: string }).name} · {active.event_quota} events · until {when(active.ends_at)} · “{active.activation_note}”</p>}
        <div className="row">
          <select aria-label="Plan" value={plan} onChange={e => setPlan(e.target.value)} style={{ flex: '1 1 160px' }}><option value="">Choose plan</option>{plans.map(pl => <option key={pl.id} value={pl.id}>{pl.name} · {pl.event_quota} events · {pl.duration_days} days</option>)}</select>
          <input aria-label="How payment was confirmed" placeholder="How was payment confirmed?" value={note} onChange={e => setNote(e.target.value)} style={{ flex: '2 1 220px' }} />
          <Button disabled={!plan} busy={a.busy === 'sub'} onClick={() => a.run('sub', () => rpc('admin_activate_subscription', { p_organizer: o.id, p_plan: plan, p_note: note }), 'Subscription activated').then(onDone)}>Activate</Button>
        </div>
        <p className="small muted">No payment gateway is connected. Activation is manual and recorded in the audit log.</p>
      </div>
      <ErrorNote error={a.error} />
    </Card>
  )
}

export function AdminPlans() {
  const { data, error, loading, reload } = useAsync(async () => must(await supabase.from('subscription_plans').select('*').order('created_at')), [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  return (
    <div className="page">
      <AdminHead section="Business" title="Plans & coupons">Organizers buy published plans on their Plans &amp; billing page and pay StallSpot by UPI. A plan needs a price before it can be published.</AdminHead>
      <AdminCoupons plans={data} />
      <h2>Plans</h2>
      <PlanForm onDone={reload} />
      {data.length === 0 && <Empty title="No plans yet." />}
      {data.map(p => <PlanForm key={p.id} plan={p} onDone={reload} />)}
    </div>
  )
}
function PlanForm({ plan, onDone }: { plan?: Tables<'subscription_plans'>; onDone: () => void }) {
  const [f, setF] = useState({ name: plan?.name ?? '', description: plan?.description ?? '', price: plan?.price_amount?.toString() ?? '', days: plan?.duration_days?.toString() ?? '90', quota: plan?.event_quota?.toString() ?? '3', active: plan?.is_active ?? true })
  const a = useAction()
  const save = (e: FormEvent) => { e.preventDefault(); a.run('s', () => rpc('admin_upsert_plan', { p_id: plan?.id ?? (null as unknown as string), p_name: f.name, p_description: f.description, p_price: f.price ? +f.price : (null as unknown as number), p_duration_days: +f.days, p_event_quota: +f.quota, p_is_active: f.active }), 'Plan saved').then(ok => { if (ok) { if (!plan) setF({ ...f, name: '', description: '', price: '' }); onDone() } }) }
  return (
    <Card strong={!plan}><form className="stack" onSubmit={save}>
      <div className="row between"><h2>{plan ? plan.name : 'New plan'}</h2>{plan && <div className="row"><Badge tone={plan.is_published ? 'good' : 'neutral'}>{plan.is_published ? 'Published' : 'Draft'}</Badge><Badge>{money(plan.price_amount)}</Badge></div>}</div>
      <div className="grid">
        <Field label="Name"><input required minLength={2} maxLength={60} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Price (₹)" hint="Leave empty until approved"><input type="number" min={0} value={f.price} onChange={e => setF({ ...f, price: e.target.value })} /></Field>
        <Field label="Duration (days)"><input type="number" min={1} max={1095} required value={f.days} onChange={e => setF({ ...f, days: e.target.value })} /></Field>
        <Field label="Event limit"><input type="number" min={1} max={1000} required value={f.quota} onChange={e => setF({ ...f, quota: e.target.value })} /></Field>
      </div>
      <Field label="Description"><input maxLength={500} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
      <label className="row small"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} /> Active</label>
      <ErrorNote error={a.error} />
      <div className="row"><Button variant={plan ? 'default' : 'primary'} busy={a.busy === 's'}>{plan ? 'Save' : 'Create plan'}</Button>
        {plan && <Button type="button" busy={a.busy === 'p'} onClick={() => a.run('p', () => rpc('admin_publish_plan', { p_id: plan.id, p_publish: !plan.is_published }), plan.is_published ? 'Unpublished' : 'Published').then(onDone)}>{plan.is_published ? 'Unpublish' : 'Publish'}</Button>}</div>
    </form></Card>
  )
}

export function AdminAudit() {
  const [q, setQ] = useState('')
  const { data: res, error, loading, reload } = useAsync(async () => {
    const [logs, team] = await Promise.all([supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300), supabase.from('team_members').select('user_id,employee_code,full_name')])
    const ids: Record<string, string> = {}
    for (const t of team.data ?? []) if (t.user_id) ids[t.user_id] = `${t.employee_code} ${t.full_name.split(' ')[0]}`
    return { logs: must(logs), ids }
  }, [])
  if (loading && !res) return <div className="page"><Loading /></div>
  if (error || !res) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const data = res.logs
  const who = (l: (typeof data)[number]) => (l.actor_id && res.ids[l.actor_id]) || l.actor_role || ''
  const list = data.filter(l => !q || `${l.action} ${l.entity_type} ${l.reason ?? ''} ${who(l)}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="page">
      <AdminHead section="System" title="Audit log" action={<Button onClick={reload}>Refresh</Button>}>Every admin and organizer action, newest first. Team members’ actions show their ID.</AdminHead>
      <Field label="Filter"><input value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. payment, allocation, SS-FND-001" /></Field>
      <div className="scroll"><table className="t"><thead><tr><th>When</th><th>Action</th><th>Change</th><th>Actor</th><th>Reason</th></tr></thead><tbody>
        {list.map(l => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{ago(l.created_at)}</td><td>{l.action}</td><td>{l.from_state ?? ''}{l.to_state ? ` → ${l.to_state}` : ''}</td><td style={{ whiteSpace: 'nowrap' }}>{who(l)}</td><td>{l.reason ?? ''}</td></tr>)}
      </tbody></table></div>
      {list.length === 0 && <Empty title="No entries." />}
      <p className="small muted">Showing the latest {data.length} entries. Status words like {label(EVENT, 'published')[0].toLowerCase()} are recorded as stored.</p>
    </div>
  )
}

export function AdminSettings() {
  const { data, error, loading, reload } = useAsync(async () => must(await supabase.from('platform_settings').select('*').order('key')), [])
  const a = useAction()
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  return (
    <div className="page">
      <AdminHead section="System" title="Settings">Platform switches and limits, where organizers pay StallSpot, and the legal details shown on every page.</AdminHead>
      <ErrorNote error={a.error} />
      <LegalSettings value={data.find(s => s.key === 'legal')?.value as LegalInfo | undefined} onDone={reload} />
      <PlatformPayment value={data.find(s => s.key === 'platform_payment')?.value as PayTo | undefined} onDone={reload} />
      {data.filter(s => s.key !== 'platform_payment' && s.key !== 'legal').map(s => {
        const isBool = typeof s.value === 'boolean'
        return (
          <Card key={s.key}><div className="row between">
            <div><strong>{s.key.replace(/_/g, ' ')}</strong><p className="small muted">{s.description}</p></div>
            {isBool ? <Button busy={a.busy === s.key} onClick={() => a.run(s.key, () => rpc('admin_set_setting', { p_key: s.key, p_value: !s.value }), 'Setting saved').then(reload)}>{s.value ? 'On' : 'Off'}</Button>
              : <form className="row" onSubmit={e => { e.preventDefault(); const v = Number((e.currentTarget.elements.namedItem('v') as HTMLInputElement).value); a.run(s.key, () => rpc('admin_set_setting', { p_key: s.key, p_value: v }), 'Setting saved').then(reload) }}>
                  <input name="v" type="number" min={1} defaultValue={String(s.value)} aria-label={s.key} style={{ width: 100 }} /><Button busy={a.busy === s.key}>Save</Button></form>}
          </div></Card>
        )
      })}
    </div>
  )
}

type PayTo = { upi_id: string | null; payee_name: string | null; instructions: string | null }
function PlatformPayment({ value, onDone }: { value?: PayTo; onDone: () => void }) {
  const [f, setF] = useState({ upi: value?.upi_id ?? '', payee: value?.payee_name ?? 'StallSpot', instructions: value?.instructions ?? '' })
  const a = useAction()
  const save = (e: FormEvent) => { e.preventDefault(); a.run('pp', () => rpc('admin_set_setting', { p_key: 'platform_payment', p_value: { upi_id: f.upi.trim() || null, payee_name: f.payee.trim() || 'StallSpot', instructions: f.instructions.trim() || null } }), 'Payment details saved').then(onDone) }
  return (
    <Card strong><form className="stack" onSubmit={save}>
      <h2>Where organizers pay StallSpot</h2>
      <p className="small muted">Shown on the organizer’s Plans &amp; billing page when they buy a plan.</p>
      {!value?.upi_id && <Note tone="warn">No UPI ID yet: organizers can’t pay for plans until one is set.</Note>}
      <div className="grid">
        <Field label="UPI ID"><input value={f.upi} maxLength={80} pattern="[A-Za-z0-9._\-]{2,}@[A-Za-z0-9.\-]{2,}" onChange={e => setF({ ...f, upi: e.target.value })} placeholder="name@bank" /></Field>
        <Field label="Payee name"><input value={f.payee} maxLength={80} onChange={e => setF({ ...f, payee: e.target.value })} /></Field>
      </div>
      <Field label="Instructions"><textarea rows={2} maxLength={400} value={f.instructions} onChange={e => setF({ ...f, instructions: e.target.value })} /></Field>
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 'pp'} style={{ alignSelf: 'flex-start' }}>Save payment details</Button>
    </form></Card>
  )
}

/* ---------------- StallSpot family: Originals and Community groups ---------------- */
export function AdminFamily() {
  const [q, setQ] = useState('')
  const evs = useAsync(async () => must(await supabase.from('events').select('id,title,slug,city,status,is_original,starts_at,ends_at,timezone')
    .in('status', ['draft', 'published', 'registration_closed', 'ongoing']).ilike('title', `%${q.replace(/[%_]/g, '')}%`).order('is_original', { ascending: false }).order('starts_at', { ascending: true }).limit(8)), [q])
  const groups = useAsync(async () => must(await supabase.from('community_groups').select('*').order('is_active', { ascending: false }).order('city').order('sort_order')), [])
  const a = useAction()
  const empty = { name: '', city: '', audience: 'everyone', link: '', moderator: '' }
  const [g, setG] = useState(empty)
  const add = (e: FormEvent) => { e.preventDefault(); a.run('add', () => rpc('admin_save_community_group', { p: g }), 'Group added').then(ok => { if (ok) { setG(empty); groups.reload() } }) }
  return (
    <div className="page">
      <AdminHead section="Growth & marketing" title="Originals & community">Mark events as StallSpot Originals and manage the community groups shown on StallSpot family.</AdminHead>
      <Card>
        <h2>Originals</h2>
        <p className="small muted">Events StallSpot runs. Marking one shows the <em>StallSpot Original</em> badge and puts it in the Originals filter. Only admins can do this.</p>
        <Field label="Find an event"><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Event name" /></Field>
        <ErrorNote error={evs.error} onRetry={evs.reload} />
        {evs.data?.length === 0 && <Empty title="No matching events." />}
        {evs.data?.map(ev => (
          <div key={ev.id} className="list-item">
            <div className="stack" style={{ gap: 2 }}><Link to={`/e/${ev.slug}`}><strong>{ev.title}</strong></Link><span className="small muted">{when(ev.starts_at, ev.ends_at, ev.timezone)}{ev.city ? ` · ${ev.city}` : ''} · {label(EVENT, ev.status)[0]}</span></div>
            <Button variant={ev.is_original ? 'ghost' : 'dark'} busy={a.busy === ev.id} onClick={() => a.run(ev.id, () => rpc('admin_set_original', { p_event: ev.id, p_on: !ev.is_original }), ev.is_original ? 'No longer an Original' : 'Marked as a StallSpot Original').then(evs.reload)}>
              {ev.is_original ? 'Remove Original' : 'Mark as Original'}</Button>
          </div>))}
      </Card>
      <Card>
        <h2>Community groups</h2>
        <p className="small muted">WhatsApp groups and channels listed on StallSpot Community. Members see links only after signing in. Every group needs a named moderator.</p>
        <form className="stack" onSubmit={add}>
          <div className="grid">
            <Field label="Group name"><input required minLength={3} maxLength={80} value={g.name} onChange={e => setG({ ...g, name: e.target.value })} placeholder="Pune vendors" /></Field>
            <Field label="City" hint="Leave empty for all of India."><input maxLength={60} value={g.city} onChange={e => setG({ ...g, city: e.target.value })} /></Field>
            <Field label="Who it's for"><select value={g.audience} onChange={e => setG({ ...g, audience: e.target.value })}><option value="everyone">Everyone</option><option value="vendors">Vendors</option><option value="organizers">Organizers</option></select></Field>
            <Field label="WhatsApp link" hint="chat.whatsapp.com/… or whatsapp.com/channel/…"><input required type="url" maxLength={200} value={g.link} onChange={e => setG({ ...g, link: e.target.value })} /></Field>
            <Field label="Moderator"><input required minLength={2} maxLength={80} value={g.moderator} onChange={e => setG({ ...g, moderator: e.target.value })} /></Field>
          </div>
          <Button variant="primary" busy={a.busy === 'add'} style={{ alignSelf: 'flex-start' }}>Add group</Button>
        </form>
        <ErrorNote error={a.error ?? groups.error} />
        {groups.data?.map(x => (
          <div key={x.id} className="list-item">
            <div className="stack" style={{ gap: 2 }}><strong>{x.name}</strong><span className="small muted">{x.city ?? 'All of India'} · {x.audience} · {x.moderator}</span></div>
            <div className="row">{!x.is_active && <Badge>Retired</Badge>}
              <Button busy={a.busy === x.id} onClick={() => a.run(x.id, () => rpc('admin_save_community_group', { p: { id: x.id, is_active: !x.is_active } }), x.is_active ? 'Group retired' : 'Group restored').then(groups.reload)}>{x.is_active ? 'Retire' : 'Restore'}</Button></div>
          </div>))}
      </Card>
    </div>
  )
}

/* ---------------- outreach: listed markets & organizer invites ---------------- */
type OutreachRow = { event_id: string; slug: string; title: string; city: string | null; starts_at: string | null; listing_only: boolean; external_url: string | null; interested: number; wants_help: number
  invite_id: string | null; invite_status: string | null; contact_name: string | null; contact_email: string | null; channel: string | null; invite_created_at: string | null; invites: number }
const INVITE: Record<string, [string, 'neutral' | 'info' | 'warn' | 'good' | 'bad' | 'brand']> = {
  draft: ['Link made, not sent', 'warn'], sent: ['Sent', 'info'], opened: ['Opened', 'brand'], watching: ['Watching insights', 'info'], claimed: ['Hosting on StallSpot', 'good'], declined: ['Said no · removed', 'bad'], opted_out: ['Opted out', 'bad'], expired: ['Expired', 'neutral'],
}

/** Markets StallSpot listed from organizers' public pages, the vendors who want stalls there, and invites to claim them. */
export function AdminOutreach() {
  const rows = useAsync(async () => ((await rpc('admin_outreach_overview', {})) ?? []) as unknown as OutreachRow[], [])
  const asks = useAsync(async () => must(await supabase.from('audit_logs').select('id,action,event_id,reason,created_at').in('action', ['listing.claim_requested', 'listing.remove_requested']).order('created_at', { ascending: false }).limit(20)), [])
  const a = useAction()
  const [show, setShow] = useState<'listed' | 'claimed'>('listed')
  const empty = { title: '', city: '', venue_name: '', starts_at: '', ends_at: '', external_url: '' }
  const [m, setM] = useState(empty)
  const add = (e: FormEvent) => { e.preventDefault(); a.run('add', () => rpc('admin_upsert_listed_market', { p: { ...m, starts_at: new Date(m.starts_at).toISOString(), ends_at: m.ends_at ? new Date(m.ends_at).toISOString() : null } }), 'Market listed').then(ok => { if (ok) { setM(empty); rows.reload() } }) }
  const list = publishedFirst((rows.data ?? []).filter(r => (show === 'listed') === r.listing_only))
  const want = (rows.data ?? []).filter(r => r.listing_only).reduce((n, r) => n + Number(r.interested), 0)
  const title = (id: string | null) => rows.data?.find(r => r.event_id === id)?.title ?? 'A listing'
  return (
    <div className="page">
      <AdminHead section="Growth & marketing" title="Markets" />
      <p className="small muted">Markets listed from organizers’ public pages (“Listed by StallSpot”). Vendors tap “I want a stall here”; invite the organizer with a private claim link to bring the market onto StallSpot. Invites are sent by a founder, never automatically. <Link to="/help#listed">How listing works</Link></p>
      {rows.data && <div className="row"><Badge tone="info">{rows.data.filter(r => r.listing_only).length} listed</Badge><Badge tone="good">{rows.data.filter(r => !r.listing_only).length} claimed</Badge><Badge tone="brand">{want} vendor taps</Badge><Badge tone="warn">{(rows.data ?? []).reduce((n, r) => n + Number(r.wants_help), 0)} call requests</Badge></div>}
      {asks.data && asks.data.length > 0 && <Card>
        <h2>Requests from organizers</h2>
        {asks.data.map(x => <div key={x.id} className="list-item"><div className="stack" style={{ gap: 2 }}><strong>{x.action === 'listing.claim_requested' ? 'Wants to claim' : 'Wants it taken down'} · {title(x.event_id)}</strong><span className="small muted">{x.reason} · {ago(x.created_at)}</span></div></div>)}
        <p className="small muted">Check it’s really the organizer (reply from their published email or phone), then make a claim link below or remove the listing.</p>
      </Card>}
      <Card>
        <div className="row between"><h2>Markets</h2><Pills label="Show" value={show} onChange={setShow} options={[['listed', 'Listed'], ['claimed', 'Claimed']]} /></div>
        <ErrorNote error={rows.error ?? a.error} onRetry={rows.reload} />
        {rows.loading && !rows.data && <Loading />}
        {rows.data && list.length === 0 && <Empty title={show === 'listed' ? 'No listed markets yet.' : 'No claimed markets yet.'} />}
        {list.map(r => <OutreachItem key={r.event_id} r={r} onDone={rows.reload} />)}
      </Card>
      <Card>
        <h2>List a market</h2>
        <p className="small muted">Public facts only: name, dates, place and the organizer’s own https page. No photos or text copied from their page.</p>
        <form className="stack" onSubmit={add}>
          <div className="grid">
            <Field label="Market name"><input required minLength={3} maxLength={120} value={m.title} onChange={e => setM({ ...m, title: e.target.value })} /></Field>
            <Field label="City"><input required maxLength={60} value={m.city} onChange={e => setM({ ...m, city: e.target.value })} /></Field>
            <Field label="Venue"><input maxLength={120} value={m.venue_name} onChange={e => setM({ ...m, venue_name: e.target.value })} /></Field>
            <Field label="Organizer’s page" hint="Their website, Instagram or ticket page (https)"><input required type="url" pattern="https://.*" maxLength={300} value={m.external_url} onChange={e => setM({ ...m, external_url: e.target.value })} /></Field>
            <Field label="Starts"><input required type="datetime-local" value={m.starts_at} onChange={e => setM({ ...m, starts_at: e.target.value })} /></Field>
            <Field label="Ends (optional)"><input type="datetime-local" value={m.ends_at} onChange={e => setM({ ...m, ends_at: e.target.value })} /></Field>
          </div>
          <Button variant="primary" busy={a.busy === 'add'} style={{ alignSelf: 'flex-start' }}>List market</Button>
        </form>
      </Card>
    </div>
  )
}

function OutreachItem({ r, onDone }: { r: OutreachRow; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [who, setWho] = useState(false)
  const [c, setC] = useState({ name: '', email: '', channel: 'email' })
  const [link, setLink] = useState('')
  const a = useAction()
  const st = r.invite_status ? INVITE[r.invite_status] ?? [r.invite_status, 'neutral'] : null
  const make = (e: FormEvent) => { e.preventDefault(); a.run('make', async () => {
    const tok = await rpc('admin_create_claim_invite', { p_event: r.event_id, p_contact_email: c.email || undefined, p_contact_name: c.name || undefined, p_channel: c.channel })
    setLink(`${location.origin}/claim/${tok}`); onDone()
  }, 'Claim link made: copy it now, it isn’t shown again') }
  const n = Number(r.interested)
  const draft = link && `Hi${c.name ? ` ${c.name}` : ''},\n\nI’m Adhi from StallSpot (stallspot.in), a free way for vendors in India to find markets and request stalls. We listed ${r.title} so vendors can find it${n > 0 ? `, and ${n} vendor${n === 1 ? '' : 's'} already asked for a stall there` : ''}.\n\nYou can claim it here and take stall requests and UPI payments directly, with no commission. Your first event is free:\n${link}\n\nNot interested? The same page has a “don’t contact me again” button, or just reply and I’ll remove the listing.\n\nAdhi, StallSpot`
  const copy = (t: string) => void navigator.clipboard?.writeText(t)
  return (
    <div className="list-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      <div className="row between">
        <div className="stack" style={{ gap: 2 }}><Link to={`/e/${r.slug}`}><strong>{r.title}</strong></Link>
          <span className="small muted">{[r.city, r.starts_at ? when(r.starts_at, null, 'Asia/Kolkata') : null].filter(Boolean).join(' · ')} · {n} want a stall{r.invites > 0 ? ` · ${r.invites} invite${Number(r.invites) === 1 ? '' : 's'}` : ''}</span>
          {r.contact_name || r.contact_email ? <span className="small">{[r.contact_name, r.contact_email, r.channel].filter(Boolean).join(' · ')}</span> : null}</div>
        {st && <StatusBadge value={st} />}
      </div>
      {r.listing_only && <div className="row">
        {r.invite_id && r.invite_status === 'draft' && <Button busy={a.busy === 'sent'} onClick={() => a.run('sent', () => rpc('admin_set_invite_status', { p_invite: r.invite_id!, p_status: 'sent' }), 'Marked as sent').then(onDone)}>Mark sent</Button>}
        {!open && !link && <Button variant="dark" onClick={() => setOpen(true)}>{r.invite_id ? 'New claim link' : 'Invite organizer'}</Button>}
        {r.external_url && <a className="btn btn-ghost" href={r.external_url} target="_blank" rel="noopener noreferrer nofollow">Their page</a>}
        {n > 0 && <Button variant="ghost" onClick={() => setWho(!who)}>{who ? 'Hide vendors' : `Vendors (${n}${Number(r.wants_help) ? `, ${r.wants_help} asked for a call` : ''})`}</Button>}
        <ConfirmButton label="Remove listing" busy={a.busy === 'unlist'} confirm="Take it down? It leaves Explore and open claim links stop working." onConfirm={() => void a.run('unlist', () => rpc('admin_unlist_market', { p_event: r.event_id }), 'Listing removed').then(onDone)} />
      </div>}
      {who && <ListingVendors eventId={r.event_id} />}
      {open && !link && <form className="stack" onSubmit={make}>
        <div className="grid">
          <Field label="Contact name (optional)"><input maxLength={120} value={c.name} onChange={e => setC({ ...c, name: e.target.value })} /></Field>
          <Field label="Business email (optional)" hint="Only a published business address"><input type="email" maxLength={160} value={c.email} onChange={e => setC({ ...c, email: e.target.value })} /></Field>
          <Field label="Sent by"><select value={c.channel} onChange={e => setC({ ...c, channel: e.target.value })}><option value="email">Email</option><option value="instagram">Instagram DM</option><option value="whatsapp">WhatsApp</option><option value="in_person">In person</option><option value="other">Other</option></select></Field>
        </div>
        <div className="row"><Button variant="primary" busy={a.busy === 'make'}>Make claim link</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>}
      {link && <Note tone="good"><strong>Claim link (shown once).</strong> Send it from your own email or DM, then tap Mark sent.
        <div className="row" style={{ marginTop: 8 }}><Button onClick={() => copy(link)}>Copy link</Button><Button onClick={() => copy(draft)}>Copy message</Button>
          {c.email && <a className="btn" href={`mailto:${c.email}?subject=${encodeURIComponent(`${r.title} on StallSpot`)}&body=${encodeURIComponent(draft)}`}>Open in email</a>}</div></Note>}
      <ErrorNote error={a.error} />
    </div>
  )
}

/** Vendors interested in a listed market. "Request a call" = a founder calls the vendor. Their details stay with StallSpot; organizers only ever get the count. */
function ListingVendors({ eventId }: { eventId: string }) {
  const q = useAsync(async () => ((await rpc('admin_listing_vendors', { p_event: eventId })) ?? []), [eventId])
  if (q.loading && !q.data) return <Loading />
  return (
    <div className="stack" style={{ gap: 4 }}>
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.data?.map(v => <div key={v.lead_id} className="small row between" style={{ flexWrap: 'wrap' }}>
        <span><Link to={`/v/${v.handle}`}><strong>{v.business_name}</strong></Link>{v.category ? ` · ${v.category}` : ''}{v.city ? ` · ${v.city}` : ''}{v.note ? ` · “${v.note}”` : ''}</span>
        <span>{v.wants_help ? <>{v.phone ? <a href={`tel:${v.phone}`}>{v.phone}</a> : 'No phone'} · <Badge tone="warn">Call requested</Badge></> : <Badge>Interested</Badge>}</span></div>)}
      <p className="caption">Share these details only with this market’s organizer, to ask for stalls. Vendors agreed to that when they tapped.</p>
    </div>
  )
}

/* ---------------- brand census: small brands selling at flea markets, with invites ready ---------------- */
type Census = { total: number; market: number; emerging: number; this_week: number; today: number; invites_ready: number; joined: number; by_status: Record<string, number>; by_city: { city: string; n: number }[]; by_category: { category: string; n: number }[] }
const BRAND: Record<string, [string, 'neutral' | 'info' | 'warn' | 'good' | 'bad' | 'brand']> = {
  new: ['Found', 'neutral'], no_contact: ['DM ready', 'warn'], drafted: ['Email drafted', 'warn'], sent: ['Invited', 'info'], replied: ['Replied', 'brand'], joined: ['Joined', 'good'], opted_out: ['Opted out', 'bad'], skip: ['Skipped', 'neutral'],
}
/** Small brands seen selling at flea markets (found daily from public pages), with an invite ready for each. */
export function AdminBrands() {
  const census = useAsync(async () => (await rpc('admin_brand_census', {})) as unknown as Census, [])
  const [st, setSt] = useState('')
  const [stage, setStage] = useState('')
  const [city, setCity] = useState('')
  const [q, setQ] = useState('')
  const rows = useAsync(async () => {
    let r = supabase.from('brand_prospects').select('*').order('first_seen', { ascending: false }).order('name').limit(200)
    if (st) r = r.eq('status', st)
    if (stage) r = r.eq('stage', stage)
    if (city) r = r.eq('city', city)
    if (q.trim()) r = r.or(`name.ilike.%${q.trim().replace(/[%,()]/g, '')}%,category.ilike.%${q.trim().replace(/[%,()]/g, '')}%`)
    return must(await r)
  }, [st, stage, city, q])
  const a = useAction()
  const c = census.data
  const setStatus = (id: string, s: string) => a.run(id + s, () => rpc('admin_set_brand_status', { p_id: id, p_status: s }), 'Updated').then(() => { rows.reload(); census.reload() })
  return (
    <div className="page">
      <AdminHead section="Growth & marketing" title="Brands" />
      <p className="small muted">Small brands found twice a day from public pages: brands that sell at flea markets and emerging brands not at markets yet (market vendor lists, articles, brand sites, public Instagram profiles that come up in search). Each has an invite ready to join StallSpot as a vendor or host their own pop-up. Check and edit it here, then send it yourself from your email or Instagram. Also in the Buzz tracker (Brands tab).</p>
      <ErrorNote error={census.error} onRetry={census.reload} />
      {c && <div className="stat-row">
        {[['Brands found', c.total], ['Sell at markets', c.market], ['Emerging', c.emerging], ['New this week', c.this_week], ['Invites ready', c.invites_ready], ['Invited', (c.by_status.sent ?? 0) + (c.by_status.replied ?? 0)], ['Joined StallSpot', c.joined]].map(([l, n]) => (
          <Card key={String(l)}><span className="small muted">{l}</span><strong style={{ fontSize: 28 }}>{n}</strong></Card>))}
      </div>}
      {c && c.by_city.length > 0 && <Card><h2>Where they are</h2><div className="row" style={{ flexWrap: 'wrap' }}>
        {c.by_city.map(x => <button key={x.city} type="button" className={`pill ${city === x.city ? 'on' : ''}`} aria-pressed={city === x.city} onClick={() => setCity(city === x.city ? '' : x.city)}>{x.city} · {x.n}</button>)}</div>
        <p className="small muted" style={{ marginTop: 8 }}>Top categories: {c.by_category.map(x => `${x.category} (${x.n})`).join(', ') || 'none yet'}</p></Card>}
      <Card>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <input type="search" aria-label="Search brands" placeholder="Search brand or category" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
          <select aria-label="Stage" value={stage} onChange={e => setStage(e.target.value)}><option value="">Markets + emerging</option><option value="market">Sell at markets</option><option value="emerging">Emerging brands</option></select>
          <select aria-label="Status" value={st} onChange={e => setSt(e.target.value)}><option value="">All statuses</option>{Object.entries(BRAND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <ErrorNote error={rows.error ?? a.error} onRetry={rows.reload} />
        {rows.loading && !rows.data && <Loading />}
        {rows.data && rows.data.length === 0 && <Empty title="No brands yet.">The daily brand census adds them each morning.</Empty>}
        {rows.data?.map(b => {
          const s = BRAND[b.status] ?? [b.status, 'neutral' as const]
          return (
            <details key={b.id} className="list-item" style={{ display: 'block' }}>
              <summary className="row between" style={{ cursor: 'pointer', minHeight: 44 }}>
                <span className="stack" style={{ gap: 2 }}><strong>{b.name}</strong><span className="small muted">{[b.stage === 'emerging' ? 'Emerging' : 'At markets', b.category, b.city, b.seen_at].filter(Boolean).join(' · ')}</span></span>
                <StatusBadge value={s} />
              </summary>
              <div className="stack" style={{ gap: 8, marginTop: 8 }}>
                <span className="small">{[b.instagram ? `@${b.instagram}` : null, b.email, b.phone].filter(Boolean).join(' · ') || 'No contact published'}</span>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {b.instagram && <a className="btn btn-ghost" href={`https://www.instagram.com/${b.instagram}/`} target="_blank" rel="noopener noreferrer nofollow">Instagram</a>}
                  {b.website && <a className="btn btn-ghost" href={b.website} target="_blank" rel="noopener noreferrer nofollow">Website</a>}
                  {b.contact_source && <a className="btn btn-ghost" href={b.contact_source} target="_blank" rel="noopener noreferrer nofollow">Where we found them</a>}
                </div>
                {b.invite_body && b.status !== 'opted_out' && <InviteEditor list="brand" id={b.id} email={b.email} subject={b.invite_subject} body={b.invite_body} edited={b.invite_edited_at} fallbackSubject="Your brand on StallSpot" onSaved={rows.reload} />}
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {['sent', 'replied', 'joined', 'skip', 'opted_out'].filter(k => k !== b.status).map(k => <Button key={k} variant="ghost" busy={a.busy === b.id + k} onClick={() => void setStatus(b.id, k)}>Mark {BRAND[k][0].toLowerCase()}</Button>)}
                </div>
              </div>
            </details>)
        })}
      </Card>
    </div>
  )
}

/** Review and edit an invite before a founder sends it (email or DM). Edits must keep the opt-out line. */
function InviteEditor({ list, id, email, subject, body, edited, fallbackSubject, onSaved }: { list: 'brand' | 'partner'; id: string; email: string | null; subject: string | null; body: string; edited: string | null; fallbackSubject: string; onSaved: () => void }) {
  const [editing, setEditing] = useState(false)
  const [d, setD] = useState({ subject: subject ?? '', body })
  const a = useAction()
  const copy = (t: string) => void navigator.clipboard?.writeText(t)
  const save = (e: FormEvent) => { e.preventDefault(); a.run('save', () => rpc('admin_edit_invite', { p_kind: list, p_id: id, p_subject: d.subject, p_body: d.body }), 'Invite saved').then(ok => { if (ok) { setEditing(false); onSaved() } }) }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <p className="field-label">{email ? 'Invite email' : 'Invite message to paste in a DM'}{subject && !editing ? `: ${subject}` : ''}{edited ? ` · edited ${ago(edited)}` : ''}</p>
      {!editing && <p className="small" style={{ whiteSpace: 'pre-line', margin: 0 }}>{body}</p>}
      {editing && <form className="stack" onSubmit={save}>
        {email && <Field label="Subject"><input maxLength={200} value={d.subject} onChange={e => setD({ ...d, subject: e.target.value })} /></Field>}
        <Field label="Message" hint="Keep it true to the app, and keep the opt-out line at the end"><textarea rows={10} minLength={20} maxLength={2000} required value={d.body} onChange={e => setD({ ...d, body: e.target.value })} /></Field>
        <div className="row"><Button variant="primary" busy={a.busy === 'save'}>Save invite</Button><Button type="button" variant="ghost" onClick={() => { setD({ subject: subject ?? '', body }); setEditing(false) }}>Cancel</Button></div>
      </form>}
      {!editing && <div className="row" style={{ flexWrap: 'wrap' }}>
        <Button variant="ghost" onClick={() => setEditing(true)}>Edit</Button>
        <Button onClick={() => copy(body)}>Copy message</Button>
        {email && <a className="btn" href={`mailto:${email}?subject=${encodeURIComponent(subject ?? fallbackSubject)}&body=${encodeURIComponent(body)}`}>Open in email</a>}
      </div>}
      {email && !editing && <p className="caption">Open in email uses this text. A Gmail draft made earlier keeps the old text if you edit here.</p>}
      <ErrorNote error={a.error} />
    </div>
  )
}

/* ---------------- organizers, venues and brands that host stall events ---------------- */
type PartnerCensus = { total: number; organizer: number; venue: number; brand_host: number; this_week: number; invites_ready: number; with_email: number; joined: number; by_status: Record<string, number>; by_city: { city: string; n: number }[] }
const KIND: Record<string, string> = { organizer: 'Organizer', venue: 'Venue', brand_host: 'Brand that hosts' }
/** Market organizers, venues and brands that host stall events (found from public pages), each with an invite to review. */
export function AdminPartners() {
  const census = useAsync(async () => (await rpc('admin_partner_census', {})) as unknown as PartnerCensus, [])
  const [st, setSt] = useState('')
  const [kind, setKind] = useState('')
  const [city, setCity] = useState('')
  const [q, setQ] = useState('')
  const rows = useAsync(async () => {
    let r = supabase.from('partner_prospects').select('*').order('first_seen', { ascending: false }).order('name').limit(200)
    if (st) r = r.eq('status', st)
    if (kind) r = r.eq('kind', kind)
    if (city) r = r.eq('city', city)
    if (q.trim()) r = r.or(`name.ilike.%${q.trim().replace(/[%,()]/g, '')}%,what.ilike.%${q.trim().replace(/[%,()]/g, '')}%`)
    return must(await r)
  }, [st, kind, city, q])
  const a = useAction()
  const c = census.data
  const setStatus = (id: string, s: string) => a.run(id + s, () => rpc('admin_set_partner_status', { p_id: id, p_status: s }), 'Updated').then(() => { rows.reload(); census.reload() })
  return (
    <div className="page">
      <AdminHead section="Growth & marketing" title="Organizer & venue leads" />
      <p className="small muted">Market organizers, venues that host stall markets, and brands that run their own stall events, found once a day from public pages. Each has an invite to list their markets on StallSpot. Check and edit it here, then send it yourself; nothing is sent automatically. Markets they run are in Markets and the Buzz tracker.</p>
      <ErrorNote error={census.error} onRetry={census.reload} />
      {c && <div className="stat-row">
        {[['Found', c.total], ['Organizers', c.organizer], ['Venues', c.venue], ['Brands that host', c.brand_host], ['Invites ready', c.invites_ready], ['Invited', (c.by_status.sent ?? 0) + (c.by_status.replied ?? 0)], ['Joined StallSpot', c.joined]].map(([l, n]) => (
          <Card key={String(l)}><span className="small muted">{l}</span><strong style={{ fontSize: 28 }}>{n}</strong></Card>))}
      </div>}
      {c && c.by_city.length > 0 && <Card><h2>Where they are</h2><div className="row" style={{ flexWrap: 'wrap' }}>
        {c.by_city.map(x => <button key={x.city} type="button" className={`pill ${city === x.city ? 'on' : ''}`} aria-pressed={city === x.city} onClick={() => setCity(city === x.city ? '' : x.city)}>{x.city} · {x.n}</button>)}</div></Card>}
      <Card>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <input type="search" aria-label="Search organizers and venues" placeholder="Search name or market" value={q} onChange={e => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
          <select aria-label="Type" value={kind} onChange={e => setKind(e.target.value)}><option value="">All types</option>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select aria-label="Status" value={st} onChange={e => setSt(e.target.value)}><option value="">All statuses</option>{Object.entries(BRAND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <ErrorNote error={rows.error ?? a.error} onRetry={rows.reload} />
        {rows.loading && !rows.data && <Loading />}
        {rows.data && rows.data.length === 0 && <Empty title="No organizers or venues yet.">The daily census adds them.</Empty>}
        {rows.data?.map(p => {
          const s = BRAND[p.status] ?? [p.status, 'neutral' as const]
          return (
            <details key={p.id} className="list-item" style={{ display: 'block' }}>
              <summary className="row between" style={{ cursor: 'pointer', minHeight: 44 }}>
                <span className="stack" style={{ gap: 2 }}><strong>{p.name}</strong><span className="small muted">{[KIND[p.kind] ?? p.kind, p.city, p.what].filter(Boolean).join(' · ')}</span></span>
                <StatusBadge value={s} />
              </summary>
              <div className="stack" style={{ gap: 8, marginTop: 8 }}>
                <span className="small">{[p.instagram ? `@${p.instagram}` : null, p.email, p.phone].filter(Boolean).join(' · ') || 'No contact published'}</span>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {p.instagram && <a className="btn btn-ghost" href={`https://www.instagram.com/${p.instagram}/`} target="_blank" rel="noopener noreferrer nofollow">Instagram</a>}
                  {p.website && <a className="btn btn-ghost" href={p.website} target="_blank" rel="noopener noreferrer nofollow">Website</a>}
                  {p.contact_source && <a className="btn btn-ghost" href={p.contact_source} target="_blank" rel="noopener noreferrer nofollow">Where we found them</a>}
                </div>
                {p.invite_body && p.status !== 'opted_out' && <InviteEditor list="partner" id={p.id} email={p.email} subject={p.invite_subject} body={p.invite_body} edited={p.invite_edited_at} fallbackSubject="Your markets on StallSpot" onSaved={rows.reload} />}
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {['sent', 'replied', 'joined', 'skip', 'opted_out'].filter(k => k !== p.status).map(k => <Button key={k} variant="ghost" busy={a.busy === p.id + k} onClick={() => void setStatus(p.id, k)}>Mark {BRAND[k][0].toLowerCase()}</Button>)}
                </div>
              </div>
            </details>)
        })}
      </Card>
    </div>
  )
}
