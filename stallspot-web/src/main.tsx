import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react'
import App from './App'
import './styles.css'

/* Vercel Web Analytics: cookie-free visit counts (page, referring site, country, device).
   Private parts of addresses never leave the browser: no query or #fragment (sign-in and
   reset links carry tokens there), claim tokens, ID codes or record ids. See Privacy Policy. */
/* Team devices are left out of the counts: set when an admin opens Admin, or by visiting
   any page with ?notrack=1 (?notrack=0 counts this device again). */
const NO_TRACK = 'stallspot.notrack'
try {
  const flag = new URLSearchParams(location.search).get('notrack')
  if (flag === '1') localStorage.setItem(NO_TRACK, '1')
  if (flag === '0') localStorage.removeItem(NO_TRACK)
} catch { /* storage blocked: count as usual */ }

function anonymise(e: BeforeSendEvent): BeforeSendEvent | null {
  try { if (localStorage.getItem(NO_TRACK) === '1') return null } catch { /* storage blocked */ }
  const u = new URL(e.url)
  const path = u.pathname
    .replace(/^\/claim\/[^/]+/, '/claim/[token]')
    .replace(/^\/verify\/[^/]+/, '/verify/[id]')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]')
  return { ...e, url: u.origin + path }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <Analytics beforeSend={anonymise} />
  </React.StrictMode>,
)

// Offline screen and faster repeat visits. Production only, so local development is never served stale files.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* not supported here */ }) })
}
