"""StallSpot reel maker: a JSON scene list in, a 1080x1920 30 fps MP4 out (Instagram/Facebook Reels, YouTube Shorts).

Usage:  python3 make_reel.py spec.json out.mp4 [--stills DIR]
        --stills writes one PNG per scene at its fullest moment, to check layout before encoding.

Spec: {"scenes": [ {"type": ..., "seconds": ..., ...}, ... ]}
  hook  {title, kicker?}                       big statement, words rise in
  stat  {items: [[number, label], ...], note?}  numbers count up
  list  {heading, rows: [[title, detail], ...]} cards slide in one by one (up to 4)
  tip   {heading, body, source?}                single card
  cta   {line, url}                             logo card + call to action
Everything is drawn here (no stock media, no music), so every frame is StallSpot's own and safe to post.
"""
import json, math, os, subprocess, sys, tempfile
import cairocffi as cairo

W, H, FPS = 1080, 1920, 30
HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, '..', '..', 'stallspot-web', 'public', 'brand', 'stallspot-logo-master.jpg')
NAVY, NAVY2, YELLOW, CREAM, CORAL, SAGE, INK2 = '#10172A', '#1E2A44', '#FECF03', '#FFF7ED', '#FF8A65', '#2E7D6B', '#5B6577'
SAFE_TOP, SAFE_BOTTOM, MARGIN = 220, 1920 - 380, 84   # keep text clear of the platforms' UI overlays


def rgb(h, a=1.0):
    h = h.lstrip('#'); return (int(h[0:2], 16) / 255, int(h[2:4], 16) / 255, int(h[4:6], 16) / 255, a)


def ease(t):  # easeOutCubic, clamped
    t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3


def font(cr, size, weight=cairo.FONT_WEIGHT_BOLD, family='Inter'):
    cr.select_font_face(family, cairo.FONT_SLANT_NORMAL, weight); cr.set_font_size(size)


def wrap(cr, text, width):
    lines, cur = [], ''
    for w in str(text).split():
        trial = (cur + ' ' + w).strip()
        if cr.text_extents(trial)[4] <= width or not cur: cur = trial
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines


def text_block(cr, text, x, y, size, width, color, weight=cairo.FONT_WEIGHT_BOLD, lh=1.15, alpha=1.0, align='left'):
    """Draws wrapped text with its first baseline at y; returns the y below the block."""
    font(cr, size, weight); cr.set_source_rgba(*rgb(color, alpha))
    for line in wrap(cr, text, width):
        dx = 0 if align == 'left' else (width - cr.text_extents(line)[4]) / 2
        cr.move_to(x + dx, y); cr.show_text(line); y += size * lh
    return y


def rrect(cr, x, y, w, h, r):
    cr.new_sub_path(); cr.arc(x + w - r, y + r, r, -math.pi / 2, 0); cr.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    cr.arc(x + r, y + h - r, r, math.pi / 2, math.pi); cr.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2); cr.close_path()


def background(cr, t):
    """Navy with two slow-drifting brand shapes and a thin progress bar (drawn per frame; cheap)."""
    cr.set_source_rgba(*rgb(NAVY)); cr.paint()
    cr.set_source_rgba(*rgb(YELLOW, 0.10)); cr.arc(W - 120 + 30 * math.sin(t / 2), 300 + 20 * math.cos(t / 3), 260, 0, 2 * math.pi); cr.fill()
    cr.set_source_rgba(*rgb(CORAL, 0.08)); cr.arc(80 + 25 * math.cos(t / 2.5), H - 520, 220, 0, 2 * math.pi); cr.fill()


def brand_tag(cr, alpha=1.0):
    font(cr, 34, cairo.FONT_WEIGHT_BOLD); cr.set_source_rgba(*rgb(YELLOW, alpha)); cr.move_to(MARGIN, SAFE_TOP - 40); cr.show_text('StallSpot')
    font(cr, 30, cairo.FONT_WEIGHT_NORMAL); cr.set_source_rgba(*rgb(CREAM, 0.7 * alpha)); cr.show_text('  ·  for vendors')


def draw_hook(cr, s, t, d):
    brand_tag(cr, ease(t / 0.4))
    y = 700
    if s.get('kicker'):
        a = ease(t / 0.5); y = text_block(cr, s['kicker'].upper(), MARGIN, y - 20 * (1 - a), 44, W - 2 * MARGIN, YELLOW, alpha=a, lh=1.3) + 90
    font(cr, 104, cairo.FONT_WEIGHT_BOLD)
    lines = wrap(cr, s['title'], W - 2 * MARGIN)
    for i, line in enumerate(lines):
        a = ease((t - 0.25 - 0.18 * i) / 0.5)
        cr.set_source_rgba(*rgb(CREAM, a)); cr.move_to(MARGIN, y + 116 * i + 40 * (1 - a)); cr.show_text(line)
    yb = y + 116 * len(lines) + 10
    w = (W - 2 * MARGIN) * 0.35 * ease((t - 0.8) / 0.6)
    cr.set_source_rgba(*rgb(YELLOW)); rrect(cr, MARGIN, yb, max(w, 1), 14, 7); cr.fill()


def draw_stat(cr, s, t, d):
    brand_tag(cr)
    y = 560
    for i, (num, label) in enumerate(s['items']):
        a = ease((t - 0.2 * i) / 0.5); p = ease((t - 0.2 * i) / 1.2)
        val = str(num) if not str(num).isdigit() else str(round(int(num) * p))
        font(cr, 190, cairo.FONT_WEIGHT_BOLD); cr.set_source_rgba(*rgb(YELLOW, a)); cr.move_to(MARGIN, y + 30 * (1 - a)); cr.show_text(val)
        font(cr, 52, cairo.FONT_WEIGHT_NORMAL); cr.set_source_rgba(*rgb(CREAM, a)); cr.move_to(MARGIN + 6, y + 70 + 30 * (1 - a)); cr.show_text(label)
        y += 300
    if s.get('note'):
        text_block(cr, s['note'], MARGIN, SAFE_BOTTOM - 40, 34, W - 2 * MARGIN, CREAM, cairo.FONT_WEIGHT_NORMAL, alpha=0.7 * ease((t - 1) / 0.5))


def draw_list(cr, s, t, d):
    brand_tag(cr)
    a0 = ease(t / 0.4)
    y = text_block(cr, s['heading'], MARGIN, SAFE_TOP + 110, 76, W - 2 * MARGIN, CREAM, alpha=a0) + 30
    rows = s['rows'][:4]
    step = max(0.35, (d - 1.2) / max(len(rows), 1))
    for i, (title, detail) in enumerate(rows):
        a = ease((t - 0.4 - step * i) / 0.45); x = MARGIN + 80 * (1 - a)
        cr.set_source_rgba(*rgb(CREAM, a)); rrect(cr, x, y, W - 2 * MARGIN, 230, 34); cr.fill()
        cr.set_source_rgba(*rgb(YELLOW, a)); rrect(cr, x, y, 18, 230, 9); cr.fill()
        yy = text_block(cr, title, x + 50, y + 82, 50, W - 2 * MARGIN - 90, NAVY, alpha=a, lh=1.12)
        text_block(cr, detail, x + 50, max(yy + 8, y + 150), 38, W - 2 * MARGIN - 90, INK2, cairo.FONT_WEIGHT_NORMAL, alpha=a, lh=1.2)
        y += 262


def draw_tip(cr, s, t, d):
    brand_tag(cr)
    a = ease(t / 0.5); top = 560 + 60 * (1 - a); iw = W - 2 * MARGIN - 120
    font(cr, 66); n1 = len(wrap(cr, s['heading'], iw)); font(cr, 46, cairo.FONT_WEIGHT_NORMAL); n2 = len(wrap(cr, s['body'], iw))
    h = 130 + 66 * 1.15 * n1 + 30 + 46 * 1.3 * n2 + 40       # card fits its text
    cr.set_source_rgba(*rgb(YELLOW, a)); rrect(cr, MARGIN, top, W - 2 * MARGIN, h, 44); cr.fill()
    y = text_block(cr, s['heading'], MARGIN + 60, top + 130, 66, iw, NAVY, alpha=a)
    text_block(cr, s['body'], MARGIN + 60, y + 30, 46, iw, NAVY, cairo.FONT_WEIGHT_NORMAL, alpha=ease((t - 0.4) / 0.5), lh=1.3)
    if s.get('source'):
        text_block(cr, s['source'], MARGIN, top + h + 80, 34, W - 2 * MARGIN, CREAM, cairo.FONT_WEIGHT_NORMAL, alpha=0.7 * a)


_logo = None
def logo_surface():
    global _logo
    if _logo is None:
        from PIL import Image
        im = Image.open(LOGO).convert('RGBA'); im = im.resize((760, round(760 * im.height / im.width)), Image.LANCZOS)
        r, g, b, a = im.split(); data = bytearray(Image.merge('RGBA', (b, g, r, a)).tobytes())
        _logo = cairo.ImageSurface.create_for_data(data, cairo.FORMAT_ARGB32, im.width, im.height, im.width * 4), data
    return _logo[0]


def draw_cta(cr, s, t, d):
    a = ease(t / 0.5); lg = logo_surface(); cw, ch = lg.get_width() + 80, lg.get_height() + 80
    x, y = (W - cw) / 2, 620 - 40 * (1 - a)
    cr.set_source_rgba(*rgb('#F7F7F7', a)); rrect(cr, x, y, cw, ch, 44); cr.fill()
    cr.save(); cr.translate(x + 40, y + 40); cr.set_source_surface(lg); cr.paint_with_alpha(a); cr.restore()
    yy = text_block(cr, s['line'], MARGIN, y + ch + 140, 64, W - 2 * MARGIN, CREAM, alpha=ease((t - 0.3) / 0.5), align='center')
    b = ease((t - 0.6) / 0.5); pw = 640
    cr.set_source_rgba(*rgb(YELLOW, b)); rrect(cr, (W - pw) / 2, yy + 30, pw, 120, 60); cr.fill()
    text_block(cr, s['url'], (W - pw) / 2, yy + 110, 52, pw, NAVY, alpha=b, align='center')
    text_block(cr, 'Discover. Book. Grow.', MARGIN, yy + 260, 40, W - 2 * MARGIN, YELLOW, cairo.FONT_WEIGHT_NORMAL, alpha=b, align='center')


DRAW = {'hook': draw_hook, 'stat': draw_stat, 'list': draw_list, 'tip': draw_tip, 'cta': draw_cta}


def render_scene(scene, path, t0):
    d = float(scene['seconds']); n = round(d * FPS)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); cr = cairo.Context(surf)
    tmp = path[:-4] + '.part.mp4'
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', str(FPS), tmp], stdin=subprocess.PIPE)
    for f in range(n):
        t = f / FPS
        background(cr, t0 + t); DRAW[scene['type']](cr, scene, t, d)
        fade = min(1.0, (d - t) / 0.25)            # quick dip at the end of each scene
        if fade < 1: cr.set_source_rgba(*rgb(NAVY, 1 - fade)); cr.paint()
        surf.flush(); ff.stdin.write(bytes(surf.get_data()))
    ff.stdin.close()
    if ff.wait() != 0: raise SystemExit(f'ffmpeg failed on {scene["type"]}')
    os.replace(tmp, path)


def still(scene, path):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); cr = cairo.Context(surf)
    d = float(scene['seconds']); background(cr, 1); DRAW[scene['type']](cr, scene, d - 0.3, d); surf.write_to_png(path)


def main():
    spec_path, out = sys.argv[1], sys.argv[2]
    scenes = json.load(open(spec_path))['scenes']
    if '--stills' in sys.argv:
        d = sys.argv[sys.argv.index('--stills') + 1]; os.makedirs(d, exist_ok=True)
        for i, s in enumerate(scenes): still(s, os.path.join(d, f'{i:02d}-{s["type"]}.png'))
        return
    work = tempfile.mkdtemp(prefix='reel-'); parts = []; t0 = 0.0
    for i, s in enumerate(scenes):
        p = os.path.join(work, f'{i:02d}.mp4'); render_scene(s, p, t0); parts.append(p); t0 += float(s['seconds'])
    lst = os.path.join(work, 'list.txt'); open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    tmp = out[:-4] + '.part.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
                    '-shortest', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', tmp], check=True)
    os.replace(tmp, out); print(out, f'{t0:.1f}s')


if __name__ == '__main__':
    main()
