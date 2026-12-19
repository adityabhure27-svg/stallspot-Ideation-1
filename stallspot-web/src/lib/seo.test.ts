import { describe, expect, it } from 'vitest'
import { SITE_ORIGIN, brandMeta, coverSrcSet, eventMeta, eventSummary, renderShell, routeMeta, sitemapXml, type PageMeta, type SeoEvent } from './seo'

const O = SITE_ORIGIN
const ev: SeoEvent = {
  slug: 'wow-flea-pune-d416a', title: 'WOW Flea', description: 'Timings: From 1:30pm', venue_name: 'SoHo Lawns, Aundh', venue_address: null,
  city: 'Pune', starts_at: '2026-12-12T05:30:00Z', ends_at: '2026-12-13T14:30:00Z', timezone: 'Asia/Kolkata', category: 'flea_market',
  cover_image_path: 'https://images.unsplash.com/photo-1?auto=format&fit=crop&w=1200&q=72', pricing_display: null, listing_only: true,
  operating_mode: 'lead_generation', status: 'published', organizer_name: null,
}
const shell = '<html><head><title>StallSpot · Explore More, Live More.</title><meta name="description" content="x" /><meta property="og:title" content="x" /><meta property="og:description" content="x" /><meta property="og:url" content="x" /><meta property="og:image" content="x" /><meta property="og:image:width" content="1200" /></head><body><div id="root"></div></body></html>'

describe('seo', () => {
  it('summarises an event from its own fields only', () => {
    expect(eventSummary(ev)).toBe('WOW Flea is a flea market in Pune at SoHo Lawns, Aundh, on 12 Dec – 13 Dec 2026. StallSpot lists it so vendors and visitors can find it; stall booking is handled by the organizer.')
    expect(eventSummary({ ...ev, category: 'exhibition', listing_only: false, operating_mode: 'stall_booking', pricing_display: 'Stalls from ₹2,500' }))
      .toContain('is an exhibition in Pune')
  })
  it('builds event tags and Event structured data', () => {
    const m = eventMeta(ev, O, 'https://x.supabase.co')
    expect(m.title).toBe('WOW Flea · StallSpot')
    expect(m.canonical).toBe(`${O}/e/wow-flea-pune-d416a`)
    expect(m.jsonLd).toMatchObject({ '@type': 'Event', name: 'WOW Flea', startDate: ev.starts_at, location: { address: { addressLocality: 'Pune', addressCountry: 'IN' } } })
    expect(eventMeta(null, O, '').status).toBe(404)
  })
  it('knows public, private and unknown routes', () => {
    const q = new URLSearchParams()
    expect((routeMeta('/', q) as PageMeta).canonical).toBe(`${O}/`)
    expect((routeMeta('/explore', new URLSearchParams('city=Pune&category=flea_market&q=x')) as PageMeta).canonical).toBe(`${O}/explore?city=Pune&category=flea_market`)
    expect((routeMeta('/legal/privacy', q) as PageMeta).title).toBe('Privacy Policy · StallSpot')
    expect((routeMeta('/legal/nope', q) as PageMeta).status).toBe(404)
    expect((routeMeta('/vendor/bookings', q) as PageMeta).index).toBe(false)
    expect((routeMeta('/no-such-page', q) as PageMeta).status).toBe(404)
    expect(routeMeta('/e/abc', q)).toEqual({ lookup: 'event', slug: 'abc' })
    expect(routeMeta('/v/kaari', q)).toEqual({ lookup: 'brand', handle: 'kaari' })
    expect(brandMeta(null, 'x', O).status).toBe(404)
  })
  it('writes tags and readable content into the shell, escaped', () => {
    const h = renderShell(shell, eventMeta({ ...ev, title: 'A <b> & "c"' }, O, ''), O, 'tok')
    expect(h).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot; · StallSpot</title>')
    expect(h).toContain('<link rel="canonical" href="https://stallspot.in/e/wow-flea-pune-d416a" />')
    expect(h).toContain('application/ld+json')
    expect(h).toContain('google-site-verification')
    expect(h).toContain('<div id="root"><main class="page ssr-seed"><h1>')
    expect(h).not.toContain('og:image:width')
  })
  it('lists pages, cities and events in the sitemap', () => {
    const x = sitemapXml(O, [{ slug: 'a', city: 'Pune', category: 'flea_market', updated_at: '2026-12-01T00:00:00Z' }])
    expect(x).toContain('<loc>https://stallspot.in/e/a</loc><lastmod>2026-12-01</lastmod>')
    expect(x).toContain('<loc>https://stallspot.in/explore?city=Pune</loc>')
    expect(x).toContain('<loc>https://stallspot.in/legal/privacy</loc>')
  })
  it('offers smaller Unsplash covers for phones', () => {
    expect(coverSrcSet(ev.cover_image_path!)).toContain('w=400&q=72 400w')
    expect(coverSrcSet('https://x.supabase.co/a.jpg')).toBeUndefined()
  })
})
