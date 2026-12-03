import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, type Tables } from './supabase'
import { rpc } from './api'

export type Workspace = 'vendor' | 'organizer' | 'staff' | 'admin'

export type Workspaces = {
  user_id: string | null
  vendor: { status: string; business_name: string | null } | null
  organizer: { organizer_id: string; display_name: string; status: string; membership_status: string } | null
  staff: { membership_id: string; organizer_id: string; organizer_name: string; event_id: string | null; permissions: string[] }[]
  admin: boolean
}

type Ctx = {
  ready: boolean
  session: Session | null
  ws: Workspaces | null
  /** UI context only. The database re-checks membership on every call. */
  current: Workspace | null
  setCurrent: (w: Workspace) => void
  available: Workspace[]
  refresh: () => Promise<void>
  notifications: Tables<'notifications'>[]
  unread: number
  markRead: (ids?: string[]) => Promise<void>
  signOut: () => Promise<void>
}

const SessionCtx = createContext<Ctx | null>(null)
const KEY = 'stallspot.workspace'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [ws, setWs] = useState<Workspaces | null>(null)
  const [current, setCurrentState] = useState<Workspace | null>(() => {
    try { return (localStorage.getItem(KEY) as Workspace) || null } catch { return null }
  })
  const [notifications, setNotifications] = useState<Tables<'notifications'>[]>([])

  const loadWs = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    if (!data.session) { setWs(null); return }
    try { setWs((await rpc('my_workspaces', {})) as unknown as Workspaces) } catch { setWs(null) }
  }, [])

  const loadNotifications = useCallback(async () => {
    const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(40)
    setNotifications(data ?? [])
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadWs()
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      setTimeout(() => { loadWs() }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [loadWs])

  // Persisted notifications are the source of truth; realtime only prompts a refresh.
  useEffect(() => {
    if (!session) { setNotifications([]); return }
    loadNotifications()
    const ch = supabase.channel('my-notifications')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${session.user.id}` }, () => loadNotifications())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [session, loadNotifications])

  const available = useMemo<Workspace[]>(() => {
    if (!ws) return []
    const out: Workspace[] = []
    if (ws.vendor && ws.vendor.status === 'active') out.push('vendor')
    if (ws.organizer) out.push('organizer')
    if (ws.staff.length) out.push('staff')
    if (ws.admin) out.push('admin')
    return out
  }, [ws])

  const effective = current && available.includes(current) ? current : available.find(w => w !== 'admin') ?? (available[0] ?? null)

  const setCurrent = (w: Workspace) => {
    setCurrentState(w)
    try { localStorage.setItem(KEY, w) } catch { /* private mode */ }
  }

  const markRead = async (ids?: string[]) => {
    await rpc('mark_notifications_read', { p_ids: ids })
    await loadNotifications()
  }

  const value: Ctx = {
    ready, session, ws, current: effective, setCurrent, available, refresh: loadWs,
    notifications, unread: notifications.filter(n => !n.read_at).length, markRead,
    signOut: async () => { await supabase.auth.signOut(); setWs(null) },
  }
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>
}

export function useSession() {
  const c = useContext(SessionCtx)
  if (!c) throw new Error('useSession outside provider')
  return c
}
