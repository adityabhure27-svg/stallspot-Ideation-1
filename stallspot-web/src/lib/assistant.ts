/* StallSpot assistant: understanding layer. Free and rule-based (English + common Hinglish); answers come from
   Help & FAQ and tasks run as step-by-step flows. This is the one place to swap in an AI model later: replace
   `understand` (and optionally `searchHelp`) and keep the same intents and flows. */

export type Intent =
  | 'vendor_signup' | 'organizer_signup' | 'account' | 'create_event' | 'find_stall' | 'status'
  | 'pay' | 'refund' | 'issue' | 'human' | 'hello' | 'thanks' | 'menu'

/** Phrases per intent. Longer, more specific phrases score higher. Hinglish spellings included on purpose. */
const RULES: [Intent, string[]][] = [
  ['create_event', ['create event', 'create an event', 'new event', 'add event', 'add my event', 'list my event', 'list an event', 'post my event', 'post an event', 'organise an event', 'organize an event', 'host an event', 'host a market', 'host my', 'event banana', 'event banao', 'event create', 'mela lagana', 'market lagana', 'add stalls', 'publish my event', 'publish event', 'my event', 'pop up']],
  ['find_stall', ['stall chahiye', 'stall book', 'book a stall', 'book stall', 'find a stall', 'find stall', 'get a stall', 'get me a stall', 'want a stall', 'need a stall', 'stall lena', 'stall dhundh', 'request a stall', 'stall request', 'find market', 'find a market', 'find events', 'find an event', 'markets near', 'events near', 'flea market', 'this weekend', 'where can i sell', 'kahan bechu', 'stall milega', 'markets in', 'events in']],
  ['status', ['status', 'my request', 'my requests', 'my booking', 'my bookings', 'booking kaha', 'kya hua', 'is it confirmed', 'got confirmed', 'approved', 'where is my', 'track', 'pending', 'any update', 'my stall']],
  ['pay', ['pay', 'payment', 'upi', 'utr', 'paisa', 'paise kaise', 'kaise pay', 'how to pay', 'stall fee', 'deposit']],
  ['refund', ['refund', 'cancel', 'cancellation', 'wapas', 'money back', 'paise wapas']],
  ['issue', ['complaint', 'problem', 'issue', 'report', 'fraud', 'scam', 'not working', 'dikkat', 'shikayat', 'grievance', 'cheated', 'wrong charge']],
  ['human', ['human', 'real person', 'call me', 'talk to', 'speak to', 'agent', 'customer care', 'support team', 'team se baat', 'contact you', 'contact stallspot']],
  ['account', ['sign up', 'signup', 'register', 'create account', 'create an account', 'make an account', 'open an account', 'join stallspot', 'join', 'account banana', 'account kaise', 'account banao', 'new account']],
  ['hello', ['hi', 'hello', 'hey', 'namaste', 'hii', 'good morning', 'good evening']],
  ['thanks', ['thanks', 'thank you', 'thank u', 'dhanyavad', 'shukriya', 'great', 'done']],
  ['menu', ['menu', 'start over', 'options', 'what can you do', 'help me', 'restart']],
]
const AS_VENDOR = ['vendor', 'seller', 'sell', 'bechna', 'my brand', 'as a brand', 'stall holder', 'stallholder']
const AS_ORGANIZER = ['organizer', 'organiser', 'i run', 'event company', 'host', 'venue', 'mall', 'cafe']

const norm = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9ऀ-ॿ]+/g, ' ').trim()} `
const has = (t: string, p: string) => t.includes(` ${p} `)

/** Best intent for a message, or null when it's a question for Help & FAQ. */
export function understand(text: string): Intent | null {
  const t = norm(text)
  if (t.trim().length === 0) return null
  const score = new Map<Intent, number>()
  for (const [intent, phrases] of RULES) for (const p of phrases) if (has(t, p)) score.set(intent, (score.get(intent) ?? 0) + p.split(' ').length)
  const vendor = AS_VENDOR.some(p => has(t, p)), organizer = AS_ORGANIZER.some(p => has(t, p))
  if (score.has('account') || (/\b(how|kaise)\b/.test(t) && /\b(join|start)\b/.test(t))) {
    if (organizer && !vendor) return 'organizer_signup'
    if (vendor) return 'vendor_signup'
    return 'account'
  }
  // A question ("how does a refund work?") is answered from Help; a request ("refund kaise milega") too. Tasks win only when clearly asked.
  const best = [...score.entries()].sort((a, b) => b[1] - a[1])[0]
  if (!best) return null
  const words = t.trim().split(' ').length
  if (best[0] === 'hello' && words > 3) return understand(text.replace(/\b(hi+|hello|hey|namaste)\b/gi, ''))
  if (best[0] === 'thanks' && words > 4) return null
  return best[0]
}

export type HelpItem = { id: string; q: string; words?: string; group: string }
const STOP = new Set('a an the i me my we our you your is are am do does did can could how what when where why who which to of in on for at by with and or it this that be if as from so not no yes kya hai ka ki ke ko se me mein main kaise'.split(' '))

/** Help & FAQ answers that best match a message (top 3). */
export function searchHelp(text: string, items: HelpItem[], limit = 3): HelpItem[] {
  const words = norm(text).trim().split(' ').filter(w => w.length > 1 && !STOP.has(w))
  if (!words.length) return []
  const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '')
  const scored = items.map(i => {
    const q = norm(i.q), extra = norm(`${i.words ?? ''} ${i.group}`)
    let s = 0
    for (const w of words) { const st = stem(w); if (has(q, w) || q.includes(` ${st}`)) s += 2; else if (has(extra, w) || extra.includes(` ${st}`)) s += 1 }
    return { i, s }
  }).filter(x => x.s >= 2).sort((a, b) => b.s - a.s)
  return scored.slice(0, limit).map(x => x.i)
}

/** "20 Dec", "20/12", "2026-12-20", "today", "tomorrow", "kal" → yyyy-mm-dd (Asia/Kolkata), or null. */
export function parseDate(text: string, now = new Date()): string | null {
  const t = text.trim().toLowerCase()
  const ist = new Date(now.getTime() + 5.5 * 36e5)
  const iso = (d: Date) => d.toISOString().slice(0, 10)
  const add = (n: number) => { const d = new Date(ist); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
  if (/^(today|aaj)$/.test(t)) return add(0)
  if (/^(tomorrow|kal)$/.test(t)) return add(1)
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (m) return valid(+m[1], +m[2], +m[3])
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s*[ -/]?\s*([a-z]{3})[a-z]*\.?(?:\s*,?\s*(\d{4}))?$/.exec(t)
  if (m && months.includes(m[2])) return future(+m[1], months.indexOf(m[2]) + 1, m[3] ? +m[3] : undefined)
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(t)
  if (m) return future(+m[1], +m[2], m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : undefined)
  return null
  function valid(y: number, mo: number, d: number) { const x = new Date(Date.UTC(y, mo - 1, d)); return x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? iso(x) : null }
  function future(d: number, mo: number, y?: number) {
    if (y) return valid(y, mo, d)
    const yr = ist.getUTCFullYear(), v = valid(yr, mo, d)
    return v && v >= iso(ist) ? v : valid(yr + 1, mo, d)
  }
}
