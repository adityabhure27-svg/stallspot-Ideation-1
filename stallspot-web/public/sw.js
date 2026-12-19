/* StallSpot service worker: a branded offline screen, and the app shell when the network drops.
   Pages are always fetched fresh when online (network first), so a new deploy is never hidden behind a cache.
   Built files under /assets/ have unique names, so they are cached once used. Supabase data is never cached. */
const SHELL = 'ss-shell-v1'
const ASSETS = 'ss-assets-v1'

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['/offline.html', '/brand/app-icon-192.png'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== ASSETS).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put('/', copy)).catch(() => {}) }
      return res
    }).catch(async () => (await caches.match('/')) || (await caches.match('/offline.html'))))
    return
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/brand/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(ASSETS).then(c => c.put(req, copy)).catch(() => {}) }
      return res
    })))
  }
})
