"""StallSpot reel maker v2: a JSON story in, a 1080x1920 30 fps MP4 with voiceover, music and sound effects out.

Usage:  python3 make_reel.py spec.json out.mp4 [--stills DIR]
        --stills writes one PNG per scene (at 75% of the scene) to check layout before the full render.

Look: light StallSpot brand colours only (cream, yellow, coral, red, sage; navy is used just for text ink), cartoon
characters drawn in code, festive bunting, sunburst rays, pop/bounce motion, circle-wipe transitions and word-synced captions.
Sound: voiceover from the offline Kokoro voice model, an original tabla + marimba music loop generated here (ducked under
the voice) and simple sound effects. Everything is made in this file, so every frame and sound is StallSpot's own.

Voice model files (from github.com/thewh1teagle/kokoro-onnx releases, model-files-v1.0): kokoro-v1.0.onnx and
voices-v1.0.bin in $KOKORO_DIR (default ~/kokoro, or /home/claude/tts). pip: kokoro-onnx soundfile cairocffi numpy pillow.

Spec: {"voice": "af_heart", "caption": "...", "scenes": [ {"type": ..., "vo": "...", "say": "...", ...}, ... ]}
  every scene: vo (voiceover + captions), say? (spelling for the voice, e.g. "U P I"), headline? (*word* = highlighted),
               seconds? (minimum; the scene stretches to fit its voiceover)
  story   {product: candles|plants|jars|clothes, bubble?, mood?, prop?: phone, sign?}  vendor at her stall
  twist   {stamp}                                        shocked vendor, a stamp slams in
  steps   {steps: [[title, detail], ...] (3-4)}          vendor hops along a road of numbered stops
  handoff {card: [line, line]}                            vendor sends proof from her phone, organizer ticks it
  win     {badge, product?}                               badge stamp + confetti at the stall
  board   {rows: [[title, detail], ...] (up to 4), note?} organizer holds a signboard (lists, market roundups)
  stat    {number, label, note?}                          big number bursts in, vendor points at it
  cta     {line, url, next?}                              logo card, Spotu waving (+ "next episode" chip)
  title   {title, subtitle?, day?, of?}                   series title card with a DAY badge and Spotu
  home    {mood?, prop?, product?, bubble?|headline?}     Diya at her worktable at home (before she has a stall)
  spotu   {headline, mood?, pose?, idea?}                 Spotu centre stage (idea = lightbulb pops)
  task    {heading?, body, items?}                        homework notepad card
  board/win also take spotu: left|right (cameo) and board host: spotu|organizer.

Pacing (owner, 12 Dec): slow and clear. Narration is synthesised sentence by sentence with a pause between sentences,
list items appear as their sentence is spoken (sentence 0 introduces the list), and every scene holds a beat after its
voice ends. Default voice: an Indian English male blend "hm_omega:0.7+am_michael:0.3" at speed 0.88.
"""
import json, math, os, random, subprocess, sys, tempfile
import numpy as np
import cairocffi as cairo

W, H, FPS, SR = 1080, 1920, 30, 44100
HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, '..', '..', 'stallspot-web', 'public', 'brand', 'stallspot-logo-master.jpg')
# brand tokens (stallspot-web/src/styles.css); navy is text ink only, never a background
INK, INK2 = '#10172A', '#5B6577'
YELLOW, YELLOW_SOFT, YELLOW_DEEP = '#FECF03', '#FFF3B0', '#E2B800'
CORAL, CORAL_SOFT, RED, RED_SOFT = '#FF8A65', '#FFE6DC', '#DE252D', '#FDE4E6'
SAGE, SAGE_SOFT, CREAM, WHITE = '#2E7D6B', '#DDF0EA', '#FFF7ED', '#FFFFFF'
LINE = '#3A2A2A'          # cartoon outline (warm brown, not navy)
SKIN_V, SKIN_O, HAIR = '#C98B5E', '#B5794E', '#4A2F27'
GROUND = 1390             # feet line; captions live below it, platform UI below 1540
FONT = 'Poppins'


# ---------- helpers ----------
def rgb(h, a=1.0):
    h = h.lstrip('#'); return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)

def clamp(t): return max(0.0, min(1.0, t))
def ease(t): t = clamp(t); return 1 - (1 - t) ** 3
def back(t):  # ease-out-back (overshoot pop)
    t = clamp(t); c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
def bounce(t):
    t = clamp(t)
    if t < 1 / 2.75: return 7.5625 * t * t
    if t < 2 / 2.75: t -= 1.5 / 2.75; return 7.5625 * t * t + .75
    if t < 2.5 / 2.75: t -= 2.25 / 2.75; return 7.5625 * t * t + .9375
    t -= 2.625 / 2.75; return 7.5625 * t * t + .984375

def font(cr, size, bold=True):
    cr.select_font_face(FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL); cr.set_font_size(size)

def tw(cr, s): return cr.text_extents(s)[4]
def show(cr, s): cr.show_text(s); cr.new_path()   # drop the current point so the next arc doesn't draw a stray line

def wrap(cr, text, width):
    lines, cur = [], ''
    for w in str(text).split():
        trial = (cur + ' ' + w).strip()
        if tw(cr, trial.replace('*', '')) <= width or not cur: cur = trial
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def rrect(cr, x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    cr.new_sub_path(); cr.arc(x + w - r, y + r, r, -math.pi / 2, 0); cr.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    cr.arc(x + r, y + h - r, r, math.pi / 2, math.pi); cr.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2); cr.close_path()

def fill_stroke(cr, fill, a=1.0, lw=6, line=LINE):
    cr.set_source_rgba(*rgb(fill, a)); cr.fill_preserve(); cr.set_line_width(lw); cr.set_source_rgba(*rgb(line, a)); cr.stroke()

def ellipse(cr, x, y, rx, ry):
    cr.save(); cr.translate(x, y); cr.scale(rx, ry); cr.new_sub_path(); cr.arc(0, 0, 1, 0, 2 * math.pi); cr.restore()

def text_c(cr, s, cx, y, size, color, a=1.0, bold=True):
    font(cr, size, bold); cr.set_source_rgba(*rgb(color, a)); cr.move_to(cx - tw(cr, s) / 2, y); show(cr, s)

def rich_lines(cr, text, cx, y, size, width, t, color=INK, hi=RED, lh=1.18, start=0.0):
    """Centered wrapped text; *word* is highlighted; words pop in one by one from `start`. Returns y below."""
    font(cr, size); k = 0
    for line in wrap(cr, text, width):
        words = line.split(); lw = tw(cr, line.replace('*', '')); x = cx - lw / 2
        for w in words:
            h = w.startswith('*') or w.endswith('*') or w.endswith('*,') or w.endswith('*.')
            s = w.replace('*', ''); a = back((t - start - 0.07 * k) / 0.35); k += 1
            ww = tw(cr, s)
            cr.save(); cr.translate(x + ww / 2, y - size * 0.35); cr.scale(max(a, .01), max(a, .01))
            if h:
                cr.set_source_rgba(*rgb(YELLOW, clamp(a))); rrect(cr, -ww / 2 - 10, -size * 0.55, ww + 20, size * 1.0, 14); cr.fill()
            cr.set_source_rgba(*rgb(hi if h else color, clamp(a))); cr.move_to(-ww / 2, size * 0.35); show(cr, s); cr.restore()
            x += ww + tw(cr, ' ')
        y += size * lh
    return y


# ---------- scenery ----------
def background(cr, t, base=CREAM, ray=WHITE):
    cr.set_source_rgba(*rgb(base)); cr.paint()
    cx, cy, n = W / 2, 900, 18
    cr.save(); cr.translate(cx, cy); cr.rotate(t * 0.08)
    for i in range(n):
        a0 = 2 * math.pi * i / n; cr.move_to(0, 0); cr.arc(0, 0, 1800, a0, a0 + math.pi / n); cr.close_path()
    cr.set_source_rgba(*rgb(ray, 0.35)); cr.fill(); cr.restore()
    # ground
    cr.set_source_rgba(*rgb('#FFFFFF', 0.55)); ellipse(cr, W / 2, GROUND + 40, 720, 70); cr.fill()

def bunting(cr, t, y=190):
    cols = [RED, YELLOW, SAGE, CORAL, WHITE]
    cr.set_line_width(4); cr.set_source_rgba(*rgb(LINE, .6))
    pts = [(x, y + 40 * math.sin(math.pi * x / W)) for x in range(-20, W + 40, 10)]
    cr.move_to(*pts[0]); [cr.line_to(*p) for p in pts[1:]]; cr.stroke()
    for i, x in enumerate(range(20, W, 80)):
        yy = y + 40 * math.sin(math.pi * x / W); sw = 6 * math.sin(t * 3 + i)
        cr.move_to(x - 28, yy); cr.line_to(x + 28, yy); cr.line_to(x + sw, yy + 62); cr.close_path()
        fill_stroke(cr, cols[i % len(cols)], lw=3)

def brand_chip(cr, a=1.0):
    font(cr, 34); s = 'StallSpot'; w = tw(cr, s) + 48
    cr.set_source_rgba(*rgb(WHITE, .9 * a)); rrect(cr, 60, 270, w, 58, 29); cr.fill()
    cr.set_source_rgba(*rgb(RED, a)); cr.move_to(84, 311); show(cr, s)

def stall(cr, x, t, w=780, product='candles', sign=None, lights=False):
    g = GROUND; top = g - 760
    cr.set_line_width(6)
    for px in (x - w / 2 + 30, x + w / 2 - 30):           # posts
        cr.rectangle(px - 12, top + 80, 24, g - top - 80); fill_stroke(cr, '#E9B872', lw=5)
    # canopy: stripes + scallops
    cw = w + 80; x0 = x - cw / 2; n = 8; sw = cw / n
    for i in range(n):
        cr.move_to(x0 + i * sw + 30 * (1 - i / n), top); cr.line_to(x0 + (i + 1) * sw + 30 * (1 - (i + 1) / n), top)
        cr.line_to(x0 + (i + 1) * sw, top + 120); cr.line_to(x0 + i * sw, top + 120); cr.close_path()
        cr.set_source_rgba(*rgb(RED if i % 2 == 0 else WHITE)); cr.fill()
    for i in range(n):
        cr.new_sub_path(); cr.arc(x0 + (i + .5) * sw, top + 120, sw / 2, 0, math.pi)
        cr.set_source_rgba(*rgb(RED if i % 2 == 0 else WHITE)); cr.fill_preserve(); cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(4); cr.stroke()
    cr.move_to(x0 + 30, top); cr.line_to(x0 + cw, top); cr.line_to(x0 + cw, top + 120); cr.line_to(x0, top + 120); cr.close_path()
    cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(5); cr.stroke()
    if lights:
        for i in range(12):
            lx = x0 + 40 + i * (cw - 80) / 11; ly = top + 200 + 22 * math.sin(math.pi * i / 11)
            on = 0.55 + 0.45 * math.sin(t * 6 + i * 1.3)
            cr.set_source_rgba(*rgb(YELLOW, .35 * on)); cr.arc(lx, ly, 26, 0, 2 * math.pi); cr.fill()
            cr.set_source_rgba(*rgb([YELLOW, CORAL, WHITE][i % 3])); cr.arc(lx, ly, 11, 0, 2 * math.pi); cr.fill()

def table(cr, x, t, w=780, product='candles', sign=None):
    g = GROUND; ty = g - 300
    products(cr, x, ty, w, t, product)
    cr.rectangle(x - w / 2, ty, w, 34); fill_stroke(cr, '#E9B872', lw=5)
    cr.move_to(x - w / 2 + 10, ty + 34); cr.line_to(x + w / 2 - 10, ty + 34); cr.line_to(x + w / 2 - 10, g - 20)
    k = 10
    for i in range(k, 0, -1):
        xx = x - w / 2 + 10 + (w - 20) * (i - .5) / k; cr.arc(xx, g - 20, (w - 20) / k / 2, 0, math.pi)
    cr.line_to(x - w / 2 + 10, g - 20); cr.close_path(); fill_stroke(cr, YELLOW, lw=5)
    if sign:
        font(cr, 52); sw2 = tw(cr, sign) + 70; rrect(cr, x - sw2 / 2, ty + 95, sw2, 92, 24); fill_stroke(cr, WHITE, lw=5)
        cr.set_source_rgba(*rgb(RED)); cr.move_to(x - sw2 / 2 + 35, ty + 160); show(cr, sign)
    else:
        cr.set_source_rgba(*rgb(CORAL, .9))
        for i in range(5):
            xx = x - w / 2 + 80 + i * (w - 160) / 4; ellipse(cr, xx, ty + 150, 22, 22); cr.fill()

def products(cr, x, ty, w, t, kind):
    xs = [x - w / 2 + 70 + i * 100 for i in range(3)] + [x + w / 2 - 270 + i * 100 for i in range(3)]
    if kind == 'candles':
        for i, px in enumerate(xs):
            h = [110, 160, 90, 140, 120, 80][i]; c = [CORAL, WHITE, SAGE_SOFT, YELLOW_SOFT, RED_SOFT, CORAL_SOFT][i]
            rrect(cr, px - 30, ty - h, 60, h, 10); fill_stroke(cr, c, lw=5)
            f = 1 + 0.15 * math.sin(t * 13 + i * 2)
            cr.save(); cr.translate(px, ty - h - 8); cr.scale(1, f)
            cr.move_to(0, -44); cr.curve_to(22, -14, 18, 6, 0, 6); cr.curve_to(-18, 6, -22, -14, 0, -44)
            cr.set_source_rgba(*rgb(YELLOW)); cr.fill_preserve(); cr.set_source_rgba(*rgb(CORAL)); cr.set_line_width(3); cr.stroke(); cr.restore()
    elif kind == 'plants':
        for i, px in enumerate(xs):
            for j in range(3):
                ang = -math.pi / 2 + (j - 1) * .6 + .08 * math.sin(t * 3 + i)
                cr.save(); cr.translate(px, ty - 70); cr.rotate(ang + math.pi / 2); ellipse(cr, 0, -45, 18, 45); fill_stroke(cr, SAGE, lw=4); cr.restore()
            cr.move_to(px - 34, ty - 75); cr.line_to(px + 34, ty - 75); cr.line_to(px + 26, ty); cr.line_to(px - 26, ty); cr.close_path(); fill_stroke(cr, CORAL, lw=5)
    elif kind == 'jars':
        for i, px in enumerate(xs):
            rrect(cr, px - 34, ty - 110, 68, 110, 16); fill_stroke(cr, [YELLOW, CORAL, RED_SOFT, SAGE_SOFT, YELLOW_SOFT, CORAL_SOFT][i], lw=5)
            rrect(cr, px - 30, ty - 134, 60, 26, 6); fill_stroke(cr, RED, lw=4)
            cr.rectangle(px - 24, ty - 80, 48, 34); fill_stroke(cr, WHITE, lw=3)
    else:  # clothes / bags
        for i, px in enumerate(xs):
            c = [CORAL, YELLOW, SAGE, RED, CORAL_SOFT, YELLOW_SOFT][i]
            rrect(cr, px - 36, ty - 90, 72, 90, 10); fill_stroke(cr, c, lw=5)
            cr.new_sub_path(); cr.arc(px, ty - 90, 22, math.pi, 0); cr.set_line_width(6); cr.set_source_rgba(*rgb(LINE)); cr.stroke()


# ---------- characters ----------
def person(cr, x, y, s, t, kind='vendor', mood='happy', pose='idle', hold=None, look=0.0, alpha=1.0):
    """Caricature with big head; feet at (x, y), scale s. kind vendor|organizer; mood happy|grin|shock|worried;
    pose idle|wave|cheer|phone|point|shock|clip; hold phone|clip|None."""
    v = kind == 'vendor'
    skin, top, bot = (SKIN_V, CORAL, YELLOW_SOFT) if v else (SKIN_O, SAGE, '#E8DCC8')
    bob = 6 * math.sin(t * 4.2) if pose != 'cheer' else 18 * abs(math.sin(t * 7))
    cr.save(); cr.translate(x, y - bob * s); cr.scale(s, s)
    # legs + shoes
    for lx in (-30, 30):
        cr.rectangle(lx - 20, -190, 40, 180); fill_stroke(cr, bot, lw=5)
        ellipse(cr, lx * 1.1, -8, 34, 16); fill_stroke(cr, RED if v else '#8A5A3C', lw=5)
    # torso
    cr.move_to(-78, -420); cr.curve_to(-90, -330, -110, -230, -112, -150 if v else -190)
    cr.line_to(112, -150 if v else -190); cr.curve_to(110, -230, 90, -330, 78, -420); cr.close_path(); fill_stroke(cr, top)
    if v:   # dupatta
        cr.move_to(-70, -418); cr.line_to(-40, -418); cr.line_to(95, -175); cr.line_to(60, -160); cr.close_path(); fill_stroke(cr, YELLOW, lw=4)
    else:   # lanyard + badge
        cr.set_source_rgba(*rgb(YELLOW)); cr.set_line_width(8); cr.move_to(-30, -418); cr.line_to(0, -320); cr.line_to(30, -418); cr.stroke()
        rrect(cr, -24, -330, 48, 60, 8); fill_stroke(cr, WHITE, lw=4)
    cr.rectangle(-20, -455, 40, 45); fill_stroke(cr, skin, lw=5)
    # head
    hy = -548
    if v: cr.arc(0, hy - 112, 44, 0, 2 * math.pi); fill_stroke(cr, HAIR, lw=5)
    ellipse(cr, 0, hy - 4, 104 if v else 98, 110 if v else 104); fill_stroke(cr, HAIR, lw=5)
    for ex in (-94, 94): cr.arc(ex, hy + 6, 18, 0, 2 * math.pi); fill_stroke(cr, skin, lw=5)
    ellipse(cr, 0, hy + 8, 92, 100); fill_stroke(cr, skin, lw=6)
    cr.save(); ellipse(cr, 0, hy + 8, 92, 100); cr.clip()
    ellipse(cr, 18 if v else 0, hy - 78, 128, 62); cr.set_source_rgba(*rgb(HAIR)); cr.fill(); cr.restore()
    if v:
        for ex in (-94, 94): cr.arc(ex, hy + 40, 11, 0, 2 * math.pi); fill_stroke(cr, YELLOW, lw=3)
    # face
    blink = (t % 3.3) < 0.12 and mood != 'shock'
    ery = 30 if mood == 'shock' else 23
    for ex in (-36, 36):
        if blink:
            cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(6); cr.move_to(ex - 16, hy + 2); cr.line_to(ex + 16, hy + 2); cr.stroke()
        else:
            ellipse(cr, ex, hy, 19, ery); fill_stroke(cr, WHITE, lw=5)
            pr = 7 if mood == 'shock' else 10
            cr.set_source_rgba(*rgb(LINE)); cr.arc(ex + look * 7, hy + 3, pr, 0, 2 * math.pi); cr.fill()
            cr.set_source_rgba(*rgb(WHITE)); cr.arc(ex + look * 7 + 3, hy - 1, 3, 0, 2 * math.pi); cr.fill()
        by = hy - 46 - (12 if mood == 'shock' else 0)
        tilt = (8 if ex < 0 else -8) if mood == 'worried' else 0
        cr.set_source_rgba(*rgb(HAIR)); cr.set_line_width(8); cr.move_to(ex - 18, by + tilt); cr.line_to(ex + 18, by - tilt); cr.stroke()
    cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(5); cr.move_to(-4, hy + 22); cr.curve_to(-12, hy + 38, 4, hy + 44, 10, hy + 38); cr.stroke()
    for ex in (-58, 58): cr.set_source_rgba(*rgb(CORAL, .5)); cr.arc(ex, hy + 42, 15, 0, 2 * math.pi); cr.fill()
    if not v:  # moustache + glasses
        cr.move_to(-36, hy + 56); cr.curve_to(-20, hy + 40, -4, hy + 46, 0, hy + 52); cr.curve_to(4, hy + 46, 20, hy + 40, 36, hy + 56)
        cr.curve_to(16, hy + 58, 4, hy + 58, 0, hy + 56); cr.curve_to(-4, hy + 58, -16, hy + 58, -36, hy + 56); cr.set_source_rgba(*rgb(HAIR)); cr.fill()
        cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(5)
        for ex in (-36, 36): cr.arc(ex, hy + 2, 30, 0, 2 * math.pi); cr.stroke()
        cr.move_to(-6, hy); cr.line_to(6, hy); cr.stroke()
    my = hy + 66
    if mood == 'shock':
        ellipse(cr, 0, my, 18, 26); fill_stroke(cr, '#8E3B3B', lw=5)
    elif mood == 'grin':
        cr.move_to(-38, my - 8); cr.curve_to(-30, my + 34, 30, my + 34, 38, my - 8); cr.close_path(); fill_stroke(cr, '#8E3B3B', lw=5)
        cr.move_to(-30, my - 4); cr.line_to(30, my - 4); cr.line_to(26, my + 6); cr.line_to(-26, my + 6); cr.close_path(); cr.set_source_rgba(*rgb(WHITE)); cr.fill()
    elif mood == 'worried':
        cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(6); cr.move_to(-24, my + 6); cr.curve_to(-10, my - 6, 10, my + 10, 24, my); cr.stroke()
    else:
        cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(6); cr.move_to(-30, my - 4); cr.curve_to(-14, my + 18, 14, my + 18, 30, my - 4); cr.stroke()
    # arms: angles from straight down, positive = outward
    w8 = math.sin(t * 9)
    P = {'idle': ((14, 20), (14, 20)), 'wave': ((14, 20), (150, 165 + 22 * w8)), 'cheer': ((150 + 8 * w8, 170), (150 - 8 * w8, 170)),
         'phone': ((14, 20), (25, 150)), 'point': ((14, 20), (88, 92)), 'shock': ((35, 165), (35, 165)), 'clip': ((25, 150), (14, 20)),
         'clipwave': ((25, 150), (150, 165 + 22 * w8))}[pose]
    hands = []
    for side, (ua, la) in zip((-1, 1), P):
        sx, sy = 76 * side, -400
        ex, ey = sx + 125 * math.sin(math.radians(ua)) * side, sy + 125 * math.cos(math.radians(ua))
        hx, hy2 = ex + 115 * math.sin(math.radians(la)) * side, ey + 115 * math.cos(math.radians(la))
        for wdt, col in ((48, LINE), (36, None)):
            cr.set_line_cap(cairo.LINE_CAP_ROUND); cr.set_line_width(wdt)
            cr.set_source_rgba(*rgb(LINE if col else top)); cr.move_to(sx, sy); cr.line_to(ex, ey); cr.stroke()
            cr.set_source_rgba(*rgb(LINE if col else skin)); cr.move_to(ex, ey); cr.line_to(hx, hy2); cr.stroke()
        cr.arc(hx, hy2, 24, 0, 2 * math.pi); fill_stroke(cr, skin, lw=5); hands.append((hx, hy2))
    cr.set_line_cap(cairo.LINE_CAP_BUTT)
    if hold == 'phone':
        hx, hy2 = hands[1]; cr.save(); cr.translate(hx - 10, hy2 - 70); cr.rotate(-.15)
        rrect(cr, -42, -70, 84, 150, 16); fill_stroke(cr, INK2, lw=5); rrect(cr, -32, -58, 64, 120, 8); cr.set_source_rgba(*rgb(YELLOW_SOFT)); cr.fill()
        cr.set_source_rgba(*rgb(RED)); cr.arc(0, -10, 14, 0, 2 * math.pi); cr.fill(); cr.restore()
        cr.arc(hx, hy2, 24, 0, 2 * math.pi); fill_stroke(cr, skin, lw=5)
    if hold == 'clip':
        hx, hy2 = hands[0]; cr.save(); cr.translate(hx + 20, hy2 - 80); cr.rotate(.12)
        rrect(cr, -70, -90, 140, 190, 12); fill_stroke(cr, '#E9B872', lw=5); cr.rectangle(-55, -70, 110, 155); fill_stroke(cr, WHITE, lw=3)
        rrect(cr, -30, -102, 60, 26, 8); fill_stroke(cr, INK2, lw=4)
        cr.set_source_rgba(*rgb(INK2, .5)); cr.set_line_width(6)
        for k in range(4): cr.move_to(-40, -40 + k * 32); cr.line_to(40, -40 + k * 32); cr.stroke()
        cr.restore(); cr.arc(hx, hy2, 24, 0, 2 * math.pi); fill_stroke(cr, skin, lw=5)
    cr.restore()
    return [(x + hx * s, y - bob * s + hy2 * s) for hx, hy2 in hands]

def spotu(cr, x, y, s, t, mood='happy', pose='idle', look=0.0, rays=None):
    """Spotu, StallSpot's mascot: a little market stall that walks to every market. Feet at (x, y), scale s (about 560 tall).
    mood happy|wow|think|sad|grin; pose idle|wave|cheer|point|hop. Never speaks: reacts, the narrator talks."""
    bob = 8 * math.sin(t * 4.5) if pose != 'cheer' else 22 * abs(math.sin(t * 7))
    cr.save(); cr.translate(x, y - bob * s); cr.scale(s, s)
    # legs + shoes
    for lx in (-60, 60):
        cr.set_line_cap(cairo.LINE_CAP_ROUND)
        for wd, col in ((34, LINE), (22, SAGE)): cr.set_line_width(wd); cr.set_source_rgba(*rgb(col)); cr.move_to(lx, -80); cr.line_to(lx, -24); cr.stroke()
        ellipse(cr, lx + 10, -14, 40, 18); fill_stroke(cr, RED, lw=5)
    # arms
    w8 = math.sin(t * 9)
    A = {'idle': (-25, 25), 'wave': (-25, 140 + 25 * w8), 'cheer': (-150 - 10 * w8, 150 + 10 * w8), 'point': (-25, 95), 'hop': (-120, 120)}[pose]
    if mood == 'think': A = (A[0], 150)
    for side, ang in zip((-1, 1), A):
        sx, sy = 150 * side, -230; a = math.radians(abs(ang)); hx, hy = sx + side * 120 * math.sin(a), sy + 120 * math.cos(a)
        if mood == 'think' and side == 1: hx, hy = 70, -150
        for wd, col in ((30, LINE), (18, SAGE)): cr.set_line_width(wd); cr.set_source_rgba(*rgb(col)); cr.move_to(sx, sy); cr.line_to(hx, hy); cr.stroke()
        cr.arc(hx, hy, 24, 0, 2 * math.pi); fill_stroke(cr, CREAM, lw=5)
    cr.set_line_cap(cairo.LINE_CAP_BUTT)
    # body = stall counter with a scalloped tablecloth
    rrect(cr, -150, -360, 300, 290, 46); fill_stroke(cr, YELLOW, lw=7)
    cr.save(); rrect(cr, -150, -360, 300, 290, 46); cr.clip()
    for i in range(6):
        cr.new_sub_path(); cr.arc(-125 + i * 50, -100, 25, 0, math.pi); cr.set_source_rgba(*rgb(YELLOW_DEEP, .55)); cr.fill()
    cr.rectangle(-150, -125, 300, 26); cr.set_source_rgba(*rgb(YELLOW_DEEP, .55)); cr.fill(); cr.restore()
    # posts + canopy hat (tilts with mood like eyebrows)
    tilt = {'wow': -.06, 'sad': .14, 'think': .08}.get(mood, 0) + (.04 * math.sin(t * 3) if pose == 'idle' else 0)
    for px in (-120, 120): cr.rectangle(px - 9, -430, 18, 80); fill_stroke(cr, '#E9B872', lw=4)
    cr.save(); cr.translate(0, -440 - (18 if mood == 'wow' else 0)); cr.rotate(tilt)
    n = 6; w0, w1 = 290, 370
    for i in range(n):
        xa, xb = -w0 / 2 + i * w0 / n, -w0 / 2 + (i + 1) * w0 / n; ya, yb = -w1 / 2 + i * w1 / n, -w1 / 2 + (i + 1) * w1 / n
        cr.move_to(xa, -70); cr.line_to(xb, -70); cr.line_to(yb, 10); cr.line_to(ya, 10); cr.close_path(); cr.set_source_rgba(*rgb(RED if i % 2 == 0 else WHITE)); cr.fill()
    for i in range(n):
        cr.new_sub_path(); cr.arc(-w1 / 2 + (i + .5) * w1 / n, 10, w1 / n / 2, 0, math.pi); cr.set_source_rgba(*rgb(RED if i % 2 == 0 else WHITE)); cr.fill_preserve(); cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(5); cr.stroke()
    cr.move_to(-w0 / 2, -70); cr.line_to(w0 / 2, -70); cr.line_to(w1 / 2, 10); cr.line_to(-w1 / 2, 10); cr.close_path(); cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(6); cr.stroke()
    # the logo's three yellow rays pop above the hat
    r = rays if rays is not None else (1.0 if mood in ('wow', 'grin') or pose == 'cheer' else 0.55)
    cr.set_line_cap(cairo.LINE_CAP_ROUND); cr.set_line_width(20); cr.set_source_rgba(*rgb(YELLOW))
    for a in (-32, 0, 32):
        aa = math.radians(a - 90); r0, r1 = 95, 95 + 70 * r
        cr.move_to(r0 * math.cos(aa), -60 + r0 * math.sin(aa) + 60); cr.line_to(r1 * math.cos(aa), -60 + r1 * math.sin(aa) + 60); cr.stroke()
    cr.set_line_cap(cairo.LINE_CAP_BUTT); cr.restore()
    # face on the counter
    ey = -255; blink = (t % 3.1) < 0.12 and mood not in ('wow',)
    for ex in (-58, 58):
        if blink:
            cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(7); cr.move_to(ex - 22, ey); cr.line_to(ex + 22, ey); cr.stroke(); continue
        ry = 50 if mood == 'wow' else 42
        ellipse(cr, ex, ey, 36, ry); fill_stroke(cr, WHITE, lw=6)
        lx, ly = (look * 10, -14) if mood == 'think' else (look * 10, 6)
        cr.set_source_rgba(*rgb(LINE)); cr.arc(ex + lx, ey + ly, 16 if mood != 'wow' else 12, 0, 2 * math.pi); cr.fill()
        cr.set_source_rgba(*rgb(WHITE)); cr.arc(ex + lx + 6, ey + ly - 6, 5, 0, 2 * math.pi); cr.fill()
    for ex in (-100, 100): cr.set_source_rgba(*rgb(CORAL, .6)); cr.arc(ex, -195, 18, 0, 2 * math.pi); cr.fill()
    my = -180
    if mood == 'wow': ellipse(cr, 0, my, 22, 28); fill_stroke(cr, '#8E3B3B', lw=5)
    elif mood == 'grin':
        cr.move_to(-46, my - 12); cr.curve_to(-36, my + 40, 36, my + 40, 46, my - 12); cr.close_path(); fill_stroke(cr, '#8E3B3B', lw=5)
        ellipse(cr, 0, my + 16, 18, 9); cr.set_source_rgba(*rgb(CORAL)); cr.fill()
    elif mood == 'sad': cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(7); cr.move_to(-30, my + 10); cr.curve_to(-12, my - 10, 12, my - 10, 30, my + 10); cr.stroke()
    elif mood == 'think': cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(7); cr.move_to(-20, my + 2); cr.line_to(22, my - 4); cr.stroke()
    else: cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(7); cr.move_to(-36, my - 6); cr.curve_to(-16, my + 20, 16, my + 20, 36, my - 6); cr.stroke()
    cr.restore()


def bubble(cr, x, y, text, a, tail=(0, 0), size=46, maxw=560, fill=WHITE):
    if a <= 0.01: return
    font(cr, size); lines = wrap(cr, text, maxw - 60); w = min(maxw, max(tw(cr, l) for l in lines) + 70); h = len(lines) * size * 1.2 + 50
    cr.save(); cr.translate(x, y); cr.scale(max(a, 1e-3), max(a, 1e-3))
    cr.move_to(-30, h / 2 - 10); cr.line_to(tail[0] - x, tail[1] - y); cr.line_to(30, h / 2 - 10); cr.close_path(); fill_stroke(cr, fill, lw=6)
    rrect(cr, -w / 2, -h / 2, w, h, 36); fill_stroke(cr, fill, lw=6)
    cr.set_source_rgba(*rgb(fill)); cr.rectangle(-34, h / 2 - 20, 68, 16); cr.fill()
    cr.set_source_rgba(*rgb(INK)); font(cr, size)
    for i, l in enumerate(lines): cr.move_to(-tw(cr, l) / 2, -h / 2 + 25 + size * (i + .95)); show(cr, l)
    cr.restore()

def stamp(cr, x, y, text, t, color=RED, rot=-12, size=130):
    a = clamp(t / 0.18); sc = 3 - 2 * ease(t / 0.18)
    if t < 0: return
    font(cr, size); w = tw(cr, text) + 90; h = size * 1.35
    cr.save(); cr.translate(x, y); cr.rotate(math.radians(rot)); cr.scale(max(sc, 1e-3), max(sc, 1e-3))
    cr.set_source_rgba(*rgb(WHITE, .85 * a)); rrect(cr, -w / 2, -h / 2, w, h, 26); cr.fill()
    cr.set_source_rgba(*rgb(color, a)); cr.set_line_width(14); rrect(cr, -w / 2, -h / 2, w, h, 26); cr.stroke()
    cr.set_line_width(4); rrect(cr, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, 16); cr.stroke()
    cr.move_to(-tw(cr, text) / 2, size * .36); show(cr, text); cr.restore()

def confetti(cr, t, n=90, seed=3, t0=0.0):
    if t < t0: return
    r = random.Random(seed); tt = t - t0; cols = [RED, YELLOW, SAGE, CORAL, YELLOW_DEEP]
    for i in range(n):
        x0 = r.uniform(80, W - 80); vx = r.uniform(-300, 300); vy = r.uniform(-1500, -700); rot = r.uniform(0, 6)
        x = x0 + vx * tt; y = 1300 + vy * tt + 1300 * tt * tt
        if y > H: continue
        cr.save(); cr.translate(x, y); cr.rotate(rot + tt * 8); cr.scale(1, abs(math.sin(tt * 6 + i)) + .2)
        cr.set_source_rgba(*rgb(cols[i % 5])); cr.rectangle(-10, -6, 20, 12); cr.fill(); cr.restore()

def check(cr, x, y, r, a, color=SAGE):
    if a <= 0: return
    cr.save(); cr.translate(x, y); cr.scale(max(a, 1e-3), max(a, 1e-3)); cr.new_path(); cr.arc(0, 0, r, 0, 2 * math.pi); fill_stroke(cr, color, lw=6)
    cr.set_source_rgba(*rgb(WHITE)); cr.set_line_width(r * .22); cr.set_line_cap(cairo.LINE_CAP_ROUND)
    cr.move_to(-r * .45, 0); cr.line_to(-r * .1, r * .35); cr.line_to(r * .5, -r * .35); cr.stroke(); cr.restore()

def headline(cr, s, t, y=420, size=78):
    if s.get('headline'): return rich_lines(cr, s['headline'], W / 2, y, size, W - 160, t, start=0.15)
    return y


# ---------- scenes: draw(cr, s, t, d) and sfx(s, d) -> [(time, name)] ----------
def sc_story(cr, s, t, d):
    background(cr, t, CREAM); bunting(cr, t)
    dy = (1 - bounce(t / 0.7)) * -900
    cr.save(); cr.translate(0, dy); stall(cr, W / 2, t, product=s.get('product', 'candles')); cr.restore()
    up = back((t - 0.45) / 0.45)
    cr.save(); cr.rectangle(0, 0, W, GROUND - 300); cr.clip()
    hands = person(cr, W / 2, GROUND - 30 + (1 - up) * 600, 0.95, t, mood=s.get('mood', 'happy'), pose='phone' if s.get('prop') == 'phone' else 'wave', hold=s.get('prop'))
    cr.restore()
    table(cr, W / 2, t, product=s.get('product', 'candles'), sign=s.get('sign'))
    if s.get('bubble'): bubble(cr, 600, 470, s['bubble'], back((t - 1.0) / 0.4), tail=(600, 690), maxw=640)
    brand_chip(cr, ease(t / .4))
    if not s.get('bubble'): headline(cr, s, t, y=440)

def fx_story(s, d): return [(0.0, 'whoosh'), (0.55, 'thud'), (0.6, 'pop'), (1.0, 'pop')]

def sc_twist(cr, s, t, d):
    shake = 14 * math.sin(t * 90) * max(0, 1 - (t - 0.55) / 0.25) if t > 0.55 else 0
    cr.save(); cr.translate(shake, 0)
    background(cr, t, CORAL_SOFT, WHITE)
    for i in range(14):   # shock lines
        a = 2 * math.pi * i / 14 + .1; r0 = 470 + 20 * math.sin(t * 20 + i)
        cr.move_to(W / 2 + r0 * math.cos(a), 960 + r0 * math.sin(a)); cr.line_to(W / 2 + (r0 + 110) * math.cos(a), 960 + (r0 + 110) * math.sin(a))
        cr.set_source_rgba(*rgb(RED, .5)); cr.set_line_width(10); cr.stroke()
    person(cr, W / 2, GROUND, 1.12, t, mood='shock' if t > 0.5 else 'happy', pose='shock' if t > 0.5 else 'idle')
    headline(cr, s, t, y=400)
    stamp(cr, W / 2, 1030, s.get('stamp', 'NOT YET!'), t - 0.5)
    cr.restore()

def fx_twist(s, d): return [(0.05, 'boing'), (0.5, 'stamp')]

def sc_steps(cr, s, t, d):
    """Vertical road of numbered stops on the left, label cards beside them, the vendor hops down the right side."""
    background(cr, t, YELLOW_SOFT, WHITE)
    steps = s['steps'][:4]; n = len(steps); y0 = 640 if n == 4 else 700; st = [(150, y0 + 200 * i) for i in range(n)]
    cr.set_line_cap(cairo.LINE_CAP_ROUND)
    for wdt, col in ((96, LINE), (82, '#F6E2B8')):
        cr.set_source_rgba(*rgb(col)); cr.set_line_width(wdt); cr.move_to(*st[0])
        for (ax, ay), (bx, by) in zip(st, st[1:]): cr.curve_to(ax + 70, ay + 70, bx - 70, by - 70, bx, by)
        cr.stroke()
    cr.set_source_rgba(*rgb(WHITE)); cr.set_line_width(8); cr.set_dash([22, 20]); cr.move_to(*st[0])
    for (ax, ay), (bx, by) in zip(st, st[1:]): cr.curve_to(ax + 70, ay + 70, bx - 70, by - 70, bx, by)
    cr.stroke(); cr.set_dash([]); cr.set_line_cap(cairo.LINE_CAP_BUTT)
    t0, t1 = 0.7, d - 0.9; seg = (t1 - t0) / max(n - 1, 1)
    for i, ((x, y), (title, detail)) in enumerate(zip(st, steps)):
        reach = t0 + seg * i; done = t >= reach - 0.05; last = i == n - 1
        a = 1 + 0.25 * math.sin(math.pi * clamp((t - reach + .05) / .3))
        cr.save(); cr.translate(x, y); cr.scale(max(a, 1e-3), max(a, 1e-3)); cr.new_path()
        cr.arc(0, 0, 50, 0, 2 * math.pi); fill_stroke(cr, (SAGE if last else RED) if done else WHITE, lw=6)
        text_c(cr, str(i + 1), 0, 20, 56, WHITE if done else INK); cr.restore()
        ca = ease((t - reach + 0.2) / 0.35) if i else ease((t - .2) / .35); cx, cw = 240, 580
        cr.save(); cr.translate((1 - ca) * 80, 0)
        rrect(cr, cx, y - 66, cw, 132, 28); fill_stroke(cr, YELLOW if (done and last) else WHITE, ca, lw=5)
        font(cr, 46); cr.set_source_rgba(*rgb(INK, ca)); cr.move_to(cx + 32, y - 6); show(cr, title)
        font(cr, 32, False); cr.set_source_rgba(*rgb(INK2, ca)); cr.move_to(cx + 32, y + 40); show(cr, detail); cr.restore()
    # vendor hops down the right-hand side, level with the current stop
    if t <= t0: py, hop, k = st[0][1], 0, 0
    else:
        k = min(int((t - t0) / seg), n - 1)
        if k >= n - 1: py, hop = st[-1][1], 0
        else:
            f = ease(((t - t0) - seg * k) / min(seg, .6)); py = st[k][1] + 200 * f; hop = math.sin(math.pi * f) * 90
    done = t >= t1
    person(cr, 950, py + 120 - hop, 0.34, t, mood='grin' if done else 'happy', pose='cheer' if done else 'idle', look=-1)
    headline(cr, s, t, y=420, size=74); brand_chip(cr)

def fx_steps(s, d):
    n = len(s['steps'][:4]); t0, t1 = 0.7, d - 0.9; seg = (t1 - t0) / max(n - 1, 1)
    return [(0.0, 'whoosh')] + [(t0 + seg * i - .05, 'ding' if i == n - 1 else 'pop') for i in range(n)] + [(t0 + seg * i + .1, 'hop') for i in range(n - 1)]

def sc_handoff(cr, s, t, d):
    background(cr, t, SAGE_SOFT, WHITE); bunting(cr, t)
    ok = t > 2.0
    ho = person(cr, 790, GROUND, 0.78, t, kind='organizer', pose='clipwave' if ok else 'clip', hold='clip', look=-1, mood='grin' if ok else 'happy')
    hv = person(cr, 290, GROUND, 0.78, t, pose='phone', hold='phone', look=1, mood='grin' if ok else 'happy')
    # proof card flies from her phone into his clipboard
    f = ease((t - 0.8) / 0.9); (x0, y0), (x1, y1) = (hv[1][0] - 10, hv[1][1] - 90), (ho[0][0] + 20, ho[0][1] - 80)
    fade = 1 - clamp((t - 1.7) / 0.25)
    if t > 0.6 and fade > 0:
        cx, cy = x0 + (x1 - x0) * f, y0 + (y1 - y0) * f - 420 * math.sin(math.pi * f); sc = (0.35 + 0.75 * math.sin(math.pi * f) + .35 * (1 - f)) * fade
        cr.save(); cr.translate(cx, cy); cr.rotate(-.2 + .4 * f); cr.scale(max(sc, 1e-3), max(sc, 1e-3))
        lines = s.get('card', ['Payment proof']); font(cr, 44); w = max(tw(cr, l) for l in lines) + 80; h = 70 + 56 * len(lines)
        rrect(cr, -w / 2, -h / 2, w, h, 24); fill_stroke(cr, WHITE, lw=6)
        cr.set_source_rgba(*rgb(RED)); rrect(cr, -w / 2, -h / 2, w, 22, 11); cr.fill()
        for i, l in enumerate(lines): text_c(cr, l, 0, -h / 2 + 80 + 56 * i, 44 if i == 0 else 36, INK if i == 0 else INK2, bold=i == 0)
        cr.restore()
    check(cr, 790, 720, 66, back((t - 2.0) / 0.4))
    headline(cr, s, t, y=420, size=74); brand_chip(cr)

def fx_handoff(s, d): return [(0.75, 'whoosh'), (1.7, 'pop'), (2.0, 'ding')]

def sc_win(cr, s, t, d):
    background(cr, t, YELLOW, YELLOW_SOFT); bunting(cr, t)
    stall(cr, W / 2, t, product=s.get('product', 'candles'), lights=True)
    cr.save(); cr.rectangle(0, 0, W, GROUND - 300); cr.clip()
    person(cr, W / 2, GROUND - 30, 0.95, t, mood='grin', pose='cheer'); cr.restore()
    table(cr, W / 2, t, product=s.get('product', 'candles'), sign=s.get('sign'))
    stamp(cr, W / 2, 560, s.get('badge', 'CONFIRMED'), t - 0.45, color=SAGE, rot=-8, size=96)
    if s.get('spotu'): spotu(cr, 960 if s['spotu'] == 'right' else 120, GROUND + 10, 0.38, t, mood='wow', pose='cheer')
    confetti(cr, t, t0=0.5)
    headline(cr, s, t, y=410, size=76); brand_chip(cr)

def fx_win(s, d): return [(0.45, 'stamp'), (0.55, 'tada')]

def sc_board(cr, s, t, d):
    background(cr, t, CREAM); bunting(cr, t)
    y = headline(cr, s, t, y=400, size=72)
    rows = s['rows'][:4]; bx, bw = 330, 700; by = max(y + 10, 560); rh = 170; bh = rh * len(rows) + 60
    a = back((t - 0.2) / 0.5)
    cr.save(); cr.translate(bx + bw / 2, by + bh / 2); cr.scale(max(a, 1e-3), max(a, 1e-3)); cr.translate(-(bx + bw / 2), -(by + bh / 2))
    for px in (bx + 120, bx + bw - 120): cr.rectangle(px - 12, by + bh - 20, 24, GROUND - by - bh + 10); fill_stroke(cr, '#E9B872', lw=5)
    rrect(cr, bx, by, bw, bh, 34); fill_stroke(cr, WHITE, lw=7); cr.restore()
    for i, (title, detail) in enumerate(rows):
        rt = s.get('_rowt', [0.6 + 0.35 * j for j in range(len(rows))])[i]; ra = ease((t - rt) / 0.45); yy = by + 40 + i * rh
        cr.save(); cr.translate(40 * (1 - ra), 0)
        cr.set_source_rgba(*rgb([RED, SAGE, CORAL, YELLOW_DEEP][i % 4], ra)); cr.arc(bx + 60, yy + 55, 18, 0, 2 * math.pi); cr.fill()
        font(cr, 44); cr.set_source_rgba(*rgb(INK, ra)); cr.move_to(bx + 100, yy + 62); show(cr, title)
        font(cr, 32, False); cr.set_source_rgba(*rgb(INK2, ra)); cr.move_to(bx + 100, yy + 110); show(cr, detail); cr.restore()
    if s.get('host') == 'organizer': person(cr, 180, GROUND, 0.62, t, kind='organizer', pose='point', look=1, mood='happy')
    else: spotu(cr, 170, GROUND, 0.5, t, mood='grin', pose='point', look=1)
    if s.get('note'): text_c(cr, s['note'], W / 2, GROUND + 0, 30, INK2, .9 * ease((t - 1) / .4), bold=False)
    brand_chip(cr)

def fx_board(s, d): return [(0.2, 'whoosh')] + [(rt, 'pop') for rt in s.get('_rowt', [0.6 + 0.35 * i for i in range(4)])[:len(s['rows'][:4])]]

def sc_stat(cr, s, t, d):
    background(cr, t, CORAL_SOFT, WHITE); bunting(cr, t)
    headline(cr, s, t, y=400, size=72)
    a = back((t - 0.3) / 0.5); cx, cy = 600, 830
    cr.save(); cr.translate(cx, cy); cr.rotate(t * .3); cr.scale(max(a, 1e-3), max(a, 1e-3))
    for i in range(24):
        r = 300 if i % 2 == 0 else 250; ang = 2 * math.pi * i / 24
        (cr.move_to if i == 0 else cr.line_to)(r * math.cos(ang), r * math.sin(ang))
    cr.close_path(); fill_stroke(cr, YELLOW, lw=7); cr.restore()
    num = str(s['number']); p = ease((t - 0.3) / 1.2)
    shown = str(round(int(num) * p)) if num.isdigit() else num
    text_c(cr, shown, cx, cy + 70, 210, RED, clamp(a))
    font(cr, 50); lines = wrap(cr, s['label'], 760)
    for i, l in enumerate(lines): text_c(cr, l, cx, 1180 + 62 * i, 50, INK, ease((t - .8) / .4))
    person(cr, 170, GROUND, 0.55, t, pose='point', look=1, mood='grin')
    if s.get('note'): text_c(cr, s['note'], W / 2, GROUND + 0, 30, INK2, .9 * ease((t - 1) / .4), bold=False)
    brand_chip(cr)

def fx_stat(s, d): return [(0.3, 'pop'), (1.5, 'ding')]

_logo = None
def logo_surface():
    global _logo
    if _logo is None:
        from PIL import Image
        im = Image.open(LOGO).convert('RGBA'); im = im.resize((700, round(700 * im.height / im.width)), Image.LANCZOS)
        r, g, b, a = im.split(); data = bytearray(Image.merge('RGBA', (b, g, r, a)).tobytes())
        _logo = cairo.ImageSurface.create_for_data(data, cairo.FORMAT_ARGB32, im.width, im.height, im.width * 4), data
    return _logo[0]

def sc_cta(cr, s, t, d):
    background(cr, t, CREAM, YELLOW_SOFT); bunting(cr, t)
    lg = logo_surface(); cw, ch = lg.get_width() + 60, lg.get_height() + 60; a = back(t / 0.5)
    cr.save(); cr.translate(W / 2, 470); cr.scale(max(a, 1e-3), max(a, 1e-3)); rrect(cr, -cw / 2, -ch / 2, cw, ch, 40); fill_stroke(cr, '#F7F7F7', lw=6)
    cr.set_source_surface(lg, -cw / 2 + 30, -ch / 2 + 30); cr.paint(); cr.restore()
    y = rich_lines(cr, s['line'], W / 2, 720, 62, W - 160, t, start=0.4)
    b = back((t - 0.9) / 0.4); pw = 560
    cr.save(); cr.translate(W / 2, y + 60); cr.scale(max(b, 1e-3), max(b, 1e-3)); rrect(cr, -pw / 2, -60, pw, 120, 60); fill_stroke(cr, YELLOW, lw=6)
    text_c(cr, s['url'], 0, 18, 54, INK); cr.restore()
    if s.get('next'):
        c = back((t - 1.4) / 0.4); font(cr, 40); nw = tw(cr, s['next']) + 70
        cr.save(); cr.translate(W / 2, y + 200); cr.scale(max(c, 1e-3), max(c, 1e-3)); rrect(cr, -nw / 2, -42, nw, 84, 42); fill_stroke(cr, CORAL, lw=5)
        cr.set_source_rgba(*rgb(WHITE)); cr.move_to(-nw / 2 + 35, 14); show(cr, s['next']); cr.restore()
    else: text_c(cr, 'Discover. Book. Grow.', W / 2, y + 200, 44, RED, ease((t - 1.2) / .4))
    spotu(cr, W / 2, GROUND, 0.42 if not s.get('next') else 0.5, t + .7, mood='grin', pose='wave')
    if not s.get('next'):
        person(cr, 190, GROUND, 0.52, t, pose='wave', look=1, mood='grin')
        person(cr, 890, GROUND, 0.52, t + 1.3, kind='organizer', pose='wave', look=-1, mood='grin')

def fx_cta(s, d): return [(0.0, 'whoosh'), (0.1, 'pop'), (0.95, 'ding')]

def sc_title(cr, s, t, d):
    """Series title card: big title, subtitle, a DAY badge and Spotu."""
    background(cr, t, YELLOW_SOFT, WHITE); bunting(cr, t)
    y = rich_lines(cr, s['title'], W / 2, 520, 128, W - 140, t, start=0.2)
    if s.get('subtitle'): rich_lines(cr, s['subtitle'], W / 2, y + 10, 52, W - 200, t, color=INK2, start=0.9)
    if s.get('day'):
        a = back((t - 1.6) / 0.45)
        cr.save(); cr.translate(250, 960); cr.rotate(-.15); cr.scale(max(a, 1e-3), max(a, 1e-3))
        for i in range(20):
            r = 140 if i % 2 == 0 else 118; ang = 2 * math.pi * i / 20
            (cr.move_to if i == 0 else cr.line_to)(r * math.cos(ang), r * math.sin(ang))
        cr.close_path(); fill_stroke(cr, RED, lw=6)
        text_c(cr, 'DAY', 0, -22, 40, WHITE); text_c(cr, str(s['day']), 0, 62, 96, WHITE)
        if s.get('of'): text_c(cr, f"of {s['of']}", 0, 102, 28, YELLOW_SOFT, bold=False)
        cr.restore()
    up = back((t - 0.5) / 0.5)
    spotu(cr, 700, GROUND + (1 - up) * 700, 0.78, t, mood='wow' if t < 2.5 else 'grin', pose='cheer' if t < 2.5 else 'wave')

def fx_title(s, d): return [(0.1, 'whoosh'), (0.55, 'boing'), (1.6, 'stamp'), (1.7, 'tada')]

def sc_home(cr, s, t, d):
    """Diya at home at her worktable (before she has a stall)."""
    background(cr, t, CORAL_SOFT, WHITE)
    rrect(cr, 70, 560, 280, 300, 20); fill_stroke(cr, WHITE, lw=7)          # window
    rrect(cr, 88, 578, 244, 264, 12); cr.set_source_rgba(*rgb(YELLOW_SOFT)); cr.fill()
    cr.set_source_rgba(*rgb(YELLOW)); cr.arc(260, 660, 40, 0, 2 * math.pi); cr.fill()
    cr.set_source_rgba(*rgb(LINE)); cr.set_line_width(7); cr.move_to(210, 578); cr.line_to(210, 842); cr.move_to(88, 710); cr.line_to(332, 710); cr.stroke()
    up = ease((t - 0.2) / 0.5)
    cr.save(); cr.rectangle(0, 0, W, GROUND - 300); cr.clip()
    person(cr, W / 2 + 40, GROUND - 30 + (1 - up) * 500, 0.95, t, mood=s.get('mood', 'happy'), pose='phone' if s.get('prop') == 'phone' else 'idle', hold=s.get('prop'), look=s.get('look', 0)); cr.restore()
    products(cr, W / 2 + 40, GROUND - 300, 640, t, s.get('product', 'candles'))
    cr.rectangle(W / 2 + 40 - 360, GROUND - 300, 720, 40); fill_stroke(cr, '#E9B872', lw=5)
    for lx in (W / 2 + 40 - 320, W / 2 + 40 + 300): cr.rectangle(lx, GROUND - 260, 24, 250); fill_stroke(cr, '#E9B872', lw=5)
    if s.get('bubble'): bubble(cr, 760, 520, s['bubble'], back((t - 1.0) / 0.4), tail=(640, 700), maxw=560)
    elif s.get('headline'): headline(cr, s, t, y=420, size=74)
    brand_chip(cr)

def fx_home(s, d): return [(0.2, 'whoosh'), (1.0, 'pop')] if s.get('bubble') else [(0.2, 'whoosh')]

def bulb(cr, x, y, a, t):
    if a <= 0.01: return
    cr.save(); cr.translate(x, y); cr.scale(max(a, 1e-3), max(a, 1e-3))
    cr.set_line_cap(cairo.LINE_CAP_ROUND); cr.set_source_rgba(*rgb(YELLOW_DEEP)); cr.set_line_width(12)
    for i in range(8):
        ang = 2 * math.pi * i / 8 + t * .5; r0 = 110 + 8 * math.sin(t * 8)
        cr.move_to(r0 * math.cos(ang), r0 * math.sin(ang)); cr.line_to((r0 + 40) * math.cos(ang), (r0 + 40) * math.sin(ang)); cr.stroke()
    cr.set_line_cap(cairo.LINE_CAP_BUTT); cr.new_path(); cr.arc(0, 0, 80, 0, 2 * math.pi); fill_stroke(cr, YELLOW, lw=7)
    rrect(cr, -40, 70, 80, 50, 10); fill_stroke(cr, INK2, lw=5); cr.restore()

def sc_spotu(cr, s, t, d):
    """Spotu takes centre stage: an idea, a reaction or a lesson headline."""
    background(cr, t, YELLOW_SOFT, WHITE); bunting(cr, t)
    headline(cr, s, t, y=420, size=76)
    up = back((t - 0.2) / 0.55)
    spotu(cr, W / 2 - (60 if s.get('idea') else 0), GROUND + (1 - up) * 800, 1.05, t, mood=s.get('mood', 'wow'), pose=s.get('pose', 'cheer'))
    if s.get('idea'): bulb(cr, 860, 760, back((t - 0.9) / 0.4), t)

def fx_spotu(s, d): return [(0.2, 'boing'), (0.9, 'ding')] if s.get('idea') else [(0.2, 'boing')]

def sc_task(cr, s, t, d):
    """Homework card: 'Today's task' on a notepad, Spotu pointing at it."""
    background(cr, t, SAGE_SOFT, WHITE); bunting(cr, t)
    a = back((t - 0.2) / 0.5); x0, y0, w, h = 90, 470, 800, 660
    cr.save(); cr.translate(x0 + w / 2, y0 + h / 2); cr.rotate(-.025); cr.scale(max(a, 1e-3), max(a, 1e-3)); cr.translate(-(x0 + w / 2), -(y0 + h / 2))
    rrect(cr, x0, y0, w, h, 28); fill_stroke(cr, WHITE, lw=7)
    cr.set_source_rgba(*rgb(CORAL_SOFT)); cr.set_line_width(3)
    for i in range(9): cr.move_to(x0 + 30, y0 + 170 + 56 * i); cr.line_to(x0 + w - 30, y0 + 170 + 56 * i); cr.stroke()
    cr.set_source_rgba(*rgb(RED, .5)); cr.move_to(x0 + 90, y0 + 20); cr.line_to(x0 + 90, y0 + h - 20); cr.stroke()
    for i in range(5): cr.new_path(); cr.arc(x0 + 160 + i * 130, y0, 16, 0, 2 * math.pi); fill_stroke(cr, SAGE_SOFT, lw=5)
    font(cr, 64); cr.set_source_rgba(*rgb(RED)); cr.move_to(x0 + 120, y0 + 120); show(cr, s.get('heading', "Today's task"))
    font(cr, 46); yy = y0 + 215
    for line in wrap(cr, s['body'], w - 170): cr.set_source_rgba(*rgb(INK)); cr.move_to(x0 + 120, yy); show(cr, line); yy += 58
    cr.restore()
    for i, item in enumerate(s.get('items', [])[:3]):
        ia = ease((t - 1.2 - 0.5 * i) / 0.4); iy = y0 + 330 + 90 * i + (58 * (len(wrap(cr, s['body'], w - 170)) - 2))
        cr.save(); cr.translate(0, 20 * (1 - ia))
        rrect(cr, x0 + 120, iy - 40, 48, 48, 10); fill_stroke(cr, WHITE, ia, lw=5)
        font(cr, 44, False); cr.set_source_rgba(*rgb(INK2, ia)); cr.move_to(x0 + 190, iy); show(cr, item); cr.restore()
    spotu(cr, 930, GROUND, 0.44, t, mood='grin', pose='wave')

def fx_task(s, d): return [(0.2, 'whoosh'), (0.7, 'pop')] + [(1.2 + 0.5 * i, 'hop') for i in range(len(s.get('items', [])[:3]))]

SCENES = {'story': (sc_story, fx_story), 'twist': (sc_twist, fx_twist), 'steps': (sc_steps, fx_steps), 'handoff': (sc_handoff, fx_handoff),
          'win': (sc_win, fx_win), 'board': (sc_board, fx_board), 'stat': (sc_stat, fx_stat), 'cta': (sc_cta, fx_cta), 'title': (sc_title, fx_title), 'home': (sc_home, fx_home),
          'spotu': (sc_spotu, fx_spotu), 'task': (sc_task, fx_task)}


# ---------- captions + transitions ----------
def chunks(text, maxw=3):
    words = text.split(); out, cur = [], []
    for w in words:
        cur.append(w)
        if len(cur) >= maxw or w[-1] in '.,!?:;': out.append(cur); cur = []
    if cur: out.append(cur)
    return out

def caption_timeline(s):
    """[(words, start, end)] for the scene: chunks laid out inside each spoken sentence's real time span."""
    if '_tl' in s: return s['_tl']
    segs = s.get('_segs') or []; sents = sentences(s.get('vo', '').replace('*', ''))
    if len(sents) != len(segs): sents, segs = [' '.join(sents)], [(0, s.get('_vo', 0))]
    tl = []
    for sent, (a, b) in zip(sents, segs):
        ch = chunks(sent); total = sum(len(' '.join(c)) for c in ch) or 1; acc = 0
        for c in ch:
            L = len(' '.join(c)); tl.append((c, a + acc / total * (b - a), a + (acc + L) / total * (b - a))); acc += L
    s['_tl'] = tl; return tl

def captions(cr, s, t, vo_start, vo_dur):
    if not s.get('vo') or vo_dur <= 0: return
    tt = t - vo_start; tl = caption_timeline(s)
    if tt < -0.1 or tt > vo_dur + 0.6: return
    for j, (words, a, b) in enumerate(tl):
        nxt = tl[j + 1][1] if j + 1 < len(tl) else vo_dur + 0.6
        if a - 0.05 <= tt < nxt:
            ww = sum(len(w) for w in words) or 1
            font(cr, 56); line = ' '.join(words); w = tw(cr, line) + 70; y = 1475
            pa = back((tt - a + .05) / 0.2)
            cr.save(); cr.translate(W / 2, y); cr.scale(.9 + .1 * pa, .9 + .1 * pa)
            rrect(cr, -w / 2, -54, w, 100, 30); fill_stroke(cr, WHITE, lw=5)
            x = -w / 2 + 35; cum = 0
            for wd in words:
                wa = a + cum / ww * (b - a); cum += len(wd)
                cr.set_source_rgba(*rgb(RED if wa <= tt < a + cum / ww * (b - a) else INK)); cr.move_to(x, 19); show(cr, wd); x += tw(cr, wd + ' ')
            cr.restore(); return

def wipe(cr, t, d, color):
    k = 0.4
    if t < k: r = (1 - ease(t / k)) * 1200
    elif t > d - k: r = ease((t - (d - k)) / k) * 1200
    else: return
    if r > 1: cr.set_source_rgba(*rgb(color)); cr.arc(W / 2, H / 2, r, 0, 2 * math.pi); cr.fill()


# ---------- audio ----------
def kokoro():
    from kokoro_onnx import Kokoro
    for d in (os.environ.get('KOKORO_DIR', ''), os.path.expanduser('~/kokoro'), '/home/claude/tts'):
        if d and os.path.exists(os.path.join(d, 'kokoro-v1.0.onnx')):
            return Kokoro(os.path.join(d, 'kokoro-v1.0.onnx'), os.path.join(d, 'voices-v1.0.bin'))
    raise SystemExit('Kokoro model files not found: set KOKORO_DIR (see docstring)')

import re
PAUSE = 0.55   # silence between sentences, so each idea lands

def sentences(text): return [x for x in re.split(r'(?<=[.!?])\s+', text.strip()) if x]

def voice_style(k, voice):
    """'hm_omega' or a blend like 'hm_omega:0.7+am_michael:0.3' (Indian male base, clearer diction)."""
    if '+' not in voice and ':' not in voice: return voice
    st = None
    for part in voice.split('+'):
        name, w = (part.split(':') + ['1'])[:2]; v = k.get_voice_style(name.strip()) * float(w)
        st = v if st is None else st + v
    return st

def voiceovers(scenes, voice, speed):
    """Returns per scene (audio, [(start, end) per sentence]) at 44.1 kHz, sentence by sentence with pauses."""
    k = None; out = []
    for s in scenes:
        text = s.get('say') or s.get('vo', '').replace('*', '')
        if not text: out.append((np.zeros(0, np.float32), [])); continue
        k = k or kokoro(); style = voice_style(k, voice); parts, segs, t = [], [], 0.0
        for sent in sentences(text):
            a, sr = k.create(sent, voice=style, speed=speed, lang='en-us')
            a = np.interp(np.arange(0, len(a) * SR / sr) * sr / SR, np.arange(len(a)), a)
            nz = np.where(np.abs(a) > 0.01)[0]; a = a[max(nz[0] - 600, 0): nz[-1] + 1500] if len(nz) else a
            segs.append((t, t + len(a) / SR)); parts += [a, np.zeros(int(PAUSE * SR))]; t += len(a) / SR + PAUSE
        out.append((np.concatenate(parts[:-1]).astype(np.float32), segs))
    return out

def env(n, rate): return np.exp(-np.arange(n) / SR * rate)
def tone(f, dur, rate, h=()):
    t = np.arange(int(dur * SR)) / SR; y = np.sin(2 * np.pi * f * t)
    for m, g in h: y += g * np.sin(2 * np.pi * f * m * t)
    return y * env(len(t), rate)
def noise(dur, seed=0): return np.random.default_rng(seed).uniform(-1, 1, int(dur * SR))
def hp(x, k=6): return x - np.convolve(x, np.ones(k) / k, 'same')
def lp(x, k=6): return np.convolve(x, np.ones(k) / k, 'same')
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def add(buf, x, at, g=1.0):
    i = int(at * SR)
    if i >= len(buf) or i < 0: return
    n = min(len(x), len(buf) - i); buf[i:i + n] += g * x[:n]

def music(total, bpm=112):
    """Original upbeat loop: tabla-style hits, marimba arpeggios on C-G-Am-F, soft bass, shaker and claps."""
    buf = np.zeros(int((total + 1) * SR)); beat = 60 / bpm; bar = 4 * beat
    chords = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]]; roots = [36, 31, 33, 29]
    arp = [0, 1, 2, 1, 0, 2, 1, 2]; hook = [72, 74, 76, 79, 76, 74, 72, 69]
    nb = int(total / bar) + 1
    for b in range(nb):
        t0 = b * bar; c = chords[b % 4]
        for i in range(8):
            n = c[arp[i]] + 12; add(buf, tone(midi(n), .4, 9, ((4, .25), (10, .05))), t0 + i * beat / 2, .16)
        if b % 2 == 1:
            for i, n in enumerate(hook[:4] if b % 4 == 1 else hook[4:]):
                add(buf, tone(midi(n), .5, 6, ((2, .2), (3, .08))), t0 + i * beat, .13)
        for at in (0, 1.5, 2):
            add(buf, tone(midi(roots[b % 4]), .5, 5, ((2, .3),)), t0 + at * beat, .30)
        for at in (0, 2.5):   # dha (low, bendy)
            n = int(.35 * SR); tt = np.arange(n) / SR; f = 110 + 70 * np.exp(-tt * 25)
            add(buf, np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 9), t0 + at * beat, .45)
        for at in (1, 1.5, 3, 3.5):   # na (ringing high)
            add(buf, tone(520, .25, 22, ((2.7, .4), (4.1, .2))), t0 + at * beat, .14)
        for i in range(8): add(buf, hp(noise(.06, b * 8 + i)) * env(int(.06 * SR), 60), t0 + i * beat / 2, .05 if i % 2 == 0 else .09)
        for at in (1, 3): add(buf, lp(hp(noise(.12, b + 99), 3), 2) * env(int(.12 * SR), 35), t0 + at * beat, .12)
    fade = int(1.2 * SR); buf[int(total * SR) - fade:int(total * SR)] *= np.linspace(1, 0, fade); buf[int(total * SR):] = 0
    return buf

def sfx(name):
    if name == 'pop':
        n = int(.12 * SR); tt = np.arange(n) / SR; return np.sin(2 * np.pi * np.cumsum(400 + 2600 * tt / .12) / SR) * env(n, 30) * .8
    if name == 'hop':
        n = int(.18 * SR); tt = np.arange(n) / SR; return np.sin(2 * np.pi * np.cumsum(300 + 900 * tt / .18) / SR) * env(n, 14) * .4
    if name == 'whoosh':
        n = int(.45 * SR); x = lp(noise(.45, 7), 4); e = np.sin(np.pi * np.arange(n) / n) ** 2; return x * e * .5
    if name == 'thud': return tone(70, .3, 14) * .9 + lp(noise(.3, 3), 20) * env(int(.3 * SR), 30) * .5
    if name == 'stamp': return tone(60, .35, 12) * 1.0 + lp(noise(.35, 5), 3) * env(int(.35 * SR), 22) * .8
    if name == 'boing':
        n = int(.5 * SR); tt = np.arange(n) / SR; f = 180 + 120 * np.sin(2 * np.pi * 9 * tt) * np.exp(-tt * 4)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 5) * .6
    if name == 'ding':
        a = tone(1568, .9, 4, ((2.0, .3),)); add(a, tone(2093, .8, 4), .08, .6); return a * .35
    if name == 'tada':
        out = np.zeros(int(1.2 * SR))
        for i, m in enumerate([72, 76, 79, 84]): add(out, tone(midi(m), .9, 4, ((2, .3), (3, .1))), i * .07, .3)
        add(out, hp(noise(.5, 11)) * env(int(.5 * SR), 6), 0, .15); return out
    raise ValueError(name)


# ---------- render ----------
LEAD, TAIL = 0.6, 1.1

def plan(spec):
    scenes = spec['scenes']
    if '--stills' in sys.argv:
        vos = []
        for s in scenes:   # fake timing: ~2.4 words a second, for layout checks only
            segs, t = [], 0.0
            for x in sentences(s.get('vo', 'x')): n = len(x.split()) / 2.4; segs.append((t, t + n)); t += n + PAUSE
            vos.append((np.zeros(int(max(t - PAUSE, 0.1) * SR), np.float32), segs))
    else: vos = voiceovers(scenes, spec.get('voice', 'hm_omega:0.7+am_michael:0.3'), spec.get('speed', 0.88))
    durs = []
    for s, (v, segs) in zip(scenes, vos):
        s['_vo'] = len(v) / SR; s['_segs'] = segs
        n = len(s.get('rows', s.get('steps', [])))
        if n:   # list items appear as they're spoken: item i with sentence i+1 (sentence 0 introduces the list)
            starts = [LEAD + a for a, _ in segs]
            s['_rowt'] = [starts[i + 1] if i + 1 < len(starts) else LEAD + s['_vo'] * (i + 1) / (n + 1) for i in range(n)]
        durs.append(max(float(s.get('seconds', 0)), LEAD + len(v) / SR + TAIL, 3.0))
    vos = [v for v, _ in vos]
    return scenes, vos, durs

def draw_frame(cr, s, t, d, vo_dur, idx):
    SCENES[s['type']][0](cr, s, t, d)
    captions(cr, s, t, LEAD, vo_dur)
    wipe(cr, t, d, [CORAL, YELLOW, SAGE_SOFT][idx % 3] if s['type'] != 'win' else CORAL)

def main():
    spec_path, out = sys.argv[1], sys.argv[2]
    spec = json.load(open(spec_path)); scenes, vos, durs = plan(spec)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); cr = cairo.Context(surf)
    if '--stills' in sys.argv:
        d = sys.argv[sys.argv.index('--stills') + 1]; os.makedirs(d, exist_ok=True)
        for i, s in enumerate(scenes):
            draw_frame(cr, s, durs[i] - 0.6, durs[i], s['_vo'], i); surf.write_to_png(os.path.join(d, f'{i:02d}-{s["type"]}.png'))
        return
    total = sum(durs); work = tempfile.mkdtemp(prefix='reel-')
    # audio
    voice = np.zeros(int((total + 1) * SR)); fx = np.zeros_like(voice); duck = np.zeros_like(voice); t0 = 0
    for s, v, d in zip(scenes, vos, durs):
        add(voice, v, t0 + LEAD); i0, i1 = int((t0 + LEAD) * SR), int((t0 + LEAD) * SR + len(v)); duck[i0:i1] = 1
        for at, name in SCENES[s['type']][1](s, d): add(fx, sfx(name), t0 + at)
        add(fx, sfx('whoosh'), t0 + d - 0.3, .6); t0 += d
    k = int(.2 * SR); duck = np.convolve(duck, np.ones(k) / k, 'same')
    mix = music(total) * (0.55 - 0.38 * duck) + voice * 1.0 + fx * 0.45
    mix = mix[:int(total * SR)]; mix = mix / max(1e-6, np.abs(mix).max()) * 0.9
    import soundfile as sf
    wav = os.path.join(work, 'mix.wav'); sf.write(wav, np.stack([mix, mix], 1), SR)
    # video
    vid = os.path.join(work, 'v.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', vid], stdin=subprocess.PIPE)
    for i, (s, v, d) in enumerate(zip(scenes, vos, durs)):
        for f in range(round(d * FPS)):
            draw_frame(cr, s, f / FPS, d, len(v) / SR, i); surf.flush(); ff.stdin.write(bytes(surf.get_data()))
    ff.stdin.close()
    if ff.wait() != 0: raise SystemExit('ffmpeg video encode failed')
    tmp = out[:-4] + '.part.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', vid, '-i', wav, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '44100',
                    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp], check=True)
    os.replace(tmp, out); print(out, f'{total:.1f}s', ' '.join(f'{d:.1f}' for d in durs))


if __name__ == '__main__':
    main()
