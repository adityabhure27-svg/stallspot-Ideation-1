"""StallSpot commercial maker: a Hindi (or English) live-action-style commercial from a shot list.

Usage:  python3 make_commercial.py SPEC.json OUT.mp4 [--stills DIR]

Each shot has a speaker (narrator or a character), a line of dialogue or voiceover, and a picture: a realistic photo at
images/<spec-name>/<shot id>.jpg (from a shoot, or generated from the shot's `prompt` + the cast descriptions). A shot with
no picture yet renders as a labelled storyboard card, so the cut, voices, captions and pace can be reviewed first.
Look: full-bleed photos with slow push-ins and pans, quick crossfade cuts, Devanagari captions shaped by Pillow/raqm,
a speaker tag on dialogue, sourced fact cards, and a brand end card. Sound: Kokoro voices per character (lang hi),
the original music loop from make_reel.py, ducked under the voice.
"""
import json, os, sys, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_reel as R

W, H, FPS, SR = 1080, 1920, 30, 44100
FONT_B = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
FONT_R = '/usr/share/fonts/truetype/google-fonts/Poppins-Medium.ttf'
LEAD, TAIL, PAUSE, XFADE = 0.2, 0.3, 0.18, 0.2

def F(size, bold=True): return ImageFont.truetype(FONT_B if bold else FONT_R, size, layout_engine=ImageFont.Layout.RAQM)

def wrap(draw, text, font, width):
    lines, cur = [], ''
    for w in text.split():
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=font) <= width or not cur: cur = t
        else: lines.append(cur); cur = w
    return lines + ([cur] if cur else [])

def rgba(h, a=255): h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


# ---------- audio ----------
def tts(spec):
    """Per shot: (audio at 44.1 kHz, [(start, end)] per sentence)."""
    k = R.kokoro(); out = []
    for s in spec['shots']:
        voice = spec['voices'][s['speaker']]; text = s.get('say') or s['line']
        parts, segs, t = [], [], 0.0
        for sent in [x for x in __import__('re').split(r'(?<=[।.!?])\s+', text.strip()) if x]:
            a, sr = k.create(sent, voice=R.voice_style(k, voice), speed=spec.get('speed', 1.05), lang=spec.get('language', 'hi'))
            a = np.interp(np.arange(0, len(a) * SR / sr) * sr / SR, np.arange(len(a)), a)
            nz = np.where(np.abs(a) > 0.01)[0]; a = a[max(nz[0] - 500, 0): nz[-1] + 1200] if len(nz) else a
            segs.append((t, t + len(a) / SR)); parts += [a, np.zeros(int(PAUSE * SR))]; t += len(a) / SR + PAUSE
        out.append((np.concatenate(parts[:-1]).astype(np.float32), segs))
    return out


# ---------- pictures ----------
def storyboard(spec, s, i):
    im = Image.new('RGB', (W, H), rgba(R.CREAM)[:3]); d = ImageDraw.Draw(im)
    d.rounded_rectangle((60, 300, W - 60, 1300), 40, fill=rgba(R.WHITE), outline=rgba(R.INK2), width=4)
    d.text((110, 360), f"STORYBOARD · SHOT {s['id']}", font=F(40), fill=rgba(R.RED))
    who = spec.get('names', {}).get(s['speaker'], 'Voiceover' if s['speaker'] == 'narrator' else s['speaker'])
    d.text((110, 430), f"{who}", font=F(44), fill=rgba(R.INK2))
    y = 540
    for line in wrap(d, s.get('board', ''), F(52), W - 220): d.text((110, y), line, font=F(52), fill=rgba(R.INK)); y += 72
    d.text((110, 1220), 'Picture to come: shoot or generate from the prompt', font=F(30, False), fill=rgba(R.INK2))
    return im

def picture(spec_path, spec, s, i):
    base = os.path.join(os.path.dirname(spec_path), 'images', os.path.splitext(os.path.basename(spec_path))[0])
    for ext in ('jpg', 'jpeg', 'png', 'webp'):
        p = os.path.join(base, f"{s['id']}.{ext}")
        if os.path.exists(p):
            im = Image.open(p).convert('RGB'); sc = max(W / im.width, H / im.height) * 1.12
            return im.resize((round(im.width * sc), round(im.height * sc)), Image.LANCZOS), True
    im = storyboard(spec, s, i); return im.resize((round(W * 1.06), round(H * 1.06)), Image.LANCZOS), False

def kenburns(big, t, d, i):
    """Slow push-in or pan across the oversized picture."""
    f = t / max(d, 1e-3); bw, bh = big.size
    cw, ch = bw / (1 + 0.06 * (f if i % 2 == 0 else 1 - f)), bh / (1 + 0.06 * (f if i % 2 == 0 else 1 - f))
    px = (bw - cw) * (0.5 + 0.35 * (f - 0.5) * (1 if i % 3 == 1 else -1 if i % 3 == 2 else 0))
    py = (bh - ch) * 0.45
    return big.resize((W, H), Image.BILINEAR, box=(px, py, px + cw, py + ch))


# ---------- overlays ----------
_cache = {}
def caption_img(words, speaker_name):
    key = (words, speaker_name)
    if key in _cache: return _cache[key]
    im = Image.new('RGBA', (W, 420), (0, 0, 0, 0)); d = ImageDraw.Draw(im); f = F(62)
    lines = wrap(d, words, f, W - 160); y = 420 - 40 - 88 * len(lines)
    if speaker_name:
        fn = F(38); tw = d.textlength(speaker_name, font=fn)
        d.rounded_rectangle(((W - tw) / 2 - 28, y - 86, (W + tw) / 2 + 28, y - 22), 32, fill=rgba(R.YELLOW))
        d.text((W / 2, y - 54), speaker_name, font=fn, fill=rgba(R.INK), anchor='mm')
    for ln in lines:
        d.text((W / 2, y + 44), ln, font=f, fill=(255, 255, 255, 255), anchor='mm', stroke_width=4, stroke_fill=(20, 16, 16, 230)); y += 88
    _cache[key] = im; return im

def fact_img(fact, a):
    im = Image.new('RGBA', (W, 520), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    ft, fs, fsrc = F(70), F(44), F(30, False)
    sub = wrap(d, fact['sub'], fs, W - 260); h = 150 + 60 * len(sub) + 60
    d.rounded_rectangle((70, 40, W - 70, 40 + h), 36, fill=rgba(R.WHITE, 240))
    d.rounded_rectangle((70, 40, 92, 40 + h), 11, fill=rgba(R.RED))
    d.text((130, 80), fact['title'], font=ft, fill=rgba(R.RED))
    y = 180
    for ln in sub: d.text((130, y), ln, font=fs, fill=rgba(R.INK)); y += 60
    d.text((130, y + 10), fact['source'], font=fsrc, fill=rgba(R.INK2))
    if a < 1: im.putalpha(im.getchannel('A').point(lambda v: int(v * a)))
    return im

def end_img(end, t):
    im = Image.new('RGB', (W, H), rgba(R.CREAM)[:3]); d = ImageDraw.Draw(im)
    a = min(1, t / 0.4)
    big = F(118); lines = wrap(d, end['big'], big, W - 160); y = 760
    for ln in lines: d.text((W / 2, y), ln, font=big, fill=rgba(R.INK), anchor='mm'); y += 150
    d.rectangle((W / 2 - 160 * a, y - 40, W / 2 + 160 * a, y - 26), fill=rgba(R.YELLOW))
    d.text((W / 2, y + 60), end['small'], font=F(34, False), fill=rgba(R.INK2), anchor='mm')
    logo = Image.open(R.LOGO).convert('RGB'); logo = logo.resize((360, round(360 * logo.height / logo.width)))
    im.paste(logo, ((W - 360) // 2, 1320)); return im


# ---------- render ----------
def timeline(spec, vos):
    out = []
    for s, (v, segs) in zip(spec['shots'], vos):
        d = LEAD + len(v) / SR + TAIL + (1.2 if s.get('end') else 0)
        tl = []   # caption chunks inside each sentence's real time span
        for sent, (a, b) in zip([x for x in __import__('re').split(r'(?<=[।.!?])\s+', s['line'].strip()) if x], segs):
            ws = sent.split(); ch = [' '.join(ws[j:j + 5]) for j in range(0, len(ws), 5)]; tot = sum(map(len, ch)) or 1; acc = 0
            for c in ch: tl.append((c, LEAD + a + acc / tot * (b - a), LEAD + a + (acc + len(c)) / tot * (b - a))); acc += len(c)
        out.append((d, tl))
    return out

def frame(spec_path, spec, i, t, d, tl, pics):
    s = spec['shots'][i]
    if s.get('end'): im = end_img(s['end'], t)
    else: im = kenburns(pics[i][0], t, d, i)
    im = im.convert('RGBA')
    if s.get('fact'): fa = min(1, max(0, (t - 0.3) / 0.3)); im.alpha_composite(fact_img(s['fact'], fa), (0, 230)) if fa > 0 else None
    if not s.get('end'):
        cur = [c for c, a, b in tl if a - 0.05 <= t]
        if cur and t < d - 0.1:
            name = spec.get('names', {}).get(s['speaker']) if s['speaker'] != 'narrator' else None
            im.alpha_composite(caption_img(cur[-1], name), (0, 1130))
    return im.convert('RGB')

def main():
    spec_path, out = sys.argv[1], sys.argv[2]; spec = json.load(open(spec_path))
    pics = [picture(spec_path, spec, s, i) if not s.get('end') else (None, True) for i, s in enumerate(spec['shots'])]
    if '--stills' in sys.argv:
        dd = sys.argv[sys.argv.index('--stills') + 1]; os.makedirs(dd, exist_ok=True)
        fake = [(np.zeros(int(SR * max(1, len(s['line'].split()) / 2.6))), [(0, len(s['line'].split()) / 2.6)]) for s in spec['shots']]
        for i, (d, tl) in enumerate(timeline(spec, fake)):
            frame(spec_path, spec, i, d * 0.7, d, tl, pics).save(os.path.join(dd, f'{i:02d}.png'))
        return
    vos = tts(spec); tlines = timeline(spec, [(v, sg) for v, sg in vos]); durs = [d for d, _ in tlines]; total = sum(durs)
    work = tempfile.mkdtemp(prefix='ad-')
    # audio: voices + ducked music + a soft whoosh on every cut
    voice = np.zeros(int((total + 1) * SR)); fx = np.zeros_like(voice); duck = np.zeros_like(voice); t0 = 0
    for (v, _), d in zip(vos, durs):
        R.add(voice, v, t0 + LEAD); i0 = int((t0 + LEAD) * SR); duck[i0:i0 + len(v)] = 1
        if t0 > 0: R.add(fx, R.sfx('whoosh'), t0 - 0.15, .35)
        t0 += d
    k = int(.25 * SR); duck = np.convolve(duck, np.ones(k) / k, 'same')
    mix = R.music(total, bpm=116) * (0.5 - 0.36 * duck) + voice + fx * 0.4
    mix = mix[:int(total * SR)]; mix = mix / max(1e-6, np.abs(mix).max()) * 0.9
    import soundfile as sf
    wav = os.path.join(work, 'mix.wav'); sf.write(wav, np.stack([mix, mix], 1), SR)
    vid = os.path.join(work, 'v.mp4')
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', vid], stdin=subprocess.PIPE)
    prev = None
    for i, (d, tl) in enumerate(tlines):
        n = round(d * FPS)
        for f in range(n):
            im = frame(spec_path, spec, i, f / FPS, d, tl, pics)
            if prev is not None and f < XFADE * FPS: im = Image.blend(prev, im, (f + 1) / (XFADE * FPS + 1))
            ff.stdin.write(im.tobytes())
            if f == n - 1: prev = im
    ff.stdin.close()
    if ff.wait() != 0: raise SystemExit('ffmpeg failed')
    tmp = out[:-4] + '.part.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', vid, '-i', wav, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '44100',
                    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp], check=True)
    os.replace(tmp, out); print(out, f'{total:.1f}s')

if __name__ == '__main__':
    main()
