/* Serves every public page of stallspot.in with its own title, description, link-preview image, canonical
   link and (for events) Event structured data written into the HTML, and a real 404 for unknown addresses.
   The page itself is still the React app: the built index.html (renamed app.html by the build, so that "/" also comes here) with these tags added. Signed-in workspaces
   are served as plain static files (see vercel.json) and never reach this function.
   Reads only public data, with the publishable key, so the same row-level security applies as in the browser. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { brandMeta, eventMeta, renderShell, routeMeta, SITE_ORIGIN, type PageMeta, type SeoEvent } from '../stallspot-web/src/lib/seo.js'

let shell: string | null = null
const getShell = () => (shell ??= readFileSync(join(process.cwd(), 'stallspot-web/dist/app.html'), 'utf8'))

const SB_URL = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
const SB_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? ''
const sb = async (path: string, init?: RequestInit) => {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(3000) })
  if (!r.ok) throw new Error(`Supabase ${r.status}`)
  return r.json()
}

const EVENT_COLS = 'slug,title,description,venue_name,venue_address,city,region,starts_at,ends_at,timezone,category,cover_image_path,pricing_display,listing_only,operating_mode,status,updated_at,organizer_id'

async function loadEvent(slug: string): Promise<SeoEvent | null> {
  const rows = await sb(`events?slug=eq.${encodeURIComponent(slug)}&select=${EVENT_COLS}&limit=1`) as (SeoEvent & { organizer_id: string | null })[]
  const ev = rows[0]; if (!ev) return null
  if (ev.organizer_id) {
    const org = await sb(`organizer_profiles?id=eq.${ev.organizer_id}&select=display_name&limit=1`).catch(() => []) as { display_name: string }[]
    ev.organizer_name = org[0]?.display_name ?? null
  }
  return ev
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const path = url.searchParams.get('__p') ?? '/'
  url.searchParams.delete('__p')
  const origin = process.env.VERCEL_ENV === 'production' ? SITE_ORIGIN : url.origin
  let meta: PageMeta
  let ttl = 3600
  try {
    const r = routeMeta(path, url.searchParams, origin)
    if ('lookup' in r) {
      ttl = 300
      meta = r.lookup === 'event'
        ? eventMeta(await loadEvent(r.slug), origin, SB_URL)
        : brandMeta(await sb('rpc/brand_profile', { method: 'POST', body: JSON.stringify({ p_handle: r.handle }) }) as Parameters<typeof brandMeta>[0], r.handle, origin)
    } else meta = r
  } catch {
    // Database slow or down: serve the plain app (it shows its own error and retry), and don't cache it for long.
    return new Response(getShell(), { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=30' } })
  }
  const html = renderShell(getShell(), meta, origin, process.env.GOOGLE_SITE_VERIFICATION)
  return new Response(html, {
    status: meta.status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': `public, max-age=0, s-maxage=${meta.status === 404 ? 300 : ttl}, stale-while-revalidate=86400`,
      ...(process.env.VERCEL_ENV === 'production' ? {} : { 'X-Robots-Tag': 'noindex' }),
    },
  })
}
