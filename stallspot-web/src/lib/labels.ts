// Human status language. Every status also shows its text; colour is never the only signal.
export type Tone = 'neutral' | 'info' | 'warn' | 'good' | 'bad' | 'brand'

type Map = Record<string, [label: string, tone: Tone]>

export const LEAD: Map = {
  new: ['New', 'warn'], contacted: ['Contacted', 'info'], follow_up_required: ['Follow-up required', 'warn'],
  converted: ['Converted', 'good'], not_proceeding: ['Not proceeding', 'bad'], closed: ['Closed', 'neutral'],
}
/** A meetup RSVP reuses the lead record: open = going (or waitlisted), converted = attended. */
export const rsvpLabel = (l: { status: string; waitlisted: boolean }): [string, Tone] =>
  l.status === 'converted' ? ['Attended', 'good'] : l.status === 'closed' ? ['Cancelled', 'neutral'] : l.status === 'not_proceeding' ? ['Removed', 'bad']
    : l.waitlisted ? ['Waitlist', 'warn'] : ['Going', 'info']
export const REQUEST: Map = {
  requested: ['Requested', 'warn'], under_review: ['Under review', 'warn'], more_info_required: ['More info needed', 'info'],
  approved: ['Stall proposed', 'brand'], rejected: ['Not selected', 'bad'], withdrawn: ['Withdrawn', 'neutral'], expired: ['Expired', 'neutral'],
}
export const ALLOCATION: Map = {
  proposed: ['Proposed', 'brand'], accepted: ['Accepted', 'good'], declined: ['Declined', 'bad'], expired: ['Expired', 'neutral'], cancelled: ['Withdrawn', 'neutral'],
}
export const BOOKING: Map = {
  awaiting_payment: ['Awaiting payment', 'brand'], payment_submitted: ['Verification pending', 'warn'],
  confirmed: ['Confirmed', 'good'], cancelled: ['Cancelled', 'bad'], expired: ['Expired', 'neutral'],
}
export const PAYMENT: Map = {
  submitted: ['Submitted · not verified', 'warn'], verified: ['Verified', 'good'], rejected: ['Rejected', 'bad'], resubmission_requested: ['Resubmit requested', 'bad'],
}
export const ASSIST: Map = {
  new: ['New', 'bad'], acknowledged: ['Acknowledged', 'warn'], assigned: ['Assigned', 'info'], in_progress: ['In progress', 'info'], resolved: ['Resolved', 'good'], closed: ['Closed', 'neutral'],
}
export const EVENT: Map = {
  draft: ['Draft', 'neutral'], published: ['Published', 'brand'], registration_closed: ['Registration closed', 'warn'],
  ongoing: ['Live now', 'good'], completed: ['Completed', 'neutral'], cancelled: ['Cancelled', 'bad'], archived: ['Archived', 'neutral'],
}
export const ORG: Map = { pending: ['Pending review', 'warn'], approved: ['Approved', 'good'], rejected: ['Rejected', 'bad'], suspended: ['Suspended', 'bad'] }
export const PLAN_ORDER: Map = { awaiting_payment: ['Waiting for payment', 'warn'], payment_submitted: ['Payment being checked', 'info'], active: ['Active', 'good'], rejected: ['Payment not verified', 'bad'], cancelled: ['Cancelled', 'neutral'] }
export const SUB: Map = { pending_payment: ['Pending payment', 'warn'], active: ['Active', 'good'], expired: ['Expired', 'neutral'], suspended: ['Suspended', 'bad'], cancelled: ['Cancelled', 'neutral'] }
export const AVAIL: Map = { available: ['Available', 'good'], held: ['On hold', 'warn'], booked: ['Booked', 'neutral'], unavailable: ['Not for sale', 'neutral'] }

/** what vendors see on an event: how they can join */
export const JOIN_HOW: Record<string, string> = { lead_generation: 'Enquire to join', website_booking: 'Book a stall online', combined: 'Book online or enquire' }
export const MODE: Record<string, string> = { lead_generation: 'Collects leads', website_booking: 'Online booking', combined: 'Online booking + leads' }
export const ASSIST_CATS: [string, string][] = [
  ['water', 'Water'], ['electricity', 'Electricity / power'], ['stall_setup', 'Stall setup'], ['infrastructure', 'Infrastructure'],
  ['cleaning', 'Cleaning'], ['security', 'Security'], ['event_rules', 'Event rules'], ['supplies', 'Supplies'], ['other', 'Other'],
]
export const assistCat = (k: string) => ASSIST_CATS.find(c => c[0] === k)?.[1] ?? k

export function label(map: Map, key: string | null | undefined): [string, Tone] {
  return (key && map[key]) || [key ?? '—', 'neutral']
}

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
export const money = (n: number | null | undefined) => (n == null ? 'Price on request' : inr.format(n))

export function when(start?: string | null, end?: string | null, tz = 'Asia/Kolkata') {
  if (!start) return 'Dates to be announced'
  const d = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: tz, ...o }).format(new Date(s))
  const a = d(start, { day: 'numeric', month: 'short', year: 'numeric' })
  if (!end) return a
  const b = d(end, { day: 'numeric', month: 'short', year: 'numeric' })
  return a === b ? a : `${d(start, { day: 'numeric', month: 'short' })} – ${b}`
}
export const ago = (s: string) => {
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(new Date(s))
}

export const HOST_TYPES: [key: string, label: string][] = [['event_organizer', 'Event organizer'], ['company', 'Company or office (cafeteria, campus)'], ['venue', 'Venue or space'], ['individual', 'Individual host']]
export const hostLabel = (k?: string | null) => (k === 'company' ? 'Office & cafeteria host' : k === 'venue' ? 'Venue' : k === 'individual' ? 'Individual host' : null)

/** Published events first (owner, 19 Dec 2026): open for requests, then happening now, then registration closed,
 *  then drafts, then finished/cancelled/archived. Upcoming before past within each group; otherwise keeps the order given. */
const STATUS_RANK: Record<string, number> = { published: 0, ongoing: 1, registration_closed: 2, draft: 3 }
export function publishedFirst<T extends { status?: string | null; ends_at?: string | null; starts_at?: string | null }>(rows: T[]): T[] {
  const now = Date.now()
  const past = (r: T) => { const t = r.ends_at ?? r.starts_at; return t ? Date.parse(t) < now : false }
  const rank = (r: T) => (past(r) ? 10 : 0) + (STATUS_RANK[r.status ?? 'published'] ?? 5)
  return rows.map((r, i) => [r, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0])
}
