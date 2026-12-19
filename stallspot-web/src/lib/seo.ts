/* Search and link-preview tags for public pages. Used by the server step in /api (which writes these tags
   into the HTML before any JavaScript runs, so Google, WhatsApp and Instagram see each page's own title,
   description, image and Event data) and by the event page (the factual summary). No browser or Supabase
   imports here: the server bundles this file on its own. */
import { CATEGORIES, catOf } from './categories.js'
import { PILLARS } from './family.js'
import { when } from './labels.js'
import { LEGAL_DOCS } from './legal-docs.js'

export const SITE_ORIGIN = 'https://stallspot.in'
const HOME_TITLE = 'StallSpot · Explore More, Live More.'
const HOME_DESC = 'Discover markets, festivals, pop-ups and experiences around you. Discover. Book. Grow.'
const titled = (t: string) => `${t} · StallSpot`

/** The event fields the tags need (a subset of the events row, plus the organizer's public name). */
export type SeoEvent = {
  slug: string; title: string; description: string | null; venue_name: string | null; venue_address: string | null
  city: string | null; region?: string | null; starts_at: string | null; ends_at: string | null; timezone: string | null
  category: string | null; cover_image_path: string | null; pricing_display: string | null; listing_only: boolean | null
  operating_mode: string | null; status: string; updated_at?: string | null; organizer_name?: string | null
}

/** Descriptions shorter than this get the factual summary added, on the page and in the tags. */
export const THIN_DESCRIPTION = 150

/** One or two plain sentences built only from the event's own fields: never invents anything. */
export function eventSummary(ev: SeoEvent): string {
  const cat = catOf(ev.category)
  const dates = ev.starts_at ? when(ev.starts_at, ev.ends_at, ev.timezone ?? 'Asia/Kolkata') : ''
  const article = /^[aeiou]/i.test(cat.one) ? 'an' : 'a'
  let s = `${ev.title} is ${article} ${cat.one}${ev.city ? ` in ${ev.city}` : ''}`
  if (ev.venue_name) s += ` at ${ev.venue_name}`
  if (dates) s += `, on ${dates}`
  s += '.'
  if (ev.category === 'meetup') s += ' Entry is free; RSVP on StallSpot.'
  else if (ev.listing_only) s += ' StallSpot lists it so vendors and visitors can find it; stall booking is handled by the organizer.'
  else if (ev.operating_mode === 'lead_generation') s += ' Vendors can send the organizer an enquiry for a stall on StallSpot.'
  else s += ` Vendors can see the stall layout${ev.pricing_display ? ` (${ev.pricing_display})` : ''} and request a stall on StallSpot.`
  return s
}

export type PageMeta = {
  status: 200 | 404; title: string; description: string; canonical: string | null; image?: string | null
  index: boolean; jsonLd?: object | null; seed?: { h1: string; lines: string[]; links?: [href: string, text: string][] }
}

const notFound = (): PageMeta => ({ status: 404, title: titled('Page not found'), description: HOME_DESC, canonical: null, index: false, seed: { h1: 'Page not found', lines: ['This page doesn’t exist or has moved.'], links: [['/', 'Go to StallSpot']] } })

/** Routes that never belong in search: signed-in workspaces and one-off pages. */
const PRIVATE = /^\/(vendor|organizer|staff|admin|signin|signup|start|reset-password|support|delete-account|saved|claim|verify)(\/|$)/

/** Tags for every route that doesn't need the database. Events and brand pages return a lookup instead. */
export function routeMeta(path: string, query: URLSearchParams, origin = SITE_ORIGIN):
  PageMeta | { lookup: 'event'; slug: string } | { lookup: 'brand'; handle: string } {
  const p = path.replace(/\/+$/, '') || '/'
  const page = (title: string, description: string, h1: string, url = p): PageMeta =>
    ({ status: 200, title, description, canonical: origin + (url === '/' ? '/' : url), index: true, seed: { h1, lines: [description] } })
  let m: RegExpMatchArray | null
  if (p === '/') return page(HOME_TITLE, HOME_DESC, 'Find your next reason to step out.')
  if (p === '/explore') {
    const city = (query.get('city') ?? '').trim().slice(0, 60), cat = CATEGORIES.find(c => c.key === query.get('category'))
    const what = cat ? cat.label : 'Markets, festivals and pop-ups'
    const name = `${what}${city ? ` in ${city}` : ''}`
    const qs = new URLSearchParams(); if (city) qs.set('city', city); if (cat) qs.set('category', cat.key)
    return page(titled(city || cat ? name : 'Explore events'),
      `${name}: browse upcoming events${city ? '' : ' across India'}, see stall layouts and request a stall on StallSpot.`,
      city || cat ? name : 'Explore events', qs.toString() ? `/explore?${qs}` : '/explore')
  }
  if (p === '/help') return page(titled('Help & FAQ'), 'Answers for vendors and organizers: finding events, requesting stalls, paying organizers, listing events and plans.', 'Help & FAQ')
  if (p === '/legal') return page(titled('Legal'), 'StallSpot’s terms, privacy policy, refunds, community guidelines and contact for grievances.', 'Legal')
  if ((m = p.match(/^\/legal\/([\w-]+)$/))) {
    const doc = LEGAL_DOCS.find(([s]) => s === m![1]); if (!doc) return notFound()
    return page(titled(doc[1]), `${doc[1]} for StallSpot, the platform for discovering markets and booking stalls.`, doc[1])
  }
  if (p === '/family') return page(titled('The StallSpot family'), PILLARS.map(x => x.name).join(', ') + ': ways vendors and organizers grow with StallSpot.', 'The StallSpot family')
  if ((m = p.match(/^\/family\/([\w-]+)$/))) {
    const x = PILLARS.find(y => y.key === m![1]); if (!x) return notFound()
    return page(titled(x.name), x.line, x.name)
  }
  if ((m = p.match(/^\/e\/([\w-]+)$/))) return { lookup: 'event', slug: m[1] }
  if ((m = p.match(/^\/v\/([\w.-]+)$/))) return { lookup: 'brand', handle: m[1] }
  if (PRIVATE.test(p)) return { status: 200, title: HOME_TITLE, description: HOME_DESC, canonical: null, index: false }
  return notFound()
}

const imageUrl = (path: string | null, supabaseUrl: string) =>
  !path ? null : path.startsWith('https://images.unsplash.com/') ? path.replace(/([?&])w=\d+/, '$1w=1200') : /^https?:/.test(path) ? null
    : `${supabaseUrl}/storage/v1/object/public/event-media/${path.split('/').map(encodeURIComponent).join('/')}`

/** Tags, Event structured data (schema.org) and readable content for one event page. */
export function eventMeta(ev: SeoEvent | null, origin: string, supabaseUrl: string): PageMeta {
  if (!ev) return notFound()
  const url = `${origin}/e/${ev.slug}`
  const desc = (ev.description ?? '').trim()
  const summary = eventSummary(ev)
  const dates = ev.starts_at ? when(ev.starts_at, ev.ends_at, ev.timezone ?? 'Asia/Kolkata') : ''
  const facts = [dates, [ev.venue_name, ev.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
  const description = [facts, desc.length >= THIN_DESCRIPTION ? desc : summary].filter(Boolean).join(' · ').slice(0, 300)
  const image = imageUrl(ev.cover_image_path, supabaseUrl) ?? `${origin}/og-image.png`
  const cancelled = ev.status === 'cancelled'
  const jsonLd = ev.starts_at ? {
    '@context': 'https://schema.org', '@type': 'Event', name: ev.title, url,
    description: desc.length >= THIN_DESCRIPTION ? desc : [summary, desc].filter(Boolean).join(' '),
    startDate: ev.starts_at, ...(ev.ends_at ? { endDate: ev.ends_at } : {}),
    eventStatus: `https://schema.org/${cancelled ? 'EventCancelled' : 'EventScheduled'}`,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: ev.venue_name || ev.city || 'To be announced',
      address: { '@type': 'PostalAddress', ...(ev.venue_address || ev.venue_name ? { streetAddress: ev.venue_address || ev.venue_name } : {}),
        ...(ev.city ? { addressLocality: ev.city } : {}), ...(ev.region ? { addressRegion: ev.region } : {}), addressCountry: 'IN' } },
    image: [image],
    ...(ev.organizer_name ? { organizer: { '@type': 'Organization', name: ev.organizer_name } } : {}),
  } : null
  return {
    status: 200, title: titled(ev.title), description, canonical: url, image, index: ev.status !== 'draft', jsonLd,
    seed: { h1: ev.title, lines: [facts, summary, desc].filter(Boolean), links: ev.city ? [[`/explore?city=${encodeURIComponent(ev.city)}`, `More events in ${ev.city}`]] : [] },
  }
}

/** Tags for a vendor's public brand page (/v/:handle). */
export function brandMeta(b: { business_name: string; tagline?: string | null; category?: string | null; city?: string | null } | null, handle: string, origin: string): PageMeta {
  if (!b) return notFound()
  const description = [b.tagline, b.category, b.city].filter(Boolean).join(' · ') || `${b.business_name} on StallSpot`
  return { status: 200, title: titled(b.business_name), description, canonical: `${origin}/v/${handle}`, index: true, seed: { h1: b.business_name, lines: [description] } }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const attr = (html: string, re: RegExp, value: string) => html.replace(re, (_m, a: string, b: string) => `${a}${esc(value)}${b}`)

/** Writes the page's tags and a readable copy of its main content into the built index.html. React replaces
    the copy when it starts, so visitors see the app as before; crawlers and link previews see the page. */
export function renderShell(shell: string, m: PageMeta, origin: string, verification?: string): string {
  let h = shell.replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`)
  h = attr(h, /(<meta name="description" content=")[^"]*(")/, m.description)
  h = attr(h, /(<meta property="og:title" content=")[^"]*(")/, m.title)
  h = attr(h, /(<meta property="og:description" content=")[^"]*(")/, m.description)
  h = attr(h, /(<meta property="og:url" content=")[^"]*(")/, m.canonical ?? `${origin}/`)
  if (m.image) { h = attr(h, /(<meta property="og:image" content=")[^"]*(")/, m.image); h = h.replace(/\s*<meta property="og:image:(width|height|alt)"[^>]*>/g, '') }
  const head = [
    m.canonical ? `<link rel="canonical" href="${esc(m.canonical)}" />` : '',
    m.index ? '' : '<meta name="robots" content="noindex" />',
    verification ? `<meta name="google-site-verification" content="${esc(verification)}" />` : '',
    m.jsonLd ? `<script type="application/ld+json">${JSON.stringify(m.jsonLd).replace(/</g, '\\u003c')}</script>` : '',
  ].filter(Boolean).join('\n    ')
  if (head) h = h.replace('</head>', `    ${head}\n  </head>`)
  if (m.seed) {
    const s = m.seed
    const body = `<main class="page ssr-seed"><h1>${esc(s.h1)}</h1>${s.lines.map(l => `<p>${esc(l)}</p>`).join('')}${(s.links ?? []).map(([href, t]) => `<p><a href="${esc(href)}">${esc(t)}</a></p>`).join('')}</main>`
    h = h.replace('<div id="root"></div>', `<div id="root">${body}</div>`)
  }
  return h
}

/** The sitemap: public pages, city and category pages that have events, and every public event. */
export function sitemapXml(origin: string, events: { slug: string; city: string | null; category: string | null; updated_at: string | null }[]): string {
  const urls: [string, string | null][] = [['/', null], ['/explore', null], ['/help', null], ['/family', null], ['/legal', null]]
  for (const [s] of LEGAL_DOCS) urls.push([`/legal/${s}`, null])
  for (const x of PILLARS) urls.push([`/family/${x.key}`, null])
  const cities = [...new Set(events.map(e => e.city?.trim()).filter((c): c is string => !!c))].sort()
  for (const c of cities) urls.push([`/explore?${new URLSearchParams({ city: c })}`, null])
  const cats = [...new Set(events.map(e => e.category).filter((c): c is string => !!c && CATEGORIES.some(k => k.key === c)))].sort()
  for (const c of cats) urls.push([`/explore?${new URLSearchParams({ category: c })}`, null])
  for (const e of events) urls.push([`/e/${e.slug}`, e.updated_at ? e.updated_at.slice(0, 10) : null])
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map(([u, d]) => `  <url><loc>${esc(origin + u)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('\n') + '\n</urlset>\n'
}

/** Smaller copies of an Unsplash cover for phones (Unsplash resizes on request via the w= parameter). */
export function coverSrcSet(url: string): string | undefined {
  if (!url.startsWith('https://images.unsplash.com/') || !/[?&]w=\d+/.test(url)) return undefined
  return [400, 800, 1200].map(w => `${url.replace(/([?&])w=\d+/, `$1w=${w}`)} ${w}w`).join(', ')
}
