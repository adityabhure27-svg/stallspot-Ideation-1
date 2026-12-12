import { Link, useNavigate, useParams } from 'react-router-dom'
import { rpc } from '../lib/api'
import { useSession } from '../lib/session'
import { when } from '../lib/labels'
import { BrandLogo, catOf } from '../components/Brand'
import { Badge, Button, Card, ErrorNote, Loading, Note, useAction, useAsync, useTitle } from '../ui'

/**
 * A private claim link from an organizer invite (/claim/:token). StallSpot listed their market; claiming makes it
 * their own draft event on StallSpot, with the vendors who already asked for a stall. No sign-in needed to look.
 */
type Invite = {
  state: 'open' | 'invalid' | 'expired' | 'claimed' | 'opted_out'
  interested?: number; contact_name?: string | null; expires_at?: string
  event?: { id: string; slug: string; title: string; city: string | null; venue_name: string | null; category: string; starts_at: string | null; ends_at: string | null; timezone: string; external_url: string | null }
}

export function ClaimPage() {
  const { token = '' } = useParams()
  const { session, ws, refresh, setCurrent } = useSession()
  const nav = useNavigate()
  const q = useAsync(async () => (await rpc('get_claim_invite', { p_token: token })) as unknown as Invite, [token])
  const a = useAction()
  useTitle('Claim your market on StallSpot')
  const here = `/claim/${token}`
  const inv = q.data
  if (q.loading && !inv) return <div className="page"><Loading /></div>
  if (q.error) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  if (!inv || inv.state !== 'open' || !inv.event) {
    const msg = inv?.state === 'claimed' ? 'This market has already been claimed. If that was you, open your organizer workspace.'
      : inv?.state === 'opted_out' ? 'Done. We won’t contact you about this again. If you change your mind, you can join StallSpot any time.'
      : inv?.state === 'expired' ? 'This invite link has expired. Reply to our message and we’ll send a fresh one.'
      : 'This link isn’t valid. Check you copied the whole link from the message.'
    return <div className="page" style={{ maxWidth: 640 }}><Card strong><BrandLogo height={32} /><h1>Claim your market</h1><p>{msg}</p>
      <Link className="btn btn-primary" to={inv?.state === 'claimed' ? '/organizer' : '/'} style={{ alignSelf: 'flex-start' }}>{inv?.state === 'claimed' ? 'Organizer workspace' : 'Go to StallSpot'}</Link></Card></div>
  }
  const ev = inv.event
  const cat = catOf(ev.category)
  const n = inv.interested ?? 0
  const claim = () => a.run('claim', async () => {
    const id = await rpc('claim_event', { p_token: token })
    await refresh(); setCurrent('organizer'); nav(`/organizer/events/${id}`)
  }, 'It’s yours: finish setting it up')
  const optOut = () => a.run('out', () => rpc('claim_invite_opt_out', { p_token: token }), 'You won’t hear from us about this again').then(() => q.reload())
  return (
    <div className="page" style={{ maxWidth: 720 }}>
      <BrandLogo height={32} />
      <h1>{inv.contact_name ? `${inv.contact_name}, claim` : 'Claim'} your market on StallSpot</h1>
      <Card strong tour="claim-event">
        <div className="row"><span className="badge" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span><Badge tone="neutral">Listed by StallSpot</Badge></div>
        <h2>{ev.title}</h2>
        <p className="small">{when(ev.starts_at, ev.ends_at, ev.timezone)} · {[ev.venue_name, ev.city].filter(Boolean).join(', ') || 'Venue to be announced'}</p>
        {n > 0 ? <Note tone="good"><strong>{n} vendor{n === 1 ? '' : 's'}</strong> already asked for a stall here on StallSpot. Claim it and they come to your leads.</Note>
          : <Note tone="info">Vendors browsing StallSpot can already find this market. Claim it to take their stall requests here.</Note>}
      </Card>
      <Card>
        <h2>What happens when you claim it</h2>
        <ol className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
          <li>It becomes your draft event. Nothing goes live until you publish it.</li>
          <li>Add your stall layout, prices, refund terms and permissions. A few minutes on your phone.</li>
          <li>Vendors request stalls and pay you directly by UPI. StallSpot takes no commission and never holds stall money.</li>
        </ol>
        <p className="small">Your first event is free with code <strong>FIRSTEVENT</strong>. <Link to="/help#claim">Questions about claiming</Link></p>
        <ErrorNote error={a.error} />
        {!session ? <div className="row">
          <Link className="btn btn-primary" to={`/signup?next=${encodeURIComponent(here)}`}>Create organizer account</Link>
          <Link className="btn" to={`/signin?next=${encodeURIComponent(here)}`}>I have an account</Link></div>
        : !ws?.organizer ? <Link className="btn btn-primary" to={`/start?as=organizer&next=${encodeURIComponent(here)}`} style={{ alignSelf: 'flex-start' }}>Set up your organizer profile</Link>
        : <Button variant="primary" busy={a.busy === 'claim'} onClick={() => void claim()} style={{ alignSelf: 'flex-start' }}>Claim it as {ws.organizer.display_name}</Button>}
      </Card>
      <Card>
        <p className="small">The listing shows only public facts about your market, with a link to your own page. To have it removed, use “I run this market” on the <Link to={`/e/${ev.slug}`}>listing</Link>.</p>
        <Button variant="ghost" busy={a.busy === 'out'} onClick={() => void optOut()} style={{ alignSelf: 'flex-start' }}>Not interested: don’t contact me again</Button>
      </Card>
    </div>
  )
}
