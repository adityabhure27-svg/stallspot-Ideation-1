import { useState } from 'react'
import { Link } from 'react-router-dom'
import { rpc } from '../lib/api'
import { useSession } from '../lib/session'
import { LEGAL_VERSION } from '../lib/legal'
import { Button, Card, ErrorNote, useAction, useAsync } from '../ui'

/* ---------- consent at sign-up ---------- */
export function ConsentBox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="consent small">
      <input type="checkbox" required checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>I’m 18 or older and I agree to the <Link to="/legal/terms" target="_blank">Terms</Link>, <Link to="/legal/vendor-terms" target="_blank">Vendor</Link> and <Link to="/legal/organizer-terms" target="_blank">Organizer Terms</Link>, and the <Link to="/legal/privacy" target="_blank">Privacy Policy</Link>.</span>
    </label>
  )
}
export const consentMeta = { legal_version: LEGAL_VERSION, age_confirmed: true }

/* Asks signed-in users who haven't accepted the current version (older accounts, or after an update). */
export function LegalGate() {
  const { session } = useSession()
  const uid = session?.user.id
  const { data, reload } = useAsync(async () => (uid ? await rpc('my_legal_status', {}) as { accepted: boolean; version: string } : null), [uid])
  const [ok, setOk] = useState(false)
  const a = useAction()
  if (!uid || !data || data.accepted) return null
  return (
    <div className="legal-gate" role="dialog" aria-modal="true" aria-labelledby="legal-gate-h">
      <Card strong className="legal-gate-card"><form className="stack" onSubmit={e => { e.preventDefault(); a.run('a', () => rpc('accept_legal', { p_version: data.version, p_age_confirmed: true })).then(done => { if (done) reload() }) }}>
        <h2 id="legal-gate-h">Before you continue</h2>
        <p className="small">We’ve published StallSpot’s Terms and Privacy Policy (version {data.version}). Please read and accept them to keep using your account.</p>
        <ConsentBox checked={ok} onChange={setOk} />
        <ErrorNote error={a.error} />
        <div className="row"><Button variant="primary" busy={a.busy === 'a'} disabled={!ok}>Accept and continue</Button>
          <Link className="btn btn-ghost" to="/delete-account">Delete my account instead</Link></div>
      </form></Card>
    </div>
  )
}
