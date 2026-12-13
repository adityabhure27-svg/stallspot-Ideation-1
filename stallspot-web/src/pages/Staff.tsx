import { supabase } from '../lib/supabase'
import { must } from '../lib/api'
import { useSession } from '../lib/session'
import { MyIdCard } from './Team'
import { Empty, ErrorNote, Loading, Note, useAsync } from '../ui'
import { HelpCard } from './Organizer'

/** Staff see only help requests assigned to them (enforced by RLS; filtered here too for dual-role users). */
export function StaffHome() {
  const { ws } = useSession()
  const memberships = ws?.staff ?? []
  const ids = memberships.map(m => m.membership_id)
  const { data, error, loading, reload } = useAsync(async () => {
    if (!ids.length) return null
    const reqs = must(await supabase.from('assistance_requests').select('*').in('assigned_staff_id', ids).order('created_at', { ascending: false }))
    const rIds = reqs.map(r => r.id)
    const evIds = [...new Set(reqs.map(r => r.event_id))]
    const [msgs, notes, evs, stalls, people, mine] = await Promise.all([
      rIds.length ? supabase.from('assistance_messages').select('*').in('request_id', rIds).order('created_at') : Promise.resolve({ data: [] }),
      rIds.length ? supabase.from('assistance_internal_notes').select('*').in('request_id', rIds).order('created_at') : Promise.resolve({ data: [] }),
      evIds.length ? supabase.from('events').select('id,title').in('id', evIds) : Promise.resolve({ data: [] }),
      rIds.length ? supabase.from('event_stalls').select('id,code,zone').in('id', reqs.map(r => r.stall_id).filter(Boolean) as string[]) : Promise.resolve({ data: [] }),
      reqs.length ? supabase.from('profiles').select('id,full_name,phone').in('id', reqs.map(r => r.vendor_user_id)) : Promise.resolve({ data: [] }),
      supabase.from('organizer_staff_memberships').select('*').in('id', ids),
    ])
    const me = ws?.user_id ? (await supabase.from('profiles').select('full_name').eq('id', ws.user_id).maybeSingle()).data?.full_name : null
    const scoped = (mine.data ?? []).map(m => m.event_id).filter(Boolean) as string[]
    const staffEvs = scoped.length ? (await supabase.from('events').select('id,title').in('id', scoped)).data ?? [] : []
    const ppl: Record<string, { name: string; business: string | null; phone: string | null; category: string | null }> = {}
    for (const p of people.data ?? []) ppl[p.id] = { name: p.full_name || 'Vendor', business: null, phone: p.phone, category: null }
    return { reqs, msgs: msgs.data ?? [], notes: notes.data ?? [], evs: evs.data ?? [], stalls: stalls.data ?? [], people: ppl, staff: mine.data ?? [], me: me || 'Event staff', staffEvs }
  }, [ids.join()])
  return (
    <div className="page">
      <h1>My assignments</h1>
      <p className="muted small">You’re event staff for {[...new Set(memberships.map(m => m.organizer_name))].join(', ')}. You see only help requests assigned to you.</p>
      {data && data.staff.filter(m => m.status === 'active').map(m => <MyIdCard key={m.id} card={{ code: m.staff_code, name: data.me, title: m.display_label || 'Event staff', org: memberships.find(x => x.membership_id === m.id)?.organizer_name ?? 'Organizer', event: data.staffEvs.find(e => e.id === m.event_id)?.title ?? null, team: false }} />)}
      {loading && !data && <Loading />}
      <ErrorNote error={error} onRetry={reload} />
      {data && data.reqs.length === 0 && <Empty title="Nothing assigned to you right now.">The organizer will assign requests here. You’ll get a notification.</Empty>}
      {data?.reqs.map(r => <HelpCard key={r.id} r={r} d={data} onDone={reload} />)}
      <Note>Organizers keep oversight. Only they can close a request.</Note>
    </div>
  )
}
