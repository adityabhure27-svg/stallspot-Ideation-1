/* /sitemap.xml, built live from the database: public pages, city and category pages, and every public event. */
import { SITE_ORIGIN, sitemapXml } from '../stallspot-web/src/lib/seo.js'

export async function GET(request: Request): Promise<Response> {
  const base = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
  const key = process.env.VITE_SUPABASE_ANON_KEY ?? ''
  const origin = process.env.VERCEL_ENV === 'production' ? SITE_ORIGIN : new URL(request.url).origin
  let events: { slug: string; city: string | null; category: string | null; updated_at: string | null }[] = []
  try {
    const r = await fetch(`${base}/rest/v1/events?status=in.(published,registration_closed,ongoing,completed)&visibility=eq.public&select=slug,city,category,updated_at&order=starts_at.desc&limit=5000`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) })
    if (r.ok) events = await r.json()
  } catch { /* fall back to the public pages only */ }
  return new Response(sitemapXml(origin, events), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': `public, max-age=0, s-maxage=${events.length ? 3600 : 60}` },
  })
}
