import { supabase } from '../lib/supabase'
import { rpc } from '../lib/api'
import { AVAIL, label, money } from '../lib/labels'
import { ErrorNote, Field, Loading, useAsync } from '../ui'

export type StallRow = Awaited<ReturnType<typeof loadStalls>>['stalls'][number]

export async function loadStalls(eventId: string) {
  const [stalls, layout] = await Promise.all([
    rpc('get_stall_availability', { p_event: eventId }),
    supabase.from('event_layouts').select('*').eq('event_id', eventId).eq('is_current', true).maybeSingle(),
  ])
  const img = layout.data && layout.data.mime_type !== 'application/pdf'
    ? supabase.storage.from('event-layouts').getPublicUrl(layout.data.storage_path).data.publicUrl : null
  const pdf = layout.data?.mime_type === 'application/pdf'
    ? supabase.storage.from('event-layouts').getPublicUrl(layout.data.storage_path).data.publicUrl : null
  return { stalls: stalls ?? [], layout: layout.data, img, pdf }
}

/**
 * Layout with linked markers + an always-present dropdown (accessible fallback, small screens, image errors).
 * Only "available" stalls are selectable. A vendor's choice is a preference, never a reservation.
 */
export function StallPicker({ eventId, value, onChange, purpose, reloadKey = 0 }: {
  eventId: string; value: string; onChange: (id: string) => void; purpose: 'prefer' | 'propose'; reloadKey?: number
}) {
  const { data, error, loading, reload } = useAsync(() => loadStalls(eventId), [eventId, reloadKey])
  if (loading && !data) return <Loading what="Loading stalls" />
  if (error) return <ErrorNote error={error} onRetry={reload} />
  if (!data || data.stalls.length === 0) return <p className="muted small">No stalls configured for this event yet.</p>
  const marked = data.stalls.filter(s => s.marker_x != null && s.marker_y != null)
  return (
    <div className="stack">
      {data.img && marked.length > 0 && (
        <div className="map" role="group" aria-label="Event layout. Tap an available stall, or use the list below.">
          <img src={data.img} alt="Event layout" />
          {marked.map(s => {
            const on = value === s.stall_id
            const free = s.availability === 'available'
            return (
              <button key={s.stall_id} type="button" className={`marker ${s.availability} ${on ? 'on' : ''}`}
                style={{ left: `${Number(s.marker_x) * 100}%`, top: `${Number(s.marker_y) * 100}%` }}
                disabled={!free} aria-pressed={on} aria-label={`Stall ${s.code}, ${label(AVAIL, s.availability)[0]}`}
                onClick={() => onChange(s.stall_id)}>{s.code}</button>
            )
          })}
        </div>
      )}
      {data.img && marked.length === 0 && <img src={data.img} alt="Event layout (reference)" style={{ width: '100%', borderRadius: 14, border: '2px solid #1C1C1C' }} />}
      {data.pdf && <a href={data.pdf} target="_blank" rel="noreferrer">Open the layout (PDF)</a>}
      <Field label={purpose === 'prefer' ? 'Preferred stall (optional)' : 'Stall to propose'}
        hint={purpose === 'prefer' ? 'A preference, not a reservation. The organizer may propose a different stall.' : 'Only available stalls can be proposed.'}>
        <select value={value} onChange={e => onChange(e.target.value)}>
          <option value="">{purpose === 'prefer' ? 'No preference' : 'Choose a stall'}</option>
          {data.stalls.map(s => (
            <option key={s.stall_id} value={s.stall_id} disabled={s.availability !== 'available'}>
              {s.code}{s.zone ? ` · ${s.zone}` : ''} · {money(s.price_amount)}{s.has_power ? ' · power' : ''}{s.availability !== 'available' ? ` · ${label(AVAIL, s.availability)[0].toLowerCase()}` : ''}
            </option>
          ))}
        </select>
      </Field>
      <div className="legend"><span>○ Available</span><span>● Taken / booked</span><span>⌀ Unavailable</span></div>
    </div>
  )
}
