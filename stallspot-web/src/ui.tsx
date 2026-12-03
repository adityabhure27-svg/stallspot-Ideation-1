import { BrandLogo } from './components/Brand'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { friendlyError } from './lib/api'
import type { Tone } from './lib/labels'

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}
export function StatusBadge({ value }: { value: [string, Tone] }) {
  return <Badge tone={value[1]}>{value[0]}</Badge>
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'dark' | 'ghost' | 'danger' | 'default'; busy?: boolean }
export function Button({ variant = 'default', busy, children, className = '', disabled, ...rest }: BtnProps) {
  return (
    <button {...rest} className={`btn btn-${variant} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? 'Working…' : children}
    </button>
  )
}

export function Card({ children, className = '', strong }: { children: ReactNode; className?: string; strong?: boolean }) {
  return <section className={`card ${strong ? 'card-strong' : ''} ${className}`}>{children}</section>
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  )
}

export function Pills<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <fieldset className="pills">
      <legend className="field-label">{label}</legend>
      <div className="pill-row">
        {options.map(([v, l]) => (
          <button type="button" key={v} className={`pill ${value === v ? 'on' : ''}`} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>
        ))}
      </div>
    </fieldset>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><p className="empty-title">{title}</p>{children && <div className="muted">{children}</div>}</div>
}
export function Loading({ what = 'Loading' }: { what?: string }) {
  return <div className="loading" role="status"><span className="spinner" aria-hidden="true" />{what}…</div>
}
export function ErrorNote({ error, onRetry }: { error: string | null; onRetry?: () => void }) {
  if (!error) return null
  return <div className="error-note" role="alert"><span>{error}</span>{onRetry && <Button variant="ghost" onClick={onRetry}>Try again</Button>}</div>
}
export function Note({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone | 'private' }) {
  return <div className={`note note-${tone}`}>{children}</div>
}

/** Load data; reload after mutations. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const load = useCallback(async () => {
    const n = ++seq.current
    setLoading(true); setError(null)
    try { const d = await fn(); if (n === seq.current) setData(d) }
    catch (e) { if (n === seq.current) setError(friendlyError(e)) }
    finally { if (n === seq.current) setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { load() }, [load])
  return { data, error, loading, reload: load }
}

/** Run a mutation with busy + error state and a success toast. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key); setError(null)
    try { await fn(); if (ok) toast(ok); return true }
    catch (e) { setError(friendlyError(e)); return false }
    finally { setBusy(null) }
  }
  return { busy, error, setError, run }
}

const ToastCtx = createContext<(m: string) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null)
  const t = useRef<number>()
  const show = (m: string) => { setMsg(m); window.clearTimeout(t.current); t.current = window.setTimeout(() => setMsg(null), 3200) }
  return <ToastCtx.Provider value={show}>{children}<div className="toast" role="status" aria-live="polite">{msg}</div></ToastCtx.Provider>
}
export const useToast = () => useContext(ToastCtx)

/** Two-step confirm for consequential actions (no browser confirm()). */
export function ConfirmButton({ label, confirm, onConfirm, variant = 'danger', busy }: { label: string; confirm: string; onConfirm: () => void; variant?: BtnProps['variant']; busy?: boolean }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <Button variant={variant} onClick={() => setAsking(true)}>{label}</Button>
  return (
    <span className="confirm">
      <span>{confirm}</span>
      <Button variant={variant} busy={busy} onClick={() => { onConfirm(); setAsking(false) }}>Yes</Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
    </span>
  )
}

/** Kept for older call sites: renders the original logo artwork, never typed text. */
export function Wordmark({ size = 28, light = false }: { size?: number; light?: boolean }) {
  return <BrandLogo variant={light ? 'dark' : 'light'} height={Math.round(size * 1.2)} />
}

const SITE = 'StallSpot'
const DEFAULT_DESC = 'Discover markets, festivals, pop-ups and experiences around you. Discover. Book. Grow.'
/** Sets the browser-tab title and meta description for the current page. */
export function useTitle(title?: string | null, description?: string | null) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE}` : `${SITE} · Explore More, Live More.`
    const meta = document.querySelector('meta[name="description"]')
    if (meta) meta.setAttribute('content', description?.trim() ? description.trim().slice(0, 160) : DEFAULT_DESC)
  }, [title, description])
}
