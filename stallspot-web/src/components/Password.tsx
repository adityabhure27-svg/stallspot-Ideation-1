import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Button, Card, ErrorNote, Field, useAction } from '../ui'

/** Set a new password for the signed-in account (Profile / Settings, and the reset-link page). */
export function NewPasswordForm({ title = 'Change password', submitLabel = 'Update password', onDone, main }: { main?: boolean; title?: string; submitLabel?: string; onDone?: () => void }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [mismatch, setMismatch] = useState<string | null>(null)
  const a = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pw !== pw2) { setMismatch('The two passwords don’t match.'); return }
    setMismatch(null)
    a.run('pw', async () => {
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) throw error
    }, 'Password updated').then(ok => { if (ok) { setPw(''); setPw2(''); onDone?.() } })
  }
  return (
    <Card>
      <form className="stack" onSubmit={submit}>
        <h2>{title}</h2>
        <div className="grid">
          <Field label="New password" hint="At least 8 characters."><input type="password" required minLength={8} maxLength={72} value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Type it again" error={mismatch}><input type="password" required minLength={8} maxLength={72} value={pw2} onChange={e => setPw2(e.target.value)} autoComplete="new-password" /></Field>
        </div>
        <ErrorNote error={a.error} />
        <Button variant={main ? 'primary' : 'default'} busy={a.busy === 'pw'} style={{ alignSelf: 'flex-start' }}>{submitLabel}</Button>
      </form>
    </Card>
  )
}
