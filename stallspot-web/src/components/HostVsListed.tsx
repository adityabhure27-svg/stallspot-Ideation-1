/* Why host on StallSpot: what a hosted event gets that a market StallSpot lists from public pages doesn't.
   Shown to organizers on the claim page and the organizer start page. Every row must stay true to the app. */
const ROWS: [string, string, string][] = [
  ['Where it shows', 'First, in “Book a stall on StallSpot” at the top of the home page and Explore', 'Below, under “More markets”'],
  ['Badge', '“Book on StallSpot” and “Verified organizer · your name”', '“Listed · info only”'],
  ['Event page', 'Your photos, description, rules, refund terms and live stall map', 'Dates, place and a link to your own page'],
  ['Stall requests', 'Vendors pick a stall and request it here; you offer, they pay you by UPI, you verify', 'None: vendors can only say they’re interested'],
  ['Stalls left', 'Shown live on every card', 'Not shown'],
  ['Vendors’ details', 'Name, business and contact of every vendor who applies to you', 'A count only; names stay private'],
  ['Running the event', 'Bookings, payment checks, event staff with ID cards, event-day help requests, analytics', 'Nothing to run'],
]

export function HostVsListed({ title = 'Why host your event on StallSpot' }: { title?: string }) {
  return (
    <section className="card stack" data-tour="host-vs-listed">
      <h2>{title}</h2>
      <p className="small muted" style={{ margin: 0 }}>StallSpot also lists some markets from their organizers’ public pages, so vendors can find them. Hosted events always come first and are the only ones vendors can book here.</p>
      <div className="stack" style={{ gap: 10 }}>{ROWS.map(([what, hosted, listed]) => (
        <div key={what} className="hvl-row">
          <strong className="small">{what}</strong>
          <p className="small" style={{ margin: 0 }}><span className="badge book-inline">Hosted</span> {hosted}</p>
          <p className="small muted" style={{ margin: 0 }}><span className="badge">Listed</span> {listed}</p>
        </div>))}</div>
      <p className="small" style={{ margin: 0 }}>No commission on stall money: vendors pay you directly. You pay only for a listing plan, and your first event is free with code <strong>FIRSTEVENT</strong>.</p>
    </section>
  )
}
