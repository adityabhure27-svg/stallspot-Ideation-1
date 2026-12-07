import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type ReactNode, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from 'react'

/* Zoom and move around a venue layout picture: + / − / fit buttons, pinch, double-tap, drag, and a full-screen view.
   Children are laid out at 100% width inside the zoomed layer; stall pins (.marker) keep their size. */
const MIN = 1, MAX = 5
type View = { z: number; x: number; y: number }

export function ZoomPan({ children, label = 'Venue layout' }: { children: ReactNode; label?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [v, setV] = useState<View>({ z: 1, x: 0, y: 0 })
  const [full, setFull] = useState(false)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const start = useRef<{ v: View; d: number; cx: number; cy: number; moved: number } | null>(null)
  const lastTap = useRef(0)

  // keep the picture covering the frame: no panning past its edges
  const clamp = useCallback((n: View): View => {
    const el = box.current; if (!el) return n
    const w = el.clientWidth, h = el.clientHeight, inner = el.firstElementChild as HTMLElement | null
    const ih = (inner?.offsetHeight ?? h) * n.z, iw = w * n.z
    const minX = Math.min(0, w - iw), minY = Math.min(0, h - ih)
    const z = Math.min(MAX, Math.max(MIN, n.z))
    return { z, x: z === 1 && !full ? 0 : Math.min(Math.max(n.x, minX), iw < w ? (w - iw) / 2 : 0), y: z === 1 && !full ? 0 : Math.min(Math.max(n.y, minY), ih < h ? (h - ih) / 2 : 0) }
  }, [full])

  const zoomAt = useCallback((factor: number, px?: number, py?: number) => setV(cur => {
    const el = box.current; if (!el) return cur
    const cx = px ?? el.clientWidth / 2, cy = py ?? el.clientHeight / 2
    const z = Math.min(MAX, Math.max(MIN, cur.z * factor)), k = z / cur.z
    return clamp({ z, x: cx - (cx - cur.x) * k, y: cy - (cy - cur.y) * k })
  }), [clamp])
  const fit = useCallback(() => setV(clamp({ z: 1, x: 0, y: 0 })), [clamp])

  useEffect(() => { setV(cur => clamp(cur)) }, [full, clamp])
  useEffect(() => {
    if (!full) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    document.addEventListener('keydown', esc); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = '' }
  }, [full])
  // desktop: wheel zooms in the full-screen view, or with Ctrl/⌘ held on the page (plain scrolling still scrolls the page)
  useEffect(() => {
    const el = box.current; if (!el) return
    const wheel = (e: WheelEvent) => {
      if (!full && !e.ctrlKey && !e.metaKey) return
      e.preventDefault(); const r = el.getBoundingClientRect()
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel)
  }, [full, zoomAt])

  const local = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const down = (e: RPointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    pts.current.set(e.pointerId, local(e))
    const p = [...pts.current.values()]
    const cx = p.reduce((s, q) => s + q.x, 0) / p.length, cy = p.reduce((s, q) => s + q.y, 0) / p.length
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0
    start.current = { v, d, cx, cy, moved: start.current?.moved ?? 0 }
    if (pts.current.size === 1) start.current.moved = 0
  }
  const move = (e: RPointerEvent) => {
    if (!pts.current.has(e.pointerId) || !start.current) return
    pts.current.set(e.pointerId, local(e))
    const p = [...pts.current.values()], s = start.current
    const cx = p.reduce((a, q) => a + q.x, 0) / p.length, cy = p.reduce((a, q) => a + q.y, 0) / p.length
    s.moved = Math.max(s.moved, Math.hypot(cx - s.cx, cy - s.cy))
    if (p.length > 1 && s.d > 0) {
      const z = Math.min(MAX, Math.max(MIN, s.v.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / s.d)), k = z / s.v.z
      s.moved = 99
      setV(clamp({ z, x: cx - (s.cx - s.v.x) * k, y: cy - (s.cy - s.v.y) * k }))
    } else if (v.z > 1 || full) {
      if (s.moved > 4) box.current?.setPointerCapture?.(e.pointerId)
      setV(clamp({ ...s.v, x: s.v.x + cx - s.cx, y: s.v.y + cy - s.cy }))
    }
  }
  const up = (e: RPointerEvent) => {
    const was = pts.current.size; pts.current.delete(e.pointerId)
    if (pts.current.size > 0) { const p = [...pts.current.values()][0]; start.current = { v, d: 0, cx: p.x, cy: p.y, moved: start.current?.moved ?? 0 }; return }
    if (was === 1 && (start.current?.moved ?? 0) < 6 && e.pointerType !== 'mouse') {
      const now = Date.now()
      if (now - lastTap.current < 300) { const q = local(e); if (v.z > 1.5) fit(); else zoomAt(2.5, q.x, q.y); lastTap.current = 0 } else lastTap.current = now
    }
  }
  // a drag or pinch must not also tap a stall pin or follow a link
  const click = (e: RMouseEvent) => { if ((start.current?.moved ?? 0) > 6) { e.preventDefault(); e.stopPropagation() } }
  const dbl = (e: RMouseEvent) => { const q = local(e); if (v.z > 1.5) fit(); else zoomAt(2.5, q.x, q.y) }

  const view = (
    <div className={`zoom ${full ? 'zoom-full' : ''}`} data-tour={full ? undefined : 'layout-zoom'}>
      {full && <div className="zoom-head"><strong>{label}</strong><button type="button" className="btn" onClick={() => setFull(false)}>Close</button></div>}
      <div ref={box} className="zoom-box" role="group" aria-label={`${label}. Use the buttons to zoom.`}
        style={{ touchAction: v.z > 1 || full ? 'none' : 'pan-y', cursor: v.z > 1 || full ? 'grab' : 'zoom-in' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={click} onDoubleClick={dbl}>
        <div className="zoom-layer" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})`, ['--z' as string]: v.z }}>{children}</div>
      </div>
      <div className="zoom-ctl" role="toolbar" aria-label="Zoom controls">
        <button type="button" onClick={() => zoomAt(1.5)} disabled={v.z >= MAX} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => zoomAt(1 / 1.5)} disabled={v.z <= MIN} aria-label="Zoom out">−</button>
        <button type="button" onClick={fit} disabled={v.z === 1 && v.x === 0 && v.y === 0} aria-label="Fit to screen">Fit</button>
        {!full && <button type="button" onClick={() => setFull(true)} aria-label="Open full screen">⤢</button>}
      </div>
    </div>
  )
  // Full screen renders at page level: frosted-glass cards would otherwise trap a fixed overlay inside them.
  return full ? <><div className="zoom-spacer" />{createPortal(view, document.body)}</> : view
}
