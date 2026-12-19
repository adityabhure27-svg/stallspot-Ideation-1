import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/session'

/**
 * First-time walkthroughs. Each step points at an element marked `data-tour="<id>"` (alternatives with `|`, e.g.
 * a nav item that sits in the phone's "More" menu). A tour starts by itself the first time someone opens that area,
 * and can be replayed from the "?" button. Seen tours are remembered in the browser and, when signed in, on the
 * account (user metadata), so they don't repeat on another device. Steps whose element isn't on the page are skipped.
 */
type Step = { target: string; title: string; body: string; optional?: boolean }
type TourKey = 'home' | 'event' | 'listed' | 'claim' | 'brand-edit' | 'find-vendors' | 'vendor' | 'organizer' | 'org-event' | 'plans' | 'help' | 'family' | 'gifting' | 'team' | 'verify' | 'staff' | 'org-staff' | 'desk-customers' | 'desk-customer' | 'desk-sales' | 'desk-lead' | 'desk-setup'

const TOURS: Record<TourKey, Step[]> = {
  home: [
    { target: 'city', title: 'Your city', body: 'We show events in your city first. Tap here to change it, or to see all of India.', optional: true },
    { target: 'search', title: 'Find a market', body: 'Search by event name, city or date to see flea markets, food festivals, pop-ups and expos.' },
    { target: 'categories', title: 'Browse by type', body: 'Pick a kind of event to see only those.' },
    { target: 'bookable', title: 'Book on StallSpot', body: 'Events by verified organizers: see the stall map, request a stall here and pay the organizer directly.', optional: true },
    { target: 'soon', title: 'More markets', body: 'Markets StallSpot lists from organizers’ public pages, with dates and places only. Book those stalls with the organizer.' },
    { target: 'grow', title: 'More for vendors', body: 'Meetups and StallSpot’s own markets are open now; gift boxes and sponsored stalls are coming. Tap a card to see how each works.', optional: true },
    { target: 'join', title: 'Want to sell or host?', body: 'Create a free account. Vendors request stalls; organizers list events and manage bookings.' },
    { target: 'assistant', title: 'Ask StallSpot', body: 'Ask any question, or let the assistant do it with you: sign up, list an event, find and request a stall, or check a request.' },
    { target: 'tour-help', title: 'Help is always here', body: 'Tap ? on any page to replay its walkthrough.' },
  ],
  event: [
    { target: 'event-head', title: 'The event at a glance', body: 'Dates, place, how many stalls are free and the starting price.' },
    { target: 'ev-tabs', title: 'Stalls first', body: 'The stall map is right below. About, rules and refunds, and the organizer are one tap away here.' },
    { target: 'layout-zoom', title: 'Zoom into the layout', body: 'Pinch, double-tap or use + and − to see every stall up close. ⤢ opens it full screen.', optional: true },
    { target: 'stall-board', title: 'Tap a stall', body: 'See its size, price and what’s included, then request it or ask for a callback about it.' },
    { target: 'stall-legend', title: 'What the colours mean', body: 'Green is available. On hold means offered to another vendor. Grey is booked.' },
    { target: 'refund-terms', title: 'Refund terms', body: 'Each organizer sets their own cancellation and refund terms. Read them before you request; you pay and get refunds from the organizer directly.', optional: true },
    { target: 'rsvp', title: 'RSVP for free', body: 'Meetups are free. Tap RSVP; if it’s full you join the waitlist and we tell you when a spot opens.', optional: true },
    { target: 'vendor-panel', title: 'Send it in one step', body: 'When you send a request, add your business name, phone, email and a password once. Nothing is booked until the organizer confirms your payment.' },
  ],
  // an event page for a market StallSpot listed from its organizer's page (shown instead of the event tour there)
  listed: [
    { target: 'event-head', title: 'Listed by StallSpot', body: 'This organizer doesn’t take bookings on StallSpot yet. We listed their market so you can find it; book with them on their own page.' },
    { target: 'want-stall', title: 'Want a stall here?', body: 'Tap “I’m interested” or “Request a call”. We invite the organizer and show them how many vendors want stalls, never your details. Free, and not a booking.' },
    { target: 'organizer-ask', title: 'Run this market?', body: 'Organizers can claim the listing to take stall requests here, or ask us to take it down.', optional: true },
  ],
  'brand-edit': [
    { target: 'brand-progress', title: 'Your brand page', body: 'Organizers browse brand pages to invite vendors. A logo, 3+ product photos and a price range make a big difference.' },
    { target: 'brand-switches', title: 'You stay in control', body: 'Choose your page link, whether organizers can invite you, and whether anyone with the link can see the page. Your phone is never shown.' },
  ],
  'find-vendors': [
    { target: 'find-filters', title: 'Find brands for your event', body: 'Pick the event, then search by product, category or city.' },
    { target: 'vendor-grid-first', title: 'Invite one or many', body: 'Tap Invite for one brand, or Select several and invite them together. Accepting only sends you a stall request; nothing is booked.', optional: true },
  ],
  team: [
    { target: 'team-add', title: 'Give everyone an ID', body: 'Add a person and pick their role series. Their ID (like SS-FND-001) is fixed for good and never reused.' },
    { target: 'nav-/admin/team', title: 'Cards, logins, signatures', body: 'Open a person to add a photo, link their StallSpot login (with admin access if needed), print their ID card or copy their email signature.', optional: true },
  ],
  verify: [
    { target: 'verify', title: 'Check an ID card', body: 'Scan the QR on a StallSpot or event-staff ID card, or type the ID, to see whether it’s real and still valid.' },
  ],
  staff: [
    { target: 'my-id', title: 'Your staff ID', body: 'Show this at the gate. Anyone can scan the QR to check you’re staff for this organizer.' },
  ],
  'org-staff': [
    { target: 'staff-ids', title: 'Staff ID cards', body: 'Every staff member gets an ID (ES-…). Print their cards here; anyone can scan the QR to check them.' },
  ],
  claim: [
    { target: 'claim-event', title: 'Your market, already listed', body: 'We listed it from your public pages so vendors can find it. It belongs to no one until you say yes.' },
    { target: 'claim-insights', title: 'See the numbers first', body: 'Views, interested vendors and call requests. Choose Yes, watch insights for 3 days, or No to take it down.', optional: true },
  ],
  vendor: [
    { target: 'nav-/explore', title: 'Find events', body: 'Browse markets and open one to pick a stall.' },
    { target: 'nav-/vendor/requests', title: 'Requests and offers', body: 'Every request and where it stands. When an organizer offers you a stall, accept it here or straight from your Overview.' },
    { target: 'nav-/vendor/bookings', title: 'Your bookings', body: 'Stalls you’ve accepted. Pay the organizer directly and add your payment proof; the booking is confirmed once they check it.' },
    { target: 'nav-/vendor/payments|nav-more', title: 'Payment checks', body: 'Your booking is confirmed only after the organizer verifies your payment. Track that here.' },
    { target: 'nav-/vendor/help|nav-more', title: 'Help during the event', body: 'Power out or need water? Send the organizer a help request from your stall.' },
    { target: 'nav-/vendor/brand|nav-more', title: 'Your brand page', body: 'Build a page with your logo and product photos so organizers can find you and invite you to events.', optional: true },
    { target: 'nav-/vendor/profile|nav-more', title: 'Stall alerts', body: 'In your profile, choose cities and event types. We’ll tell you when stalls open, including office and cafeteria brand days.' },
    { target: 'tour-help', title: 'Replay any time', body: 'Tap ? to see this walkthrough again.' },
  ],
  organizer: [
    { target: 'nav-/organizer/events', title: 'Create your event', body: 'Add details, upload your layout picture, add stalls row by row, set payment details and publish.' },
    { target: 'nav-/organizer/leads', title: 'Enquiries and callbacks', body: 'Vendors’ questions and callback requests, including ones about a specific stall.' },
    { target: 'brand-pool', title: 'Brands near you', body: 'How many small brands StallSpot has found in your city. As they join, you can invite them from Find vendors.', optional: true },
    { target: 'nav-/organizer/vendors|nav-more', title: 'Find vendors', body: 'Browse vendors’ brand pages and invite them to your event, one at a time or in bulk.', optional: true },
    { target: 'nav-/organizer/bookings', title: 'Stall requests', body: 'Review requests, offer a stall, and see who accepted.' },
    { target: 'nav-/organizer/payments|nav-more', title: 'Verify payments', body: 'Vendors pay you directly and upload proof. Verifying it confirms the booking.' },
    { target: 'nav-/organizer/plans|nav-more', title: 'Plans & billing', body: 'Buy events to publish, from ₹199. Your first event can be free with FIRSTEVENT.' },
    { target: 'nav-/organizer/help|nav-more', title: 'Help requests', body: 'During the event, vendors’ help requests arrive here and with your staff.' },
    { target: 'tour-help', title: 'Replay any time', body: 'Tap ? to see this walkthrough again.' },
  ],
  'org-event': [
    { target: 'org-details', title: '1. Event details', body: 'Name, venue, dates and how vendors join: collect leads, book stalls online, or both. Each option explains what it means.' },
    { target: 'org-layout', title: '2. Layout picture', body: 'Upload a drawing, plan or photo of your venue. Vendors see it above your stalls.' },
    { target: 'org-stalls', title: '3. Add stalls row by row', body: 'For each row: how many stalls, size, price and what’s included. You can edit any stall later.' },
    { target: 'org-payment', title: '4. Payment details', body: 'Your UPI ID and instructions, shown only to vendors who accept a stall.' },
    { target: 'org-refunds', title: '5. Cancellation & refund terms', body: 'Write how and when you refund vendors. They see it before requesting, and you need it to publish.', optional: true },
    { target: 'org-publish', title: '6. Publish and run it', body: 'Confirm you have the event’s permissions, then publish (anything missing is listed). Later, close registration or mark the event live here.' },
  ],
  family: [
    { target: 'family-list', title: 'More than stall booking', body: 'Gather, Originals and Community are open now. Gifting, Spotlight and Connect are coming: tap any card to see how it works.' },
  ],
  gifting: [
    { target: 'gift-boxes', title: 'Four boxes, open spots', body: 'Each dashed spot is a product category. A vendor fills one spot with one product. This is an early example, not open yet.' },
  ],
  help: [
    { target: 'help-search', title: 'Search any question', body: 'Type a word like refund, UTR or on hold to see the answers that match.' },
    { target: 'help-topics', title: 'Or jump to a topic', body: 'Booking a stall, refunds, running an event, and your account.' },
    { target: 'help-support', title: 'Still stuck? Message us', body: 'Send the StallSpot team a message. Our replies appear right here and in your notifications.' },
  ],
  'desk-customers': [
    { target: 'admin-customer-search', title: 'Find anyone', body: 'Search by name, email, the last digits of a phone number, a business or an organizer name. Open a result to see everything about them.' },
  ],
  'desk-customer': [
    { target: 'admin-account-help', title: 'Account help', body: 'Email a password link, or get a link to share on their WhatsApp. They always set their own password, and every send is logged.' },
  ],
  'desk-sales': [
    { target: 'admin-sales-stages', title: 'Your pipeline', body: 'Leads by stage, from first contact to their first live event. Tap a stage to see its leads; give each one a next step and a follow-up date.' },
  ],
  'desk-lead': [
    { target: 'admin-lead-stage', title: 'Move them along', body: 'Tap the stage they’re at now. Lost leads need a short reason, so we learn what to fix.' },
  ],
  'desk-setup': [
    { target: 'admin-prepare-event', title: 'Set up an event for an organizer', body: 'Create it here, add stalls, layout, UPI and refund terms, then make a claim link. The organizer claims it, checks it and publishes.' },
  ],
  plans: [
    { target: 'plan-current', title: 'Your plan', body: 'How many events you can still publish, and until when.' },
    { target: 'plan-buy', title: 'Buy events', body: 'Pick a pack, add a coupon if you have one, then pay StallSpot by UPI and enter the reference (UTR). Your plan starts once we verify it.' },
    { target: 'plan-history', title: 'Your orders', body: 'Every order and payment, with its status.' },
  ],
}

function tourFor(path: string): TourKey | null {
  if (path === '/') return 'home'
  if (path.startsWith('/e/')) return 'event'
  if (path.startsWith('/claim/')) return 'claim'
  if (path === '/vendor/brand') return 'brand-edit'
  if (path === '/organizer/vendors') return 'find-vendors'
  if (path === '/admin/team') return 'team'
  if (path === '/admin/customers') return 'desk-customers'
  if (/^\/admin\/customers\/[^/]+$/.test(path)) return 'desk-customer'
  if (path === '/admin/sales') return 'desk-sales'
  if (/^\/admin\/sales\/[^/]+$/.test(path)) return 'desk-lead'
  if (path === '/admin/setup') return 'desk-setup'
  if (path.startsWith('/verify')) return 'verify'
  if (path === '/staff') return 'staff'
  if (path === '/organizer/staff') return 'org-staff'
  if (/^\/organizer\/events\/[^/]+$/.test(path)) return 'org-event'
  if (path === '/organizer') return 'organizer'
  if (path === '/vendor') return 'vendor'
  if (path === '/organizer/plans') return 'plans'
  if (path === '/help') return 'help'
  if (path === '/family') return 'family'
  if (path === '/family/gifting') return 'gifting'
  return null
}

const SEEN = 'ss_tours_seen', OFF = 'ss_tours_off'
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const localSeen = (): string[] => { try { return JSON.parse(read(SEEN) ?? '[]') } catch { return [] } }

function find(target: string): HTMLElement | null {
  for (const id of target.split('|')) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(id)}"]`)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return el
    }
  }
  return null
}

const Ctx = createContext<{ replay: () => void; available: boolean }>({ replay: () => {}, available: false })
const useTour = () => useContext(Ctx)

export function TourProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { session } = useSession()
  const [run, setRun] = useState<{ key: TourKey; steps: Step[]; i: number } | null>(null)
  const key = tourFor(pathname)

  const seenAll = useCallback(() => {
    const meta = (session?.user.user_metadata?.tours_seen as string[] | undefined) ?? []
    return new Set([...localSeen(), ...meta])
  }, [session])

  const markSeen = useCallback((k: TourKey) => {
    const all = seenAll(); if (all.has(k)) return
    all.add(k)
    try { localStorage.setItem(SEEN, JSON.stringify([...all])) } catch { /* private mode: fine */ }
    if (session) void supabase.auth.updateUser({ data: { tours_seen: [...all] } })
  }, [seenAll, session])

  /** Start once the first step's element exists (pages load their data first); skip steps that never appear. */
  const start = useCallback((k: TourKey, replay = false) => {
    let tries = 0
    const tick = () => {
      if (document.querySelector('.city-picker')) { timer = window.setTimeout(tick, 500); return }  // wait until the visitor picks a city
      if (k === 'event' && find('want-stall')) { if (replay || !seenAll().has('listed')) setRun({ key: 'listed', steps: TOURS.listed.filter(s => find(s.target)), i: 0 }); return }
      const steps = TOURS[k].filter(s => find(s.target))
      if (TOURS[k].every(s => s.optional || steps.includes(s)) || tries > 24) { if (steps.length) setRun({ key: k, steps, i: 0 }); return }
      tries++; timer = window.setTimeout(tick, 250)
    }
    let timer = window.setTimeout(tick, 400)
    return () => window.clearTimeout(timer)
  }, [seenAll])

  useEffect(() => {
    setRun(null)
    if (!key || read(OFF) === '1' || seenAll().has(key)) return
    return start(key)
  }, [key, start, seenAll])

  const end = () => { if (run) markSeen(run.key); setRun(null) }
  return (
    <Ctx.Provider value={{ replay: () => { if (key) start(key, true) }, available: !!key }}>
      {children}
      {run && <TourCard step={run.steps[run.i]} i={run.i} n={run.steps.length}
        onBack={() => setRun({ ...run, i: run.i - 1 })}
        onNext={() => (run.i + 1 < run.steps.length ? setRun({ ...run, i: run.i + 1 }) : end())} onSkip={end} />}
    </Ctx.Provider>
  )
}

function TourCard({ step, i, n, onBack, onNext, onSkip }: { step: Step; i: number; n: number; onBack: () => void; onNext: () => void; onSkip: () => void }) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  const next = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const phone = typeof window !== 'undefined' && window.innerWidth < 720

  // room below the page while touring, so a section at the very end can still scroll clear of the card
  useEffect(() => { document.documentElement.classList.add('touring'); return () => document.documentElement.classList.remove('touring') }, [])

  useLayoutEffect(() => {
    const el = find(step.target)
    if (el && getComputedStyle(el).position !== 'fixed' && !el.closest('.tabbar, .side-nav')) {
      const r = el.getBoundingClientRect()
      const want = phone ? 90 : Math.max(90, (window.innerHeight - r.height) / 2)
      window.scrollTo({ top: window.scrollY + r.top - want, behavior: 'smooth' })
    }
    let raf = 0
    // Tall sections: highlight their top (heading and first fields) so the card can sit beside it, not on it.
    const loop = () => {
      const e = find(step.target), r = e?.getBoundingClientRect()
      setRect(r ? new DOMRect(r.left, r.top, r.width, Math.min(r.height, phone ? 220 : 280)) : null)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    next.current?.focus({ preventScroll: true })
    return () => cancelAnimationFrame(raf)
  }, [step, phone])

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onSkip() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onSkip])

  const W = 340, pad = 8
  let pos: React.CSSProperties = {}
  // phones: the card is a bottom sheet; when it would cover the target, it moves to the top instead
  if (phone && rect) {
    const h = card.current?.offsetHeight ?? 240, sheetTop = window.innerHeight - 92 - h
    const room = rect.top - pad - 12 >= 72 + h
    if (rect.bottom + pad > sheetTop && (room || rect.top > window.innerHeight * 0.45)) pos = { top: 72, bottom: 'auto' }
  }
  if (!phone && rect) {
    if (rect.right < 300) pos = { left: rect.right + 16, top: Math.min(Math.max(16, rect.top - 8), window.innerHeight - 260) } // sidebar item
    else {
      const H = 230, right = rect.right + 16 + W < window.innerWidth, left = rect.left - 16 - W > 0
      if (rect.bottom + 12 + H < window.innerHeight) pos = { left: Math.min(Math.max(16, rect.left), window.innerWidth - W - 16), top: rect.bottom + 12 }
      else if (rect.top - 12 - H > 0) pos = { left: Math.min(Math.max(16, rect.left), window.innerWidth - W - 16), top: rect.top - 12 - H }
      else pos = { left: right ? rect.right + 16 : left ? rect.left - 16 - W : 16, top: Math.min(Math.max(16, rect.top), window.innerHeight - H - 16) }
    }
  }
  return (
    <>
      {rect && <div className="tour-spot" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />}
      <div ref={card} className={`tour-card ${phone ? 'docked' : ''}`} role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-body" style={phone ? pos : { width: W, ...pos }}>
        <p className="tour-count">Step {i + 1} of {n}</p>
        <h3 id="tour-title">{step.title}</h3>
        <p id="tour-body">{step.body}</p>
        <div className="row between">
          <button type="button" className="btn btn-ghost" onClick={onSkip}>Skip tour</button>
          <div className="row">
            {i > 0 && <button type="button" className="btn" onClick={onBack}>Back</button>}
            <button ref={next} type="button" className="btn btn-primary" onClick={onNext}>{i + 1 < n ? 'Next' : 'Done'}</button>
          </div>
        </div>
      </div>
    </>
  )
}

/** The "?" button: replays the walkthrough for the current page. Hidden where a page has no walkthrough. */
export function TourButton() {
  const { replay, available } = useTour()
  if (!available) return null
  return <button type="button" className="btn btn-ghost tour-help" data-tour="tour-help" aria-label="Show me around this page" title="Show me around" onClick={replay}>?</button>
}
