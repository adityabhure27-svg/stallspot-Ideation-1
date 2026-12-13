import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon } from './Brand'

const Chat = lazy(() => import('./Assistant').then(m => ({ default: m.Chat })))

/** The floating "Ask StallSpot" button on every page except admin and the full support page. The chat loads on first open. */
export function AssistantLauncher() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => { const h = () => setOpen(true); window.addEventListener('stallspot:assistant', h); return () => window.removeEventListener('stallspot:assistant', h) }, [])
  if (pathname.startsWith('/admin') || pathname === '/support') return null
  return open
    ? <div className="assist-panel" role="dialog" aria-label="StallSpot assistant"><Suspense fallback={<p className="small muted" style={{ padding: 16 }}>Opening…</p>}><Chat onClose={() => setOpen(false)} /></Suspense></div>
    : <button type="button" className="assist-fab" data-tour="assistant" onClick={() => setOpen(true)}><Icon name="help" size={22} /><span>Ask StallSpot</span></button>
}
