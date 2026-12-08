import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

/* Loading, empty and error states, one visual language: a little market setting up its stalls.
   Every animation stops for people who ask for reduced motion (see styles.css). */

/** Three stalls popping up in turn, the StallSpot rays above. Shown after a short delay so fast loads don't flash. */
export function StallLoader({ what = 'Loading', onRetry }: { what?: string; onRetry?: () => void }) {
  const [shown, setShown] = useState(false)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const a = window.setTimeout(() => setShown(true), 250)
    const b = window.setTimeout(() => setSlow(true), 8000)
    return () => { window.clearTimeout(a); window.clearTimeout(b) }
  }, [])
  return (
    <div className={`stall-loader ${shown ? 'on' : ''}`} role="status" aria-live="polite">
      <svg viewBox="0 0 120 64" width="120" height="64" aria-hidden="true">
        <g className="sl-rays"><path d="M60 4v7M49 7l3 6M71 7l-3 6" /></g>
        {(['sl-0 sl-awn-0', 'sl-1 sl-awn-1', 'sl-2 sl-awn-2'] as const).map((k, i) => (
          <g key={i} className={`sl-stall ${k.split(' ')[0]}`} transform={`translate(${12 + i * 34} 20)`}>
            <rect x="0" y="12" width="28" height="24" rx="3" className="sl-body" />
            <path d="M-2 12 L2 2 H26 L30 12 Z" className={`sl-awn ${k.split(' ')[1]}`} />
            <path d="M5 2 L3 12 M12 2 L12 12 M19 2 L21 12" className="sl-stripe" />
          </g>
        ))}
        <path d="M4 58 H116" className="sl-ground" />
      </svg>
      <p className="small">{slow ? 'Still loading. Your connection may be slow.' : `${what}…`}</p>
      {slow && onRetry && <button type="button" className="btn btn-ghost" onClick={onRetry}>Try again</button>}
    </div>
  )
}

const offlineMsg = /reach StallSpot|Failed to fetch|NetworkError|network|offline/i
const serverMsg = /server|503|502|504|timeout|temporarily/i

/** A whole page or section that couldn't load: says why in plain words and offers a retry. */
export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  const online = useOnline()
  const kind = !online || offlineMsg.test(error) ? 'offline' : serverMsg.test(error) ? 'server' : 'other'
  const [title, body] = kind === 'offline' ? ['You’re offline', 'Check your Wi-Fi or mobile data. We’ll try again as soon as you’re back.']
    : kind === 'server' ? ['StallSpot is having a moment', 'Our servers are busy or being updated. Please try again in a minute.']
    : ['This didn’t load', error]
  return (
    <div className={`state-card state-${kind}`} role="alert">
      {kind === 'offline' ? <OfflineArt /> : <BrokenStallArt />}
      <h2>{title}</h2>
      <p className="small muted">{body}</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        {onRetry && <button type="button" className="btn btn-primary" onClick={onRetry}>Try again</button>}
        <Link className="btn btn-ghost" to="/">Go to Discover</Link>
      </div>
    </div>
  )
}

function OfflineArt() {
  return (
    <svg viewBox="0 0 96 72" width="96" height="72" aria-hidden="true" className="state-art">
      <g className="wifi"><path d="M16 30a46 46 0 0 1 64 0" /><path d="M26 40a32 32 0 0 1 44 0" /><path d="M36 50a18 18 0 0 1 24 0" /><circle cx="48" cy="60" r="4" /></g>
      <path d="M20 14 L76 66" className="slash" />
    </svg>
  )
}
function BrokenStallArt() {
  return (
    <svg viewBox="0 0 96 72" width="96" height="72" aria-hidden="true" className="state-art">
      <rect x="22" y="30" width="52" height="34" rx="4" className="sl-body" />
      <path d="M18 30 L26 14 H70 L78 30 Z" className="sl-awn sl-awn-0 tilt" />
      <path d="M44 40 v10 M44 55 v2" className="bang" />
    </svg>
  )
}

/** Page not found: an empty stall. */
export function NotFound({ what = 'page' }: { what?: string }) {
  return (
    <div className="page"><div className="state-card">
      <svg viewBox="0 0 96 72" width="110" height="82" aria-hidden="true" className="state-art">
        <rect x="22" y="30" width="52" height="34" rx="4" className="sl-body" />
        <path d="M18 30 L26 14 H70 L78 30 Z" className="sl-awn sl-awn-1" />
        <path d="M36 48 h24" className="sl-stripe" strokeDasharray="3 4" />
      </svg>
      <h1>This spot is empty</h1>
      <p className="muted">We couldn’t find that {what}. It may have moved, ended or been removed.</p>
      <div className="row" style={{ justifyContent: 'center' }}><Link to="/explore" className="btn btn-primary">Explore events</Link><Link to="/" className="btn btn-ghost">Go to Discover</Link></div>
    </div></div>
  )
}

/** Online/offline, from the browser's own signal. */
function useOnline() {
  const [on, setOn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  return on
}

/** A slim banner when the connection drops, and a short "back online" when it returns. Pages that failed reload themselves. */
export function ConnectionBanner() {
  const on = useOnline()
  const [back, setBack] = useState(false)
  const was = useRef(on)
  useEffect(() => {
    const dropped = !was.current
    was.current = on
    if (!on) { setBack(false); return }
    if (!dropped) return
    setBack(true); window.dispatchEvent(new Event('ss:online'))
    const t = window.setTimeout(() => setBack(false), 3000)
    return () => window.clearTimeout(t)
  }, [on])
  if (on && !back) return null
  return (
    <div className={`conn-chip ${on ? 'conn-back' : 'conn-off'}`} role="status" aria-live="polite" title={on ? undefined : 'No internet. What’s on screen stays; we reconnect by ourselves.'}>
      <span className="conn-dot" aria-hidden="true" />
      {on ? 'Back online' : <>Offline<span className="sr-only">: you’re offline. What’s on screen stays here and we’ll reconnect automatically.</span></>}
    </div>
  )
}

/** Catches a crash in any page so one broken screen never blanks the whole app. A new deploy's missing files reload once. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error('[StallSpot] page crashed', err, info.componentStack)
    if (/Failed to fetch dynamically imported module|Loading chunk|Importing a module script failed/i.test(err.message)) {
      try { if (!sessionStorage.getItem('ss_chunk_reload')) { sessionStorage.setItem('ss_chunk_reload', '1'); location.reload() } } catch { /* storage blocked */ }
    }
  }
  componentDidUpdate(prev: { resetKey?: string }) { if (prev.resetKey !== this.props.resetKey && this.state.err) this.setState({ err: null }) }
  render() {
    if (!this.state.err) return this.props.children
    const newVersion = /dynamically imported module|Loading chunk|Importing a module script/i.test(this.state.err.message)
    return (
      <div className="page"><div className="state-card" role="alert">
        <BrokenStallArt />
        <h1>{newVersion ? 'StallSpot was just updated' : 'Something went wrong on this page'}</h1>
        <p className="muted">{newVersion ? 'Reload to get the latest version.' : 'It’s our mistake, not yours. Reloading usually fixes it; if it keeps happening, tell us.'}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
          {!newVersion && <Link className="btn btn-ghost" to="/legal/grievance">Report a problem</Link>}
        </div>
      </div></div>
    )
  }
}
