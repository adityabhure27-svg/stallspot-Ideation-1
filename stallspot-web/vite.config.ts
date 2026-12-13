import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Absolute site address for link previews. SITE_URL wins (set it to https://stallspot.in for production on Cloudflare
 *  Pages); otherwise the host's own address: Cloudflare Pages (CF_PAGES_URL) or Vercel (production domain / branch URL). */
function siteUrl(): string {
  const e = process.env
  const vercel = e.VERCEL_ENV === 'production' ? (e.VERCEL_PROJECT_PRODUCTION_URL || e.VERCEL_URL) : (e.VERCEL_BRANCH_URL || e.VERCEL_URL)
  return (e.SITE_URL || e.CF_PAGES_URL || (vercel ? `https://${vercel}` : '')).replace(/\/$/, '')
}
const injectSiteUrl = (): Plugin => ({ name: 'stallspot-site-url', transformIndexHtml: html => html.replaceAll('%SITE_URL%', siteUrl()) })

// Port 3000 matches Supabase's default Auth "Site URL" (http://localhost:3000), so email links work without extra setup.
/** Libraries change rarely, so they get their own long-cached files; app updates then re-download only app code. */
function chunk(id: string) {
  if (!id.includes('node_modules')) return undefined
  if (id.includes('@supabase') || id.includes('iceberg-js')) return 'lib-supabase'
  if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)\//.test(id)) return 'lib-react'
  return undefined
}

export default defineConfig({
  plugins: [react(), injectSiteUrl()],
  server: { port: 3000 },
  preview: { port: 3000 },
  build: { rollupOptions: { output: { manualChunks: chunk } } },
  test: { environment: 'node' },
} as any)
