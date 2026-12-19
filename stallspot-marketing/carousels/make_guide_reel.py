"""Animated market-guide reels in the carousel look: a JSON spec in, a 1080x1920 30 fps MP4 out (no audio).

Usage:  python3 make_guide_reel.py spec.json out.mp4 [--stills DIR]
        --stills writes one PNG per scene (at 80% of the scene) to check layout before the full render.

Same identity as make_guide.py (logo straight on the photo, brand yellow/red, Plus Jakarta Sans, frosted-glass cards),
moving: slow photo push-ins, cards rising in, rows appearing one by one, hard cuts between scenes.
No voice and no music: add trending audio in Instagram (or Buffer's Instagram audio) when posting.
Frames are captured by pausing the page's CSS animations and seeking them, then encoded with ffmpeg.

Spec: {"series", "caption", "source", "photos": {key: {id, by, page}}, "scenes": [...]}
  intro  {photo, seconds, eyebrow, title, lede?}      (title may use <mark>)
  city   {photo, seconds, city, rows: [[name, place], ...] (1-4), more?}
  outro  {photo, seconds, title, lede?}
"""
import json, os, shutil, subprocess, sys, tempfile
import make_guide as G

W, H, FPS = 1080, 1920, 30
ANIM = """
@keyframes push{from{transform:scale(1.02)}to{transform:scale(1.12)}}
@keyframes rise{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
.push{animation:push var(--d) linear both}
.rise{animation:rise .55s cubic-bezier(.2,.8,.2,1) both}
.fade{animation:fade .5s ease-out both}
html,body{width:1080px;height:1920px}
"""


def chrome(spec, kicker):
    return ('<div style="position:absolute;left:0;right:0;top:0;height:320px;background:linear-gradient(180deg,rgba(10,12,20,.62),rgba(10,12,20,.28) 55%,rgba(10,12,20,0))"></div>'
            f'<div class="top" style="top:72px"><div style="position:relative"><div style="position:absolute;left:-90px;top:-70px;width:420px;height:230px;background:radial-gradient(closest-side,rgba(10,12,20,.6),rgba(10,12,20,.3) 55%,rgba(10,12,20,0))"></div>'
            f'<div style="position:relative">{G.logo(80)}</div></div><div class="label"><i></i>{G.esc(kicker)}</div></div>'
            '<div style="position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(0deg,rgba(10,12,20,.6),rgba(10,12,20,0))"></div>'
            f'<div class="foot" style="bottom:150px"><div class="label">{G.esc(spec["series"])}</div></div>'
            '<div class="rep" style="top:170px;right:60px">Representative photo</div>')


def intro(spec, s, uri):
    lede = f'<div class="rise" style="animation-delay:.55s;font-size:38px;line-height:1.35;color:var(--ink2);margin-top:22px;font-weight:600">{G.esc(s["lede"])}</div>' if s.get('lede') else ''
    return f'''<div class="bg push" style="background-image:url({uri})"></div><div class="wash"></div>
{chrome(spec, s.get('kicker', 'Market guide'))}
<div class="glass rise" style="position:absolute;left:56px;right:56px;bottom:300px;padding:50px 48px 46px;animation-delay:.15s">
  <div class="eyebrow" style="font-size:26px">{G.esc(s['eyebrow'])}</div>
  <div class="h" style="font-size:118px;line-height:1.0;margin-top:16px">{s['title']}</div>{lede}</div>'''


def city(spec, s, uri):
    rows = ''.join(f'''<div class="rise" style="animation-delay:{.45 + .22 * k:.2f}s;padding:22px 0;border-top:1px solid rgba(16,23,42,.09)">
  <div class="h" style="font-size:44px;font-weight:700;letter-spacing:-.01em;line-height:1.15">{G.esc(a)}</div>
  <div style="font-size:31px;color:var(--ink2);margin-top:6px">{G.esc(b)}</div></div>''' for k, (a, b) in enumerate(s['rows']))
    more = f'<div class="rise" style="animation-delay:{.45 + .22 * len(s["rows"]):.2f}s;margin-top:14px"><span class="pill" style="font-size:28px">{G.esc(s["more"])}</span></div>' if s.get('more') else ''
    return f'''<div class="bg push" style="background-image:url({uri})"></div><div class="wash" style="opacity:.6"></div>
{chrome(spec, s.get('kicker', 'Open this Sunday'))}
<div class="glass rise" style="position:absolute;left:56px;right:56px;bottom:300px;padding:46px 48px 38px;animation-delay:.1s">
  <div class="h" style="font-size:110px;line-height:1;color:var(--ink)"><mark>{G.esc(s['city'])}</mark></div>
  <div style="margin-top:26px">{rows}</div>{more}</div>'''


def outro(spec, s, uri):
    lede = f'<div class="rise" style="animation-delay:.5s;font-size:38px;line-height:1.4;color:var(--ink2);margin-top:24px;font-weight:600">{G.esc(s["lede"])}</div>' if s.get('lede') else ''
    return f'''<div class="blur push" style="background-image:url({uri})"></div><div class="wash"></div>
{chrome(spec, s.get('kicker', 'Market guide'))}
<div style="position:absolute;left:56px;right:56px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">
<div class="glass rise" style="padding:56px 50px;animation-delay:.1s;text-align:center">
  <div class="h" style="font-size:84px;line-height:1.05">{s['title']}</div>{lede}</div></div>'''


KINDS = {'intro': intro, 'city': city, 'outro': outro}


def page(spec, s, cache):
    body = KINDS[s['type']](spec, s, G.photo_uri(spec, s['photo'], cache))
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{G.CSS}{ANIM}</style></head>'
            f'<body style="--d:{s["seconds"]}s">{body}</body></html>')


def main(spec_path, out, stills=None):
    from playwright.sync_api import sync_playwright
    spec = json.load(open(spec_path)); cache = os.path.join(os.path.dirname(os.path.abspath(spec_path)), 'out', '.photos')
    tmp = tempfile.mkdtemp(prefix='reel_'); k = 0
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        for si, s in enumerate(spec['scenes']):
            pg.set_content(page(spec, s, cache)); pg.evaluate('document.fonts.ready')
            pg.evaluate('document.getAnimations().forEach(a => a.pause())')
            if stills is not None:
                os.makedirs(stills, exist_ok=True)
                pg.evaluate(f'document.getAnimations().forEach(a => a.currentTime = {s["seconds"] * 800})')
                pg.screenshot(path=os.path.join(stills, f'{si + 1:02d}-{s["type"]}.png')); continue
            for f in range(round(s['seconds'] * FPS)):
                pg.evaluate(f'document.getAnimations().forEach(a => a.currentTime = {f * 1000 / FPS})')
                pg.screenshot(path=os.path.join(tmp, f'{k:05d}.jpg'), type='jpeg', quality=92); k += 1
        b.close()
    if stills is None:
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(tmp, '%05d.jpg'),
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], check=True)
        print(out)
    shutil.rmtree(tmp)


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) not in (2, 4): raise SystemExit(__doc__)
    main(a[0], a[1], a[3] if len(a) == 4 and a[2] == '--stills' else None)
