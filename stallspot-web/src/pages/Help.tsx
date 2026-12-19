import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTitle } from '../ui'
import { SupportRequests } from '../components/SupportRequests'

/* Help & FAQ: short answers in plain words, grouped by who's asking. Every answer matches how the app works today;
   change it here when the rules change. Deep links: /help#<id>. */
type QA = { id: string; q: string; a: React.ReactNode; words?: string }
export const GROUPS: { key: string; title: string; items: QA[] }[] = [
  { key: 'start', title: 'Getting started', items: [
    { id: 'what', q: 'What is StallSpot?', a: <>A place to find markets, fairs and pop-ups, see their stall layouts, and request a stall. Organizers list events and manage requests, offers and payment checks in one place.</> },
    { id: 'city', q: 'How do I see events in my city?', a: <>Each time you visit, pick your city (or confirm the one you chose last time) (or tap <em>Use my current location</em>). Discover, Explore and search then show that city’s events first; nearby areas count too, so Delhi-NCR includes Gurugram and Noida. Change it any time with the city button at the top, or choose <em>Show all of India</em>. Your choice is saved on your device only, and your location never leaves your phone.</>, words: 'city location near me change city all india delhi ncr mumbai pune bengaluru' },
    { id: 'account', q: 'Do I need an account to look around?', a: <>No. Anyone can browse events, layouts and stall details. You only sign up (one short step, on the same page) when you send a request, an enquiry or a callback request.</> },
    { id: 'age', q: 'Who can sign up?', a: <>Anyone 18 or older who agrees to the <Link to="/legal/terms">Terms</Link> and <Link to="/legal/privacy">Privacy Policy</Link>.</> },
    { id: 'family', q: 'What are Gather, Originals, Community, Gifting, Spotlight and Connect?', a: <>The <Link to="/family">StallSpot family</Link>. Open now: <strong>Gather</strong> (free meetups and workshops), <strong>Originals</strong> (markets StallSpot runs itself) and <strong>Community</strong> (WhatsApp groups by city). Coming next: Gifting (gift boxes with vendors’ products), Spotlight (win a sponsored stall by community vote) and Connect (a directory of event people).</>, words: 'gifting connect spotlight gather community originals gift box coming soon family' },
    { id: 'gather', q: 'How do meetups work?', a: <>Open a meetup and tap <em>RSVP</em>: it’s free, and if you’re new you add your details in one short step. If it’s full you join the waitlist, and we tell you as soon as a spot opens. You get a reminder the day before. Can’t make it? Cancel your RSVP on the meetup page so the next person can come. Organizers host one by creating an event with the <em>Meetups</em> category; meetups don’t use a plan credit.</>, words: 'meetup rsvp waitlist workshop gather free reminder capacity' },
    { id: 'originals', q: 'What is a StallSpot Original?', a: <>A market StallSpot plans and runs itself, marked with a <em>StallSpot Original</em> badge. You request and book a stall the same way as any other event. Find them with the <em>StallSpot Originals</em> filter on <Link to="/explore?originals=1">Explore</Link>.</>, words: 'original badge stallspot events run' },
    { id: 'community', q: 'How do I join a StallSpot WhatsApp group?', a: <>Sign in and open <Link to="/family/community">Community</Link> to see the groups for your city. Each has a named moderator and follows the <Link to="/legal/community">Community Guidelines</Link>. StallSpot will never ask for an OTP or payment in a group.</>, words: 'whatsapp group community channel join' },
    { id: 'hosted-vs-listed', q: 'What’s the difference between “Book on StallSpot” and “Listed”?', a: <><strong>Book on StallSpot</strong> events are run on StallSpot by a verified organizer (we check every organizer before they can publish): you see the live stall map and how many stalls are left, request a stall here, and pay the organizer directly by UPI; the organizer confirms your booking once they see your payment. They always come first in Discover and Explore. <strong>Listed</strong> markets are ones StallSpot copied from their organizer’s public page so you can find them: only dates and the place, and you book with the organizer on their own page. Filter Explore by <Link to="/explore?hosted=1">Bookable on StallSpot</Link> to see only events you can book here.</>, words: 'hosted listed verified organizer book on stallspot info only difference badge filter' },
    { id: 'listed', q: 'What does “Listed by StallSpot” mean?', a: <>We list some markets from their organizer’s own public page so you can find them in one place. Only public facts are shown: name, dates, place and a link to the organizer. Book those stalls with the organizer on their page; StallSpot isn’t involved in that booking. Tap <em>I want a stall here</em> to show the organizer there’s demand: it’s free and isn’t a booking, and we tell you if stall booking opens on StallSpot.</>, words: 'listed listing external organizer page want stall interest demand' },
    { id: 'claim', q: 'I run a market StallSpot listed. What are my options?', a: <>Listed markets belong to no organizer: StallSpot lists them from public pages so vendors can show interest. If we sent you a private link, open it and choose: <em>Yes, host it on StallSpot</em> (it becomes your draft event with the vendors who were interested; first event free with code FIRSTEVENT, no commission), <em>Show me insights for 3 days first</em> (watch page views, interested vendors and call requests on that page, then decide), or <em>No, take it off StallSpot</em> (removed at once, and we won’t contact you again). No link? On the listing, tap <em>I run this market</em> and we’ll check it’s you within 2 working days.</>, words: 'claim organizer listed take down remove my market insights views decline host' },
    { id: 'get-stall', q: 'What do “I’m interested” and “Request a call” do on a listed market?', a: <>Some markets are listed by StallSpot before their organizer joins. Tap <em>I’m interested</em> to join the list of vendors who want a stall there, or <em>Request a call</em> and someone from StallSpot will ring you about it. We invite the organizer and tell them how many vendors are interested; we never share your name or number with them. When they start taking bookings on StallSpot, you hear first. It’s free and isn’t a booking. The listing also shows the stall price and how to book directly, when the organizer’s public pages say so.</>, words: 'interested request call callback listed organizer not on stallspot get me a stall' },
    { id: 'brand', q: 'What is a brand page, and how do invites work?', a: <>Your brand page (<Link to="/vendor/brand">My brand page</Link>) shows your logo, product photos, price range and what you need at a stall, at stallspot.in/v/your-name. Organizers browse brand pages and invite vendors to their events. An invite isn’t a booking: tapping <em>Request a stall</em> sends the organizer a stall request, then the usual steps follow (they offer a stall, you pay them, they confirm). Your phone and email are never shown on the page. You can turn invites off, hide the page from the public, or mute an organizer. Invites expire after 7 days.</>, words: 'brand page profile invite invitation organizer photos mute public' },
    { id: 'employee-id', q: 'What are StallSpot IDs and staff ID cards?', a: <>Everyone who works for StallSpot has a permanent ID like SS-FND-001 (the middle part is their role: FND founder, OPS operations, MKT marketing, INT intern, FRL freelancer and so on). Organizers’ event staff get an ID like ES-00012, and organizers can print their cards from <em>Staff</em>. Every card has a QR code: scan it, or type the ID at <Link to="/verify">stallspot.in/verify</Link>, to see the person’s name, role, who they work for and whether the ID is still valid. Event staff work for the organizer, not for StallSpot. StallSpot team members sign in with their email or the mobile number on their team record (Sign in, or Team sign-in); vendors and organizers sign in with their email.</>, words: 'employee id card staff badge verify qr check team intern freelancer mobile number phone login sign in' },
    { id: 'assistant', q: 'What can the StallSpot assistant do?', a: <>Tap <em>Ask StallSpot</em> on any page, or open <Link to="/support">Support</Link>. It answers questions from this Help page and can do things with you step by step: create a vendor or organizer account, create a draft event with its first row of stalls, find markets and send a stall request (or “Get me a stall”), show your requests and bookings, and pass a complaint to our team. It uses the same rules as the website, and every task has a link to do it there instead. It understands simple English and Hinglish.</>, words: 'assistant chatbot chat bot support ask help bot hinglish' },
    { id: 'cost-vendor', q: 'Does StallSpot charge vendors?', a: <>No. Vendors never pay StallSpot. You pay the stall fee to the organizer directly, and StallSpot never holds that money.</>, words: 'fee free charge commission' },
  ] },
  { key: 'vendors', title: 'Booking a stall (vendors)', items: [
    { id: 'how-book', q: 'How does booking a stall work?', a: <ol>
      <li><strong>Request:</strong> pick a stall on the layout (or just a category) and send a request. This doesn’t reserve anything yet.</li>
      <li><strong>Offer:</strong> the organizer reviews it and offers you a stall.</li>
      <li><strong>Accept and pay:</strong> accept the offer, pay the organizer by UPI or bank transfer, and add the payment reference (UTR) or a screenshot.</li>
      <li><strong>Confirmed:</strong> your booking is confirmed only when the organizer checks your payment.</li></ol>, words: 'request offer proposal accept confirm steps' },
    { id: 'request-vs-booking', q: 'Is my stall booked once I send a request?', a: <>Not yet. A request, an offer, a submitted payment and a confirmed booking are separate steps. Only a <strong>Confirmed</strong> badge means the stall is yours.</>, words: 'reserved held status' },
    { id: 'enquiry', q: 'What’s the difference between an enquiry and a request?', a: <>An enquiry is a question or a callback request: a conversation, not a booking. Some events take enquiries only; the organizer then arranges stalls with you directly.</>, words: 'lead callback question' },
    { id: 'colours', q: 'What do the stall colours mean?', a: <><strong>Available</strong>: you can request it. <strong>On hold</strong>: offered to another vendor right now; it may free up. <strong>Booked</strong>: taken. <strong>Not for sale</strong>: the organizer isn’t offering it.</>, words: 'held legend map layout green' },
    { id: 'offer-expiry', q: 'How long do I have to accept an offer?', a: <>If the organizer set a response time, the offer shows a deadline; after it, the stall is released automatically. Otherwise it stays open until you answer or the organizer withdraws it.</>, words: 'deadline expire hold time' },
    { id: 'one-request', q: 'Can I send more than one request for the same event?', a: <>One open request per event. Change it or withdraw it from <em>Requests</em> in your workspace, then send a new one.</>, words: 'duplicate another second' },
    { id: 'pay', q: 'How do I pay?', a: <>After you accept an offer, the organizer’s UPI ID and instructions appear on the booking. Pay them directly, then add the UTR number or a screenshot under <em>Payments</em>.</>, words: 'upi utr screenshot proof transfer' },
    { id: 'pay-rejected', q: 'My payment couldn’t be verified. What now?', a: <>The organizer tells you why (for example, the amount didn’t match). Your stall stays with you while you fix it: add the correct reference or a clearer screenshot from <em>Payments</em>.</>, words: 'rejected wrong failed' },
    { id: 'alerts', q: 'How do I hear about new events?', a: <>In <em>Profile</em>, turn on stall alerts and pick your cities and event types. We’ll tell you when stalls open.</>, words: 'notification alert email' },
    { id: 'event-help', q: 'Something’s wrong at my stall during the event', a: <>Open <em>Help</em> in your workspace and send a help request (power, water, setup…). It goes to the organizer and their event staff. Only vendors with a confirmed stall at that event can send one.</>, words: 'power water assistance staff' },
  ] },
  { key: 'refunds', title: 'Cancellations & refunds', items: [
    { id: 'refund-who', q: 'Who handles refunds?', a: <>The organizer. Every event shows the organizer’s own cancellation and refund terms; read them before you request. Since you paid the organizer, they refund you directly.</>, words: 'refund money back cancel' },
    { id: 'cancel-vendor', q: 'Can I cancel my booking?', a: <>Before it’s confirmed, you can withdraw your request or decline the offer. After it’s confirmed, contact the organizer; their refund terms apply.</>, words: 'withdraw decline' },
    { id: 'event-cancelled', q: 'What if the event is cancelled?', a: <>You’ll get a notification. The organizer contacts you about refunds under their terms. If they don’t respond, <Link to="/legal/grievance">raise a grievance</Link>.</>, words: 'called off postponed' },
  ] },
  { key: 'organizers', title: 'Running an event (organizers)', items: [
    { id: 'set-up-for-me', q: 'Can StallSpot set up my event for me?', a: <>Yes. Message us (below) or call the team: we add your event details, stalls, layout picture, UPI details and refund terms for you, then send you a private claim link. Sign in as an organizer, open the link and the event becomes your draft. Check everything, tick the permissions declaration and publish. Publishing uses a plan credit as usual (your first event is free with code FIRSTEVENT); there’s no commission on stall bookings.</>, words: 'help setup set up for me claim link team assisted' },
    { id: 'modes', q: 'Collect leads or book stalls online: which should I pick?', a: <>
      <p><strong>Collect leads</strong>: vendors send enquiries and callback requests; you talk to them and arrange stalls and payment yourself. Good for curated or very large events.</p>
      <p><strong>Book stalls online</strong>: vendors pick a stall on your layout and request it; you offer it, they pay you directly, you verify. Good for markets with a stall map and fixed prices.</p>
      <p><strong>Both</strong>: online booking plus enquiries for vendors with questions first. You can change this later (vendors who already applied keep what they have).</p></>, words: 'lead generation website booking combined mode' },
    { id: 'publish', q: 'What do I need before I can publish?', a: <>Event details and dates, your stalls (for online booking), your payment details, your cancellation & refund terms, and a tick confirming you have the permissions to hold the event. The publish panel lists anything missing.</>, words: 'permission declaration checklist' },
    { id: 'verify', q: 'How do I verify a vendor’s payment quickly?', a: <>Open <em>Payments</em>. Each card shows the amount due, the vendor’s reference or screenshot, and the booking. Match it with your UPI app, then tap <em>Verify & confirm booking</em>. If it doesn’t match, choose reject or ask for a new proof and say why.</>, words: 'check confirm utr' },
    { id: 'plans', q: 'What does StallSpot cost organizers?', a: <>You buy event credits to publish, from ₹199. Your first event can be free with the code FIRSTEVENT. There are no commissions on stall fees.</>, words: 'price plan billing coupon' },
    { id: 'staff', q: 'Can my team help run the event?', a: <>Yes. Invite staff from the event page and choose what each person can do (view bookings, allocate stalls, handle help requests).</>, words: 'team staff invite' },
    { id: 'cancel-event', q: 'I have to cancel my event', a: <>Use <em>Cancel event</em> on the event page and give a reason. Vendors with bookings are notified. Refund them under your published terms.</> },
  ] },
  { key: 'account', title: 'Your account & data', items: [
    { id: 'contact', q: 'How do I contact StallSpot?', a: <>Sign in and use <a href="#my-requests">Message StallSpot support</a> at the bottom of this page. Our reply appears there and in your notifications, usually within a working day. The team can also send you a link to set a new password, resend your confirmation email, or correct your details; we never ask for your password. For a complaint or a privacy request, use the <Link to="/legal/grievance">contact & grievance page</Link>.</>, words: 'contact support help message team whatsapp call password email ticket' },
    { id: 'export', q: 'Can I get a copy of my data?', a: <>Yes. Go to your profile (vendors) or settings (organizers) and tap <em>Download my data</em>.</>, words: 'privacy dpdp export' },
    { id: 'delete', q: 'How do I delete my account?', a: <>Use <Link to="/delete-account">Delete account</Link>. If you have upcoming confirmed bookings or live events, finish or cancel those first.</>, words: 'remove close' },
    { id: 'report', q: 'How do I report an event or a problem?', a: <>Use <em>Report this event</em> on the event page, or the <Link to="/legal/grievance">grievance form</Link>. You get a ticket number; we acknowledge within 24 hours and aim to resolve within 15 days.</>, words: 'complaint fraud fake grievance' },
  ] },
]

export function HelpPage() {
  useTitle('Help & FAQ')
  const { hash } = useLocation()
  const [q, setQ] = useState('')
  const term = q.trim().toLowerCase()
  const groups = useMemo(() => GROUPS.map(g => ({ ...g, items: g.items.filter(i => !term || (i.q + ' ' + (i.words ?? '') + ' ' + g.title).toLowerCase().includes(term)) })).filter(g => g.items.length), [term])
  const open = hash.slice(1)
  return (
    <div className="page help-page">
      <h1>Help & FAQ</h1>
      <p className="muted">Short answers about booking stalls, payments, refunds and running events. Prefer to ask? <button type="button" className="linklike" style={{ padding: "10px 0" }} onClick={() => window.dispatchEvent(new Event('stallspot:assistant'))}>Ask the StallSpot assistant</button>.</p>
      <label className="field help-search" data-tour="help-search"><span className="sr-only">Search help</span>
        <input type="search" placeholder="Search, e.g. refund, UTR, on hold" value={q} onChange={e => setQ(e.target.value)} /></label>
      <nav className="help-jump" aria-label="Topics" data-tour="help-topics">{GROUPS.map(g => <a key={g.key} href={`#${g.key}`} className="pill">{g.title}</a>)}</nav>
      {groups.length === 0 && <p className="muted">No answers match “{q}”. Try another word, or <Link to="/legal/grievance">ask us</Link>.</p>}
      {groups.map(g => (
        <section key={g.key} id={g.key} className="stack">
          <h2>{g.title}</h2>
          {g.items.map(i => (
            <details key={i.id} id={i.id} className="faq" open={open === i.id || (!!term && g.items.length <= 3)}>
              <summary>{i.q}</summary>
              <div className="faq-a">{i.a}</div>
            </details>
          ))}
        </section>
      ))}
      <SupportRequests />
    </div>
  )
}
