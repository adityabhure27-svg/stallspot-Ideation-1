"""StallSpot carousel maker: a JSON spec in, one 1080x1350 PNG per slide out (Instagram 4:5 carousel).

Usage:  python3 make_carousel.py spec.json OUT_DIR

Reuses the reel maker's brand colours, bunting, Spotu and logo (../reels/make_reel.py), so posts and reels look alike.
Light brand colours only; navy is text ink. No photos, no other brands' artwork.

Spec: {"caption": "...", "source": "...", "slides": [ {...}, ... ]}   (*word* = highlighted in headings)
  cover {kicker?, title, stat?, stat_label?}       hook slide with Spotu and a big number
  list  {heading, sub?, rows: [[name, place, date], ...] (up to 5), note?}   market list, date pill on each row
  tip   {heading, items: [[title, detail], ...] (up to 4), note?}            numbered advice card
  cta   {line, url, save?}                         logo, follow line, url pill, save/share chip
List slides carry the footer "Dates as published by organisers..." unless they set their own note.
"""
import json, math, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'reels'))
import make_reel as R
import cairocffi as cairo

W, H = 1080, 1350
R.W = W  # bunting() spans the reel's W global
FOOT = 'Dates as published by organisers. Check before you go.'
DOTS = [R.RED, R.SAGE, R.CORAL, R.YELLOW_DEEP, R.RED]


def bg(cr, ray=R.WHITE):
    cr.set_source_rgba(*R.rgb(R.CREAM)); cr.paint()
    cr.save(); cr.translate(W / 2, 640); n = 18
    for i in range(n):
        a0 = 2 * math.pi * i / n; cr.move_to(0, 0); cr.arc(0, 0, 1600, a0, a0 + math.pi / n); cr.close_path()
    cr.set_source_rgba(*R.rgb(ray, .4)); cr.fill(); cr.restore()
    R.bunting(cr, 0.3, y=40)


def chrome(cr, i, n):
    R.font(cr, 32); s = 'StallSpot'; w = R.tw(cr, s) + 44
    cr.set_source_rgba(*R.rgb(R.WHITE, .95)); R.rrect(cr, 60, 140, w, 56, 28); cr.fill()
    cr.set_source_rgba(*R.rgb(R.RED)); cr.move_to(82, 179); R.show(cr, s)
    if n > 1:
        s = f'{i + 1}/{n}'; R.font(cr, 30); w = R.tw(cr, s) + 40
        cr.set_source_rgba(*R.rgb(R.WHITE, .95)); R.rrect(cr, W - 60 - w, 140, w, 56, 28); cr.fill()
        cr.set_source_rgba(*R.rgb(R.INK2)); cr.move_to(W - 60 - w + 20, 179); R.show(cr, s)


def heading(cr, text, y, size=76, width=W - 140):
    return R.rich_lines(cr, text, W / 2, y, size, width, 10.0)


def footer(cr, text):
    R.font(cr, 28, bold=False); cr.set_source_rgba(*R.rgb(R.INK2))
    lines = R.wrap(cr, text, W - 160); y = H - 50 - 38 * (len(lines) - 1)
    for ln in lines: cr.move_to(W / 2 - R.tw(cr, ln) / 2, y); R.show(cr, ln); y += 38


def pill(cr, text, cx, cy, size, fill, ink, pad=26, lw=4):
    R.font(cr, size); w = R.tw(cr, text) + 2 * pad; h = size * 1.7
    R.rrect(cr, cx - w / 2, cy - h / 2, w, h, h / 2); R.fill_stroke(cr, fill, lw=lw)
    cr.set_source_rgba(*R.rgb(ink)); cr.move_to(cx - w / 2 + pad, cy + size * 0.36); R.show(cr, text)
    return w


def s_cover(cr, s):
    bg(cr, R.YELLOW_SOFT)
    if s.get('kicker'): pill(cr, s['kicker'], W / 2, 260, 36, R.CORAL, R.WHITE)
    y = heading(cr, s['title'], 420, 92, W - 160)
    if s.get('stat'):
        R.text_c(cr, s['stat'], W / 2 - 160, y + 180, 220, R.RED)
        R.font(cr, 44); lines = R.wrap(cr, s.get('stat_label', ''), 420); yy = y + 50
        for ln in lines: cr.set_source_rgba(*R.rgb(R.INK)); cr.move_to(W / 2 + 10, yy + 60); R.show(cr, ln); yy += 58
    R.spotu(cr, 200, H - 60, 0.36, 0.4, mood='wow', pose='cheer')
    pill(cr, 'Swipe  >', W - 170, H - 200, 38, R.YELLOW, R.INK)


def s_list(cr, s):
    bg(cr)
    y = heading(cr, s['heading'], 290)
    if s.get('sub'): R.text_c(cr, s['sub'], W / 2, y - 20, 38, R.INK2, bold=False); y += 30
    rows = s['rows'][:5]; gap = 18; x0, cw = 60, W - 120
    avail = H - 130 - y; rh = min(178, (avail - gap * (len(rows) - 1)) / len(rows))
    for i, (name, place, date) in enumerate(rows):
        top = y + i * (rh + gap)
        R.rrect(cr, x0, top, cw, rh, 28); R.fill_stroke(cr, R.WHITE, lw=4)
        cr.set_source_rgba(*R.rgb(DOTS[i % len(DOTS)])); cr.arc(x0 + 44, top + rh / 2, 14, 0, 2 * math.pi); cr.fill()
        # date pill on the right
        R.font(cr, 32); dw = R.tw(cr, date) + 40; dx = x0 + cw - 28 - dw
        R.rrect(cr, dx, top + rh / 2 - 30, dw, 60, 30); R.fill_stroke(cr, R.YELLOW, lw=3)
        cr.set_source_rgba(*R.rgb(R.INK)); cr.move_to(dx + 20, top + rh / 2 + 12); R.show(cr, date)
        tx, tmax = x0 + 80, dx - 24 - (x0 + 80)
        R.font(cr, 40); nl = R.wrap(cr, name, tmax)[:2]
        R.font(cr, 30, bold=False); pl = R.wrap(cr, place, tmax)[:1]
        th = 46 * len(nl) + 38 * len(pl); ty = top + rh / 2 - th / 2 + 36
        R.font(cr, 40); cr.set_source_rgba(*R.rgb(R.INK))
        for ln in nl: cr.move_to(tx, ty); R.show(cr, ln); ty += 46
        R.font(cr, 30, bold=False); cr.set_source_rgba(*R.rgb(R.INK2))
        for ln in pl: cr.move_to(tx, ty - 4); R.show(cr, ln); ty += 38
    footer(cr, s.get('note', FOOT))


def s_tip(cr, s):
    bg(cr, R.SAGE_SOFT)
    y = heading(cr, s['heading'], 300)
    if s.get('note'): R.text_c(cr, s['note'], W / 2, y - 10, 40, R.INK2, bold=False); y += 50
    items = s['items'][:4]; x0, cw, rh, gap = 60, W - 120, 190, 24
    for i, (t, d) in enumerate(items):
        top = y + i * (rh + gap)
        R.rrect(cr, x0, top, cw, rh, 28); R.fill_stroke(cr, R.WHITE, lw=4)
        cr.arc(x0 + 80, top + rh / 2, 44, 0, 2 * math.pi); R.fill_stroke(cr, R.YELLOW, lw=4)
        R.text_c(cr, str(i + 1), x0 + 80, top + rh / 2 + 20, 56, R.INK)
        tx, tmax = x0 + 160, cw - 190
        R.font(cr, 46); cr.set_source_rgba(*R.rgb(R.INK)); cr.move_to(tx, top + 80); R.show(cr, t)
        R.font(cr, 32, bold=False); cr.set_source_rgba(*R.rgb(R.INK2)); ty = top + 128
        for ln in R.wrap(cr, d, tmax)[:2]: cr.move_to(tx, ty); R.show(cr, ln); ty += 40
    R.spotu(cr, W - 150, H - 40, 0.26, 0.2, mood='happy', pose='point')


def s_cta(cr, s):
    bg(cr, R.YELLOW_SOFT)
    lg = R.logo_surface(); sc = 0.8; lw_, lh_ = lg.get_width() * sc, lg.get_height() * sc
    cw, ch = lw_ + 50, lh_ + 50
    R.rrect(cr, W / 2 - cw / 2, 260, cw, ch, 36); R.fill_stroke(cr, '#F7F7F7', lw=5)
    cr.save(); cr.translate(W / 2 - lw_ / 2, 285); cr.scale(sc, sc); cr.set_source_surface(lg, 0, 0); cr.paint(); cr.restore()
    y = heading(cr, s['line'], 260 + ch + 110, 62, W - 160)
    pill(cr, s['url'], W / 2, y + 40, 52, R.YELLOW, R.INK, pad=60, lw=5)
    if s.get('save'):
        R.font(cr, 36); lines = R.wrap(cr, s['save'], W - 260); yy = y + 170
        for ln in lines: R.text_c(cr, ln, W / 2, yy, 36, R.RED); yy += 48
    R.spotu(cr, W / 2, H - 40, 0.36, 0.5, mood='grin', pose='wave')


def main(spec_path, out):
    spec = json.load(open(spec_path)); os.makedirs(out, exist_ok=True)
    slides = spec['slides']; n = len(slides)
    for i, s in enumerate(slides):
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); cr = cairo.Context(surf)
        globals()['s_' + s['type']](cr, s); chrome(cr, i, n)
        p = os.path.join(out, f'{i + 1:02d}-{s["type"]}.png'); surf.write_to_png(p); print(p)


if __name__ == '__main__':
    if len(sys.argv) != 3: raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
