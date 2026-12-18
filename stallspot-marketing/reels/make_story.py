"""StallSpot story reels: short documentary-style stories about markets, events and brands.

Usage:  python3 make_story.py spec.json out.mp4 [--stills DIR] [--offline]
        --offline uses the built-in voice even when the spec asks for ElevenLabs.
        --stills writes one PNG per scene (at 80% of the scene) to check layout before the full render.

Look: warm dark "archive desk", real photos with slow push-ins (free-licence or sent to us by the brand/organiser, never
taken from social media without permission), photos as prints, typewriter notes, word-by-word captions
(*word* = yellow, _word_ = italic serif), a poll card and a follow card. Voice and sound effects reuse make_reel.py;
the music bed and hits are original and made here.

Spec: {"series", "voice", "speed", "lang" ("en-us" or "hi": then "say" is Devanagari, "vo" the Hinglish captions), "caption", "source",
       "photos": {"key": {"url": "https://images.unsplash.com/photo-...", "credit": "Name / Unsplash"}},
       "scenes": [{"type": ..., "vo": "...", "say"?: "...", "label"?: "TOP TEXT", "kicker"?: "small line"}, ...]}
  title  {photo, kicker, top, mid, big}           hook: photo + headline block
  photo  {photo, zoom?: in|out}                    full-bleed photo
  print  {photo, tilt?}                            photo as a print on the desk
  type   {lines, strike?: [i], stamp?}             typewriter note on paper
  equals {left, right, note?}                      LEFT = RIGHT
  stat   {a, a_label, b, b_label}                  number then and now
  poll   {question, options: [x, y]}               comment prompt
  end    {photo, top, mid, did, follow, note}      closing card
"""
import json, math, os, subprocess, sys, tempfile, hashlib, urllib.request, urllib.error, io
import numpy as np
import cairocffi as cairo
from PIL import Image, ImageEnhance
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_reel as R

W, H, FPS, SR = 1080, 1920, 30, 44100
HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, '..', '..', 'stallspot-web', 'public', 'brand', 'stallspot-logo-dark.png')
CACHE = os.path.expanduser('~/.cache/stallspot-photos')
DISPLAY, SERIF, TYPE, SANS = 'Unbounded', 'Instrument Serif', 'Special Elite', 'Poppins'
CREAM, YELLOW, RED, INK, PAPER = '#F4EDE1', '#FECF03', '#DE252D', '#1B1510', '#EFE6D5'
LEAD, TAIL = 0.35, 0.25
CAP_Y = 1330


def rgb(h, a=1.0):
    h = h.lstrip('#'); return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)
def ease(t): t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3
def font(cr, fam, size, bold=False, italic=False):
    cr.select_font_face(fam, cairo.FONT_SLANT_ITALIC if italic else cairo.FONT_SLANT_NORMAL,
                        cairo.FONT_WEIGHT_BOLD if bold else cairo.FONT_WEIGHT_NORMAL); cr.set_font_size(size)
def tw(cr, s): return cr.text_extents(s)[4]


def text(cr, s, x, y, size, fam=SANS, color=CREAM, a=1.0, bold=False, italic=False, align='c', maxw=None, shadow=True, track=0):
    """Draws one line with its baseline at y; shrinks to maxw. Returns the drawn width."""
    font(cr, fam, size, bold, italic)
    width = tw(cr, s) + track * max(len(s) - 1, 0)
    if maxw and width > maxw:
        size = size * maxw / width; font(cr, fam, size, bold, italic); width = tw(cr, s) + track * max(len(s) - 1, 0)
    x0 = x - width / 2 if align == 'c' else (x - width if align == 'r' else x)
    def put(dx, dy, col, al):
        cr.set_source_rgba(*rgb(col, al)); cx = x0 + dx
        if track:
            for ch in s: cr.move_to(cx, y + dy); cr.show_text(ch); cx += tw(cr, ch) + track
        else: cr.move_to(cx, y + dy); cr.show_text(s)
        cr.new_path()
    if shadow and a > 0: put(0, 4, '#000000', 0.55 * a)
    put(0, 0, color, a); return width


def rrect(cr, x, y, w, h, r):
    cr.new_sub_path(); cr.arc(x + w - r, y + r, r, -math.pi / 2, 0); cr.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    cr.arc(x + r, y + h - r, r, math.pi / 2, math.pi); cr.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2); cr.close_path()


# ---------- photos ----------
_PH = {}
def photo_surface(spec, key, w=W, h=H, extra=1.12):
    """Cover-fits the photo to w*extra x h*extra, graded warm and a little muted. Cached per size."""
    ck = (key, w, h)
    if ck in _PH: return _PH[ck]
    url = spec['photos'][key]['url']; os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, hashlib.sha1(url.encode()).hexdigest()[:16] + '.jpg')
    if not os.path.exists(path):
        with urllib.request.urlopen(url, timeout=60) as r: data = r.read()
        open(path, 'wb').write(data)
    im = Image.open(path).convert('RGB')
    tw_, th = int(w * extra), int(h * extra); sc = max(tw_ / im.width, th / im.height)
    im = im.resize((max(tw_, int(im.width * sc)), max(th, int(im.height * sc))), Image.LANCZOS)
    l, t = (im.width - tw_) // 2, (im.height - th) // 2; im = im.crop((l, t, l + tw_, t + th))
    im = ImageEnhance.Color(im).enhance(0.78); im = ImageEnhance.Contrast(im).enhance(1.06); im = ImageEnhance.Brightness(im).enhance(0.86)
    im = Image.blend(im, Image.new('RGB', im.size, (70, 45, 25)), 0.10)
    arr = np.array(im.convert('RGBA'))[:, :, [2, 1, 0, 3]].copy()
    surf = cairo.ImageSurface.create_for_data(memoryview(arr.reshape(-1)), cairo.FORMAT_ARGB32, im.width, im.height)
    _PH[ck] = (surf, arr); return _PH[ck]


def draw_photo(cr, spec, key, t, d, zoom='in', dark=0.0):
    surf, _ = photo_surface(spec, key)
    p = t / max(d, 0.1); z = 1 / 1.12 * ((1.0 + 0.07 * p) if zoom == 'in' else (1.07 - 0.07 * p))
    sw, sh = surf.get_width() * z, surf.get_height() * z
    cr.save(); cr.translate((W - sw) / 2, (H - sh) / 2); cr.scale(z, z); cr.set_source_surface(surf, 0, 0)
    cr.get_source().set_filter(cairo.FILTER_GOOD); cr.paint(); cr.restore()
    if dark: cr.set_source_rgba(0, 0, 0, dark); cr.paint()


def desk(cr):
    g = cairo.RadialGradient(W / 2, H * 0.42, 80, W / 2, H * 0.45, H * 0.75)
    g.add_color_stop_rgb(0, 0.27, 0.19, 0.13); g.add_color_stop_rgb(1, 0.07, 0.045, 0.03)
    cr.set_source(g); cr.paint()


def finish(cr, grain, f):
    """Vignette, caption shade and film grain over everything."""
    g = cairo.RadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78)
    g.add_color_stop_rgba(0, 0, 0, 0, 0); g.add_color_stop_rgba(1, 0, 0, 0, 0.55); cr.set_source(g); cr.paint()
    g = cairo.LinearGradient(0, CAP_Y - 260, 0, H)
    g.add_color_stop_rgba(0, 0, 0, 0, 0); g.add_color_stop_rgba(0.5, 0, 0, 0, 0.45); g.add_color_stop_rgba(1, 0, 0, 0, 0.6)
    cr.set_source(g); cr.rectangle(0, CAP_Y - 260, W, H); cr.fill()
    gs = grain[f % len(grain)]; cr.save(); cr.scale(2, 2); cr.set_source_surface(gs, 0, 0); cr.paint(); cr.restore()


_GRAIN, _GRAIN_ARR = [], []
def make_grain(n=4):
    out = _GRAIN
    for i in range(n):
        v = np.random.default_rng(i).integers(0, 255, (H // 2, W // 2), dtype=np.uint8)
        a = np.full_like(v, 16); arr = np.dstack([v, v, v, a]).astype(np.uint8)
        arr[:, :, :3] = (arr[:, :, :3].astype(np.uint16) * a[..., None] // 255).astype(np.uint8)   # premultiply
        arr = np.ascontiguousarray(arr)
        _GRAIN_ARR.append(arr); out.append(cairo.ImageSurface.create_for_data(memoryview(arr.reshape(-1)), cairo.FORMAT_ARGB32, W // 2, H // 2))
    return out


def fade_in(t, t0, dur=0.3): return ease((t - t0) / dur)


def label(cr, s, t):
    if s.get('kicker'):
        text(cr, s['kicker'], W / 2, 250, 30, TYPE, CREAM, fade_in(t, 0.05) * 0.9, track=6, maxw=880)
    if s.get('label'):
        a = fade_in(t, 0.1); text(cr, s['label'], W / 2, 330 + 20 * (1 - a), 84, DISPLAY, YELLOW, a, bold=True, maxw=900)


# ---------- scenes ----------
def sc_title(cr, spec, s, t, d):
    draw_photo(cr, spec, s['photo'], t, d, 'in', dark=0.25)
    g = cairo.LinearGradient(0, 0, 0, 900); g.add_color_stop_rgba(0, 0, 0, 0, 0.8); g.add_color_stop_rgba(1, 0, 0, 0, 0)
    cr.set_source(g); cr.rectangle(0, 0, W, 900); cr.fill()
    text(cr, s.get('kicker', ''), W / 2, 250, 30, TYPE, CREAM, fade_in(t, 0) * 0.9, track=6, maxw=880)
    a1, a2, a3 = fade_in(t, 0.1), fade_in(t, 0.45), fade_in(t, 0.8, 0.25)
    text(cr, s['top'], W / 2, 380, 120, DISPLAY, CREAM, a1, bold=True, maxw=900)
    text(cr, s['mid'], W / 2, 470, 68, SERIF, CREAM, a2, italic=True, maxw=900)
    sc = 1 + 0.25 * (1 - a3); cr.save(); cr.translate(W / 2, 600); cr.scale(sc, sc)
    text(cr, s['big'], 0, 0, 120, DISPLAY, YELLOW, a3, bold=True, maxw=920); cr.restore()
def fx_title(s, d): return [(0.8, 'thud')]


def sc_photo(cr, spec, s, t, d):
    draw_photo(cr, spec, s['photo'], t, d, s.get('zoom', 'in'), dark=0.1); label(cr, s, t)
def fx_photo(s, d): return [(0.1, 'tick')] if s.get('label') else []


def sc_print(cr, spec, s, t, d):
    desk(cr); label(cr, s, t)
    surf, _ = photo_surface(spec, s['photo'], 780, 960, extra=1.0)
    a = fade_in(t, 0.05, 0.4); y = 470 + 80 * (1 - a); tilt = math.radians(s.get('tilt', -2.5))
    cr.save(); cr.translate(W / 2, y + 500); cr.rotate(tilt); cr.translate(-W / 2, -(y + 500))
    cr.set_source_rgba(0, 0, 0, 0.45 * a); rrect(cr, 150 + 14, y + 18, 780, 960 + 40, 6); cr.fill()
    cr.set_source_rgba(*rgb('#F6F0E4', a)); rrect(cr, 150 - 20, y - 20, 820, 1040, 6); cr.fill()
    cr.set_source_surface(surf, 150, y); cr.paint_with_alpha(a); cr.restore()
def fx_print(s, d): return [(0.05, 'slide')]


def type_timing(s, d):
    lines = s['lines']; n = sum(len(x) for x in lines); end = max(1.0, min(d * 0.7, 0.5 + n / 16))
    rate = n / max(end - 0.3, 0.3); out, t = [], 0.3
    for x in lines: out.append((t, t + len(x) / rate)); t += len(x) / rate + 0.12
    return out, rate


def sc_type(cr, spec, s, t, d):
    desk(cr); label(cr, s, t)
    lines = s['lines']; times, rate = type_timing(s, d)
    ph = 140 + 105 * len(lines); y0 = 900 - ph / 2
    cr.save(); cr.translate(W / 2, 900); cr.rotate(math.radians(-1.2)); cr.translate(-W / 2, -900)
    cr.set_source_rgba(0, 0, 0, 0.45); rrect(cr, 110 + 12, y0 + 16, 860, ph, 8); cr.fill()
    cr.set_source_rgba(*rgb(PAPER)); rrect(cr, 110, y0, 860, ph, 8); cr.fill()
    for i, (x, (a, b)) in enumerate(zip(lines, times)):
        if t < a: break
        k = int(len(x) * min(1, (t - a) / max(b - a, 0.01))); y = y0 + 110 + 105 * i
        w = text(cr, x[:k], 170, y, 54, TYPE, INK, align='l', shadow=False, maxw=740)
        if k < len(x) and int(t * 4) % 2 == 0: cr.set_source_rgba(*rgb(INK)); cr.rectangle(176 + w, y - 44, 5, 52); cr.fill()
        if i in s.get('strike', []) and t > b + 0.15:
            p = ease((t - b - 0.15) / 0.3); cr.set_source_rgba(*rgb(RED)); cr.set_line_width(7)
            cr.move_to(165, y - 18); cr.line_to(165 + (w + 10) * p, y - 18); cr.stroke()
    cr.restore()
    if s.get('stamp') and t > times[-1][1] + 0.2:
        p = ease((t - times[-1][1] - 0.2) / 0.18); sc = 1.6 - 0.6 * p
        cr.save(); cr.translate(760, y0 + ph - 10); cr.rotate(math.radians(-12)); cr.scale(sc, sc)
        font(cr, DISPLAY, 58, True); w = tw(cr, s['stamp'])
        cr.set_source_rgba(*rgb(RED, p)); cr.set_line_width(7); rrect(cr, -w / 2 - 26, -62, w + 52, 88, 10); cr.stroke()
        text(cr, s['stamp'], 0, 0, 58, DISPLAY, RED, p, bold=True, shadow=False); cr.restore()
def fx_type(s, d):
    times, rate = type_timing(s, d); out = []
    for x, (a, b) in zip(s['lines'], times):
        out += [(a + j / rate, 'key') for j in range(len(x)) if x[j] != ' ']
    if s.get('stamp'): out.append((times[-1][1] + 0.3, 'stamp'))
    return out


def sc_equals(cr, spec, s, t, d):
    desk(cr); label(cr, s, t)
    a1, a2, a3 = fade_in(t, 0.05), fade_in(t, 0.35), fade_in(t, 0.7)
    text(cr, s['left'], W / 2, 830, 110, DISPLAY, CREAM, a1, bold=True, maxw=900)
    text(cr, '=', W / 2, 960, 110, DISPLAY, YELLOW, a2, bold=True)
    text(cr, s['right'], W / 2, 1100, 110, DISPLAY, CREAM, a3, bold=True, maxw=900)
    if s.get('note'): text(cr, s['note'], W / 2, 1200, 50, SERIF, CREAM, fade_in(t, 1.0) * 0.9, italic=True, maxw=880)
def fx_equals(s, d): return [(0.05, 'tick'), (0.7, 'tick')]


def sc_stat(cr, spec, s, t, d):
    desk(cr); label(cr, s, t)
    a1 = fade_in(t, 0.05); a2 = fade_in(t, d * 0.42, 0.25)
    text(cr, s['a'], W / 2, 640, 170, DISPLAY, CREAM, a1, bold=True, maxw=900)
    text(cr, s['a_label'], W / 2, 730, 54, SERIF, CREAM, a1 * 0.9, italic=True, maxw=880)
    cr.set_source_rgba(*rgb(YELLOW, a2)); cr.set_line_width(8); cr.move_to(W / 2, 790); cr.line_to(W / 2, 860 + 20 * a2); cr.stroke()
    cr.move_to(W / 2 - 26, 850 + 20 * a2); cr.line_to(W / 2, 884 + 20 * a2); cr.line_to(W / 2 + 26, 850 + 20 * a2); cr.stroke()
    sc = 1 + 0.3 * (1 - a2); cr.save(); cr.translate(W / 2, 1060); cr.scale(sc, sc)
    text(cr, s['b'], 0, 0, 170, DISPLAY, YELLOW, a2, bold=True, maxw=900); cr.restore()
    text(cr, s['b_label'], W / 2, 1150, 54, SERIF, CREAM, a2 * 0.9, italic=True, maxw=880)
def fx_stat(s, d): return [(0.05, 'tick'), (d * 0.42, 'thud')]


def sc_poll(cr, spec, s, t, d):
    desk(cr); label(cr, s, t)
    a = fade_in(t, 0.05, 0.35); y = 640 + 60 * (1 - a)
    cr.set_source_rgba(0, 0, 0, 0.4 * a); rrect(cr, 140 + 10, y + 14, 800, 470, 36); cr.fill()
    cr.set_source_rgba(1, 1, 1, a); rrect(cr, 140, y, 800, 470, 36); cr.fill()
    text(cr, s['question'], W / 2, y + 110, 60, SERIF, INK, a, italic=True, shadow=False, maxw=700)
    for i, o in enumerate(s['options'][:2]):
        b = fade_in(t, 0.4 + 0.25 * i); oy = y + 170 + 130 * i
        cr.set_source_rgba(*rgb(INK, b)); cr.set_line_width(4); rrect(cr, 200, oy, 680, 100, 50); cr.stroke()
        text(cr, o, W / 2, oy + 66, 44, DISPLAY, INK, b, bold=True, shadow=False, maxw=600)
    text(cr, 'Comment below', W / 2, y + 560, 40, SANS, CREAM, fade_in(t, 0.9), bold=True)
def fx_poll(s, d): return [(0.05, 'slide'), (0.4, 'pop'), (0.65, 'pop')]


_LOGO = None
def sc_end(cr, spec, s, t, d):
    global _LOGO
    draw_photo(cr, spec, s['photo'], t, d, 'out', dark=0.55)
    text(cr, s['top'], W / 2, 380, 104, DISPLAY, CREAM, fade_in(t, 0.05), bold=True, maxw=900)
    text(cr, s['mid'], W / 2, 465, 60, SERIF, CREAM, fade_in(t, 0.3), italic=True, maxw=900)
    text(cr, s['did'], W / 2, 740, 52, DISPLAY, YELLOW, fade_in(t, 0.6), bold=True, maxw=900)
    a = fade_in(t, 0.9); cr.set_source_rgba(*rgb(YELLOW, a)); cr.set_line_width(5); rrect(cr, 220, 790, 640, 160, 26); cr.stroke()
    text(cr, s['follow'], W / 2, 870, 60, DISPLAY, YELLOW, a, bold=True)
    text(cr, s['note'], W / 2, 920, 32, SANS, CREAM, a, maxw=580)
    if _LOGO is None and os.path.exists(LOGO): _LOGO = cairo.ImageSurface.create_from_png(LOGO)
    if _LOGO:
        sc = 300 / _LOGO.get_width(); cr.save(); cr.translate(W / 2 - 150, 1010); cr.scale(sc, sc)
        cr.set_source_surface(_LOGO, 0, 0); cr.paint_with_alpha(fade_in(t, 1.1)); cr.restore()
def fx_end(s, d): return [(0.6, 'thud'), (0.9, 'pop')]


SCENES = {'title': (sc_title, fx_title), 'photo': (sc_photo, fx_photo), 'print': (sc_print, fx_print), 'type': (sc_type, fx_type),
          'equals': (sc_equals, fx_equals), 'stat': (sc_stat, fx_stat), 'poll': (sc_poll, fx_poll), 'end': (sc_end, fx_end)}


# ---------- captions ----------
def words(vo):
    out = []
    for w in vo.split():
        style = 'y' if w.startswith('*') or w.rstrip('.,!?:;').endswith('*') else ('i' if w.startswith('_') else 'n')
        out.append((w.replace('*', '').replace('_', ' ').strip(), style))
    return out

def caption_plan(s):
    """[(t_start, chunk_index, word, style)], chunks of up to 3 words, timed inside each spoken sentence."""
    ws = words(s.get('vo', '')); segs = s['_segs']; sents = R.sentences(' '.join(w for w, _ in ws)); plan, k = [], 0
    for (a, b), sent in zip(segs, sents):
        n = len(sent.split()); part = ws[k:k + n]; k += n
        lens = [len(w) + 2 for w, _ in part]; tot = sum(lens); acc = 0
        for j, (w, st) in enumerate(part):
            plan.append((LEAD + a + (b - a) * acc / tot, w, st)); acc += lens[j]
    chunks, cur = [], []
    for item in plan:
        cur.append(item)
        if len(cur) == 3 or item[1][-1:] in '.,!?:;': chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    return chunks

def captions(cr, s, t):
    if 'no_captions' in s: return
    chunks = s['_chunks']; live = None
    for c in chunks:
        if t >= c[0][0]: live = c
    if not live: return
    shown = [(w, st) for (ts, w, st) in live if t >= ts]
    def fam(st): return (SERIF, False, True, 70) if st == 'i' else (SANS, True, False, 58)
    widths = []
    for w, st in shown:
        f, b, it, sz = fam(st); font(cr, f, sz, b, it); widths.append(tw(cr, w))
    space = 18; total = sum(widths) + space * (len(shown) - 1); scale = min(1.0, 820 / max(total, 1))
    x = W / 2 - total * scale / 2
    for (w, st), wd in zip(shown, widths):
        f, b, it, sz = fam(st)
        text(cr, w, x, CAP_Y, sz * scale, f, YELLOW if st == 'y' else CREAM, 1.0, bold=b, italic=it, align='l')
        x += (wd + space) * scale


# ---------- sound ----------
# Delivery (owner, 17 Dec 2026): a bold radio-jockey storyteller, not a script reader. Pace changes by line: punchy
# one- or two-word lines land slower with a beat after them, questions sit back, build-ups run faster, and a line
# ending in "..." gets a dramatic pause. 18 Dec: owner found it robotic, so each scene is now one take with light
# processing, a small room and breaths; a human or ElevenLabs voice is the real fix (see README).
def deliver(scenes, voice, base, lang='en-us'):
    """Each scene is spoken in one take, so the model keeps a natural flow across sentences (sentence-by-sentence
    synthesis sounded read out). Caption timings are spread over the take by sentence length."""
    k = R.kokoro(); style = R.voice_style(k, voice); out = []
    for s in scenes:
        text_ = s.get('say') or s.get('vo', '').replace('*', '').replace('_', '')
        if not text_: out.append((np.zeros(0, np.float32), [])); continue
        a, sr = k.create(text_, voice=style, speed=base * s.get('speed', 1.0), lang=lang)
        a = np.interp(np.arange(0, len(a) * SR / sr) * sr / SR, np.arange(len(a)), a)
        nz = np.where(np.abs(a) > 0.01)[0]; a = a[max(nz[0] - 400, 0): nz[-1] + 900] if len(nz) else a
        sents = R.sentences(text_); lens = [len(x) + 6 for x in sents]; tot = sum(lens); dur = len(a) / SR; segs, acc = [], 0
        for n in lens: segs.append((dur * acc / tot, dur * (acc + n) / tot)); acc += n
        out.append((a.astype(np.float32), segs))
    return out

GATEWAY = 'https://ai-gateway.vercel.sh/v4/ai/speech-model'

def deliver_elevenlabs(scenes, tts):
    """Human-sounding narration from ElevenLabs through the Vercel AI Gateway (owner's choice, 18 Dec 2026).
    Needs AI_GATEWAY_API_KEY and network access to ai-gateway.vercel.sh. One request per scene."""
    import base64
    key = os.environ.get('AI_GATEWAY_API_KEY')
    if not key: raise SystemExit('AI_GATEWAY_API_KEY is not set (create one for team adhi-designs in Vercel > AI Gateway)')
    out = []
    for i, s in enumerate(scenes):
        text_ = s.get('say') or s.get('vo', '').replace('*', '').replace('_', '')
        if not text_: out.append((np.zeros(0, np.float32), [])); continue
        body = {'text': text_, 'voice': tts.get('voice', '4BoDaQ6aygOP6fpsUmJe'), 'outputFormat': 'mp3'}
        if tts.get('options'): body['providerOptions'] = {'elevenlabs': tts['options']}
        req = urllib.request.Request(GATEWAY, data=json.dumps(body).encode(), headers={
            'Authorization': 'Bearer ' + key, 'ai-gateway-protocol-version': '0.0.1', 'ai-speech-model-specification-version': '4',
            'ai-model-id': tts.get('model', 'elevenlabs/eleven-v3'), 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=120) as r: res = json.load(r)
        except urllib.error.HTTPError as e:
            raise SystemExit(f'ElevenLabs via AI Gateway failed on scene {i + 1}: {e.code} {e.read()[:300]!r}')
        mp3 = base64.b64decode(res['audio'])
        pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'],
                             input=mp3, capture_output=True, check=True).stdout
        a = np.frombuffer(pcm, np.float32).copy()
        nz = np.where(np.abs(a) > 0.01)[0]; a = a[max(nz[0] - 400, 0): nz[-1] + 900] if len(nz) else a
        sents = R.sentences(text_); lens = [len(x) + 6 for x in sents]; tot = sum(lens); dur = len(a) / SR; segs, acc = [], 0
        for n in lens: segs.append((dur * acc / tot, dur * (acc + n) / tot)); acc += n
        out.append((a, segs))
    return out

def natural(v):
    """Light touch: trim rumble, a little clarity, gentle levelling and a small room, so it sounds recorded, not processed."""
    if not len(v): return v
    X = np.fft.rfft(v); f = np.fft.rfftfreq(len(v), 1 / SR); g = np.ones_like(f)
    g[f < 75] = 0.2
    g *= 1 + 0.3 * np.exp(-((np.log2(np.maximum(f, 1) / 3000)) ** 2) / 0.8)
    v = np.fft.irfft(X * g, len(v))
    w = int(0.05 * SR); env = np.sqrt(np.convolve(v ** 2, np.ones(w) / w, 'same')) + 1e-6
    thr = 0.35 * env.max(); gain = np.where(env > thr, (thr / env) ** 0.33, 1.0); v = v * np.convolve(gain, np.ones(w) / w, 'same')
    n = int(0.35 * SR); ir = np.random.default_rng(3).normal(0, 1, n) * np.exp(-np.arange(n) / SR * 14); ir = R.lp(ir, 5)
    N = 1 << (len(v) + n - 1).bit_length(); wet = np.fft.irfft(np.fft.rfft(v, N) * np.fft.rfft(ir, N), N)[:len(v)]
    v = v + 0.09 * wet / (np.abs(wet).max() + 1e-9) * np.abs(v).max()
    return (v / (np.abs(v).max() + 1e-9)).astype(np.float32)

def breath(seed):
    n = int(0.32 * SR); x = R.lp(R.hp(R.noise(0.32, seed), 3), 3); e = np.sin(np.pi * np.arange(n) / n) ** 2
    return x * e * 0.06

def reverb(x, secs=2.2, seed=4):
    n = int(secs * SR); ir = np.random.default_rng(seed).normal(0, 1, n) * np.exp(-np.arange(n) / SR * 3.2)
    ir = R.lp(ir, 6); L = len(x) + n; N = 1 << (L - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)[:len(x)]
    return y / (np.abs(y).max() + 1e-9) * np.abs(x).max()

def saw(f, dur, nh=8):
    t = np.arange(int(dur * SR)) / SR; return sum(np.sin(2 * np.pi * f * h * t) / h for h in range(1, nh + 1))

def score(total, cuts):
    """Original cinematic bed: low drone, slow string chords (Am-F-C-G) in a big room, a soft heartbeat pulse,
    and a sub boom with a riser on every cut."""
    L = int((total + 3) * SR); bed = np.zeros(L); hits = np.zeros(L); t = np.arange(L) / SR
    bed += (np.sin(2 * np.pi * 55 * t) + 0.5 * np.sin(2 * np.pi * 82.4 * t)) * (0.6 + 0.4 * np.sin(2 * np.pi * t / 9)) * 0.04
    bar = 3.4; chords = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]]
    for b in range(int(total / bar) + 1):
        c = chords[b % 4]; n = int(bar * 1.3 * SR); env_ = np.minimum(1, np.arange(n) / (0.9 * SR)) * np.minimum(1, (n - np.arange(n)) / (0.8 * SR))
        for m in c:
            for det in (-0.004, 0, 0.004):
                R.add(bed, R.lp(saw(R.midi(m + 12) * (1 + det), bar * 1.3), 8) * env_, b * bar, 0.016)
        R.add(bed, R.tone(R.midi(c[0] + 24), 1.6, 2.2, ((2, .1),)), b * bar + bar / 2, 0.035)   # a high bell note
    bed = 0.55 * bed + 0.45 * reverb(bed)
    for i in range(int(total / 1.13) + 1):   # heartbeat
        for dt, g in ((0, 0.10), (0.22, 0.06)):
            n = int(.25 * SR); tt = np.arange(n) / SR; R.add(bed, np.sin(2 * np.pi * np.cumsum(65 - 25 * tt / .25) / SR) * R.env(n, 16), i * 1.13 + dt, g)
    for j, c in enumerate(cuts):
        n = int(1.4 * SR); tt = np.arange(n) / SR; f = 32 + 40 * np.exp(-tt * 9)
        boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * R.env(n, 2.6) + R.lp(R.noise(1.4, 50 + j), 12) * R.env(n, 14) * 0.5
        R.add(hits, boom, c, 0.75 if j % 3 == 0 else 0.5)
        n = int(.5 * SR); rise = R.hp(R.noise(.5, 80 + j), 4) * (np.arange(n) / n) ** 2.5; R.add(hits, rise, c - 0.5, 0.22)
    bed = bed / (np.abs(bed).max() + 1e-9)
    f = int(1.5 * SR); end = int(total * SR); bed[end - f:end] *= np.linspace(1, 0, f); bed[end:] = 0; hits[end:] = 0
    return bed, hits

def sfx(name):
    if name == 'key':
        n = int(.035 * SR); return R.hp(R.noise(.035, int(np.random.randint(1_000_000))), 3) * R.env(n, 140) * 0.5
    if name == 'tick':
        n = int(.06 * SR); return R.hp(R.noise(.06, 5), 2) * R.env(n, 90) * 0.4
    if name == 'slide':
        n = int(.35 * SR); return R.lp(R.noise(.35, 9), 8) * np.sin(np.pi * np.arange(n) / n) * 0.35
    return R.sfx(name)


# ---------- render ----------
def plan(spec):
    scenes = spec['scenes']; R.PAUSE = 0.12
    if '--stills' in sys.argv:
        vos = []
        for s in scenes:
            segs, t = [], 0.0
            for x in R.sentences(s.get('vo', 'x').replace('*', '').replace('_', '')):
                n = len(x.split()) / 2.7; segs.append((t, t + n)); t += n + R.PAUSE
            vos.append((np.zeros(int(max(t - R.PAUSE, 0.1) * SR), np.float32), segs))
    else:
        for s in scenes: s.setdefault('say', s.get('vo', '').replace('*', '').replace('_', ''))
        if spec.get('tts', {}).get('engine') == 'elevenlabs' and '--offline' not in sys.argv: vos = deliver_elevenlabs(scenes, spec['tts'])
        else: vos = deliver(scenes, spec.get('voice', 'hm_psi:0.6+am_fenrir:0.4'), spec.get('speed', 1.0), spec.get('lang', 'en-us'))
    durs = []
    for s, (v, segs) in zip(scenes, vos):
        s['_vo'] = len(v) / SR; s['_segs'] = segs; s['_chunks'] = caption_plan(s)
        durs.append(max(float(s.get('seconds', 0)), LEAD + s['_vo'] + TAIL, 1.6))
    return scenes, [v for v, _ in vos], durs

def draw(cr, spec, s, t, d, grain, f):
    cr.set_source_rgb(0, 0, 0); cr.paint()
    SCENES[s['type']][0](cr, spec, s, t, d); finish(cr, grain, f); captions(cr, s, t)

def main():
    spec_path, out = sys.argv[1], sys.argv[2]
    spec = json.load(open(spec_path)); scenes, vos, durs = plan(spec)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); cr = cairo.Context(surf); grain = make_grain()
    if '--stills' in sys.argv:
        d = sys.argv[sys.argv.index('--stills') + 1]; os.makedirs(d, exist_ok=True)
        for i, s in enumerate(scenes):
            draw(cr, spec, s, durs[i] * 0.8, durs[i], grain, i); surf.write_to_png(os.path.join(d, f'{i:02d}-{s["type"]}.png'))
        print('stills:', len(scenes), f'~{sum(durs):.1f}s (estimated)'); return
    total = sum(durs); work = tempfile.mkdtemp(prefix='story-')
    voice = np.zeros(int((total + 3) * SR)); fx = np.zeros_like(voice); duck = np.zeros_like(voice); t0 = 0.0; cuts = []
    for s, v, d in zip(scenes, vos, durs):
        R.add(voice, v / (np.abs(v).max() + 1e-9) if spec.get('tts', {}).get('engine') == 'elevenlabs' and '--offline' not in sys.argv else natural(v), t0 + LEAD); R.add(voice, breath(len(cuts)), t0 + LEAD - 0.3) if len(v) and len(cuts) % 2 == 0 else None; i0 = int((t0 + LEAD) * SR); duck[i0:i0 + len(v)] = 1
        for at, name in SCENES[s['type']][1](s, d): R.add(fx, sfx(name), t0 + at)
        cuts.append(t0); t0 += d
    k = int(.3 * SR); duck = np.convolve(duck, np.ones(k) / k, 'same')
    bed, hits = score(total, cuts)
    mix = voice * 0.9 + bed * (0.34 - 0.12 * duck) + hits * 0.55 + fx * 0.3
    mix = mix[:int(total * SR)]; mix = np.tanh(1.2 * mix / max(1e-6, np.abs(mix).max())) / np.tanh(1.2) * 0.92
    import soundfile as sf
    wav = os.path.join(work, 'mix.wav'); sf.write(wav, np.stack([mix, mix], 1), SR)
    vid = os.path.join(work, 'v.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', vid], stdin=subprocess.PIPE)
    f = 0
    for s, v, d in zip(scenes, vos, durs):
        for i in range(round(d * FPS)):
            draw(cr, spec, s, i / FPS, d, grain, f); f += 1; surf.flush(); ff.stdin.write(bytes(surf.get_data()))
    ff.stdin.close()
    if ff.wait() != 0: raise SystemExit('ffmpeg video encode failed')
    tmp = out[:-4] + '.part.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', vid, '-i', wav, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '44100',
                    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp], check=True)
    os.replace(tmp, out); print(out, f'{total:.1f}s', ' '.join(f'{d:.1f}' for d in durs))


if __name__ == '__main__':
    main()
