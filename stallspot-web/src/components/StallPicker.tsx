import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { rpc } from '../lib/api'
import { AVAIL, label, money } from '../lib/labels'
import { ZoomPan } from './ZoomPan'
import { ErrorNote, Field, Loading, useAsync } from '../ui'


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

type Stall = Awaited<ReturnType<typeof loadStalls>>['stalls'][number]

/**
 * The organizer's layout picture (reference), then a stall board grouped by row: tap a stall to see its details
 * and choose it. A plain list stays underneath for accessibility. Choosing is a preference, never a reservation.
 * `compact` shows only the list (used inside the request form, where the board is already on the page).
 */
export function StallPicker({ eventId, value, onChange, purpose, reloadKey = 0, onAsk, compact, onOpen }: {
  eventId: string; value: string; onChange: (id: string) => void; purpose: 'prefer' | 'propose'; reloadKey?: number
  onAsk?: (stall: { code: string; zone: string | null }) => void; compact?: boolean; onOpen?: (id: string) => void
}) {
  const { data, error, loading, reload } = useAsync(() => loadStalls(eventId), [eventId, reloadKey])
  const [open, setOpen] = useState('')
  const detail = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) { detail.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); onOpen?.(open) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => {
    const groups: { name: string; stalls: Stall[] }[] = []
    for (const s of data?.stalls ?? []) {
      const name = s.zone || 'Stalls'
      const g = groups.find(x => x.name === name)
      if (g) g.stalls.push(s); else groups.push({ name, stalls: [s] })
    }
    return groups
  }, [data])
  if (loading && !data) return <Loading what="Loading stalls" />
  if (error) return <ErrorNote error={error} onRetry={reload} />
  if (!data || data.stalls.length === 0) return <p className="muted small">The organizer hasn’t added stalls for this event yet.</p>

  const list = (
    <Field label={compact ? (purpose === 'prefer' ? 'Preferred stall (optional)' : 'Stall to propose') : 'Or pick from the list'}
      hint={purpose === 'prefer' ? 'A preference, not a reservation. The organizer may offer a different stall.' : 'Only available stalls can be proposed.'}>
      <select value={value} onChange={e => onChange(e.target.value)}>
        <option value="">{purpose === 'prefer' ? 'No preference' : 'Choose a stall'}</option>
        {data.stalls.map(s => (
          <option key={s.stall_id} value={s.stall_id} disabled={s.availability !== 'available'}>
            {s.code}{s.zone ? ` · ${s.zone}` : ''} · {money(s.price_amount)}{s.dimensions ? ` · ${s.dimensions}` : ''}{s.availability !== 'available' ? ` · ${label(AVAIL, s.availability)[0].toLowerCase()}` : ''}
          </option>
        ))}
      </select>
    </Field>
  )
  if (compact) return list

  const free = data.stalls.filter(s => s.availability === 'available').length
  const marked = data.stalls.filter(s => s.marker_x != null && s.marker_y != null)
  const sel = data.stalls.find(s => s.stall_id === (open || value))
  return (
    <div className="stack">
      {data.img && marked.length > 0 && (
        <ZoomPan label="Venue layout"><div className="map" role="group" aria-label="Venue layout with stall pins">
          <img src={data.img} alt="Venue layout" draggable={false} />
          {marked.map(s => (
            <button key={s.stall_id} type="button" className={`marker ${s.availability} ${value === s.stall_id ? 'on' : ''}`}
              style={{ left: `${Number(s.marker_x) * 100}%`, top: `${Number(s.marker_y) * 100}%` }}
              aria-label={`Stall ${s.code}, ${label(AVAIL, s.availability)[0]}`} onClick={() => setOpen(s.stall_id)}>{s.code}</button>
          ))}
        </div></ZoomPan>
      )}
      {data.img && marked.length === 0 && (
        <figure className="layout-pic">
          <ZoomPan label="Venue layout"><img src={data.img} alt="Venue layout from the organizer" draggable={false} /></ZoomPan>
          <figcaption className="small muted">Venue layout from the organizer. Pinch, double-tap or use + to zoom; ⤢ opens it full screen.</figcaption>
        </figure>
      )}
      {data.pdf && <a className="btn" href={data.pdf} target="_blank" rel="noreferrer">Open the venue layout (PDF)</a>}

      <p className="small"><strong>{free} of {data.stalls.length}</strong> stalls available. Tap a stall to see its size, price and what’s included.</p>
      <div className="board" data-tour="stall-board">
        {rows.map(r => (
          <div key={r.name} className="board-row">
            <p className="board-label">{r.name} <span className="muted">· {r.stalls.filter(s => s.availability === 'available').length} free</span></p>
            <div className="board-stalls">
              {r.stalls.map(s => (
                <button key={s.stall_id} type="button" className={`stall-box ${s.availability} ${value === s.stall_id ? 'on' : ''} ${sel?.stall_id === s.stall_id ? 'open' : ''}`}
                  aria-pressed={sel?.stall_id === s.stall_id} aria-label={`Stall ${s.code}, ${label(AVAIL, s.availability)[0]}, ${money(s.price_amount)}`}
                  onClick={() => setOpen(s.stall_id)}>
                  <b>{s.code}</b><small>{s.availability === 'available' ? money(s.price_amount) : label(AVAIL, s.availability)[0]}</small>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="legend" aria-hidden="true" data-tour="stall-legend">
        <span><i className="sw available" />Available</span><span><i className="sw held" />On hold</span>
        <span><i className="sw booked" />Booked</span><span><i className="sw unavailable" />Not for sale</span>
      </div>

      {sel && (
        <div ref={detail} className="stall-detail" aria-live="polite">
          <div className="row between"><h3>Stall {sel.code}</h3><span className={`pill-status ${sel.availability}`}>{label(AVAIL, sel.availability)[0]}</span></div>
          <dl className="kv">
            {sel.zone && <><dt>Row</dt><dd>{sel.zone}</dd></>}
            {sel.category_name && <><dt>Category</dt><dd>{sel.category_name}</dd></>}
            <dt>Size</dt><dd>{sel.dimensions || 'Ask the organizer'}</dd>
            <dt>Price</dt><dd>{money(sel.price_amount)}</dd>
            <dt>Power point</dt><dd>{sel.has_power ? 'Included' : 'Not included'}</dd>
            {sel.description && <><dt>What’s included</dt><dd>{sel.description}</dd></>}
          </dl>
          <div className="row">
            {sel.availability === 'available'
              ? <button type="button" className="btn btn-primary" onClick={() => onChange(sel.stall_id)}>
                  {purpose === 'propose' ? 'Propose this stall' : value === sel.stall_id ? 'Chosen for your request' : 'Request this stall'}</button>
              : <p className="small muted">This stall is {label(AVAIL, sel.availability)[0].toLowerCase()}. Pick an available one, or ask the organizer.</p>}
            {onAsk && <button type="button" className="btn" onClick={() => onAsk({ code: sel.code, zone: sel.zone })}>Request a callback about this stall</button>}
          </div>
        </div>
      )}
      {list}
    </div>
  )
}
