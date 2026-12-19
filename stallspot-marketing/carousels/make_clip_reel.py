"""Cinematic clip reels: real free-licence stock footage cut to a 1080x1920 30 fps MP4 with StallSpot text overlays.

Usage:  python3 make_clip_reel.py spec.json out.mp4 [--stills DIR]
        --stills writes one PNG per shot (overlay on a frame from the middle of the shot) to check layout first.

Footage: Pexels (free licence: commercial use, no attribution required, no selling unaltered copies) and similar
libraries only, never clips taken from YouTube or other people's posts. Each shot is cropped to vertical, lightly
graded, overlaid with a text layer rendered in the carousel identity (logo straight on the image, Plus Jakarta Sans,
brand yellow), then shots are joined with short cross-fades. Every frame carries "Representative footage".
Instagram Reels safe zone: nothing important in the top 270 px (Reels header) or the bottom 670 px (caption, buttons,
audio), 65 px+ from the sides: the logo sits at y 290 and the text block ends 720 px above the bottom.
No audio: add trending audio in Instagram when posting. Clips are cached in out/.clips (git-ignored).

Spec: {"series", "caption", "source", "clips": {key: {url, by, page}}, "shots": [...]}
  shot {clip, start, seconds, eyebrow?, title?, sub?, align?: bottom|center}
"""
import json, os, shutil, subprocess, sys, tempfile
import make_guide as G

W, H, FPS, XF = 1080, 1920, 30, 0.4


def overlay_html(spec, s):
    title = f'<div class="h" style="font-size:{s.get("size", 92)}px;line-height:1.02;color:#fff;text-shadow:0 4px 30px rgba(0,0,0,.45)">{s["title"]}</div>' if s.get('title') else ''
    eb = f'<div class="label" style="font-size:24px;margin-bottom:18px"><i></i>{G.esc(s["eyebrow"])}</div>' if s.get('eyebrow') else ''
    sub = f'<div style="font-size:50px;line-height:1.25;color:#fff;margin-top:18px;font-weight:700;font-family:"Plus Jakarta Sans";letter-spacing:-.01em;text-shadow:0 2px 14px rgba(0,0,0,.5)">{G.esc(s["sub"])}</div>' if s.get('sub') else ''
    centre = s.get('align') == 'center'
    block = (f'<div style="position:absolute;left:64px;right:64px;{"top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center" if centre else "bottom:720px"}">'
             f'{eb}{title}{sub}</div>') if (title or eb or sub) else ''
    return (f'<!doctype html><html><head><meta charset="utf-8"><style>{G.CSS} html,body{{width:{W}px;height:{H}px;background:transparent}}'
            '.label{color:#fff}</style></head><body style="background:transparent">'
            '<div style="position:absolute;left:0;right:0;top:0;height:560px;background:linear-gradient(180deg,rgba(10,12,20,.55),rgba(10,12,20,0))"></div>'
            f'<div style="position:absolute;left:0;right:0;bottom:0;height:{1100 if centre else 900}px;background:linear-gradient(0deg,rgba(10,12,20,.78),rgba(10,12,20,.35) 55%,rgba(10,12,20,0))"></div>'
            f'<div class="top" style="top:290px"><div style="position:relative"><div style="position:absolute;left:-90px;top:-70px;width:420px;height:230px;background:radial-gradient(closest-side,rgba(10,12,20,.5),rgba(10,12,20,.25) 55%,rgba(10,12,20,0))"></div>'
            f'<div style="position:relative">{G.logo(78)}</div><div class="label" style="position:relative;margin-top:14px;font-size:20px"><i></i>{G.esc(spec["series"])}</div></div></div>'
            f'<div class="rep" style="top:300px;right:72px">Representative footage</div>{block}</body></html>')


def fetch(spec, key, cache):
    c = spec['clips'][key]; f = os.path.join(cache, key + '.mp4')
    if not os.path.exists(f):
        os.makedirs(cache, exist_ok=True); subprocess.run(['curl', '-sSfL', '-m', '600', '-o', f, c['url']], check=True)
    return f


def main(spec_path, out, stills=None):
    from playwright.sync_api import sync_playwright
    spec = json.load(open(spec_path)); base = os.path.dirname(os.path.abspath(spec_path))
    cache = os.path.join(base, 'out', '.clips'); tmp = tempfile.mkdtemp(prefix='clipreel_')
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        for i, s in enumerate(spec['shots']):
            pg.set_content(overlay_html(spec, s)); pg.evaluate('document.fonts.ready')
            pg.screenshot(path=os.path.join(tmp, f'ov{i}.png'), omit_background=True)
        b.close()
    vf = f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},eq=contrast=1.05:saturation=1.08,setsar=1'
    segs = []
    for i, s in enumerate(spec['shots']):
        src = fetch(spec, s['clip'], cache); seg = os.path.join(tmp, f'seg{i}.mp4'); d = s['seconds']
        if stills is not None:
            os.makedirs(stills, exist_ok=True)
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(s['start'] + d / 2), '-i', src, '-i', os.path.join(tmp, f'ov{i}.png'),
                            '-filter_complex', f'[0:v]{vf}[v];[v][1:v]overlay', '-frames:v', '1', os.path.join(stills, f'{i + 1:02d}.png')], check=True)
            continue
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(s['start']), '-t', str(d), '-i', src, '-loop', '1', '-t', str(d), '-i', os.path.join(tmp, f'ov{i}.png'),
                        '-filter_complex', f'[0:v]{vf}[v];[1:v]format=rgba,fade=in:st=0.25:d=0.5:alpha=1[o];[v][o]overlay=shortest=1,format=yuv420p',
                        '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-r', str(FPS), seg], check=True)
        segs.append((seg, d))
    if stills is None:
        inputs, chain, off, prev = [], '', 0.0, '[0:v]'
        for k, (seg, d) in enumerate(segs): inputs += ['-i', seg]
        for k in range(1, len(segs)):
            off += segs[k - 1][1] - XF; lab = f'[x{k}]'
            chain += f'{prev}[{k}:v]xfade=transition=fade:duration={XF}:offset={off:.3f}{lab};'; prev = lab
        cmd = ['ffmpeg', '-y', '-loglevel', 'error', *inputs]
        cmd += ['-filter_complex', chain.rstrip(';'), '-map', prev] if chain else ['-map', '0:v']
        cmd += ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]
        subprocess.run(cmd, check=True); print(out)
    shutil.rmtree(tmp)


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) not in (2, 4): raise SystemExit(__doc__)
    main(a[0], a[1], a[3] if len(a) == 4 and a[2] == '--stills' else None)
