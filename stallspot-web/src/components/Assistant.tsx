import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { idem, must, ok, rpc, slugify } from '../lib/api'
import { useSession } from '../lib/session'
import { regionFor, useMyCity } from '../lib/city'
import { BOOKING, REQUEST, label, when } from '../lib/labels'
import { rowCodes } from '../lib/stalls'
import { parseDate, searchHelp, understand, type HelpItem, type Intent } from '../lib/assistant'
import { GROUPS } from '../pages/Help'
import { discover, type DiscoverRow } from '../pages/Discover'
import { CATEGORIES } from '../lib/categories'
import { consentMeta } from './Consent'
import { Badge, Button } from '../ui'

/* StallSpot assistant: answers from Help & FAQ and finishes common tasks step by step in chat
   (sign up, create an event, find and request a stall, check status, raise an issue). Every task links to
   the same thing on the website. It uses the same database functions as the website, so rules match. */

type Chip = { label: string; run?: () => void; to?: string }
type Msg = { id: number; from: 'bot' | 'me'; body: ReactNode; chips?: Chip[] }
type Kind = 'text' | 'email' | 'password' | 'tel' | 'number' | 'date' | 'choice' | 'consent'
type Data = Record<string, string>
type Step = { key: string; ask: string; kind: Kind; options?: [string, string][]; free?: boolean; optional?: string; skip?: (d: Data) => boolean; check?: (v: string, d: Data) => string | null }
type Flow = { name: string; steps: Step[]; done: (d: Data) => Promise<void>; web?: [string, string] }

const HELP: (HelpItem & { a: ReactNode })[] = GROUPS.flatMap(g => g.items.map(i => ({ id: i.id, q: i.q, a: i.a, words: i.words, group: g.title })))
const EVENT_CATS = CATEGORIES.filter(c => c.key !== 'meetup')
const VENDOR_CATS: [string, string][] = ['Food', 'Clothing', 'Jewellery', 'Handmade crafts', 'Home decor', 'Beauty', 'Art', 'Plants'].map(x => [x, x])
const PENDING = 'stallspot.assistant.pending'
const isoDay = (d: Date) => new Date(d.getTime() + 5.5 * 36e5).toISOString().slice(0, 10)

/** Full-page version at /support. */
export function SupportPage() {
  return <div className="page" style={{ maxWidth: 760 }}><h1>Support</h1><p className="muted small">Ask anything about StallSpot, or let the assistant do it with you: create an account, list an event, find and request a stall, check a request, or raise an issue. Prefer forms? Every task has a link to do it on the website. <Link to="/help">Browse Help &amp; FAQ</Link></p><div className="assist-inline"><Chat /></div></div>
}

export function Chat({ onClose }: { onClose?: () => void }) {
  const { session, ws, refresh } = useSession()
  const myRegion = regionFor(useMyCity())
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const flow = useRef<{ f: Flow; i: number; d: Data; then?: () => void } | null>(null)
  const [step, setStep] = useState<Step | null>(null)
  const seq = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ctx = useRef({ session, ws }); ctx.current = { session, ws }

  const say = (body: ReactNode, chips?: Chip[]) => setMsgs(m => [...m, { id: ++seq.current, from: 'bot', body, chips }])
  const me = (body: ReactNode) => setMsgs(m => [...m, { id: ++seq.current, from: 'me', body }])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs])

  const vendor = () => !!ctx.current.ws?.vendor
  const organizer = () => ctx.current.ws?.organizer ?? null
  const menu = (): Chip[] => organizer()
    ? [{ label: 'Create an event', run: () => go('create_event') }, { label: 'What needs my attention?', run: () => go('status') }, { label: 'Find a stall', run: () => go('find_stall') }, { label: 'Raise an issue', run: () => go('issue') }]
    : vendor()
      ? [{ label: 'Find a stall', run: () => go('find_stall') }, { label: 'My requests & bookings', run: () => go('status') }, { label: 'How do I pay?', run: () => go('pay') }, { label: 'Refunds', run: () => go('refund') }, { label: 'Raise an issue', run: () => go('issue') }]
      : [{ label: 'Find a stall', run: () => go('find_stall') }, { label: 'Sign up as a vendor', run: () => go('vendor_signup') }, { label: 'List my event', run: () => go('create_event') }, { label: 'Ask a question', run: () => { say('Type your question, for example “who handles refunds?” or “what does on hold mean?”'); inputRef.current?.focus() } }]

  useEffect(() => {
    const pend = readPending()
    if (session && pend && !(pend.kind === 'vendor' ? ws?.vendor : ws?.organizer)) {
      say(<>Welcome back! Your email is confirmed. Shall I finish setting up <strong>{pend.d.name}</strong>?</>, [{ label: 'Yes, finish setup', run: () => void finishPending(pend) }, { label: 'Not now', run: () => { localStorage.removeItem(PENDING); say('No problem.', menu()) } }])
    } else say(<>Hi! I’m the StallSpot assistant. I can answer questions and do things with you, step by step. What would you like to do?</>, menu())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ---------- flow engine ---------- */
  const start = (f: Flow, then?: () => void) => {
    flow.current = { f, i: -1, d: {}, then }
    if (f.web) say(<span className="small muted">Prefer the website? <Link to={f.web[1]}>{f.web[0]}</Link>. Type “stop” any time to leave this.</span>)
    next()
  }
  const next = () => {
    const fl = flow.current; if (!fl) return
    let i = fl.i + 1
    while (i < fl.f.steps.length && fl.f.steps[i].skip?.(fl.d)) i++
    fl.i = i
    if (i >= fl.f.steps.length) { setStep(null); void finish(); return }
    const s = fl.f.steps[i]
    setStep(s)
    const chips: Chip[] = []
    if (s.kind === 'choice') for (const [v, l] of s.options ?? []) chips.push({ label: l, run: () => answer(v, l) })
    if (s.kind === 'consent') chips.push({ label: 'I’m 18+ and I agree', run: () => answer('yes', 'I’m 18+ and I agree') }, { label: 'No', run: () => answer('no', 'No') })
    if (s.optional) chips.push({ label: s.optional, run: () => answer('', s.optional) })
    say(s.kind === 'consent' ? <>{s.ask} (<Link to="/legal/terms">Terms</Link> · <Link to="/legal/privacy">Privacy</Link>)</> : s.ask, chips)
    setTimeout(() => inputRef.current?.focus(), 50)
  }
  const answer = (raw: string, shown?: string) => {
    const fl = flow.current; if (!fl) return
    const s = fl.f.steps[fl.i]
    let v = raw.trim()
    me(s.kind === 'password' ? '••••••••' : (shown ?? v) || '(skip)')
    if (s.kind === 'consent' && v !== 'yes') { flow.current = null; setStep(null); say('You need to be 18+ and agree to the Terms to make an account. You can still browse everything without one.', menu()); return }
    if (s.kind === 'choice' && !s.free && v && !s.options?.some(([k]) => k === v)) {
      const hit = s.options?.find(([, l]) => l.toLowerCase().startsWith(v.toLowerCase()))
      if (!hit) { say('Please pick one of the options.', (s.options ?? []).map(([k, l]) => ({ label: l, run: () => answer(k, l) }))); return }
      v = hit[0]
    }
    if (s.kind === 'date' && v) { const d = parseDate(v); if (!d) { say('I couldn’t read that date. Try “20 Dec” or “20/12”.'); return } v = d }
    if (s.kind === 'number' && v && !/^\d+$/.test(v)) { say('Please type a number, like 12.'); return }
    if (s.kind === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { say('That doesn’t look like an email address. Try again?'); return }
    if (!v && !s.optional) { say('I need this one to continue.'); return }
    const err = s.check?.(v, fl.d); if (err) { say(err); return }
    fl.d[s.key] = v
    next()
  }
  const finish = async () => {
    const fl = flow.current; if (!fl) return
    flow.current = null
    setBusy(true)
    try { await fl.f.done(fl.d); fl.then?.() } catch (e) { say(<>That didn’t work: {friendly(e)}. {fl.f.web && <Link to={fl.f.web[1]}>Do it on the website instead</Link>}</>, menu()) }
    finally { setBusy(false) }
  }
  const stop = () => { flow.current = null; setStep(null); say('Stopped. What next?', menu()) }

  /* ---------- intents ---------- */
  function go(intent: Intent): void {
    flow.current = null; setStep(null)
    switch (intent) {
      case 'vendor_signup': return vendor() ? say('You already have a vendor account.', menu()) : start(vendorFlow())
      case 'organizer_signup': return organizer() ? say(<>You already run <strong>{organizer()!.display_name}</strong> on StallSpot.</>, menu()) : start(organizerFlow())
      case 'account': return say('Happy to set you up. Which one fits you?', [{ label: 'I sell at markets (vendor)', run: () => go('vendor_signup') }, { label: 'I run events or a venue (organizer)', run: () => go('organizer_signup') }])
      case 'create_event':
        if (organizer()) return start(eventFlow())
        return say('To list an event you need an organizer account. Let’s make one first; then we’ll create your event.', [{ label: 'Set up organizer account', run: (): void => start(organizerFlow(), () => start(eventFlow())) }, { label: 'Not now', run: () => say('Okay.', menu()) }])
      case 'find_stall': return start(findFlow())
      case 'status': return void status()
      case 'pay': return answerHelp(['pay', 'pay-rejected'])
      case 'refund': return answerHelp(['refund-who'])
      case 'issue': return start(issueFlow())
      case 'human': return say(<>We’re a small team and reply to every message within 24 hours. Tell me what happened and I’ll pass it on as a ticket, or use the <Link to="/legal/grievance">contact page</Link>.</>, [{ label: 'Write to the team', run: () => start(issueFlow()) }])
      case 'hello': return say('Hello! What can I do for you?', menu())
      case 'thanks': return say('Any time. Anything else?', menu())
      case 'menu': return say('Here’s what I can do:', menu())
    }
  }
  const answerHelp = (ids: string[]) => {
    const items = ids.map(id => HELP.find(h => h.id === id)).filter(Boolean) as typeof HELP
    items.forEach((h, n) => say(<><strong>{h.q}</strong><div>{h.a}</div><Link className="small" to={`/help#${h.id}`}>Open in Help</Link></>, n === items.length - 1 ? menu().slice(0, 3) : undefined))
  }
  const onText = (t: string) => {
    if (!t.trim()) return
    if (flow.current) {
      if (/^(stop|cancel|exit|quit|menu|ruko|band karo)$/i.test(t.trim())) { me(t); stop(); return }
      answer(t); return
    }
    me(t)
    const intent = understand(t)
    if (intent) { go(intent); return }
    const hits = searchHelp(t, HELP)
    if (!hits.length) { say(<>I don’t have an answer for that yet. Try other words, browse <Link to="/help">Help &amp; FAQ</Link>, or send it to the team.</>, [{ label: 'Write to the team', run: () => start(issueFlow()) }, ...menu().slice(0, 2)]); return }
    const [top, ...more] = hits.map(h => HELP.find(x => x.id === h.id)!)
    say(<><strong>{top.q}</strong><div>{top.a}</div><Link className="small" to={`/help#${top.id}`}>Open in Help</Link></>,
      [...more.map(m => ({ label: m.q, run: () => answerHelp([m.id]) })), { label: 'That didn’t help', run: () => say('Sorry about that. Send it to the team and we’ll reply within 24 hours.', [{ label: 'Write to the team', run: () => start(issueFlow()) }]) }])
  }

  /* ---------- flows ---------- */
  const accountSteps = (): Step[] => ctx.current.session ? [] : [
    { key: 'email', kind: 'email', ask: 'What’s your email? You’ll use it to sign in.' },
    { key: 'password', kind: 'password', ask: 'Choose a password (at least 8 characters).', check: v => (v.length < 8 ? 'Use at least 8 characters.' : null) },
  ]
  const signUp = async (d: Data, kind: 'vendor' | 'organizer'): Promise<boolean> => {
    if (ctx.current.session) return true
    const { data, error } = await supabase.auth.signUp({ email: d.email, password: d.password, options: { data: { full_name: d.name, phone: d.phone || undefined, ...consentMeta }, emailRedirectTo: `${location.origin}/support` } })
    if (error) throw error
    if (!data.session) {
      const { password: _p, ...keep } = d
      void _p
      localStorage.setItem(PENDING, JSON.stringify({ kind, d: keep }))
      say(<>Almost done! We’ve sent a confirmation link to <strong>{d.email}</strong>. Open it, and this chat will finish setting up <strong>{d.name}</strong>.</>)
      return false
    }
    return true
  }
  const makeVendor = async (d: Data) => {
    await rpc('become_vendor', { p_business_name: d.name, p_category: d.category || undefined, p_city: d.city || undefined, p_contact_phone: d.phone || undefined })
    await refresh(); localStorage.removeItem(PENDING)
    say(<>You’re set up as a vendor: <strong>{d.name}</strong>. A brand page with your logo and photos helps organizers invite you.</>, [{ label: 'Find a stall', run: () => go('find_stall') }, { label: 'Make my brand page', to: '/vendor/brand' }])
  }
  const makeOrganizer = async (d: Data) => {
    await rpc('apply_as_organizer', { p_display_name: d.name, p_city: d.city || undefined, p_contact_phone: d.phone || undefined })
    await refresh(); localStorage.removeItem(PENDING)
    say(<>Done: <strong>{d.name}</strong> is set up as an organizer. StallSpot reviews new organizers before events go live (usually within a day); you can create drafts right away.</>, [{ label: 'Create an event', run: () => go('create_event') }, { label: 'Open organizer workspace', to: '/organizer' }])
  }
  async function finishPending(p: { kind: 'vendor' | 'organizer'; d: Data }) {
    setBusy(true)
    try { await (p.kind === 'vendor' ? makeVendor(p.d) : makeOrganizer(p.d)) } catch (e) { say(<>That didn’t work: {friendly(e)}. <Link to="/start">Finish on the website</Link></>) } finally { setBusy(false) }
  }
  const vendorFlow = (): Flow => ({
    name: 'vendor', web: ['Sign up on the website', '/signup'],
    steps: [...accountSteps(),
      { key: 'name', kind: 'text', ask: 'What’s your business or brand name?', check: v => (v.length < 2 ? 'At least 2 letters, please.' : null) },
      { key: 'category', kind: 'choice', free: true, ask: 'What do you sell? Pick one or type your own.', options: VENDOR_CATS },
      { key: 'city', kind: 'text', ask: 'Which city are you based in?' },
      { key: 'phone', kind: 'tel', ask: 'Your phone number, for organizers you send requests to (optional).', optional: 'Skip' },
      ...(ctx.current.session ? [] : [{ key: 'consent', kind: 'consent' as const, ask: 'Last step: please confirm you’re 18 or older and agree to StallSpot’s Terms and Privacy Policy.' }]),
    ],
    done: async d => { if (await signUp(d, 'vendor')) await makeVendor(d) },
  })
  const organizerFlow = (): Flow => ({
    name: 'organizer', web: ['Apply on the website', '/start?as=organizer'],
    steps: [...accountSteps(),
      { key: 'name', kind: 'text', ask: 'What name should vendors see? (your company, market or venue)', check: v => (v.length < 2 ? 'At least 2 letters, please.' : null) },
      { key: 'city', kind: 'text', ask: 'Which city do you run events in?' },
      { key: 'phone', kind: 'tel', ask: 'A contact phone for StallSpot (kept private; optional).', optional: 'Skip' },
      ...(ctx.current.session ? [] : [{ key: 'consent', kind: 'consent' as const, ask: 'Last step: please confirm you’re 18 or older and agree to StallSpot’s Terms and Privacy Policy.' }]),
    ],
    done: async d => { if (await signUp(d, 'organizer')) await makeOrganizer(d) },
  })
  const eventFlow = (): Flow => ({
    name: 'event', web: ['Create it on the website', '/organizer/events'],
    steps: [
      { key: 'title', kind: 'text', ask: 'What’s the event called?', check: v => (v.length < 3 ? 'At least 3 letters, please.' : null) },
      { key: 'city', kind: 'text', ask: 'Which city is it in?' },
      { key: 'category', kind: 'choice', ask: 'What kind of event is it?', options: EVENT_CATS.map(c => [c.key, c.label]) },
      { key: 'start', kind: 'date', ask: 'Start date? (e.g. “20 Dec”)', check: v => (v < isoDay(new Date()) ? 'That date has passed. Pick a future date.' : null) },
      { key: 'end', kind: 'date', ask: 'Last day?', optional: 'Same day', check: (v, d) => (v && v < d.start ? 'The last day can’t be before the start.' : null) },
      { key: 'venue', kind: 'text', ask: 'Venue name?', optional: 'Add later' },
      { key: 'count', kind: 'number', ask: 'How many stalls in the first row? You can add more rows later.', optional: 'Add stalls later', check: v => (+v < 1 || +v > 200 ? 'Between 1 and 200, please.' : null) },
      { key: 'size', kind: 'text', ask: 'Stall size? (e.g. 10×10 ft)', optional: 'Skip', skip: d => !d.count },
      { key: 'price', kind: 'number', ask: 'Price per stall in ₹?', optional: 'Decide later', skip: d => !d.count },
    ],
    done: async d => {
      const id = await rpc('create_event', { p: { title: d.title, slug: `${slugify(d.title)}-${Math.random().toString(36).slice(2, 6)}`, operating_mode: 'combined', city: d.city || null, category: d.category } }) as string
      await rpc('update_event', { p_event: id, p: { venue_name: d.venue || null, starts_at: `${d.start}T11:00:00+05:30`, ends_at: `${d.end || d.start}T20:00:00+05:30` } })
      const n = +d.count || 0
      if (n) ok(await supabase.from('event_stalls').insert(rowCodes('A', n).map((code, i) => ({ event_id: id, code, zone: 'Row A', dimensions: d.size || null, price_amount: d.price ? +d.price : null, sort_order: i }))))
      const pending = organizer()?.status !== 'approved'
      say(<>Your draft <strong>{d.title}</strong> is ready{n ? ` with ${n} stalls (A1–A${n})` : ''}. To publish, open it and add your layout picture, payment details and refund terms.{pending ? ' Publishing unlocks once StallSpot approves your organizer account.' : ''}</>,
        [{ label: 'Open my draft', to: `/organizer/events/${id}` }, { label: 'Create another', run: () => go('create_event') }])
    },
  })
  const findFlow = (): Flow => ({
    name: 'find', web: ['Browse on Explore', '/explore'],
    steps: [
      { key: 'city', kind: 'choice', free: true, ask: 'Which city? Pick one or type another.', options: [...(myRegion ? [[myRegion.name, myRegion.name] as [string, string]] : []), ['any', 'Anywhere in India']] },
      { key: 'when', kind: 'choice', ask: 'When?', options: [['week', 'Next 7 days'], ['month', 'Next 30 days'], ['any', 'Any time']] },
      { key: 'category', kind: 'choice', ask: 'What kind of event?', options: [['any', 'Any'], ...EVENT_CATS.map(c => [c.key, c.label] as [string, string])] },
    ],
    done: async d => {
      const now = new Date(), to = new Date(now.getTime() + (d.when === 'week' ? 7 : 30) * 864e5)
      const city = /^(any|all|anywhere|anywhere in india|kahin bhi)$/i.test(d.city) ? undefined : d.city
      const rows = await discover({ cities: city ? regionFor(city)?.cities : undefined, category: d.category === 'any' ? undefined : d.category, from: now.toISOString(), to: d.when === 'any' ? undefined : to.toISOString(), limit: 5, sort: 'soonest' })
      if (!rows.length) { say(<>No events match yet{city ? ` in ${city}` : ''}. Try a wider date range or another city, or turn on alerts on <Link to="/explore">Explore</Link> to hear when one is added.</>, [{ label: 'Search again', run: () => go('find_stall') }]); return }
      say(`Here ${rows.length === 1 ? 'is 1 event' : `are ${rows.length} events`}${city ? ` in ${city}` : ''}:`)
      for (const r of rows) say(<EventLine r={r} />, [...(r.listing_only ? [{ label: 'I’m interested', run: () => request(r, false) }, { label: 'Request a call', run: () => request(r, true) }] : [{ label: 'Request a stall', run: () => request(r) }]), { label: 'View event', to: `/e/${r.slug}` }])
    },
  })
  function request(r: DiscoverRow, call = false) {
    const run = () => void requestFor(r, call)
    if (!ctx.current.session || !vendor()) { say('First, a quick vendor account so the organizer knows who’s asking.'); start(vendorFlow(), run); return }
    run()
  }
  async function requestFor(r: DiscoverRow, call = false) {
    if (!(await supabase.auth.getSession()).data.session) return // waiting for email confirmation
    if (r.listing_only) {
      setBusy(true)
      try { await rpc('want_stall', { p_event: r.id, p_help: call, p_note: call ? 'Call me' : undefined }); say(<>Done: you’re on the interested list for <strong>{r.title}</strong>{call ? ', and someone from StallSpot will call you' : ''}. We invite the organizer and show them how many vendors are interested (never your name or number). You’ll hear first when booking opens. It isn’t a booking.</>, menu()) }
      catch (e) { say(<>That didn’t work: {friendly(e)}. <Link to={`/e/${r.slug}`}>Open the event</Link></>) } finally { setBusy(false) }
      return
    }
    const cats = must(await supabase.from('event_categories').select('id,name').eq('event_id', r.id).eq('is_open', true)) as { id: string; name: string }[]
    const key = idem()
    start({
      name: 'request', web: ['Request on the event page', `/e/${r.slug}`],
      steps: [
        { key: 'cat', kind: 'choice', ask: 'Which category are you applying under?', options: cats.map(c => [c.id, c.name]), skip: () => cats.length === 0 },
        { key: 'power', kind: 'choice', ask: 'Do you need electricity at your stall?', options: [['no', 'No'], ['yes', 'Yes, I need power']] },
        { key: 'notes', kind: 'text', ask: 'Anything the organizer should know? (what you sell, space needs)', optional: 'Nothing else' },
      ],
      done: async d => {
        await rpc('submit_booking_request', { p_event: r.id, p_category: d.cat || undefined, p_needs_power: d.power === 'yes', p_notes: d.notes || undefined, p_idempotency_key: key, p_source: 'web' })
        say(<>Request sent to the organizer of <strong>{r.title}</strong>. Next: they review it and may offer you a stall; you pay them directly, and they confirm. Nothing is booked until then.</>, [{ label: 'My requests', to: '/vendor/requests' }, { label: 'Find another', run: () => go('find_stall') }])
      },
    })
  }
  const issueFlow = (): Flow => ({
    name: 'issue', web: ['Use the contact page', '/legal/grievance'],
    steps: [
      { key: 'reason', kind: 'choice', ask: 'What’s it about?', options: ['Refund or payment', 'Problem with an organizer', 'Problem with a vendor', 'My data or privacy', 'Something else'].map(x => [x, x]) },
      { key: 'message', kind: 'text', ask: 'Tell me what happened, in a sentence or two.', check: v => (v.length < 10 ? 'A little more detail, please (at least 10 characters).' : null) },
      { key: 'name', kind: 'text', ask: 'Your name?', skip: () => !!ctx.current.session },
      { key: 'contact', kind: 'text', ask: 'Email or phone, so we can reply?', skip: () => !!ctx.current.session, check: v => (v.length < 5 ? 'Please add an email or phone.' : null) },
    ],
    done: async d => {
      const t = await rpc('submit_report', { p_kind: d.reason === 'My data or privacy' ? 'privacy' : 'grievance', p_event: null as unknown as string, p_reason: d.reason, p_message: d.message, p_name: d.name || undefined, p_contact: d.contact || undefined }) as string
      say(<>Thanks, we’ve got it. Your ticket number is <strong>{t}</strong>. We’ll acknowledge it within 24 hours{ctx.current.session ? ' in your notifications' : ' at the contact you gave'}.</>, menu())
    },
  })
  async function status() {
    if (!ctx.current.session) { say(<>Sign in to see your requests and bookings.</>, [{ label: 'Sign in', to: '/signin?next=/support' }, { label: 'Sign up as a vendor', run: () => go('vendor_signup') }]); return }
    setBusy(true)
    try {
      const org = organizer()
      if (org) {
        const [reqs, pays, leads] = await Promise.all([
          supabase.from('booking_requests').select('id', { count: 'exact', head: true }).eq('organizer_id', org.organizer_id).in('status', ['requested', 'under_review']),
          supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('organizer_id', org.organizer_id).eq('status', 'payment_submitted'),
          supabase.from('vendor_leads').select('id', { count: 'exact', head: true }).eq('organizer_id', org.organizer_id).eq('status', 'new'),
        ])
        say(<><strong>{org.display_name}</strong>: {reqs.count ?? 0} stall requests to review, {pays.count ?? 0} payments to verify, {leads.count ?? 0} new enquiries.</>, [{ label: 'Review requests', to: '/organizer/bookings' }, { label: 'Verify payments', to: '/organizer/payments' }, { label: 'Enquiries', to: '/organizer/leads' }])
      }
      if (vendor()) {
        const uid = ctx.current.ws?.user_id
        const [reqs, books] = await Promise.all([
          supabase.from('booking_requests').select('event_id,status,created_at').eq('vendor_user_id', uid!).order('created_at', { ascending: false }).limit(5),
          supabase.from('bookings').select('event_id,status,created_at').eq('vendor_user_id', uid!).order('created_at', { ascending: false }).limit(5),
        ])
        const ids = [...new Set([...(reqs.data ?? []), ...(books.data ?? [])].map(x => x.event_id))]
        const evs = ids.length ? (await supabase.from('events').select('id,title').in('id', ids)).data ?? [] : []
        const t = (id: string) => evs.find(e => e.id === id)?.title ?? 'An event'
        const lines = [...(books.data ?? []).map(b => [t(b.event_id), 'Booking', ...label(BOOKING, b.status)] as const), ...(reqs.data ?? []).map(r => [t(r.event_id), 'Request', ...label(REQUEST, r.status)] as const)]
        if (!lines.length) say('You haven’t requested any stalls yet.', [{ label: 'Find a stall', run: () => go('find_stall') }])
        else say(<div className="stack" style={{ gap: 6 }}>{lines.map(([ev, kind, l, tone], n) => <div key={n} className="row between" style={{ gap: 8 }}><span className="small"><strong>{ev}</strong> · {kind}</span><Badge tone={tone}>{l}</Badge></div>)}</div>,
          [{ label: 'Open my requests', to: '/vendor/requests' }, { label: 'My bookings', to: '/vendor/bookings' }, { label: 'How do I pay?', run: () => go('pay') }])
      }
      if (!org && !vendor()) say('You’re signed in but haven’t set up a vendor or organizer account yet.', [{ label: 'I’m a vendor', run: () => go('vendor_signup') }, { label: 'I run events', run: () => go('organizer_signup') }])
    } catch (e) { say(<>Couldn’t load that: {friendly(e)}.</>) } finally { setBusy(false) }
  }

  const submit = (e: FormEvent) => { e.preventDefault(); const t = text; setText(''); onText(t) }
  const kind = step?.kind
  return (
    <div className="assist">
      <header className="assist-head">
        <strong>Ask StallSpot</strong>
        <div className="row" style={{ gap: 4 }}>
          {onClose && <Link className="btn btn-ghost small" to="/support" onClick={onClose}>Full page</Link>}
          {onClose && <button type="button" className="btn btn-ghost" aria-label="Close assistant" onClick={onClose}>✕</button>}
        </div>
      </header>
      <div className="assist-log" aria-live="polite">
        {msgs.map(m => (
          <div key={m.id} className={`assist-msg ${m.from}`}>
            <div className="assist-bubble">{m.body}</div>
            {m.chips && m.chips.length > 0 && <div className="assist-chips">{m.chips.map(c => c.to
              ? <Link key={c.label} className="pill" to={c.to} onClick={onClose}>{c.label}</Link>
              : <button key={c.label} type="button" className="pill" disabled={busy} onClick={() => { if (!flow.current) me(c.label); c.run?.() }}>{c.label}</button>)}</div>}
          </div>
        ))}
        {busy && <div className="assist-msg bot"><div className="assist-bubble muted">Working on it…</div></div>}
        <div ref={end} />
      </div>
      <form className="assist-input" onSubmit={submit}>
        <input ref={inputRef} aria-label="Message" value={text} onChange={e => setText(e.target.value)} disabled={busy}
          type={kind === 'password' ? 'password' : kind === 'email' ? 'email' : kind === 'date' ? 'date' : 'text'}
          inputMode={kind === 'number' ? 'numeric' : kind === 'tel' ? 'tel' : undefined} min={kind === 'date' ? isoDay(new Date()) : undefined}
          autoComplete={kind === 'password' ? 'new-password' : kind === 'email' ? 'email' : 'off'} placeholder={step ? (kind === 'date' ? '' : 'Type your answer') : 'Ask or tell me what to do'} />
        <Button variant="primary" disabled={busy || !text.trim()}>Send</Button>
      </form>
    </div>
  )
}

function EventLine({ r }: { r: DiscoverRow }) {
  return <div className="stack" style={{ gap: 2 }}><strong>{r.title}</strong><span className="small muted">{[r.city, when(r.starts_at, r.ends_at, r.timezone)].filter(Boolean).join(' · ')}</span>
    <span className="small">{r.listing_only ? 'Listed by StallSpot · organizer not on StallSpot yet' : r.min_price ? `Stalls from ₹${r.min_price.toLocaleString('en-IN')}` : r.pricing_display ?? 'Stall prices on the event page'}</span></div>
}

function readPending(): { kind: 'vendor' | 'organizer'; d: Data } | null {
  try { const p = JSON.parse(localStorage.getItem(PENDING) ?? 'null'); return p && (p.kind === 'vendor' || p.kind === 'organizer') ? p : null } catch { return null }
}
const friendly = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : 'something went wrong')
