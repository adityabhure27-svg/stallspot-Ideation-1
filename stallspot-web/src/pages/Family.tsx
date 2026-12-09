import { Link, useParams } from 'react-router-dom'
import { useTitle } from '../ui'
import { NotFound } from '../components/States'
import { PILLARS } from '../lib/family'

/* The StallSpot family: what's coming after stall booking. Kept off the home page on purpose; reached from Explore
   and the vendor/organizer menus. Everything here is "coming soon": no sign-ups, payments or data collection yet. */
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
