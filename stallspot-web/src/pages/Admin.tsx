import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LegalSettings } from './Legal'
import type { LegalInfo } from '../lib/legal'
import { supabase, type Tables } from '../lib/supabase'
import { must, rpc } from '../lib/api'
import { AdminCoupons } from './Plans'
import { EVENT, ORG, SUB, ago, label, money, when } from '../lib/labels'
import { Badge, Button, Card, ConfirmButton, Empty, ErrorNote, Field, Loading, Note, StatusBadge, useAction, useAsync } from '../ui'

export function AdminOverview() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [orgs, evs, subs, books, help, leads, orders, reports] = await Promise.all([
      supabase.from('organizer_profiles').select('status'), supabase.from('events').select('status'),
      supabase.from('organizer_subscriptions').select('status'), supabase.from('bookings').select('status'),
      supabase.from('assistance_requests').select('status'), supabase.from('vendor_leads').select('id', { count: 'exact', head: true }),
      supabase.from('plan_orders').select('status'), supabase.from('reports').select('status,created_at,acknowledged_at'),
    ])
    return { orgs: must(orgs), evs: must(evs), subs: must(subs), books: must(books), help: must(help), leads: leads.count ?? 0, orders: must(orders), reports: must(reports) }
  }, [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const c = (a: { status: string }[], ...s: string[]) => a.filter(x => s.includes(x.status)).length
  const stats: [number, string][] = [
    [c(data.orgs, 'approved'), 'Approved organizers'], [c(data.subs, 'active'), 'Active subscriptions'],
    [c(data.evs, 'published', 'registration_closed', 'ongoing'), 'Live listings'], [data.leads, 'Leads (all time)'], [c(data.books, 'confirmed'), 'Confirmed bookings'],
    [c(data.help, 'new', 'acknowledged', 'assigned', 'in_progress'), 'Open help requests'],
  ]
  const now = Date.now(), H = 36e5
  const openReports = data.reports.filter(r => r.status === 'open' || r.status === 'acknowledged')
  const overdue = openReports.filter(r => (r.status === 'open' && now - new Date(r.created_at).getTime() > 24 * H) || now - new Date(r.created_at).getTime() > 15 * 24 * H).length
  const due: [number, string, string, string?][] = [
    [c(data.orgs, 'pending'), 'Organizers to approve', '/admin/organizers'],
    [c(data.orders, 'payment_submitted'), 'Plan payments to verify', '/admin/payments'],
    [openReports.length, 'Open reports', '/admin/reports', overdue ? `${overdue} overdue` : undefined],
  ]
  return (
    <div className="page">
      <h1>Platform overview</h1>
      <h2>Needs action</h2>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {due.map(([n, l, to, warn]) => <Link key={l} to={to} className={`metric ${n > 0 ? 'metric-due' : 'metric-zero'}`}><span className="small muted">{l}</span><b>{n}</b>{warn && <Badge tone="bad">{warn}</Badge>}</Link>)}
      </div>
      <p className="small muted">Reports must be acknowledged within 24 hours and resolved within 15 days.</p>
      <h2>Platform</h2>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>{stats.map(([n, l]) => <div key={l} className="metric"><span className="small muted">{l}</span><b>{n}</b></div>)}</div>
      <p className="small muted">Live counts from the database.</p>
      <Note>Admin oversees the platform. Stall allocation and payment verification stay with each organizer.</Note>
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
      <h1>Organizers</h1>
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
      <h1>Plans &amp; coupons</h1>
      <p className="small muted">Organizers buy published plans on their Plans &amp; billing page and pay StallSpot by UPI. A plan needs a price before it can be published.</p>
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
  const { data, error, loading, reload } = useAsync(async () => must(await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300)), [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const list = data.filter(l => !q || `${l.action} ${l.entity_type} ${l.reason ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="page">
      <div className="row between"><h1>Audit log</h1><Button onClick={reload}>Refresh</Button></div>
      <Field label="Filter"><input value={q} onChange={e => setQ(e.target.value)} placeholder="e.g. payment, allocation, admin" /></Field>
      <div className="scroll"><table className="t"><thead><tr><th>When</th><th>Action</th><th>Change</th><th>Actor</th><th>Reason</th></tr></thead><tbody>
        {list.map(l => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{ago(l.created_at)}</td><td>{l.action}</td><td>{l.from_state ?? ''}{l.to_state ? ` → ${l.to_state}` : ''}</td><td>{l.actor_role ?? ''}</td><td>{l.reason ?? ''}</td></tr>)}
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
      <h1>Platform settings</h1>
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
      <h1>StallSpot family</h1>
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
