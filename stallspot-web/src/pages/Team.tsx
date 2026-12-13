import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { checkImage, rpc, storagePath } from '../lib/api'
import { openIdCards, qrSvg, signature, verifyUrl, type IdCard } from '../lib/idcard'
import { AdminHead, Badge, Button, Card, ConfirmButton, Empty, ErrorNote, Field, Loading, Note, useAction, useAsync, useTitle } from '../ui'

/** Role series in an ID: SS-<ROLE>-001. Must match the check in migration 3100. */
export const ROLES: [string, string][] = [['FND', 'Founder'], ['PRD', 'Product'], ['TEC', 'Tech'], ['DES', 'Design'], ['OPS', 'Operations'], ['MKT', 'Marketing'], ['SAL', 'Sales'], ['INT', 'Intern'], ['FRL', 'Freelancer']]
const roleName = (r: string) => ROLES.find(x => x[0] === r)?.[1] ?? r
const STATUS: Record<string, [string, 'good' | 'warn' | 'neutral']> = { active: ['Active', 'good'], on_leave: ['On leave', 'warn'], left: ['Left', 'neutral'] }
const photoUrl = (p?: string | null) => (p ? supabase.storage.from('team-media').getPublicUrl(p).data.publicUrl : null)
const monthYear = (d: string) => new Date(d).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })

type Member = { id: string; employee_code: string; role_code: string; full_name: string; title: string | null; work_email: string | null; phone: string | null; emergency_contact: string | null
  joined_on: string; ends_on: string | null; status: string; user_id: string | null; photo_path: string | null; notes: string | null; login_email: string | null; is_admin: boolean }
const toCard = (m: Member): IdCard => ({ code: m.employee_code, name: m.full_name, title: m.title || roleName(m.role_code), org: 'StallSpot', photoUrl: photoUrl(m.photo_path), since: monthYear(m.joined_on), team: true })

/** StallSpot's own people (founders, employees, interns, freelancers) with permanent IDs, admin logins and ID cards. */
export function AdminTeam() {
  const q = useAsync(async () => ((await rpc('admin_team', {})) ?? []) as Member[], [])
  const a = useAction()
  const empty = { full_name: '', role_code: 'FND', title: '', work_email: '', phone: '', joined_on: new Date().toISOString().slice(0, 10) }
  const [f, setF] = useState(empty)
  const [show, setShow] = useState<'current' | 'left'>('current')
  const add = (e: FormEvent) => { e.preventDefault(); a.run('add', () => rpc('admin_save_team_member', { p: f }), 'Added. The ID is fixed from now on.').then(ok => { if (ok) { setF(empty); q.reload() } }) }
  const all = q.data ?? []
  const current = all.filter(m => m.status !== 'left')
  const list = show === 'current' ? current : all.filter(m => m.status === 'left')
  const n = (r: string[]) => current.filter(m => r.includes(m.role_code)).length
  return (
    <div className="page">
      <AdminHead section="Business" title="Team & IDs" action={current.length > 0 && <Button onClick={() => void openIdCards(current.filter(m => m.status === 'active').map(toCard))}>Print all ID cards</Button>}>
        Everyone who works for StallSpot gets a permanent ID like SS-FND-001 (role series, never reused). Use it on ID cards, admin logins, the audit log and email signatures. Event staff of organizers get their own ES IDs from the organizer’s Staff page. <Link to="/help#employee-id">How IDs work</Link>
      </AdminHead>
      {q.data && <div className="stat-row">
        {[['Team', current.length], ['Founders', n(['FND'])], ['Employees', n(['PRD', 'TEC', 'DES', 'OPS', 'MKT', 'SAL'])], ['Interns', n(['INT'])], ['Freelancers', n(['FRL'])], ['Admin logins', current.filter(m => m.is_admin).length]].map(([l, v]) => (
          <Card key={String(l)}><span className="small muted">{l}</span><strong style={{ fontSize: 28 }}>{v}</strong></Card>))}
      </div>}
      <Card strong tour="team-add">
        <form className="stack" onSubmit={add}>
          <h2>Add a person</h2>
          <div className="grid">
            <Field label="Full name"><input required minLength={2} maxLength={120} value={f.full_name} onChange={e => setF({ ...f, full_name: e.target.value })} /></Field>
            <Field label="Role series" hint={`Their ID will be SS-${f.role_code}-…`}><select value={f.role_code} onChange={e => setF({ ...f, role_code: e.target.value })}>{ROLES.map(([k, l]) => <option key={k} value={k}>{l} ({k})</option>)}</select></Field>
            <Field label="Title on the card"><input maxLength={80} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="e.g. Founder, Product" /></Field>
            <Field label="Work email (optional)"><input type="email" maxLength={160} value={f.work_email} onChange={e => setF({ ...f, work_email: e.target.value })} /></Field>
            <Field label="Phone (optional)"><input type="tel" maxLength={20} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="Joined on"><input type="date" required value={f.joined_on} onChange={e => setF({ ...f, joined_on: e.target.value })} /></Field>
          </div>
          <ErrorNote error={a.error} />
          <Button variant="primary" busy={a.busy === 'add'} style={{ alignSelf: 'flex-start' }}>Add and create ID</Button>
        </form>
      </Card>
      <div className="row between"><h2>People</h2>
        <div className="row">{(['current', 'left'] as const).map(k => <button key={k} type="button" className={`pill ${show === k ? 'on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{k === 'current' ? 'Current' : 'Left'}</button>)}</div></div>
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.loading && !q.data && <Loading />}
      {q.data && list.length === 0 && <Empty title={show === 'current' ? 'No one added yet.' : 'No one has left.'} />}
      {list.map(m => <MemberRow key={m.id} m={m} onDone={q.reload} />)}
      <Note>HR basics only: name, role, joining date and work contacts. Don’t store salaries, bank details, PAN or Aadhaar here.</Note>
    </div>
  )
}

function MemberRow({ m, onDone }: { m: Member; onDone: () => void }) {
  const a = useAction()
  const [open, setOpen] = useState(false)
  const [e, setE] = useState({ title: m.title ?? '', work_email: m.work_email ?? '', phone: m.phone ?? '', emergency_contact: m.emergency_contact ?? '', status: m.status, ends_on: m.ends_on ?? '', notes: m.notes ?? '' })
  const [login, setLogin] = useState({ email: m.login_email ?? m.work_email ?? '', admin: m.is_admin })
  const [copied, setCopied] = useState(false)
  const save = (ev: FormEvent) => { ev.preventDefault(); a.run('save', () => rpc('admin_save_team_member', { p: { id: m.id, ...e, ends_on: e.status === 'left' ? (e.ends_on || new Date().toISOString().slice(0, 10)) : e.ends_on } }), 'Saved').then(ok => ok && onDone()) }
  const upload = async (file?: File) => {
    if (!file) return
    const bad = checkImage(file, 'team-media'); if (bad) { a.setError(bad); return }
    await a.run('photo', async () => {
      const path = storagePath(m.id, file)
      const up = await supabase.storage.from('team-media').upload(path, file, { upsert: false })
      if (up.error) throw up.error
      return rpc('admin_save_team_member', { p: { id: m.id, photo_path: path } })
    }, 'Photo saved').then(ok => ok && onDone())
  }
  const sig = signature(m.full_name, m.title, m.employee_code)
  const pic = photoUrl(m.photo_path)
  return (
    <Card>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        {pic ? <img src={pic} alt="" className="team-photo" /> : <div className="team-photo team-ini" aria-hidden>{m.full_name.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')}</div>}
        <div className="stack" style={{ gap: 4, flex: 1, minWidth: 0 }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}><strong>{m.full_name}</strong><Badge tone="brand">{m.employee_code}</Badge><Badge tone={STATUS[m.status]?.[1] ?? 'neutral'}>{STATUS[m.status]?.[0] ?? m.status}</Badge>{m.is_admin && <Badge tone="info">Admin login</Badge>}</div>
          <span className="small muted">{m.title || roleName(m.role_code)} · {roleName(m.role_code)} series · joined {monthYear(m.joined_on)}{m.ends_on ? ` · until ${new Date(m.ends_on).toLocaleDateString('en-IN')}` : ''}</span>
          <span className="small muted" style={{ overflowWrap: 'anywhere' }}>{[m.work_email, m.phone].filter(Boolean).join(' · ') || 'No work contact yet'}{m.login_email ? ` · signs in as ${m.login_email}` : ' · no StallSpot login linked'}</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            <Button onClick={() => void openIdCards([toCard(m)])}>ID card</Button>
            <Button variant="ghost" onClick={() => { void navigator.clipboard?.writeText(sig); setCopied(true) }}>{copied ? 'Signature copied' : 'Copy email signature'}</Button>
            <Button variant="ghost" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Close' : 'Edit, login & photo'}</Button>
          </div>
        </div>
      </div>
      {open && <div className="stack" style={{ marginTop: 12, borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
        <ErrorNote error={a.error} />
        <form className="stack" onSubmit={save}>
          <div className="grid">
            <Field label="Title on the card"><input maxLength={80} value={e.title} onChange={x => setE({ ...e, title: x.target.value })} /></Field>
            <Field label="Work email"><input type="email" maxLength={160} value={e.work_email} onChange={x => setE({ ...e, work_email: x.target.value })} /></Field>
            <Field label="Phone"><input type="tel" maxLength={20} value={e.phone} onChange={x => setE({ ...e, phone: x.target.value })} /></Field>
            <Field label="Emergency contact" hint="Name and number, if they want one on file"><input maxLength={160} value={e.emergency_contact} onChange={x => setE({ ...e, emergency_contact: x.target.value })} /></Field>
            <Field label="Status"><select value={e.status} onChange={x => setE({ ...e, status: x.target.value })}><option value="active">Active</option><option value="on_leave">On leave</option><option value="left">Left StallSpot</option></select></Field>
            <Field label="Last day" hint="For interns and freelancers, the card stops being valid after this"><input type="date" value={e.ends_on} onChange={x => setE({ ...e, ends_on: x.target.value })} /></Field>
          </div>
          <Field label="Notes (internal)"><input maxLength={500} value={e.notes} onChange={x => setE({ ...e, notes: x.target.value })} /></Field>
          <Button variant="primary" busy={a.busy === 'save'} style={{ alignSelf: 'flex-start' }}>Save</Button>
        </form>
        <div className="stack" style={{ gap: 6 }}>
          <span className="field-label">ID card photo</span>
          <label className="btn" style={{ alignSelf: 'flex-start' }}>{a.busy === 'photo' ? 'Uploading…' : pic ? 'Change photo' : 'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={x => void upload(x.target.files?.[0])} /></label>
          <span className="small muted">A clear, front-facing photo. JPG, PNG or WebP, up to 2 MB. It shows on the card and when someone scans it.</span>
        </div>
        <form className="stack" onSubmit={ev => { ev.preventDefault(); a.run('login', () => rpc('admin_link_team_login', { p_id: m.id, p_email: login.email, p_admin: login.admin }), login.admin ? 'Linked with admin access' : 'Login linked').then(ok => ok && onDone()) }}>
          <span className="field-label">StallSpot login</span>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <input type="email" required aria-label="Their StallSpot sign-in email" placeholder="Their StallSpot sign-in email" value={login.email} onChange={x => setLogin({ ...login, email: x.target.value })} style={{ flex: '1 1 220px' }} />
            <label className="row small"><input type="checkbox" checked={login.admin} onChange={x => setLogin({ ...login, admin: x.target.checked })} /> Give admin access</label>
            <Button busy={a.busy === 'login'}>Link login</Button>
          </div>
          <span className="small muted">They sign up on StallSpot first with this email. Admin access lets them use this admin portal; every action they take shows their ID in the audit log.</span>
        </form>
        {m.is_admin && <ConfirmButton label="Remove admin access" busy={a.busy === 'rev'} confirm="They keep their ID and team record but can no longer open the admin portal." onConfirm={() => void a.run('rev', () => rpc('admin_revoke_team_admin', { p_id: m.id }), 'Admin access removed').then(ok => ok && onDone())} />}
        <p className="small muted">Card check link: <a href={verifyUrl(m.employee_code)}>{verifyUrl(m.employee_code)}</a></p>
      </div>}
    </Card>
  )
}

type Check = { found: boolean; kind?: 'team' | 'staff'; code?: string; name?: string; title?: string; org?: string; event?: string | null; photo_path?: string | null; valid?: boolean; status?: string; since?: string; role_code?: string }
/** Public page behind the QR on every ID card: anyone can confirm a card is real and still valid. */
export function VerifyPage() {
  const { code = '' } = useParams()
  const nav = useNavigate()
  const [input, setInput] = useState(code)
  useTitle(code ? `Check ID ${code}` : 'Check a StallSpot ID')
  const q = useAsync(async () => (code ? ((await rpc('verify_id', { p_code: code })) as unknown as Check) : null), [code])
  const r = q.data
  const pic = r?.kind === 'team' ? photoUrl(r.photo_path) : null
  return (
    <div className="page" style={{ maxWidth: 640 }} data-tour="verify">
      <h1>Check an ID</h1>
      <p className="muted">StallSpot team and event staff carry ID cards with a QR code. Scan it or type the ID to see if it’s real and still valid.</p>
      <form className="row" onSubmit={e => { e.preventDefault(); if (input.trim()) nav(`/verify/${encodeURIComponent(input.trim().toUpperCase())}`) }}>
        <input aria-label="ID" placeholder="e.g. SS-FND-001 or ES-00012" value={input} onChange={e => setInput(e.target.value)} style={{ flex: 1 }} />
        <Button variant="primary">Check</Button>
      </form>
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.loading && code && <Loading />}
      {r && !r.found && <Card><strong>No ID {code.toUpperCase()} found.</strong><p className="small muted">Check the letters and numbers. If someone shows you this card, don’t rely on it; write to us from the Contact page.</p></Card>}
      {r?.found && <Card strong>
        <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
          {pic ? <img src={pic} alt={`Photo of ${r.name}`} className="team-photo" /> : <div className="team-photo team-ini" aria-hidden>{(r.name ?? '').split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('')}</div>}
          <div className="stack" style={{ gap: 4 }}>
            <Badge tone={r.valid ? 'good' : 'bad'}>{r.valid ? 'Valid ID' : 'Not valid'}</Badge>
            <strong style={{ fontSize: 20 }}>{r.name}</strong>
            <span className="small muted">{r.title}</span>
            <span className="small">{r.kind === 'team' ? `StallSpot team · ${r.code}${r.since ? ` · since ${r.since}` : ''}` : `Event staff of ${r.org}${r.event ? ` · ${r.event}` : ''} · ${r.code}`}</span>
          </div>
        </div>
        {!r.valid && <p className="small muted" style={{ marginTop: 8 }}>{r.kind === 'team' ? 'This person no longer works for StallSpot, or is on leave.' : 'This person is no longer staff for this organizer.'}</p>}
        {r.kind === 'staff' && <p className="small muted" style={{ marginTop: 8 }}>Event staff work for the organizer, not for StallSpot.</p>}
      </Card>}
      <p className="small muted"><Link to="/help#employee-id">How StallSpot IDs work</Link></p>
    </div>
  )
}

/** The signed-in team member's or staff member's own card, for showing on a phone at the gate. */
export function MyIdCard({ card }: { card: IdCard }) {
  return (
    <Card tour="my-id">
      <div className="row" style={{ gap: 12, alignItems: 'center' }}>
        <div className="qr-box" dangerouslySetInnerHTML={{ __html: qrSvg(verifyUrl(card.code), 4) }} />
        <div className="stack" style={{ gap: 2 }}>
          <span className="small muted">Your ID</span><strong style={{ fontSize: 20 }}>{card.code}</strong>
          <span className="small muted">{card.title} · {card.org}</span>
          <Button variant="ghost" onClick={() => void openIdCards([card])} style={{ alignSelf: 'flex-start' }}>Print my card</Button>
        </div>
      </div>
    </Card>
  )
}
