import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { must, rpc } from '../lib/api'
import { useSession } from '../lib/session'
import { LEGAL_VERSION, clearLegalCache, loadLegal, type LegalInfo } from '../lib/legal'
import { LEGAL_DOCS } from '../lib/legal-docs'
import { ago, when } from '../lib/labels'
import { AdminHead, Badge, Button, Card, ConfirmButton, Empty, ErrorNote, Field, Loading, Note, useAction, useAsync, useTitle } from '../ui'

/* A value the owner still has to supply is shown, not hidden: it is a launch blocker (see the legal guide). */
const V = ({ v, what }: { v: string | null | undefined; what: string }) => v ? <>{v}</> : <span className="legal-pending" title="To be confirmed before launch">[{what}: to be confirmed]</span>

function Operator({ i }: { i: LegalInfo }) {
  return <><V v={i.entity_name} what="legal name" />{i.entity_type ? ` (${i.entity_type})` : ''}, <V v={i.address} what="registered address" /></>
}

const DOCS: Record<string, (i: LegalInfo) => ReactNode> = {
  terms: i => <>
    <p><strong>StallSpot</strong> (stallspot.in and the StallSpot app) is run by <Operator i={i} /> (“StallSpot”, “we”). By creating an account or using StallSpot you agree to these Terms and to our <Link to="/legal/privacy">Privacy Policy</Link>. You must be 18 or older.</p>
    <h2>What StallSpot is</h2>
    <p>StallSpot is an online marketplace. Organizers list events and stalls; vendors request stalls, send enquiries and ask for callbacks; visitors discover events. StallSpot is an intermediary under the Information Technology Act, 2000. <strong>We are not a party to any agreement between an organizer and a vendor.</strong> Stall fees are paid directly by the vendor to the organizer. StallSpot never receives or holds that money and only records the payment proof the organizer verifies.</p>
    <h2>Accounts</h2>
    <ul><li>Give true, current details and keep your password private. You are responsible for activity on your account.</li>
      <li>One person or business per account. Organizer accounts are reviewed by StallSpot before events can be published.</li>
      <li>You can download your data or delete your account at any time from your profile or <Link to="/delete-account">stallspot.in/delete-account</Link>.</li></ul>
    <h2>What you may not post or do</h2>
    <p>You may not upload or share anything that is false or misleading, belongs to someone else without permission, is obscene, defamatory, hateful, harmful to children, threatens India's unity or security, impersonates anyone, contains malware, or breaks any law. Full list: <Link to="/legal/community">Community Guidelines</Link>. We may remove content and suspend accounts that break these rules, and we act on lawful orders from courts and government agencies.</p>
    <h2>Content you upload</h2>
    <p>You keep ownership of photos, layouts and text you upload. You give StallSpot a free, non-exclusive licence to host, display, resize and share them for running and promoting StallSpot, for as long as they are on StallSpot. You confirm you have the rights to them.</p>
    <h2>Plans for organizers</h2>
    <p>Organizers can buy event plans. Prices, what each plan includes and the refund rule are shown before you pay, and in <Link to="/legal/refunds">Refunds & Cancellation</Link>. Plans are one-off purchases and never renew automatically.</p>
    <h2>Liability</h2>
    <p>Organizers are responsible for their events, permissions, listings and refunds; vendors for their goods, licences and conduct. StallSpot is not liable for an event, a stall, goods sold, or payments between users. Nothing here limits rights you have under the Consumer Protection Act, 2019. Where the law allows, our total liability to you is limited to what you paid StallSpot in the 12 months before the claim.</p>
    <h2>Complaints, changes and law</h2>
    <p>Contact our Grievance Officer through <Link to="/legal/grievance">Grievances & Contact</Link>. If we change these Terms we will ask you to accept the new version. These Terms are governed by Indian law; courts at <V v={i.city} what="city" /> have jurisdiction.</p>
  </>,
  privacy: i => <>
    <p>This policy explains what personal data StallSpot collects, why, and your rights under the Digital Personal Data Protection Act, 2023. The data fiduciary is <Operator i={i} />. Questions or requests: <V v={i.grievance_email ?? i.email} what="contact email" />.</p>
    <h2>What we collect and why</h2>
    <table className="t legal-table"><thead><tr><th>Data</th><th>Why</th></tr></thead><tbody>
      <tr><td>Name, email, password (stored hashed)</td><td>Your account and sign-in</td></tr>
      <tr><td>Business name, phone, city, category, social links, FSSAI number (vendors)</td><td>Shown to organizers when you request a stall, enquire or ask for a callback, so they can contact you</td></tr>
      <tr><td>Organizer business details: legal name, contact email and phone, GSTIN</td><td>Account review; shown to vendors on your events, as the Consumer Protection (E-Commerce) Rules require</td></tr>
      <tr><td>Stall requests, bookings, enquiries, help requests</td><td>Running bookings between vendors and organizers</td></tr>
      <tr><td>Meetup RSVPs: which meetups you RSVP to, waitlist place, attendance</td><td>Holding your spot, reminders, and showing the host who’s coming (your name, business and phone, as for an enquiry)</td></tr>
      <tr><td>Markets we list from organizers’ public pages, and “I want a stall here” taps</td><td>Helping vendors find markets and showing organizers the demand; if the organizer claims the market, they see who tapped (as for an enquiry)</td></tr>
      <tr><td>Organizer invites: the published business name and email we contacted, and whether the link was opened or claimed</td><td>Inviting organizers to StallSpot. If you opt out, we delete the address and keep only a one-way code of it so we never contact it again. Requests to claim or remove a listing keep the contact you give us, to confirm it’s you</td></tr>
      <tr><td>Brand page: brand link, tagline, logo, cover and product photos, price range, stall needs, and your choices about invites and a public page</td><td>Showing your brand to organizers (and to anyone, if you keep the page public) so they can invite you. Never your phone, email or FSSAI number</td></tr>
      <tr><td>Invites from organizers and your answers; organizers you muted</td><td>Delivering invites, sending a stall request when you accept, and showing organizers how often you answer</td></tr>
      <tr><td>Your city (and, if you tap “Use my current location”, your device’s position)</td><td>To show events in your city first. The city is saved only on your device; your position is used once on your device to find the nearest city and is never sent to StallSpot</td></tr>
      <tr><td>Views of listed markets</td><td>A daily total per market (no visitor, device or address is kept), shown to that market’s organizer on their private StallSpot link</td></tr>
      <tr><td>“I’m interested” and “Request a call” on listed markets</td><td>To tell the organizer how many vendors want stalls (a count only; your name and number are never shared with them), to call you back if you asked, and to tell you first when booking opens there</td></tr>
      <tr><td>Businesses we may invite: a brand’s, market organizer’s or venue’s public business name, category, city, public Instagram handle or website, published business email or phone, and the markets where public pages say it sold, ran or hosted</td><td>Inviting small brands to create a StallSpot page, and organizers and venues to list their markets. Only public business details; seen by StallSpot admins only; each invite is checked and sent by a person, never automatically; any business can ask us to stop, and we then delete its contact details and never contact that address again</td></tr>
      <tr><td>Messages to StallSpot support, and notes of calls, WhatsApp chats or emails with you: what you asked, your name and contact details, and what we did</td><td>Helping you, following up, and improving StallSpot. Only the StallSpot team sees them; you see your own messages and our replies on the Help page. If you ask, the team can email you a link to set a new password, resend your confirmation email, create an account for you (you set the password and accept the Terms yourself), or correct your details; every such action is recorded</td></tr>
      <tr><td>People we talk to about joining StallSpot: name, business, phone, email, city, category, public Instagram handle, how we met and notes of our conversations</td><td>Following up with organizers, vendors and venues who are interested in StallSpot, and setting up events for organizers who ask us to. Only the StallSpot team sees these notes; tell us and we’ll delete them</td></tr>
      <tr><td>StallSpot team and event staff IDs: name, role or label, ID number, card photo (team only), work email and phone (an admin’s mobile number can also be used to sign in), joining and leaving dates</td><td>ID cards and checking them. Anyone who scans a card or types its ID sees only the name, role, photo, who the person works for and whether the ID is valid, never contact details. Organizers create staff IDs for the people they add as staff</td></tr>
      <tr><td>Payment references and screenshots</td><td>So the organizer (for stalls) or StallSpot (for plans) can verify a payment. We never see card or bank logins</td></tr>
      <tr><td>Saved events, stall alerts, walkthrough progress</td><td>Features you switch on</td></tr>
      <tr><td>What you type to the StallSpot assistant</td><td>Only to answer you and to do what you ask (the same as filling in the website’s forms). Chats aren’t stored; if you start signing up in the chat, your name, email, city and phone wait on your own device until you confirm your email</td></tr>
      <tr><td>Reports and complaints</td><td>Handling grievances</td></tr>
      <tr><td>Technical logs (time, action, account)</td><td>Security, fraud prevention and legal duties</td></tr>
      <tr><td>Anonymous visit statistics: the page visited (without private codes or links), the site you came from (such as Google), country, and device, browser and operating system type</td><td>Counting visits and seeing how people find StallSpot. Collected by Vercel Web Analytics without cookies; it does not identify you or follow you across sites, and is not linked to your account</td></tr>
    </tbody></table>
    <p>We rely on your consent, given when you create an account, and on legal duties (tax records, responses to lawful requests). We do not sell personal data or use advertising trackers.</p>
    <h2>Who sees your data</h2>
    <ul><li>Organizers see the details of vendors who request their stalls or contact them; vendors see organizer business details on events.</li>
      <li>Service providers who process data for us: Supabase (database and sign-in, hosted in Mumbai, India), Vercel (website hosting and anonymous visit statistics) and our email provider.</li>
      <li>Authorities, when the law requires it.</li></ul>
    <h2>How long we keep it</h2>
    <p>As long as your account is open. When you delete your account we remove your name, contact and business details straight away. We keep booking, payment and plan records (anonymised where possible) for up to 8 years, because tax law and the other party to the booking need them. Security logs are kept for at least one year.</p>
    <h2>Your rights</h2>
    <ul><li><strong>See and download</strong> your data: Profile → Your data → Download.</li>
      <li><strong>Correct</strong> it: edit your profile at any time.</li>
      <li><strong>Delete</strong> your account: Profile → Delete account, or <Link to="/delete-account">stallspot.in/delete-account</Link>.</li>
      <li><strong>Withdraw consent</strong> by deleting your account; switch off stall alerts in your profile.</li>
      <li><strong>Complain</strong> to us via <Link to="/legal/grievance">Grievances & Contact</Link>; we reply within 90 days at most, usually much sooner. You may also complain to the Data Protection Board of India.</li></ul>
    <h2>Security and breaches</h2>
    <p>Data is encrypted in transit, access is limited by role, and every action is logged. If a breach affects you, we will tell you without delay and report it to the Data Protection Board and CERT-In as the law requires.</p>
    <h2>Children</h2>
    <p>StallSpot is only for people aged 18 or over. We do not knowingly collect children's data.</p>
  </>,
  'organizer-terms': () => <>
    <p>These terms apply on top of the <Link to="/legal/terms">Terms of Use</Link> when you list events on StallSpot. Under the Consumer Protection (E-Commerce) Rules, 2020, you are the seller of stall space and StallSpot is the marketplace.</p>
    <h2>Your listings</h2>
    <ul><li>Event details, layout pictures, stall sizes, prices and inclusions must be accurate and kept up to date. Show the total price a vendor pays, with every charge included.</li>
      <li>Your business name, city and contact details are shown to vendors on your events, as the law requires.</li>
      <li>Invites to vendors: invite only for real events you run, up to 50 vendors at a time and 200 a day. Don’t use vendor brand pages for anything else (no marketing lists, no contacting vendors outside StallSpot unless they agree).</li>
      <li>Ranking: events appear by date and filters; StallSpot does not sell placement. Events that take bookings on StallSpot are shown before markets StallSpot only lists.</li>
      <li>Claimed markets: if you claim a market StallSpot listed, it becomes your draft event and these terms apply to it from then on. The vendors who asked for a stall there move to your leads.</li></ul>
    <h2>Permissions</h2>
    <p>Before publishing, you confirm that you hold, or will hold before the event, every permission it needs: venue owner's consent, police, traffic, fire and municipal permissions, loudspeaker and music licences (PPL, IPRS, Novex), liquor licences, and any company approval for office events. If a permission is refused, you cancel the event and refund vendors.</p>
    <h2>Payments and refunds</h2>
    <ul><li>Vendors pay you directly. Confirm a booking only after you have received the money, and verify payment proofs honestly.</li>
      <li>Publish your cancellation and refund terms before vendors request stalls; StallSpot shows them on your event page. Honour them, and refund in full if you cancel the event.</li>
      <li>You handle your own invoices and taxes for stall fees.</li></ul>
    <h2>Plans, staff and conduct</h2>
    <p>Plans, coupons and plan refunds work as shown on the Plans page and in <Link to="/legal/refunds">Refunds & Cancellation</Link>. You are responsible for event staff you add. StallSpot may unpublish an event or suspend an account that breaks these terms or the law.</p>
  </>,
  'vendor-terms': () => <>
    <p>These terms apply on top of the <Link to="/legal/terms">Terms of Use</Link> when you request stalls on StallSpot.</p>
    <ul><li>Your business details must be true. Organizers see them when you contact them.</li>
      <li>You hold the licences your business needs. Food vendors need FSSAI registration (basic registration for petty food businesses), and you can add your FSSAI number to your profile.</li>
      <li>Sell only lawful goods and follow the organizer's rules on the event day.</li>
      <li>Pay the organizer directly, using the payment details on your booking. StallSpot does not hold your money; your agreement for the stall is with the organizer, under the refund terms shown on the event page.</li>
      <li>Disputes about a stall or refund are between you and the organizer. You can still raise a complaint with us; we will help where we can and act on organizers who break our rules.</li></ul>
  </>,
  refunds: i => <>
    <h2>Stall fees (vendors and organizers)</h2>
    <p>Vendors pay organizers directly, so refunds of stall fees come from the organizer under the <strong>cancellation and refund terms shown on each event page</strong> before you request a stall. If an organizer cancels an event, they must refund vendors in full. If an organizer does not honour their terms, <Link to="/legal/grievance">tell us</Link>.</p>
    <h2>Organizer plans</h2>
    <ul><li>Plans are one-off purchases, paid by UPI to StallSpot. They never renew automatically.</li>
      <li><strong>Full refund</strong> if you ask within 7 days of payment and have not published an event with the plan.</li>
      <li>No refund once an event has been published with the plan; unused events carry over when you buy another plan.</li>
      <li>Refunds go back to the UPI account you paid from, within 7 working days of approval.</li>
      <li>A payment we cannot verify is never charged: your order simply stays unpaid until you send the right reference, or you cancel it.</li>
      <li>GST: {i.gst_registered ? <>prices include GST at 18% (GSTIN <V v={i.gstin} what="GSTIN" />).</> : <>StallSpot is not registered for GST at present, so no GST is added to plan prices.</>}</li></ul>
  </>,
  community: () => <>
    <p>Listings, photos, messages and profiles on StallSpot must not:</p>
    <ul><li>be false or misleading (fake events, wrong prices, stalls that don't exist);</li>
      <li>use someone else's photos, logos or brand without permission;</li>
      <li>be obscene, sexually explicit, or harmful to children;</li>
      <li>harass, threaten, defame or impersonate anyone;</li>
      <li>promote hate or violence, or threaten India's unity, integrity, security or public order;</li>
      <li>sell or promote anything illegal (including unlicensed alcohol, tobacco to minors, drugs, weapons or counterfeits);</li>
      <li>contain malware or spam.</li></ul>
    <p>See something wrong? Use “Report this event” on the event page or <Link to="/legal/grievance">contact the Grievance Officer</Link>.</p>
  </>,
  cookies: () => <>
    <p>StallSpot does not use advertising or tracking cookies. We only store what the site needs to work, in your browser:</p>
    <table className="t legal-table"><thead><tr><th>What</th><th>Why</th></tr></thead><tbody>
      <tr><td>Sign-in session</td><td>Keeps you signed in</td></tr>
      <tr><td>Saved events (signed out)</td><td>Remembers events you saved on this device</td></tr>
      <tr><td>Walkthroughs seen</td><td>So walkthroughs don't repeat</td></tr>
      <tr><td>A request waiting for email confirmation</td><td>Sends it once you confirm (kept up to 7 days)</td></tr>
      <tr><td>“Don’t count this device” (StallSpot team only)</td><td>Leaves the team’s own visits out of the visit counts</td></tr>
      <tr><td>App files (the site's own code, logo and offline page)</td><td>Opens faster and shows a clear message when you're offline. No personal data; replaced on each update</td></tr>
    </tbody></table>
    <p>Because these are essential, no consent banner is needed.</p>
    <p>We also count visits with Vercel Web Analytics, which uses no cookies and stores nothing on your device. It records the page (without private codes or links), the site you came from, your country and your type of device and browser, and cannot identify you or follow you to other sites. See the <Link to="/legal/privacy">Privacy Policy</Link>.</p>
  </>,
  licences: () => <>
    <p>StallSpot is built with the help of open data, fonts and software:</p>
    <ul><li>Location data by the <a href="https://github.com/dr5hn/countries-states-cities-database" target="_blank" rel="noreferrer">Countries States Cities Database</a>, licensed under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License (ODbL) 1.0</a>.</li>
      <li>Fonts: Plus Jakarta Sans (Tokotype) and Inter (Rasmus Andersson), under the SIL Open Font License 1.1.</li>
      <li>Software: React, React Router, Vite and supabase-js (MIT licence), and other open-source packages under their own licences.</li>
      <li>Demo photos from Unsplash, under the Unsplash License.</li>
      <li>Launch film voice: Kokoro-82M, under the Apache License 2.0.</li></ul>
    <p>“StallSpot” and the StallSpot logos are marks of <Link to="/legal/terms">StallSpot</Link>.</p>
  </>,
}

export function LegalPage() {
  const { doc = 'terms' } = useParams()
  const title = LEGAL_DOCS.find(([s]) => s === doc)?.[1]
  useTitle(title ?? 'Legal')
  const { data, error, loading, reload } = useAsync(loadLegal, [])
  if (!title) return <div className="page"><Empty title="Page not found."><Link to="/legal">See all legal pages</Link></Empty></div>
  return (
    <div className="page legal">
      <p className="small"><Link to="/legal">Legal</Link></p>
      <h1>{title}</h1>
      {loading && !data ? <Loading /> : error || !data ? <ErrorNote error={error} onRetry={reload} /> : <>
        <p className="small muted">Version {data.version} · applies from {when(data.version)}</p>
        {doc === 'grievance' ? <Grievance i={data} /> : <Card className="legal-body">{DOCS[doc](data)}</Card>}
      </>}
    </div>
  )
}

export function LegalIndex() {
  useTitle('Legal')
  return (
    <div className="page legal">
      <h1>Legal</h1>
      <p>How StallSpot works with you, what we do with your data, and how to reach us.</p>
      <div className="legal-links">{LEGAL_DOCS.map(([s, t]) => <Link key={s} className="card legal-link" to={`/legal/${s}`}>{t}</Link>)}
        <Link className="card legal-link" to="/delete-account">Delete your account</Link></div>
    </div>
  )
}

/* ---------- Grievance Officer + complaint form ---------- */
function Grievance({ i }: { i: LegalInfo }) {
  return (
    <div className="stack">
      <Card className="legal-body">
        <p>As required by the IT (Intermediary Guidelines) Rules, 2021 and the Consumer Protection (E-Commerce) Rules, 2020:</p>
        <dl className="kv">
          <dt>Grievance Officer</dt><dd><V v={i.grievance_officer} what="name" /> ({i.grievance_designation ?? 'Grievance Officer'})</dd>
          <dt>Email</dt><dd><V v={i.grievance_email} what="email" /></dd>
          <dt>Phone</dt><dd><V v={i.grievance_phone} what="phone" /></dd>
          <dt>Address</dt><dd><Operator i={i} /></dd>
        </dl>
        <p className="small">We acknowledge complaints within 24 hours and resolve them within 15 days (consumer complaints: acknowledged within 48 hours, resolved within one month). Content showing someone's private images or impersonating them is acted on within 24 hours. If you are not satisfied, you can appeal to the Government's Grievance Appellate Committee at gac.gov.in within 30 days.</p>
      </Card>
      <ReportForm kind="grievance" title="Raise a complaint" />
    </div>
  )
}

const REASONS: Record<string, string[]> = {
  event: ['Misleading or fake event', 'Wrong price or charges', 'Organizer won’t refund', 'Unsafe or illegal', 'Someone else’s photos or brand', 'Other'],
  grievance: ['Refund or payment', 'Problem with an organizer', 'Problem with a vendor', 'My data or privacy', 'Content that should be removed', 'Something else'],
}

export function ReportForm({ kind, eventId, title, onDone }: { kind: 'event' | 'grievance'; eventId?: string; title: string; onDone?: () => void }) {
  const { session } = useSession()
  const [f, setF] = useState({ reason: REASONS[kind][0], message: '', name: '', contact: '' })
  const [ticket, setTicket] = useState<string | null>(null)
  const a = useAction()
  const submit = (e: FormEvent) => { e.preventDefault(); let t = ''
    a.run('r', async () => { t = await rpc('submit_report', { p_kind: f.reason === 'My data or privacy' ? 'privacy' : kind, p_event: (eventId ?? null) as unknown as string,
      p_reason: f.reason, p_message: f.message, p_name: f.name || undefined, p_contact: f.contact || undefined }) as string }).then(ok => ok && (setTicket(t), onDone?.())) }
  if (ticket) return <Note tone="good"><strong>Thanks, we’ve got it.</strong> Your ticket number is <strong>{ticket}</strong>. We’ll acknowledge it within 24 hours{session ? ' and update you in your notifications' : ' and reply to the contact you gave'}.</Note>
  return (
    <Card><form className="stack" onSubmit={submit} data-tour={kind === 'event' ? undefined : 'grievance-form'}>
      <h2>{title}</h2>
      <Field label="What’s it about?"><select value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })}>{REASONS[kind].map(r => <option key={r}>{r}</option>)}</select></Field>
      <Field label="Tell us what happened" hint="At least 10 characters"><textarea required minLength={10} maxLength={2000} rows={4} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} /></Field>
      {!session && <div className="grid">
        <Field label="Your name"><input maxLength={120} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
        <Field label="Email or phone, so we can reply"><input required minLength={5} maxLength={160} value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} autoComplete="email" /></Field>
      </div>}
      <ErrorNote error={a.error} />
      <Button variant="primary" busy={a.busy === 'r'} style={{ alignSelf: 'flex-start' }}>Send</Button>
    </form></Card>
  )
}

/* ---------- seller details on event pages ---------- */
type Seller = { display_name: string; host_type: string; city: string | null; legal_name: string | null; contact_email: string | null; contact_phone: string | null; gst_registered: boolean; since: string }
export function SellerCard({ eventId }: { eventId: string }) {
  const { data } = useAsync(async () => (await rpc('event_seller', { p_event: eventId })) as Seller | null, [eventId])
  if (!data) return null
  return (
    <Card>
      <h2>About the organizer</h2>
      <dl className="kv">
        <dt>Organizer</dt><dd>{data.display_name}{data.legal_name && data.legal_name !== data.display_name ? ` (${data.legal_name})` : ''}</dd>
        {data.city && <><dt>Based in</dt><dd>{data.city}</dd></>}
        {data.contact_email && <><dt>Email</dt><dd><a href={`mailto:${data.contact_email}`}>{data.contact_email}</a></dd></>}
        {data.contact_phone && <><dt>Phone</dt><dd><a href={`tel:${data.contact_phone}`}>{data.contact_phone}</a></dd></>}
        <dt>GST</dt><dd>{data.gst_registered ? 'Registered' : 'Not registered'}</dd>
        <dt>On StallSpot since</dt><dd>{when(data.since)}</dd>
      </dl>
      <p className="caption">You book and pay the organizer directly. StallSpot lists the event and does not hold payments.</p>
    </Card>
  )
}

export function ReportEvent({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false)
  return open ? <ReportForm kind="event" eventId={eventId} title="Report this event" /> :
    <button type="button" className="btn btn-ghost report-link" onClick={() => setOpen(true)}>Report this event</button>
}

/* ---------- your data: download and delete ---------- */
export function AccountData() {
  const a = useAction()
  const download = () => a.run('dl', async () => {
    const data = await rpc('export_my_data', {})
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: `stallspot-my-data-${new Date().toISOString().slice(0, 10)}.json` })
    link.click(); URL.revokeObjectURL(url)
  }, 'Your data is downloading')
  return (
    <Card tour="account-data">
      <h2>Your data & account</h2>
      <p className="small muted">Download everything StallSpot holds about you, or delete your account. See our <Link to="/legal/privacy">Privacy Policy</Link>.</p>
      <ErrorNote error={a.error} />
      <div className="row"><Button busy={a.busy === 'dl'} onClick={download}>Download my data</Button><Link className="btn btn-ghost" to="/delete-account">Delete my account</Link></div>
    </Card>
  )
}

export function DeleteAccountPage() {
  useTitle('Delete your account')
  const { session, signOut } = useSession()
  const nav = useNavigate()
  const [word, setWord] = useState('')
  const a = useAction()
  return (
    <div className="page legal">
      <h1>Delete your StallSpot account</h1>
      <Card className="legal-body">
        <p>Deleting your account removes your name, phone, business and contact details, saved events, alerts and notifications, and stops you signing in. It can’t be undone.</p>
        <p>We keep booking, payment and plan records, anonymised where possible, because the other party and tax law need them (up to 8 years), and security logs for at least a year. See the <Link to="/legal/privacy">Privacy Policy</Link>.</p>
        <p className="small">Upcoming events or confirmed stalls must be cancelled or finished first. Can’t sign in? Ask the <Link to="/legal/grievance">Grievance Officer</Link> to delete it for you.</p>
      </Card>
      {!session ? <Card><p>Sign in to delete your account.</p><Link className="btn btn-primary" to="/signin?next=/delete-account">Sign in</Link></Card> :
        <Card strong><form className="stack" onSubmit={e => { e.preventDefault(); a.run('del', async () => { await rpc('delete_my_account', { p_confirm: word }); await signOut(); nav('/?deleted=1') }) }}>
          <Field label="Type DELETE to confirm"><input value={word} onChange={e => setWord(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" /></Field>
          <ErrorNote error={a.error} />
          <Button variant="danger" busy={a.busy === 'del'} disabled={word !== 'DELETE'} style={{ alignSelf: 'flex-start' }}>Delete my account permanently</Button>
        </form></Card>}
    </div>
  )
}

/* ---------- admin: reports & grievances ---------- */
type Report = { id: string; ticket: string; kind: string; event_id: string | null; reason: string; message: string; reporter_name: string | null; reporter_contact: string | null; reporter_id: string | null; status: string; acknowledged_at: string | null; resolved_at: string | null; resolution: string | null; created_at: string }
export function AdminReports() {
  useTitle('Reports & grievances')
  const { data, error, loading, reload } = useAsync(async () => {
    const reports = must(await supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(200)) as Report[]
    const ids = [...new Set(reports.map(r => r.event_id).filter(Boolean))] as string[]
    const events = ids.length ? must(await supabase.from('events').select('id, title, slug').in('id', ids)) : []
    return { reports, events }
  }, [])
  if (loading && !data) return <div className="page"><Loading /></div>
  if (error || !data) return <div className="page"><ErrorNote error={error} onRetry={reload} /></div>
  const open = data.reports.filter(r => r.status === 'open' || r.status === 'acknowledged')
  return (
    <div className="page">
      <AdminHead section="Run the platform" title="Reports & grievances" action={<Button onClick={reload}>Refresh</Button>}>Acknowledge within 24 hours; resolve within 15 days (IT Rules) or one month (consumer complaints). The reporter is notified at each step.</AdminHead>
      <h2>Open ({open.length})</h2>
      {open.length === 0 ? <Empty title="Nothing open.">New reports arrive here with a notification.</Empty> :
        open.map(r => <ReportCard key={r.id} r={r} ev={data.events.find(e => e.id === r.event_id)} onDone={reload} />)}
      <Card><h2>Closed</h2>
        <div className="scroll"><table className="t"><thead><tr><th>Ticket</th><th>Reason</th><th>Status</th><th>Closed</th></tr></thead><tbody>
          {data.reports.filter(r => !open.includes(r)).map(r => <tr key={r.id}><td>{r.ticket}</td><td>{r.reason}</td><td>{r.status}</td><td>{r.resolved_at ? when(r.resolved_at) : '—'}</td></tr>)}
        </tbody></table></div></Card>
    </div>
  )
}
function ReportCard({ r, ev, onDone }: { r: Report; ev?: { title: string; slug: string }; onDone: () => void }) {
  const [note, setNote] = useState('')
  const a = useAction()
  const hours = (Date.now() - new Date(r.created_at).getTime()) / 36e5
  const late = (!r.acknowledged_at && hours > 24) || hours > 24 * 15
  return (
    <Card strong>
      <div className="row between"><div><h2>{r.reason}</h2><p className="small muted">Ticket {r.ticket} · {r.kind} · {ago(r.created_at)}</p></div>
        <Badge tone={late ? 'bad' : r.acknowledged_at ? 'info' : 'warn'}>{late ? 'Overdue' : r.acknowledged_at ? 'Acknowledged' : 'New'}</Badge></div>
      <p style={{ whiteSpace: 'pre-line' }}>{r.message}</p>
      <dl className="kv">{ev && <><dt>Event</dt><dd><Link to={`/e/${ev.slug}`}>{ev.title}</Link></dd></>}
        <dt>From</dt><dd>{r.reporter_id ? 'Signed-in user (replies go to their notifications)' : `${r.reporter_name ?? 'Visitor'} · ${r.reporter_contact ?? ''}`}</dd></dl>
      <Field label="Note to the reporter (needed to close)"><textarea rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></Field>
      <ErrorNote error={a.error} />
      <div className="row">
        {!r.acknowledged_at && <Button busy={a.busy === 'ack'} onClick={() => a.run('ack', () => rpc('admin_update_report', { p_report: r.id, p_status: 'acknowledged', p_note: note || undefined }), 'Acknowledged').then(onDone)}>Acknowledge</Button>}
        <Button variant="dark" busy={a.busy === 'res'} onClick={() => a.run('res', () => rpc('admin_update_report', { p_report: r.id, p_status: 'resolved', p_note: note }), 'Resolved').then(onDone)}>Resolve</Button>
        <ConfirmButton label="Dismiss" confirm="Dismiss this report? The reporter gets your note." onConfirm={() => a.run('dis', () => rpc('admin_update_report', { p_report: r.id, p_status: 'dismissed', p_note: note }), 'Dismissed').then(onDone)} />
      </div>
    </Card>
  )
}

/* ---------- admin: who runs StallSpot (shown on legal pages) ---------- */
export function LegalSettings({ value, onDone }: { value?: LegalInfo; onDone: () => void }) {
  const [f, setF] = useState<LegalInfo | null>(null)
  const a = useAction()
  const v = f ?? value
  if (!v) return null
  const set = (k: keyof LegalInfo) => (e: { target: { value: string } }) => setF({ ...v, [k]: e.target.value || null })
  const missing = (['entity_name', 'address', 'grievance_officer', 'grievance_email', 'grievance_phone'] as const).filter(k => !v[k])
  return (
    <Card strong><form className="stack" onSubmit={e => { e.preventDefault(); a.run('lg', () => rpc('admin_set_setting', { p_key: 'legal', p_value: { ...v, version: value?.version ?? LEGAL_VERSION } }), 'Legal details saved').then(done => { if (done) { clearLegalCache(); setF(null); onDone() } }) }}>
      <h2>Legal details (shown on legal pages)</h2>
      {missing.length > 0 && <Note tone="warn">Required before launch: {missing.length} detail{missing.length > 1 ? 's' : ''} missing. Legal pages show “to be confirmed” until filled.</Note>}
      <div className="grid">
        <Field label="Legal name of the business"><input maxLength={160} value={v.entity_name ?? ''} onChange={set('entity_name')} /></Field>
        <Field label="Type (proprietorship, LLP, Pvt Ltd)"><input maxLength={60} value={v.entity_type ?? ''} onChange={set('entity_type')} /></Field>
        <Field label="Registered address"><input maxLength={300} value={v.address ?? ''} onChange={set('address')} /></Field>
        <Field label="City for courts"><input maxLength={60} value={v.city ?? ''} onChange={set('city')} /></Field>
        <Field label="Grievance Officer name"><input maxLength={120} value={v.grievance_officer ?? ''} onChange={set('grievance_officer')} /></Field>
        <Field label="Grievance email"><input type="email" maxLength={160} value={v.grievance_email ?? ''} onChange={set('grievance_email')} /></Field>
        <Field label="Grievance phone"><input type="tel" maxLength={20} value={v.grievance_phone ?? ''} onChange={set('grievance_phone')} /></Field>
        <Field label="GSTIN (if registered)"><input maxLength={15} value={v.gstin ?? ''} onChange={e => setF({ ...v, gstin: e.target.value.toUpperCase() || null, gst_registered: !!e.target.value })} /></Field>
      </div>
      <ErrorNote error={a.error} />
      <Button busy={a.busy === 'lg'} style={{ alignSelf: 'flex-start' }}>Save legal details</Button>
    </form></Card>
  )
}

