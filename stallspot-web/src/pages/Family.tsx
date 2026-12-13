import { Link, useParams } from 'react-router-dom'
import { Empty, ErrorNote, Loading, useAsync, useTitle } from '../ui'
import { NotFound } from '../components/States'
import { PILLARS } from '../lib/family'
import { discover, EventCard } from './Discover'
import { supabase } from '../lib/supabase'
import { must } from '../lib/api'
import { useSession } from '../lib/session'

/* The StallSpot family. Open now: Gather (meetups), Originals (events StallSpot runs), Community (WhatsApp groups).
   Coming soon (no sign-ups, payments or data collection yet): Gifting, Spotlight, Connect. */
/* Gifting: four example boxes. Each spot is a product category one vendor can fill with one product. */
const BOXES: { name: string; tag: string; spots: string[] }[] = [
  { name: 'Starter Box', tag: 'A small thank-you', spots: ['Sweet treat', 'Handmade card', 'Small keepsake'] },
  { name: 'Classic Box', tag: 'Birthdays and get-togethers', spots: ['Gourmet snack', 'Candle or fragrance', 'Handmade keepsake', 'Note card'] },
  { name: 'Premium Box', tag: 'Celebrations and festivals', spots: ['Artisan food', 'Self-care', 'Home décor', 'Handcrafted accessory', 'Note card'] },
  { name: 'Signature Box', tag: 'Offices and bulk orders', spots: ['Festive treat', 'Décor piece', 'Wellness', 'Desk or lifestyle item', 'Branded card', 'Your pick'] },
]

function Soon({ live = false }: { live?: boolean }) {
  return <span className={`badge ${live ? 'badge-good' : 'badge-neutral'}`} style={{ alignSelf: 'flex-start' }}>{live ? 'Open now' : 'Coming soon'}</span>
}

export function FamilyHub() {
  useTitle('The StallSpot family')
  return (
    <div className="page">
      <div className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">More than a stall booking app</span>
        <h1>The StallSpot family</h1>
        <p className="muted">More for vendors, organizers and the people around them. Gather, Originals and Community are open now; the rest are on the way.</p>
      </div>
      <div className="family" data-tour="family-list">
        {PILLARS.map(p => (
          <Link key={p.key} to={`/family/${p.key}`} className="glass family-card family-link">
            <img src={`/brand/family/${p.key}.webp`} alt={p.name} loading="lazy" width={560} height={300} />
            <p className="small">{p.line}</p>
            <div className="row between"><Soon live={p.live} /><span className="small link-more">{p.live ? 'Open →' : 'Learn more →'}</span></div>
          </Link>
        ))}
      </div>
    </div>
  )
}

export function FamilyPage() {
  const { key } = useParams()
  const p = PILLARS.find(x => x.key === key)
  useTitle(p?.name ?? 'Not found')
  if (!p) return <NotFound />
  return (
    <div className="page">
      <p className="small"><Link to="/family">← The StallSpot family</Link></p>
      <section className="glass family-hero">
        <img src={`/brand/family/${p.key}.webp`} alt={p.name} width={560} height={300} />
        <div className="stack" style={{ gap: 8 }}>
          <h1>{p.name}</h1>
          <p>{p.line}</p>
          <p className="small muted">For: {p.for}</p>
          <Soon live={p.live} />
        </div>
      </section>
      <section className="stack" aria-labelledby="idea-h">
        <h2 id="idea-h">The idea</h2>
        <ul className="family-points">{p.points.map(t => <li key={t}>{t}</li>)}</ul>
      </section>
      {p.key === 'gifting' && <GiftingBoxes />}
      {p.key === 'gather' && <Listing title="Upcoming meetups" query={{ category: 'meetup' }} empty="No meetups scheduled yet." more="/explore?category=meetup"
        hint={<>Organizers can host one too: create an event and pick <strong>Meetups</strong> as the category. <Link to="/help#gather">How meetups work</Link></>} />}
      {p.key === 'originals' && <Listing title="StallSpot Originals" query={{ original: true }} empty="The first StallSpot Original will be announced here." more="/explore?originals=1"
        hint={<>Book a stall at an Original just like any other event. <Link to="/help#originals">About Originals</Link></>} />}
      {p.key === 'community' && <Groups />}
      {!p.live && <p className="small muted">This is a plan, not an offer yet. Details may change before it opens, and we’ll announce it in the app first.</p>}
    </div>
  )
}

function GiftingBoxes() {
  return (
    <>
      <section className="stack" aria-labelledby="boxes-h" data-tour="gift-boxes">
        <div><h2 id="boxes-h">Four boxes, one spot per product</h2>
          <p className="small muted">An example of how the boxes could look. Each dashed spot is open for one vendor’s product.</p></div>
        <div className="gift-grid">
          {BOXES.map(b => (
            <article key={b.name} className="glass gift-box">
              <div><h3>{b.name}</h3><p className="small muted">{b.tag} · {b.spots.length} products</p></div>
              <ul className="gift-spots">{b.spots.map(s => <li key={s}><span>{s}</span><span className="small">Your product here</span></li>)}</ul>
            </article>
          ))}
        </div>
      </section>
      <section className="stack" aria-labelledby="join-h">
        <h2 id="join-h">How vendors would join</h2>
        <ol className="family-points">
          <li><strong>Pick a box and a spot</strong> that fits your product, for example “Candle or fragrance” in the Classic Box.</li>
          <li><strong>Send one product</strong> with photos, price and how many you can supply each month.</li>
          <li><strong>We review it</strong> for quality, packaging and fit with the box.</li>
          <li><strong>Your product goes in the box</strong>, with your name and StallSpot profile on the makers’ card inside.</li>
        </ol>
      </section>
    </>
  )
}

function Listing({ title, query, empty, more, hint }: { title: string; query: { category?: string; original?: boolean }; empty: string; more: string; hint: React.ReactNode }) {
  const q = useAsync(() => discover({ ...query, limit: 12 }), [query.category, query.original])
  return (
    <section className="stack" aria-labelledby="list-h" data-tour="family-listing">
      <div className="section-head"><h2 id="list-h">{title}</h2>{(q.data?.length ?? 0) > 0 && <Link to={more} className="btn btn-ghost">See all</Link>}</div>
      <p className="small muted">{hint}</p>
      {q.loading && !q.data && <Loading />}
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.data && q.data.length === 0 && <Empty title={empty}>Turn on stall alerts in your profile and we’ll tell you when one opens near you.</Empty>}
      {q.data && q.data.length > 0 && <div className="grid">{q.data.map(e => <EventCard key={e.id} e={e} />)}</div>}
    </section>
  )
}

const AUDIENCE: Record<string, string> = { vendors: 'Vendors', organizers: 'Organizers', everyone: 'Everyone' }
function Groups() {
  const { session } = useSession()
  const q = useAsync(async () => (session ? must(await supabase.from('community_groups').select('id,name,city,audience,link,moderator').eq('is_active', true).order('city', { nullsFirst: true }).order('sort_order')) : null), [session?.user.id])
  return (
    <section className="stack" aria-labelledby="groups-h" data-tour="family-listing">
      <h2 id="groups-h">Groups</h2>
      <p className="small muted">Every group follows the <Link to="/legal/community">Community Guidelines</Link> and has a named moderator. Never share OTPs or pay anyone who messages you from a group.</p>
      {!session && <Empty title="Sign in to see the group links">Links are shown to members only, to keep groups free of spam. <Link to="/signin?next=/family/community">Sign in</Link> or <Link to="/signup">create a free account</Link>.</Empty>}
      {q.loading && !q.data && <Loading />}
      <ErrorNote error={q.error} onRetry={q.reload} />
      {q.data && q.data.length === 0 && <Empty title="No groups yet.">The first city groups open soon.</Empty>}
      {q.data && q.data.length > 0 && <div className="stack" style={{ gap: 8 }}>{q.data.map(g => (
        <div key={g.id} className="glass list-item" style={{ padding: '12px 14px', borderRadius: 14 }}>
          <div className="stack" style={{ gap: 2 }}><strong>{g.name}</strong><span className="small muted">{g.city ?? 'All of India'} · {AUDIENCE[g.audience] ?? g.audience} · Moderator: {g.moderator}</span></div>
          <a className="btn btn-dark" href={g.link} target="_blank" rel="noopener noreferrer">Join on WhatsApp</a>
        </div>))}</div>}
    </section>
  )
}
