import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase, type Tables } from '../lib/supabase'
import { checkImage, must, rpc, storagePath } from '../lib/api'
import { useSession } from '../lib/session'
import { loadLegal, type LegalInfo } from '../lib/legal'
import { PLAN_ORDER, ago, label, money, when } from '../lib/labels'
import { Badge, Button, Card, ConfirmButton, Empty, ErrorNote, Field, Loading, Note, StatusBadge, useAction, useAsync } from '../ui'

type Plan = { id: string; name: string; description: string | null; price_amount: number; duration_days: number; event_quota: number }
type PayTo = { upi_id: string | null; payee_name: string | null; instructions: string | null }
type Order = Tables<'plan_orders'>
type CouponArgs = Parameters<typeof rpc<'admin_upsert_coupon'>>[1]
const months = (d: number) => (d % 30 === 0 ? `${d / 30} month${d === 30 ? '' : 's'}` : `${d} days`)
const planName = (o: Order) => (o.plan_snapshot as { name?: string })?.name ?? 'Plan'

/* ============ Organizer: Plans & billing ============ */
export function OrgPlans() {
  const { ws } = useSession()
  const oid = ws?.organizer?.organizer_id
  const { data, error, loading, reload } = useAsync(async () => {
    if (!oid) return null
    const [plans, orders, sub, pay, legal, priv] = await Promise.all([
      rpc('public_plans', {}),
      supabase.from('plan_orders').select('*').eq('organizer_id', oid).order('created_at', { ascending: false }),
      supabase.from('organizer_subscriptions').select('*').eq('organizer_id', oid).eq('status', 'active').maybeSingle(),
      rpc('get_platform_payment', {}),
      loadLegal(),
      supabase.from('organizer_private_details').select('legal_name, gst_number').eq('organizer_id', oid).maybeSingle(),
    ])
    const s = sub.data
    const used = s ? (await supabase.from('events').select('id', { count: 'exact', head: true }).eq('organizer_id', oid).not('published_at', 'is', null).gte('published_at', s.starts_at ?? '1970-01-01')).count ?? 0 : 0
    return { plans: (plans ?? []) as Plan[], orders: must(orders), sub: s, used, pay: (pay ?? {}) as PayTo, legal, priv: priv.data }
  }, [oid])
  const [coupon, setCoupon] = useState('')
  const [pick, setPick] = useState<Plan | null>(null)
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const open = data.orders.find(o => ['awaiting_payment', 'payment_submitted', 'rejected'].includes(o.status))
  const approved = ws?.organizer?.status === 'approved'
  const live = data.sub && (!data.sub.ends_at || new Date(data.sub.ends_at) > new Date())
  return (
    <div className="page">
      <h1>Plans &amp; billing</h1>
      <Card strong tour="plan-current">
        <div className="row between"><h2>Your plan</h2>{live ? <Badge tone="good">Active</Badge> : <Badge>None</Badge>}</div>
        {live && data.sub ? <>
          <p><strong>{(data.sub.plan_snapshot as { name?: string })?.name}</strong> · {Math.max(0, data.sub.event_quota - data.used)} of {data.sub.event_quota} events left{data.sub.ends_at ? ` · until ${when(data.sub.ends_at)}` : ''}</p>
          <p className="small muted">Buying another plan adds its events to the ones you haven’t used, and keeps the later end date.</p>
        </> : <p className="small">You need a plan to publish events. Your first event can be free with the code <strong>FIRSTEVENT</strong>.</p>}
      </Card>
      {!approved && <Note tone="warn">Plans can be bought once StallSpot approves your organizer account. You can prepare events meanwhile.</Note>}
      <div className="stack" data-tour="plan-buy">
      {open && <OrderCard order={open} pay={data.pay} orgId={oid!} onDone={reload} />}
      {!open && approved && <>
        <Card>
          <Field label="Have a coupon?" hint="Applied when you choose a plan."><input value={coupon} onChange={e => setCoupon(e.target.value.toUpperCase())} placeholder="e.g. FIRSTEVENT" maxLength={24} autoCapitalize="characters" /></Field>
        </Card>
        <p className="small muted">{data.legal.gst_registered ? 'Prices include GST at 18%.' : 'No GST is added: StallSpot is not GST-registered yet.'} One-off packs that never renew. Full refund within 7 days if you haven’t published an event with the plan. <Link to="/legal/refunds">Refunds & Cancellation</Link></p>
        <div className="plan-grid">
          {data.plans.map(p => (
            <Card key={p.id} className={pick?.id === p.id ? 'plan-picked' : ''}>
              <div className="row between"><h2>{p.name}</h2>{p.event_quota > 1 && <Badge tone="good">{money(Math.round(p.price_amount / p.event_quota))}/event</Badge>}</div>
              <p className="plan-price">{money(p.price_amount)}</p>
              <p className="small">{p.event_quota} event{p.event_quota > 1 ? 's' : ''} · valid {months(p.duration_days)}</p>
              {p.description && <p className="small muted">{p.description}</p>}
              {pick?.id === p.id ? <Quote plan={p} coupon={coupon} onDone={() => { setPick(null); setCoupon(''); reload() }} onCancel={() => setPick(null)} />
                : <Button variant="dark" onClick={() => setPick(p)}>Choose {p.name}</Button>}
            </Card>
          ))}
        </div>
      </>}
      </div>
      <Card>
        <h2 data-tour="plan-history">Order history</h2>
        {data.orders.length === 0 ? <p className="small muted">No orders yet.</p> :
          <div className="scroll"><table className="t"><thead><tr><th>Date</th><th>Plan</th><th>Paid</th><th>Reference</th><th>Status</th><th></th></tr></thead><tbody>
            {data.orders.map(o => <tr key={o.id}><td>{when(o.created_at)}</td><td>{planName(o)}</td><td>{money(o.amount_due)}{o.discount > 0 ? <span className="small muted"> (−{money(o.discount)})</span> : null}</td><td className="small">{o.payment_reference ?? '—'}</td><td><StatusBadge value={label(PLAN_ORDER, o.status)} /></td>
              <td>{o.status === 'active' && <button type="button" className="btn btn-ghost" onClick={() => openReceipt(o, data.legal, ws?.organizer?.display_name ?? '', data.priv)}>Receipt</button>}</td></tr>)}
          </tbody></table></div>}
      </Card>
    </div>
  )
}

function Quote({ plan, coupon, onDone, onCancel }: { plan: Plan; coupon: string; onDone: () => void; onCancel: () => void }) {
  const q = useAsync(() => rpc('quote_plan', { p_plan: plan.id, p_coupon: coupon || undefined }), [plan.id, coupon])
  const a = useAction()
  const v = q.data as { list_price: number; discount: number; amount_due: number; coupon_applied: boolean; coupon_error: string | null } | null
  if (q.loading && !v) return <Loading what="Working out the price" />
  if (q.error || !v) return <ErrorNote error={q.error} onRetry={q.reload} />
  const free = v.amount_due === 0
  return (
    <div className="stack quote">
      {v.coupon_error && <Note tone="warn">{v.coupon_error}. You can still buy at the full price.</Note>}
      <dl className="kv">
        <dt>Price</dt><dd>{money(v.list_price)}</dd>
        {v.discount > 0 && <><dt>Coupon {coupon}</dt><dd>−{money(v.discount)}</dd></>}
        <dt><strong>To pay</strong></dt><dd><strong>{free ? 'Free' : money(v.amount_due)}</strong></dd>
      </dl>
      <ErrorNote error={a.error} />
      <div className="row">
        <Button variant="primary" busy={a.busy === 'o'} onClick={() => a.run('o', () => rpc('order_plan', { p_plan: plan.id, p_coupon: v.coupon_applied ? coupon : undefined }),
          free ? `${plan.name} is active` : 'Order created: pay to start your plan').then(done => done && onDone())}>{free ? 'Activate free' : `Continue to pay ${money(v.amount_due)}`}</Button>
        <Button variant="ghost" onClick={onCancel}>Back</Button>
      </div>
    </div>
  )
}

function OrderCard({ order, pay, orgId, onDone }: { order: Order; pay: PayTo; orgId: string; onDone: () => void }) {
  const [ref, setRef] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fileErr, setFileErr] = useState<string | null>(null)
  const a = useAction()
  const upi = pay.upi_id ? `upi://pay?pa=${encodeURIComponent(pay.upi_id)}&pn=${encodeURIComponent(pay.payee_name ?? 'StallSpot')}&am=${order.amount_due.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`StallSpot ${planName(order)}`)}` : null
  const submit = (e: FormEvent) => { e.preventDefault(); a.run('pay', async () => {
    let path: string | undefined
    if (file) { path = storagePath(orgId, file); const up = await supabase.storage.from('plan-payments').upload(path, file, { contentType: file.type }); if (up.error) throw up.error }
    await rpc('submit_plan_payment', { p_order: order.id, p_reference: ref, p_proof_path: path })
  }, 'Payment sent for verification').then(done => done && onDone()) }
  return (
    <Card strong>
      <div className="row between"><h2>{planName(order)} · {money(order.amount_due)}</h2><StatusBadge value={label(PLAN_ORDER, order.status)} /></div>
      {order.status === 'payment_submitted' ? <>
        <p>We’re checking your payment (reference <strong>{order.payment_reference}</strong>). Your plan starts as soon as it’s verified, usually within a few hours. You’ll get a notification.</p>
      </> : <>
        {order.status === 'rejected' && <Note tone="bad"><strong>We couldn’t verify your payment.</strong> {order.review_note} Send the correct reference below.</Note>}
        <ol className="pay-steps">
          <li><strong>Pay {money(order.amount_due)}</strong> to {pay.upi_id ? <><strong>{pay.upi_id}</strong> ({pay.payee_name})</> : <span className="muted">StallSpot’s UPI ID (being set up; try again shortly)</span>}.
            {upi && <div className="row" style={{ marginTop: 8 }}><a className="btn btn-dark" href={upi}>Open my UPI app</a>
              <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(pay.upi_id ?? '')}>Copy UPI ID</button></div>}</li>
          <li><strong>Enter the UPI reference (UTR)</strong> from your payment app.{pay.instructions && <p className="small muted">{pay.instructions}</p>}</li>
        </ol>
        <form className="stack" onSubmit={submit}>
          <div className="grid">
            <Field label="UPI reference (UTR)" hint="12 digits, in your payment app’s receipt"><input required minLength={6} maxLength={80} inputMode="numeric" value={ref} onChange={e => setRef(e.target.value)} /></Field>
            <Field label="Payment screenshot (optional)" error={fileErr}><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => { const f = e.target.files?.[0] ?? null; const err = f ? checkImage(f, 'plan-payments') : null; setFileErr(err); setFile(err ? null : f) }} /></Field>
          </div>
          <ErrorNote error={a.error} />
          <div className="row"><Button variant="primary" busy={a.busy === 'pay'} disabled={!pay.upi_id}>I’ve paid: send for verification</Button>
            <ConfirmButton label="Cancel order" confirm="Cancel this order?" onConfirm={() => a.run('c', () => rpc('cancel_plan_order', { p_order: order.id }), 'Order cancelled').then(onDone)} /></div>
        </form>
      </>}
    </Card>
  )
}

/* ============ Admin: plan payments ============ */
export function AdminPlanPayments() {
  const { data, error, loading, reload } = useAsync(async () => {
    const orders = must(await supabase.from('plan_orders').select('*').order('submitted_at', { ascending: true, nullsFirst: false }).limit(200))
    const ids = [...new Set(orders.map(o => o.organizer_id))]
    const orgs = ids.length ? must(await supabase.from('organizer_profiles').select('id, display_name, city').in('id', ids)) : []
    const coupons = must(await supabase.from('coupons').select('id, code'))
    return { orders, orgs, coupons }
  }, [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const waiting = data.orders.filter(o => o.status === 'payment_submitted')
  const rest = data.orders.filter(o => o.status !== 'payment_submitted').sort((x, y) => y.created_at.localeCompare(x.created_at))
  const org = (id: string) => data.orgs.find(o => o.id === id)?.display_name ?? 'Organizer'
  const code = (id: string | null) => data.coupons.find(c => c.id === id)?.code
  return (
    <div className="page">
      <div className="row between"><h1>Plan payments</h1><Button onClick={reload}>Refresh</Button></div>
      <p className="small muted">Organizers pay StallSpot by UPI and send the reference. Check it against the StallSpot account, then verify to start their plan.</p>
      <h2>To verify ({waiting.length})</h2>
      {waiting.length === 0 ? <Empty title="Nothing to verify.">New payments appear here with a notification.</Empty>
        : waiting.map(o => <ReviewCard key={o.id} o={o} who={org(o.organizer_id)} coupon={code(o.coupon_id)} onDone={reload} />)}
      <Card>
        <h2>All orders</h2>
        <div className="scroll"><table className="t"><thead><tr><th>Date</th><th>Organizer</th><th>Plan</th><th>Amount</th><th>Coupon</th><th>Status</th></tr></thead><tbody>
          {rest.map(o => <tr key={o.id}><td>{when(o.created_at)}</td><td>{org(o.organizer_id)}</td><td>{planName(o)}</td><td>{money(o.amount_due)}</td><td>{code(o.coupon_id) ?? '—'}</td><td><StatusBadge value={label(PLAN_ORDER, o.status)} /></td></tr>)}
        </tbody></table></div>
      </Card>
    </div>
  )
}

function ReviewCard({ o, who, coupon, onDone }: { o: Order; who: string; coupon?: string; onDone: () => void }) {
  const [note, setNote] = useState('')
  const a = useAction()
  const proof = useAsync(async () => (o.proof_path ? (await supabase.storage.from('plan-payments').createSignedUrl(o.proof_path, 300)).data?.signedUrl ?? null : null), [o.proof_path])
  return (
    <Card strong>
      <div className="row between"><div><h2>{who}</h2><p className="small muted">{planName(o)} · sent {ago(o.submitted_at ?? o.created_at)}</p></div><Badge tone="warn">{money(o.amount_due)}</Badge></div>
      <dl className="kv"><dt>UPI reference</dt><dd><strong>{o.payment_reference}</strong></dd>
        <dt>Price</dt><dd>{money(o.list_price)}{coupon ? ` − ${money(o.discount)} (${coupon})` : ''}</dd></dl>
      {proof.data && <a href={proof.data} target="_blank" rel="noreferrer">Open payment screenshot</a>}
      <Field label="Note (needed to reject)"><input maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. No payment with this UTR received" /></Field>
      <ErrorNote error={a.error} />
      <div className="row">
        <Button variant="dark" busy={a.busy === 'ok'} onClick={() => a.run('ok', () => rpc('admin_review_plan_payment', { p_order: o.id, p_approve: true, p_note: note || undefined }), 'Payment verified: plan active').then(onDone)}>Verify &amp; start plan</Button>
        <Button busy={a.busy === 'no'} onClick={() => a.run('no', () => rpc('admin_review_plan_payment', { p_order: o.id, p_approve: false, p_note: note }), 'Payment rejected').then(onDone)}>Reject</Button>
      </div>
    </Card>
  )
}

/* ============ Admin: coupons (on the Plans page) ============ */
export function AdminCoupons({ plans }: { plans: Tables<'subscription_plans'>[] }) {
  const { data, error, loading, reload } = useAsync(async () => {
    const [coupons, orders] = await Promise.all([supabase.from('coupons').select('*').order('created_at', { ascending: false }), supabase.from('plan_orders').select('coupon_id, status')])
    return { coupons: must(coupons), orders: must(orders) }
  }, [])
  const blank = { code: '', description: '', kind: 'percent', value: '', plan: '', first: false, max: '', ends: '' }
  const [f, setF] = useState(blank)
  const a = useAction()
  if (loading && !data) return <Loading />
  if (error || !data) return <ErrorNote error={error} onRetry={reload} />
  const uses = (id: string) => data.orders.filter(o => o.coupon_id === id && !['cancelled', 'rejected'].includes(o.status)).length
  const save = (c: Partial<Tables<'coupons'>> & { code: string }, active: boolean, msg: string) => a.run(`c${c.id ?? 'new'}`, () => rpc('admin_upsert_coupon', {
    // Every argument is sent, as null when empty: PostgREST matches the function by its argument names.
    p_id: c.id ?? null, p_code: c.code, p_description: c.description ?? null, p_percent_off: c.percent_off ?? null, p_amount_off: c.amount_off ?? null,
    p_plan_ids: c.plan_ids ?? null, p_first_purchase_only: !!c.first_purchase_only, p_max_redemptions: c.max_redemptions ?? null,
    p_starts_at: c.starts_at ?? null, p_ends_at: c.ends_at ?? null, p_is_active: active,
  } as unknown as CouponArgs), msg).then(done => { if (done) reload(); return done })
  const row = (c: Tables<'coupons'>) => (
        <div className="list-item" key={c.id}>
          <div><strong>{c.code}</strong> · {c.percent_off ? `${c.percent_off}% off` : `${money(c.amount_off)} off`}{c.plan_ids?.length ? ` · ${plans.filter(p => c.plan_ids!.includes(p.id)).map(p => p.name).join(', ')}` : ' · any plan'}
            <p className="small muted">{c.description ?? ''} {uses(c.id)}{c.max_redemptions ? ` of ${c.max_redemptions}` : ''} used{c.first_purchase_only ? ' · first plan only' : ''}{c.ends_at ? ` · ends ${when(c.ends_at)}` : ''}</p></div>
          <Button variant="ghost" busy={a.busy === `c${c.id}`} onClick={() => void save(c, !c.is_active, c.is_active ? 'Coupon paused' : 'Coupon active')}>{c.is_active ? 'Active · pause' : 'Paused · resume'}</Button>
        </div>
  )
  const add = (e: FormEvent) => { e.preventDefault(); void save({ code: f.code, description: f.description || null, percent_off: f.kind === 'percent' ? +f.value : null, amount_off: f.kind === 'flat' ? +f.value : null,
    plan_ids: f.plan ? [f.plan] : null, first_purchase_only: f.first, max_redemptions: f.max ? +f.max : null, ends_at: f.ends ? new Date(`${f.ends}T23:59:59+05:30`).toISOString() : null }, true, 'Coupon created').then(done => done && setF(blank)) }
  return (
    <Card>
      <h2>Coupons</h2>
      <p className="small muted">Discounts organizers type when buying a plan. Each organizer can use a code once.</p>
      {data.coupons.filter(c => c.is_active).map(c => row(c))}
      {data.coupons.some(c => !c.is_active) && <details><summary className="small">Paused coupons ({data.coupons.filter(c => !c.is_active).length})</summary>{data.coupons.filter(c => !c.is_active).map(c => row(c))}</details>}
      <form className="stack note" onSubmit={add}>
        <p className="field-label">New coupon</p>
        <div className="grid">
          <Field label="Code"><input required pattern="[A-Za-z0-9][A-Za-z0-9_\-]{2,23}" maxLength={24} value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Discount"><div className="row"><select value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })} style={{ flex: '1 1 110px' }}><option value="percent">% off</option><option value="flat">₹ off</option></select>
            <input required type="number" min={1} max={f.kind === 'percent' ? 100 : undefined} value={f.value} onChange={e => setF({ ...f, value: e.target.value })} style={{ flex: '1 1 90px' }} aria-label="Discount value" /></div></Field>
          <Field label="Plan"><select value={f.plan} onChange={e => setF({ ...f, plan: e.target.value })}><option value="">Any plan</option>{plans.filter(p => p.is_published).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Total uses (optional)"><input type="number" min={1} value={f.max} onChange={e => setF({ ...f, max: e.target.value })} /></Field>
          <Field label="Last day (optional)"><input type="date" value={f.ends} onChange={e => setF({ ...f, ends: e.target.value })} /></Field>
          <Field label="Description"><input maxLength={200} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        </div>
        <label className="row small"><input type="checkbox" checked={f.first} onChange={e => setF({ ...f, first: e.target.checked })} /> First plan only</label>
        <ErrorNote error={a.error} />
        <Button busy={a.busy === 'cnew'} style={{ alignSelf: 'flex-start' }}>Create coupon</Button>
      </form>
    </Card>
  )
}

/* The organizer's plan summary on Overview and Settings. */
export function PlanSummary({ sub }: { sub: Tables<'organizer_subscriptions'> | undefined | null }) {
  const live = sub && sub.status === 'active' && (!sub.ends_at || new Date(sub.ends_at) > new Date())
  return (
    <Card>
      <div className="row between"><h2>Plan</h2>{live ? <Badge tone="good">Active</Badge> : <Badge>None</Badge>}</div>
      {live ? <p className="small">{(sub.plan_snapshot as { name?: string })?.name} · {sub.event_quota} events · {sub.ends_at ? `until ${when(sub.ends_at)}` : 'no end date'}</p>
        : <p className="small">You need a plan to publish events. Plans start at ₹199, and your first event can be free.</p>}
      <Link className="btn" to="/organizer/plans" style={{ alignSelf: 'flex-start' }}>{live ? 'Buy more events' : 'See plans'}</Link>
    </Card>
  )
}


/* A receipt (tax invoice once StallSpot is GST-registered) for a paid plan, opened for printing or saving as PDF. */
function openReceipt(o: Order, l: LegalInfo, orgName: string, priv: { legal_name: string | null; gst_number: string | null } | null) {
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
  const rs = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const gst = l.gst_registered, taxable = gst ? o.amount_due / 1.18 : o.amount_due
  const no = `SS-${o.id.slice(0, 8).toUpperCase()}`
  const row = (k: string, v: string) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${gst ? 'Tax invoice' : 'Receipt'} ${no}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:640px;margin:32px auto;padding:0 16px;color:#10172A}h1{font-size:22px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #ddd}th{width:45%;font-weight:600}.muted{color:#555;font-size:12px}button{margin-top:16px;padding:10px 16px}@media print{button{display:none}}</style></head><body>
<h1>${gst ? 'Tax invoice' : 'Receipt'} ${no}</h1>
<p><strong>${esc(l.entity_name ?? 'StallSpot')}</strong><br>${esc(l.address ?? '')}${gst && l.gstin ? `<br>GSTIN ${esc(l.gstin)}` : ''}</p>
<table>${row('Date', esc(new Date(o.reviewed_at ?? o.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })))}
${row('Billed to', esc(priv?.legal_name || orgName) + (priv?.gst_number ? `<br>GSTIN ${esc(priv.gst_number)}` : ''))}
${row('Service', `StallSpot organizer plan: ${esc(planName(o))}`)}
${row('Plan price', rs(o.list_price))}${o.discount > 0 ? row('Discount (coupon)', '−' + rs(o.discount)) : ''}
${gst ? row('Taxable value', rs(taxable)) + row('GST @ 18%', rs(o.amount_due - taxable)) : ''}
${row('Amount paid', `<strong>${rs(o.amount_due)}</strong>`)}${row('Paid by', `UPI · reference ${esc(o.payment_reference ?? '—')}`)}</table>
<p class="muted">${gst ? '' : 'StallSpot is not registered for GST; no GST has been charged. '}This plan is a one-off purchase and does not renew. Refund rules: stallspot.in/legal/refunds</p>
<button onclick="print()">Print or save as PDF</button></body></html>`
  const w = window.open('', '_blank')
  if (w) { w.document.write(html); w.document.close() }
}
