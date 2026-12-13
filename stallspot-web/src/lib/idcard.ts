import qrcode from 'qrcode-generator'

/** What an ID card shows. `org` is StallSpot for the team, the organizer's name for event staff. */
export type IdCard = { code: string; name: string; title?: string | null; org: string; photoUrl?: string | null; event?: string | null; since?: string | null; team: boolean }

/** QR (SVG) pointing at the public check page for this ID. */
export function verifyUrl(code: string) { return `${location.origin}/verify/${encodeURIComponent(code)}` }
export function qrSvg(text: string, cell = 3) {
  const q = qrcode(0, 'M'); q.addData(text); q.make()
  return q.createSvgTag({ cellSize: cell, margin: 0, scalable: true })
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')

/** Images go into the card as data URLs so the print window (and a saved PDF) never depends on loading them. */
async function inline(url?: string | null) {
  if (!url) return null
  try { const b = await (await fetch(url)).blob(); return await new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b) }) } catch { return null }
}

/** Opens print-ready ID cards (credit-card size, 85.6 × 54 mm), one per person, for printing or saving as PDF. */
export async function openIdCards(list: IdCard[]) {
  const w = window.open('', '_blank') // open first, while the tap still counts, so pop-up blockers allow it
  if (!w) return
  w.document.write('<p style="font-family:system-ui">Preparing ID cards…</p>')
  const logo = await inline(`${location.origin}/brand/stallspot-logo-light.png`)
  const cards = await Promise.all(list.map(async c => ({ ...c, photoUrl: await inline(c.photoUrl) })))
  const card = (c: IdCard) => `<section class="card">
  <header>${logo ? `<img src="${logo}" alt="StallSpot">` : '<b>StallSpot</b>'}<span>${c.team ? 'TEAM ID' : 'EVENT STAFF'}</span></header>
  <div class="body">
    ${c.photoUrl ? `<img class="photo" src="${esc(c.photoUrl)}" alt="">` : `<div class="photo ini">${esc(initials(c.name))}</div>`}
    <div class="who"><b>${esc(c.name)}</b><span>${esc(c.title ?? '')}</span>${c.team ? '' : `<span>${esc(c.org)}${c.event ? ` · ${esc(c.event)}` : ''}</span>`}<code>${esc(c.code)}</code>${c.since ? `<small>Since ${esc(c.since)}</small>` : ''}</div>
    <div class="qr">${qrSvg(verifyUrl(c.code))}<small>Scan to check</small></div>
  </div>
  <footer>${c.team ? 'StallSpot · stallspot.in' : `Staff of ${esc(c.org)} · checked on stallspot.in`}</footer>
</section>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>ID cards</title><style>
@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:system-ui,sans-serif;color:#10172A;margin:0;padding:16px;display:flex;flex-wrap:wrap;gap:8mm}
.card{width:85.6mm;height:54mm;border:1px solid #d6d9e0;border-radius:3mm;overflow:hidden;display:flex;flex-direction:column;background:#fff;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
header{background:#fff;border-bottom:1.2mm solid #FECF03;display:flex;align-items:center;justify-content:space-between;padding:2mm 3mm;height:10mm}header img{height:6mm}header span{font-size:2.4mm;font-weight:800;letter-spacing:.08em}
.body{flex:1;display:flex;gap:3mm;padding:3mm;align-items:center}.photo{width:18mm;height:22mm;border-radius:2mm;object-fit:cover;flex:none;background:#EEF0F4}
.ini{display:flex;align-items:center;justify-content:center;font-size:7mm;font-weight:800;color:#5B6577}
.who{flex:1;min-width:0;display:flex;flex-direction:column;gap:.6mm}.who b{font-size:3.8mm;line-height:1.15}.who span{font-size:2.6mm;color:#5B6577}
.who code{font-size:3.2mm;font-weight:800;margin-top:1mm;font-family:ui-monospace,monospace}.who small{font-size:2.2mm;color:#5B6577}
.qr{width:17mm;flex:none;text-align:center}.qr svg{width:17mm;height:17mm;display:block}.qr small{font-size:1.9mm;color:#5B6577}
footer{background:#10172A;color:#fff;font-size:2.3mm;padding:1.4mm 3mm}
.bar{width:100%}@media print{.bar{display:none}body{padding:0}}
</style></head><body><div class="bar"><button onclick="print()">Print or save as PDF</button></div>${cards.map(card).join('')}</body></html>`
  w.document.open(); w.document.write(html); w.document.close()
}

/** One-line email signature with the ID. */
export const signature = (name: string, title: string | null | undefined, code: string) => `${name}${title ? ` · ${title}` : ''}\nStallSpot · ID ${code}\nstallspot.in`
