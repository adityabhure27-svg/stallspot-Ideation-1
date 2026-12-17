import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react'
import App from './App'
import './styles.css'

/* Vercel Web Analytics: cookie-free visit counts (page, referring site, country, device).
   Private parts of addresses never leave the browser: no query or #fragment (sign-in and
   reset links carry tokens there), claim tokens, ID codes or record ids. See Privacy Policy. */
function anonymise(e: BeforeSendEvent): BeforeSendEvent {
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
