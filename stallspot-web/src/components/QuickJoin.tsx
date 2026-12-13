import { ConsentBox, consentMeta } from './Consent'
import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { rpc } from '../lib/api'
import { useSession } from '../lib/session'
import { Button, ErrorNote, Field, Note, useAction } from '../ui'

/**
 * The only sign-in a vendor meets: shown when they send a stall request or callback, never before.
 * New vendors give four things (business name, phone, email, password) and get an account and a vendor profile in one
 * step; existing users sign in; signed-in users without a vendor profile add just their business name and phone.
 * If the project requires email confirmation, the caller saves the request (onPending) and sends it once they return.
 */
export function QuickJoin({ city, next, verb, onReady, onPending }: {
  city?: string | null; next: string; verb: string; onReady: () => void; onPending: () => void
}) {
  const { session, available, refresh } = useSession()
  const [mode, setMode] = useState<'new' | 'have'>('new')
  const [needProfile, setNeedProfile] = useState(false)
  const [f, setF] = useState({ business: '', phone: '', email: '', password: '' })
  const [sent, setSent] = useState('')
  const a = useAction()
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const profileOnly = needProfile || (!!session && !available.includes('vendor'))

  const [agree, setAgree] = useState(false)
  const becomeVendor = async () => {
    await rpc('become_vendor', { p_business_name: f.business.trim(), p_city: city || undefined, p_contact_phone: f.phone.trim() || undefined })
    await refresh()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    let r = ''
    a.run('join', async () => { r = await step() }).then(done => { if (done && r === 'ready') onReady() })
  }
  const step = async (): Promise<string> => {
    if (profileOnly) { await becomeVendor(); return 'ready' }
    if (mode === 'new') {
      const { data, error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password,
        options: { data: { full_name: f.business.trim(), phone: f.phone.trim(), ...consentMeta }, emailRedirectTo: `${location.origin}${next}` } })
      if (error) throw error
      if (!data.session) { onPending(); setSent(f.email.trim()); return 'pending' }
      await becomeVendor(); return 'ready'
    }
    const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password })
    if (error) throw error
    const ws = await rpc('my_workspaces', {}) as { vendor?: unknown } | null
    if (!ws?.vendor) { setNeedProfile(true); return 'profile' }
    await refresh(); return 'ready'
  }

  if (sent) return (
    <Note tone="info"><strong>Almost done.</strong> We sent a confirmation link to {sent}. Open it on this phone and your {verb.replace(/^send /, '')} goes to the organizer automatically. It’s saved here until then.</Note>
  )
  return (
    <form className="quick-join stack" onSubmit={submit}>
      {profileOnly ? <>
        <p className="field-label">One last thing: your stall details</p>
        <div className="grid">
          <Field label="Business or brand name"><input required minLength={2} maxLength={120} autoComplete="organization" value={f.business} onChange={set('business')} /></Field>
          <Field label="Phone" hint="The organizer may call you"><input required type="tel" inputMode="tel" minLength={8} maxLength={20} autoComplete="tel" value={f.phone} onChange={set('phone')} /></Field>
        </div>
      </> : <>
        <div className="row between"><p className="field-label" style={{ margin: 0 }}>{mode === 'new' ? 'Free vendor account: takes 30 seconds' : 'Sign in to send it'}</p>
          <button type="button" className="btn btn-ghost" onClick={() => setMode(mode === 'new' ? 'have' : 'new')}>{mode === 'new' ? 'I have an account' : 'New to StallSpot?'}</button></div>
        <div className="grid">
          {mode === 'new' && <Field label="Business or brand name"><input required minLength={2} maxLength={120} autoComplete="organization" value={f.business} onChange={set('business')} /></Field>}
          {mode === 'new' && <Field label="Phone" hint="The organizer may call you"><input required type="tel" inputMode="tel" minLength={8} maxLength={20} autoComplete="tel" value={f.phone} onChange={set('phone')} /></Field>}
          <Field label="Email"><input required type="email" inputMode="email" autoComplete="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Password" hint={mode === 'new' ? 'At least 8 characters' : undefined}><input required type="password" minLength={mode === 'new' ? 8 : 1} autoComplete={mode === 'new' ? 'new-password' : 'current-password'} value={f.password} onChange={set('password')} /></Field>
        </div>
      </>}
      {mode === 'new' && !profileOnly && <ConsentBox checked={agree} onChange={setAgree} />}
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 'join'} disabled={mode === 'new' && !profileOnly && !agree} style={{ alignSelf: 'flex-start' }}>{profileOnly ? verb[0].toUpperCase() + verb.slice(1) : mode === 'new' ? `Create account & ${verb}` : `Sign in & ${verb}`}</Button>
    </form>
  )
}

const PENDING = 'ss_pending_request'
type Pending = { slug: string; fn: 'submit_booking_request' | 'submit_lead' | 'rsvp_meetup' | 'want_stall'; args: Record<string, unknown>; at: number }
export function savePending(p: Omit<Pending, 'at'>) { try { localStorage.setItem(PENDING, JSON.stringify({ ...p, at: Date.now() })) } catch { /* private mode */ } }
/** A request saved before email confirmation, for this event, less than 7 days old. Removed once read. */
export function takePending(slug: string): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) ?? 'null') as Pending | null
    if (!p || p.slug !== slug) return null
    localStorage.removeItem(PENDING)
    return Date.now() - p.at < 7 * 864e5 ? p : null
  } catch { return null }
}
