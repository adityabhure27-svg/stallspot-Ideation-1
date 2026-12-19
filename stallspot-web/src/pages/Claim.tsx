import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { rpc } from '../lib/api'
import { useSession } from '../lib/session'
import { when } from '../lib/labels'
import { BrandLogo } from '../components/Brand'
import { HostVsListed } from '../components/HostVsListed'
import { catOf } from '../lib/categories'
import { Badge, Button, Card, ConfirmButton, ErrorNote, Loading, Note, useAction, useAsync, useTitle } from '../ui'

/**
 * The organizer's private link (/claim/:token) for a market StallSpot listed from public pages. No sign-in needed.
 * Three answers: Yes, host it on StallSpot (claim) · Show me insights for 3 days first · No, take it off StallSpot.
 * Listed markets belong to no organizer until someone says yes.
 */
type Insights = { views_total: number; views: { day: string; n: number }[]; saves: number; interested: number; calls: number }
type Invite = {
  state: 'open' | 'watching' | 'invalid' | 'expired' | 'claimed' | 'opted_out' | 'declined'
  interested?: number; contact_name?: string | null; expires_at?: string; watch_until?: string | null; insights?: Insights
  event?: { id: string; slug: string; title: string; city: string | null; venue_name: string | null; category: string; starts_at: string | null; ends_at: string | null; timezone: string; external_url: string | null; prepared?: boolean; stalls?: number; has_layout?: boolean }
}

export function ClaimPage() {
  const { token = '' } = useParams()
  const { session, ws, refresh, setCurrent } = useSession()
  const nav = useNavigate()
  const q = useAsync(async () => (await rpc('get_claim_invite', { p_token: token })) as unknown as Invite, [token])
  const a = useAction()
  const [hosting, setHosting] = useState(false)
  useTitle('Your market on StallSpot')
  const here = `/claim/${token}`
  const inv = q.data
  if (q.loading && !inv) return <div className="page"><Loading /></div>
  if (q.error) return <div className="page"><ErrorNote error={q.error} onRetry={q.reload} /></div>
  if (!inv || !['open', 'watching'].includes(inv.state) || !inv.event) {
    const msg = inv?.state === 'claimed' ? 'This market is already hosted on StallSpot. If that was you, open your organizer workspace.'
      : inv?.state === 'declined' ? 'Done. Your market is off StallSpot and we won’t contact you about it again. If you change your mind, you can join StallSpot any time.'
      : inv?.state === 'opted_out' ? 'Done. We won’t contact you about this again. If you change your mind, you can join StallSpot any time.'
      : inv?.state === 'expired' ? 'This link has expired. Reply to our message and we’ll send a fresh one.'
      : 'This link isn’t valid. Check you copied the whole link from the message.'
    return <div className="page" style={{ maxWidth: 640 }}><Card strong><BrandLogo height={32} /><h1>Your market on StallSpot</h1><p>{msg}</p>
      <Link className="btn btn-primary" to={inv?.state === 'claimed' ? '/organizer' : '/'} style={{ alignSelf: 'flex-start' }}>{inv?.state === 'claimed' ? 'Organizer workspace' : 'Go to StallSpot'}</Link></Card></div>
  }
  const ev = inv.event
  const cat = catOf(ev.category)
  const ins = inv.insights
  const watching = inv.state === 'watching'
  const claim = () => a.run('claim', async () => {
    const id = await rpc('claim_event', { p_token: token })
    await refresh(); setCurrent('organizer'); nav(`/organizer/events/${id}`)
  }, 'It’s yours: finish setting it up')
  const watch = () => a.run('watch', () => rpc('claim_invite_watch', { p_token: token }), 'Insights are on for 3 days').then(() => q.reload())
  const decline = () => a.run('no', () => rpc('claim_invite_decline', { p_token: token }), 'Taken off StallSpot').then(() => q.reload())
  const until = inv.watch_until ? new Date(inv.watch_until).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : null
  const claimButton = !session ? <div className="row" style={{ flexWrap: 'wrap' }}><Link className="btn btn-primary" to={`/signup?next=${encodeURIComponent(here)}`}>Create organizer account</Link><Link className="btn" to={`/signin?next=${encodeURIComponent(here)}`}>I have an account</Link></div>
    : !ws?.organizer ? <Link className="btn btn-primary" to={`/start?as=organizer&next=${encodeURIComponent(here)}`} style={{ alignSelf: 'flex-start' }}>Set up your organizer profile</Link>
    : <Button variant="primary" busy={a.busy === 'claim'} onClick={() => void claim()} style={{ alignSelf: 'flex-start' }}>Claim it as {ws.organizer.display_name}</Button>
  // An event the StallSpot team set up at the organizer's request: no listing insights, just claim it.
  if (ev.prepared) return (
    <div className="page" style={{ maxWidth: 760 }}>
      <BrandLogo height={32} />
      <h1>{inv.contact_name ? `${inv.contact_name}, your` : 'Your'} event is ready on StallSpot</h1>
      <Card strong tour="claim-event">
        <div className="row"><span className="badge" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span><Badge tone="brand">Set up by StallSpot</Badge></div>
        <h2>{ev.title}</h2>
        <p className="small">{when(ev.starts_at, ev.ends_at, ev.timezone)} · {[ev.venue_name, ev.city].filter(Boolean).join(', ') || 'Venue to be announced'}</p>
        <p className="small">{ev.stalls ? `${ev.stalls} stall${ev.stalls === 1 ? '' : 's'}` : 'No stalls yet'}{ev.has_layout ? ' and your layout picture' : ''} are set up. Claim it and it becomes your draft: check the details, prices, UPI and refund terms, tick the permissions declaration, then publish.</p>
        <p className="small muted">Nothing is public until you publish. Vendors pay you directly by UPI; StallSpot takes no commission. Publishing uses a plan credit (your first event is free with code <strong>FIRSTEVENT</strong>).</p>
        {claimButton}
        <ErrorNote error={a.error} />
      </Card>
      <p className="small"><Link to="/help#set-up-for-me">How StallSpot sets up events for you</Link></p>
    </div>
  )
  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <BrandLogo height={32} />
      <h1>{inv.contact_name ? `${inv.contact_name}, should we` : 'Should we'} host your market on StallSpot?</h1>
      <Card strong tour="claim-event">
        <div className="row"><span className="badge" style={{ background: cat.bg, color: cat.fg }}>{cat.label}</span><Badge tone="neutral">Listed by StallSpot</Badge>{watching && <Badge tone="info">Watching insights until {until}</Badge>}</div>
        <h2>{ev.title}</h2>
        <p className="small">{when(ev.starts_at, ev.ends_at, ev.timezone)} · {[ev.venue_name, ev.city].filter(Boolean).join(', ') || 'Venue to be announced'}</p>
        <p className="small muted">We listed it from your public pages so vendors could find it. It shows only those facts and a link to your page. Nothing is booked or charged in your name.</p>
      </Card>

      {ins && <Card tour="claim-insights">
        <div className="row between"><h2>{watching ? 'Live insights' : 'What’s happened so far'}</h2><Button variant="ghost" onClick={q.reload}>Refresh</Button></div>
        <div className="stat-row">
          {([['Page views', ins.views_total], ['Vendors interested', ins.interested], ['Asked for a call', ins.calls], ['Saved it', ins.saves]] as const).map(([l, n]) =>
            <div key={l}><b style={{ fontSize: 26 }}>{n}</b><br /><span className="small muted">{l}</span></div>)}
        </div>
        <ViewsChart days={ins.views} />
        <p className="small muted">Counts only: we never show you who looked, and vendors’ names and numbers stay private until they apply to you.</p>
      </Card>}

      <HostVsListed title="What changes if you host it here" />
      <Card>
        <h2>Your answer</h2>
        <div className="claim-choices">
          <div className="claim-choice">
            <strong>Yes, host it on StallSpot</strong>
            <span className="small muted">It becomes your draft event: add your stall layout, prices and refund terms, then publish. Vendors request stalls and pay you directly by UPI. No commission; your first event is free with code <strong>FIRSTEVENT</strong>.</span>
            {!hosting ? <Button variant="primary" onClick={() => setHosting(true)} style={{ alignSelf: 'flex-start' }}>Yes, host it</Button>
              : claimButton}
          </div>
          {!watching && <div className="claim-choice">
            <strong>Show me insights for 3 days first</strong>
            <span className="small muted">Keep the listing up and watch real numbers on this page (views, interested vendors, call requests). We’ll check in after 3 days; decide whenever you like.</span>
            <Button busy={a.busy === 'watch'} onClick={() => void watch()} style={{ alignSelf: 'flex-start' }}>Show me insights</Button>
          </div>}
          <div className="claim-choice">
            <strong>No, take it off StallSpot</strong>
            <span className="small muted">We remove the listing right away and won’t contact you about it again.</span>
            <ConfirmButton label="No, take it down" confirm="Remove this market from StallSpot now?" busy={a.busy === 'no'} onConfirm={() => void decline()} />
          </div>
        </div>
        <ErrorNote error={a.error} />
        <p className="small"><Link to="/help#claim">Questions about hosting on StallSpot</Link></p>
      </Card>
      {!watching && (inv.interested ?? 0) > 0 && <Note tone="good"><strong>{inv.interested} vendor{inv.interested === 1 ? '' : 's'}</strong> already said they’d like a stall here.</Note>}
    </div>
  )
}

/** Views per day for the last 7 days, as simple bars with the number on each (a table for screen readers). */
function ViewsChart({ days }: { days: { day: string; n: number }[] }) {
  const max = Math.max(1, ...days.map(d => d.n))
  const lbl = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short' })
  return (
    <figure className="views-chart" aria-label="Page views in the last 7 days">
      <div className="views-bars" aria-hidden>{days.map(d => <div key={d.day} className="views-col"><span className="small">{d.n}</span><i style={{ height: `${Math.max(4, (d.n / max) * 72)}px` }} /><span className="small muted">{lbl(d.day)}</span></div>)}</div>
      <table className="sr-only"><caption>Page views per day</caption><tbody>{days.map(d => <tr key={d.day}><th>{d.day}</th><td>{d.n}</td></tr>)}</tbody></table>
      <figcaption className="small muted">Page views, last 7 days</figcaption>
    </figure>
  )
}
