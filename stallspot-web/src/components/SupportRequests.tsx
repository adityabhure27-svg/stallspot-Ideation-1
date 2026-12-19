/* "Message StallSpot support" on Help & FAQ (#my-requests): send the team a message and read their replies.
   Requests land in Admin › Support inbox. Legal complaints keep their own page (/legal/grievance). */
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase, type Tables } from '../lib/supabase'
import { must, rpc } from '../lib/api'
import { useSession } from '../lib/session'
import { ago } from '../lib/labels'
import { Badge, Button, ErrorNote, Field, useAction, useAsync } from '../ui'

const TOPICS: [string, string][] = [['account', 'My account or sign-in'], ['event_setup', 'Setting up my event'], ['stalls_bookings', 'Stalls and bookings'], ['payments', 'Payments'], ['plans', 'Plans'], ['technical', 'Something isn’t working'], ['other', 'Something else']]
const STATUS: Record<string, [string, 'warn' | 'info' | 'good']> = { open: ['With StallSpot', 'warn'], waiting: ['We replied', 'info'], resolved: ['Resolved', 'good'] }

export function SupportRequests() {
  const { session } = useSession()
  const uid = session?.user.id
  const q = useAsync(async () => {
    if (!uid) return null
    const tickets = must(await supabase.from('support_tickets').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(20)) as Tables<'support_tickets'>[]
    const notes = tickets.length ? must(await supabase.from('support_ticket_notes').select('*').in('ticket_id', tickets.map(t => t.id)).order('created_at')) as Tables<'support_ticket_notes'>[] : []
    return { tickets, notes }
  }, [uid])
  const [f, setF] = useState({ topic: 'other', subject: '', message: '' })
  const [reply, setReply] = useState<Record<string, string>>({})
  const a = useAction()
  const send = (e: FormEvent) => { e.preventDefault(); a.run('send', () => rpc('create_support_ticket', { p_subject: f.subject, p_message: f.message, p_topic: f.topic }), 'Sent. We usually reply within a working day.')
    .then(ok => { if (ok) { setF({ topic: 'other', subject: '', message: '' }); q.reload() } }) }
  return (
    <section id="my-requests" className="card stack" data-tour="help-support">
      <h2>Message StallSpot support</h2>
      {!uid ? <>
        <p className="small">Sign in and send us a message here; our reply appears on this page and in your notifications.</p>
        <Link className="btn btn-primary" to="/signin?next=%2Fhelp%23my-requests" style={{ alignSelf: 'flex-start' }}>Sign in to message us</Link>
        <p className="small muted">A complaint or a privacy request? Use the <Link to="/legal/grievance">contact & grievance page</Link>.</p>
      </> : <>
        <form className="stack" onSubmit={send}>
          <div className="grid">
            <Field label="About"><select value={f.topic} onChange={e => setF({ ...f, topic: e.target.value })}>{TOPICS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Subject" hint="Optional"><input maxLength={140} value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></Field>
          </div>
          <Field label="Your message" hint="Include the event name and stall code if it’s about a booking"><textarea required minLength={10} maxLength={4000} rows={4} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} /></Field>
          <ErrorNote error={a.error} />
          <Button variant="primary" busy={a.busy === 'send'} style={{ alignSelf: 'flex-start' }}>Send to StallSpot</Button>
        </form>
        {(q.data?.tickets.length ?? 0) > 0 && <>
          <h3>Your requests</h3>
          {q.data!.tickets.map(t => (
            <details key={t.id} className="faq" open={t.status === 'waiting'}>
              <summary>{t.subject} <Badge tone={STATUS[t.status][1]}>{STATUS[t.status][0]}</Badge></summary>
              <div className="faq-a stack">
                {q.data!.notes.filter(n => n.ticket_id === t.id).map(n => <div key={n.id} className="note"><p className="small muted" style={{ margin: 0 }}>{n.author_id === uid ? 'You' : 'StallSpot'} · {ago(n.created_at)}</p><p style={{ margin: '4px 0 0', whiteSpace: 'pre-line' }}>{n.body}</p></div>)}
                <Field label="Add a reply"><textarea rows={2} maxLength={4000} value={reply[t.id] ?? ''} onChange={e => setReply({ ...reply, [t.id]: e.target.value })} /></Field>
                <Button busy={a.busy === t.id} disabled={!(reply[t.id] ?? '').trim()} style={{ alignSelf: 'flex-start' }}
                  onClick={() => a.run(t.id, () => rpc('reply_support_ticket', { p_ticket: t.id, p_body: reply[t.id] }), 'Sent').then(ok => { if (ok) { setReply({ ...reply, [t.id]: '' }); q.reload() } })}>Send reply</Button>
                <p className="small muted" style={{ margin: 0 }}>Ref {t.ref}</p>
              </div>
            </details>))}
        </>}
      </>}
    </section>
  )
}
