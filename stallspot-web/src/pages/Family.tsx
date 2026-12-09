import { Link, useParams } from 'react-router-dom'
import { useTitle } from '../ui'
import { NotFound } from '../components/States'

/* The StallSpot family: what's coming after stall booking. Kept off the home page on purpose; reached from Explore
   and the vendor/organizer menus. Everything here is "coming soon": no sign-ups, payments or data collection yet. */
type Pillar = { key: string; name: string; line: string; for: string; points: string[] }
const PILLARS: Pillar[] = [
  { key: 'gifting', name: 'StallSpot Gifting', line: 'Curated gift boxes filled with products from vendors you meet at our events.', for: 'Vendors with products that make good gifts',
    points: ['Four boxes, from a starter box to a premium box for offices and festivals.', 'Each box has a few product spots. A vendor fills one spot with one product.',
      'Every box carries a card naming the makers inside, so buyers can find you at the next market.'] },
  { key: 'connect', name: 'StallSpot Connect', line: 'A directory where organizers, vendors, decorators, venues and other event services find each other.', for: 'Everyone who makes events happen',
    points: ['Profiles by role: organizers, vendors, decorators, venues, photographers, sound and lights, tents and furniture.', 'Search by city and role, see past events, and send an enquiry in one step.',
      'Includes office and cafeteria brand days: companies looking for vendors can post them here.'] },
  { key: 'spotlight', name: 'StallSpot Spotlight', line: 'Win a sponsored stall at a special event through community challenges and voting.', for: 'Vendors and new brands',
    points: ['We announce a challenge with a theme, like “best festive product” or “most creative stall”.', 'Brands enter with photos and a short story. The community votes, one vote per account.',
      'Winners get a sponsored stall space at a special event, and are featured on StallSpot.'] },
  { key: 'gather', name: 'StallSpot Gather', line: 'Meetups and workshops for the StallSpot community.', for: 'Vendors, organizers and makers',
    points: ['Vendor meetups, organizer roundtables, and hands-on workshops (pricing, stall display, packaging).', 'Small, city-based and easy to join. RSVP from the app.',
      'A place to meet the people you’ll share a market with.'] },
  { key: 'community', name: 'StallSpot Community', line: 'WhatsApp groups and channels for vendors and organizers, by city and interest.', for: 'Anyone who wants to stay in the loop',
    points: ['City groups for vendors and organizers: new events, tips and last-minute stall openings.', 'Clear rules and moderators, so groups stay useful and spam-free.',
      'Group links will appear here once they open.'] },
  { key: 'originals', name: 'StallSpot Originals', line: 'Signature markets and events run by StallSpot itself.', for: 'Vendors and visitors',
    points: ['Markets we plan and run, with stalls booked through StallSpot like any other event.', 'A showcase for Spotlight winners and Gifting vendors.'] },
]

/* Gifting: four example boxes. Each spot is a product category one vendor can fill with one product. */
const BOXES: { name: string; tag: string; spots: string[] }[] = [
  { name: 'Starter Box', tag: 'A small thank-you', spots: ['Sweet treat', 'Handmade card', 'Small keepsake'] },
  { name: 'Classic Box', tag: 'Birthdays and get-togethers', spots: ['Gourmet snack', 'Candle or fragrance', 'Handmade keepsake', 'Note card'] },
  { name: 'Premium Box', tag: 'Celebrations and festivals', spots: ['Artisan food', 'Self-care', 'Home décor', 'Handcrafted accessory', 'Note card'] },
  { name: 'Signature Box', tag: 'Offices and bulk orders', spots: ['Festive treat', 'Décor piece', 'Wellness', 'Desk or lifestyle item', 'Branded card', 'Your pick'] },
]

function Soon() { return <span className="badge badge-neutral" style={{ alignSelf: 'flex-start' }}>Coming soon</span> }

export function FamilyHub() {
  useTitle('The StallSpot family')
  return (
    <div className="page">
      <div className="stack" style={{ gap: 6 }}>
        <span className="eyebrow">More than a stall booking app</span>
        <h1>The StallSpot family</h1>
        <p className="muted">What we’re building next for vendors, organizers and the people around them. None of these are open yet.</p>
      </div>
      <div className="family" data-tour="family-list">
        {PILLARS.map(p => (
          <Link key={p.key} to={`/family/${p.key}`} className="glass family-card family-link">
            <img src={`/brand/family/${p.key}.webp`} alt={p.name} loading="lazy" width={560} height={300} />
            <p className="small">{p.line}</p>
            <div className="row between"><Soon /><span className="small link-more">Learn more →</span></div>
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
          <Soon />
        </div>
      </section>
      <section className="stack" aria-labelledby="idea-h">
        <h2 id="idea-h">The idea</h2>
        <ul className="family-points">{p.points.map(t => <li key={t}>{t}</li>)}</ul>
      </section>
      {p.key === 'gifting' && <GiftingBoxes />}
      <p className="small muted">This is a plan, not an offer yet. Details may change before it opens, and we’ll announce it in the app first.</p>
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
