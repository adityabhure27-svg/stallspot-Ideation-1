import { supabase } from './supabase'
import type { Database } from './database.types'

type Fns = Database['public']['Functions']

/** Maps database / network errors to messages a person can act on. */
export function friendlyError(e: unknown): string {
  const err = e as { message?: string; code?: string; hint?: string } | null
  const msg = err?.message ?? String(e ?? '')
  const ss = /^SS\d{3}:\s*(.+)$/s.exec(msg)
  if (ss) return ss[1].trim()
  if (err?.code === '42501' || /permission denied|row-level security/i.test(msg)) return 'You don’t have permission to do that.'
  if (err?.code === '23505') return 'That already exists.'
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Can’t reach StallSpot. Check your connection and try again.'
  if (/Invalid login credentials/i.test(msg)) return 'Email or password is incorrect.'
  if (/Email not confirmed/i.test(msg)) return 'Confirm your email first. Check your inbox for the link.'
  return msg || 'Something went wrong. Please try again.'
}

export function errorCode(e: unknown): string | null {
  const msg = (e as { message?: string })?.message ?? ''
  return /^(SS\d{3}):/.exec(msg)?.[1] ?? null
}

/** Typed RPC call that throws a friendly Error. */
export async function rpc<K extends keyof Fns>(fn: K, args: Fns[K]['Args']): Promise<Fns[K]['Returns']> {
  const { data, error } = await (supabase.rpc as any)(fn, args)
  if (error) {
    const out = new Error(friendlyError(error)) as Error & { code?: string | null }
    out.code = errorCode(error)
    throw out
  }
  return data as Fns[K]['Returns']
}

/** Throw a friendly error from a PostgREST response; the row(s) must exist. */
export function must<R extends { data: unknown; error: unknown }>(res: R): NonNullable<R['data']> {
  if (res.error) throw new Error(friendlyError(res.error))
  if (res.data == null) throw new Error('Not found.')
  return res.data as NonNullable<R['data']>
}
/** For inserts/updates/deletes: throw only on error. */
export function ok(res: { error: unknown }): void {
  if (res.error) throw new Error(friendlyError(res.error))
}
/** Same, but a missing row (maybeSingle) is returned as null. */
export function maybe<R extends { data: unknown; error: unknown }>(res: R): R['data'] {
  if (res.error) throw new Error(friendlyError(res.error))
  return res.data
}

export const idem = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`)

export function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72)
}

/** Clamp a click position within an image to normalized 0..1 marker coordinates (5 decimals, as stored). */
export function toMarker(clickX: number, clickY: number, width: number, height: number) {
  const r = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1e5) / 1e5
  return { x: r(width ? clickX / width : 0), y: r(height ? clickY / height : 0) }
}

/** Safe storage object path: owner folder + random name + original extension. */
export function storagePath(folder: string, file: { name: string }, sub?: string) {
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1] ?? 'bin').toLowerCase()
  return [folder, sub, `${idem()}.${ext}`].filter(Boolean).join('/')
}

/** Upload rules per storage bucket. Must match file_size_limit / allowed_mime_types in migration 0700. */
const UPLOADS = {
  'event-media': { mb: 5, pdf: false },
  'event-layouts': { mb: 10, pdf: true },
  'payment-evidence': { mb: 5, pdf: true },
  'assistance-attachments': { mb: 5, pdf: false },
  'vendor-media': { mb: 5, pdf: false },
  'plan-payments': { mb: 5, pdf: true },
  'team-media': { mb: 2, pdf: false }, // migration 3100
} as const
type Bucket = keyof typeof UPLOADS
export function checkImage(file: File, bucket: Bucket): string | null {
  const { mb, pdf } = UPLOADS[bucket]
  const ok = ['image/jpeg', 'image/png', 'image/webp', ...(pdf ? ['application/pdf'] : [])]
  if (!ok.includes(file.type)) return pdf ? 'Use a JPG, PNG, WebP or PDF.' : 'Use a JPG, PNG or WebP image.'
  if (file.size > mb * 1024 * 1024) return `File is too large (max ${mb} MB).`
  return null
}

/** Only allow in-app paths as post-login destinations ("/e/x", "/vendor"), never other sites. */
export function safeNext(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback
  let v = raw
  try { v = decodeURIComponent(raw) } catch { return fallback }
  // must be a single-slash absolute path; no protocol-relative, backslash or control-character tricks
  if (!v.startsWith('/') || v.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(v)) return fallback
  return v
}

/** Search text is matched literally: % and _ (wildcards in SQL ILIKE) and \\ are escaped. */
export const likeText = (v?: string | null) => (v && v.trim() ? v.trim().replace(/[\\%_]/g, m => `\\${m}`) : undefined)
