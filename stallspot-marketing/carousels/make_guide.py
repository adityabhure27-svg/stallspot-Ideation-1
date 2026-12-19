"""City market guide carousels: a JSON spec in, one 1080x1350 PNG per slide out (Instagram 4:5).

Usage:  python3 make_guide.py spec.json OUT_DIR

Knowledge-post look in StallSpot's identity (owner, 19 Dec 2026): real photography under frosted-glass cards, the StallSpot
logo (stallspot-web/public/brand/stallspot-logo-dark.png: white "stall", placed straight on the photo, never in a box), brand yellow/red/coral with navy ink, Plus Jakarta Sans + Inter. No cartoons, no launch
lines, no website plugs, no photo-library names on the slides.
Instagram safe zones: logo and series label top-LEFT (the carousel "1/7" counter covers the top-right corner), the
"Representative photo" note bottom-right above the page number, 56 px+ side margins (the profile grid crops 4:5 to 3:4). One city per post; facts only from the Buzz market tracker.
Photos: free-licence Unsplash or Pexels only (Pexels: give "url" = images.pexels.com/photos/ID/pexels-photo-ID.jpeg?w=1600) (source kept in the spec, not shown), labelled "Representative photo" on the slide.
They are downloaded into OUT_DIR/../.photos (git-ignored) from images.unsplash.com by id.
Fonts in ~/.fonts: Plus Jakarta Sans (Google Fonts, OFL, raw.githubusercontent.com/google/fonts/main/ofl/plusjakartasans/), Inter.

Spec: {"series", "series_short", "theme"?, "caption", "source", "photos": {key: {id, by, page}}, "slides": [...]}
  theme (per post, or per slide): glass (photo full-bleed under frosted cards, default) | paper (cream page, framed
  photo, white cards) | bold (brand-yellow page, arch-framed photo, white cards). Rotate themes so days look different.   (cover/list titles may use <mark>)
  cover   {photo, kicker, title, dates, facts: [[number, label], ...]}
  list    {photo, kicker, title, groups: [{label, rows: [[name, place, entry], ...]}]}
  feature {photo, tag, title, sub?, rows: [[label, value], ...]}
  notes   {photo, title, items: [[heading, text], ...], close?}
  story   {photo, tag, title, body, rep?}           one idea in a short paragraph (craft stories, tips)
  cover also takes lede? (a line under the title) and facts is optional
"""
import base64, html, json, os, subprocess, sys

W, H = 1080, 1350
BRAND = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'stallspot-web', 'public', 'brand')
CSS = """
:root{--ink:#10172A;--ink2:#4B5568;--y:#FECF03;--ysoft:#FFF3B0;--red:#DE252D;--redink:#B01D24;--coral:#FF8A65;--cream:#FFF7ED;
      --glass:rgba(255,255,255,.70);--glass2:rgba(255,255,255,.86);--gb:rgba(255,255,255,.9)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1350px;overflow:hidden;background:var(--cream);color:var(--ink);font-family:Inter,sans-serif}
.h{font-family:'Plus Jakarta Sans',sans-serif;font-weight:800;letter-spacing:-.02em}
mark{background:linear-gradient(180deg,transparent 58%,var(--y) 58%);color:inherit;padding:0 6px;border-radius:4px}
.bg{position:absolute;inset:0;background-size:cover;background-position:center}
.blur{position:absolute;inset:-60px;background-size:cover;background-position:center;filter:blur(26px) saturate(130%)}
.wash{position:absolute;inset:0;background:radial-gradient(700px 520px at 92% 6%,rgba(254,207,3,.38),transparent 70%),
      radial-gradient(640px 520px at 0% 100%,rgba(255,138,101,.34),transparent 70%)}
.glass{background:var(--glass);border:1.5px solid var(--gb);border-radius:40px;
       box-shadow:0 24px 60px rgba(16,23,42,.22),inset 0 1px 0 rgba(255,255,255,.9);
       -webkit-backdrop-filter:blur(26px) saturate(160%);backdrop-filter:blur(26px) saturate(160%)}
.glass2{background:var(--glass2)}
.chip{display:inline-flex;align-items:center;gap:14px;padding:14px 24px;border-radius:999px}
.pill{display:inline-block;background:var(--y);color:var(--ink);font-family:'Plus Jakarta Sans';font-weight:800;font-size:24px;
      padding:10px 22px;border-radius:999px;letter-spacing:.01em}
.eyebrow{font-family:'Plus Jakarta Sans';font-weight:800;font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:var(--redink)}
.rep{position:absolute;font-size:16px;color:rgba(255,255,255,.88);text-shadow:0 1px 4px rgba(0,0,0,.7)}
.top{position:absolute;left:56px;right:56px;top:52px;display:flex;justify-content:space-between;align-items:center}
.foot{position:absolute;left:56px;right:56px;bottom:44px;display:flex;justify-content:space-between;align-items:center}
.mark-logo{display:block;filter:drop-shadow(0 2px 12px rgba(0,0,0,.45)) drop-shadow(0 0 2px rgba(0,0,0,.25))}
.label{font-family:'Plus Jakarta Sans';font-weight:700;font-size:19px;letter-spacing:.18em;text-transform:uppercase;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.55),0 0 14px rgba(0,0,0,.35);display:flex;align-items:center;gap:12px}
.label i{width:10px;height:10px;border-radius:50%;background:var(--y);box-shadow:0 0 0 3px rgba(254,207,3,.25)}
/* theme: paper (cream page, framed photo, solid white cards) */
body.paper,body.bold{background:var(--cream)}
body.bold{background:var(--y)}
body.paper .scrim,body.paper .wash,body.paper .lglow,body.paper .blur,
body.bold .scrim,body.bold .wash,body.bold .lglow,body.bold .blur{display:none}
body.paper .bg{inset:auto;left:40px;right:40px;top:196px;height:740px;border-radius:36px}
body.bold .bg{inset:auto;left:110px;right:110px;top:190px;height:780px;border-radius:420px 420px 40px 40px;box-shadow:0 0 0 10px #fff}
body.paper .glass,body.bold .glass{background:#fff;border:1px solid rgba(16,23,42,.08);box-shadow:0 18px 50px rgba(16,23,42,.12);-webkit-backdrop-filter:none;backdrop-filter:none}
body.paper .label,body.bold .label,body.paper .rep,body.bold .rep{color:var(--ink);text-shadow:none}
body.paper .rep,body.bold .rep{color:var(--ink2)}
body.paper .ntitle,body.bold .ntitle{color:var(--ink)!important;text-shadow:none!important}
body.paper .mark-logo,body.bold .mark-logo{filter:none}
body.bold .label i{background:var(--red);box-shadow:none}
body.bold .closepill{background:var(--ink);color:#fff}
"""


def esc(s): return html.escape(str(s), quote=False)


def img_uri(f, mime): return f'data:{mime};base64,' + base64.b64encode(open(f, 'rb').read()).decode()


def photo_uri(spec, key, cache):
    p = spec['photos'][key]; f = os.path.join(cache, p['id'] + '.jpg')
    if not os.path.exists(f):
        os.makedirs(cache, exist_ok=True)
        url = p.get('url') or f"https://images.unsplash.com/{p['id']}?fm=jpg&q=85&w=1600"
        subprocess.run(['curl', '-sSfL', '-m', '90', '-o', f, url], check=True)
    return img_uri(f, 'image/jpeg')


LOGOS, THEME = {}, ['glass']
def logo(h=74):
    # glass: white "stall" on the photo; paper/bold: black "stall" on the light page
    name = 'stallspot-logo-dark.png' if THEME[0] == 'glass' else 'stallspot-logo-light.png'
    if name not in LOGOS: LOGOS[name] = img_uri(os.path.join(BRAND, name), 'image/png')
    return f'<img src="{LOGOS[name]}" class="mark-logo" style="height:{h}px">'


def top(spec, s):
    return '<div class="scrim" style="position:absolute;left:0;right:0;top:0;height:280px;background:linear-gradient(180deg,rgba(10,12,20,.62),rgba(10,12,20,.28) 55%,rgba(10,12,20,0))"></div>' \
           f'<div class="top"><div style="position:relative"><div class="lglow" style="position:absolute;left:-90px;top:-70px;width:420px;height:230px;background:radial-gradient(closest-side,rgba(10,12,20,.6),rgba(10,12,20,.3) 55%,rgba(10,12,20,0))"></div><div style="position:relative">{logo(74)}</div><div class="label" style="position:relative;margin-top:14px;font-size:17px"><i></i>{esc(s.get("kicker") or spec["series_short"])}</div></div></div>'


def foot(spec, i, n):
    return '<div class="scrim" style="position:absolute;left:0;right:0;bottom:0;height:120px;background:linear-gradient(0deg,rgba(10,12,20,.55),rgba(10,12,20,0))"></div>' \
           f'<div class="foot"><div class="label">{esc(spec["series"])}</div><div class="label">{i:02d} / {n:02d}</div></div>'


def rep(top_px=None, right=60): return f'<div class="rep" style="bottom:92px;right:{right}px">Representative photo</div>'  # bottom-right: Instagram's carousel counter covers the top-right corner


def cover(spec, s, uri, i, n):
    facts = ''.join(f'<div class="glass glass2" style="flex:1;border-radius:28px;padding:22px 26px">'
                    f'<div class="h" style="font-size:84px;line-height:1;color:var(--red)">{esc(a)}</div>'
                    f'<div style="font-size:25px;line-height:1.3;margin-top:6px;font-weight:600">{esc(b)}</div></div>' for a, b in s.get('facts', []))
    return f'''<div class="bg" style="background-image:url({uri})"></div><div class="wash"></div>
<div class="scrim" style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(16,23,42,.15),rgba(16,23,42,0) 30%,rgba(16,23,42,.25))"></div>
{top(spec, s)}{rep(146)}
<div class="glass" style="position:absolute;left:56px;right:56px;bottom:124px;padding:44px 44px 40px">
  <div class="eyebrow">{esc(s['dates'])}</div>
  <div class="h" style="font-size:100px;line-height:1.02;margin-top:14px">{s['title']}</div>
  {f'<div style="font-size:30px;line-height:1.4;color:var(--ink2);margin-top:20px;font-weight:500">{esc(s["lede"])}</div>' if s.get('lede') else ''}
  {f'<div style="display:flex;gap:22px;margin-top:32px">{facts}</div>' if facts else ''}</div>
{foot(spec, i, n)}'''


def list_(spec, s, uri, i, n):
    nrows = sum(len(g['rows']) for g in s['groups']); big = nrows <= 5
    fn, fs, pad = (35, 25, 20) if big else (31, 23, 18)
    groups = ''
    for g in s['groups']:
        rows = ''.join(f'''<div style="display:flex;align-items:center;gap:20px;padding:{pad}px 0;border-top:1px solid rgba(16,23,42,.08)">
  <div style="flex:1"><div class="h" style="font-size:{fn}px;font-weight:700;letter-spacing:-.01em;line-height:1.2">{esc(a)}</div>
  <div style="font-size:{fs}px;color:var(--ink2);margin-top:4px">{esc(b)}</div></div>
  <div style="font-size:{fs}px;font-weight:700;color:var(--redink);white-space:nowrap">{esc(c)}</div></div>''' for a, b, c in g['rows'])
        groups += f'<div style="margin-top:{28 if big else 28}px"><span class="pill" style="font-size:{22 if big else 20}px;padding:8px 18px;margin-bottom:10px">{esc(g["label"])}</span>{rows}</div>'
    return f'''<div class="blur" style="background-image:url({uri})"></div><div class="wash"></div>
{top(spec, s)}
<div style="position:absolute;left:56px;right:56px;top:168px;bottom:120px;display:flex;flex-direction:column;justify-content:center">
<div class="glass" style="padding:40px 44px 34px;{'' if big else 'flex:1'}">
  <div class="h" style="font-size:{76 if big else 70}px;line-height:1">{s['title']}</div>{groups}</div></div>
{foot(spec, i, n)}'''


def feature(spec, s, uri, i, n):
    rows = ''.join(f'''<div style="display:flex;gap:24px;padding:16px 0;border-top:1px solid rgba(16,23,42,.09)">
  <div class="eyebrow" style="width:120px;font-size:18px;padding-top:6px">{esc(a)}</div>
  <div style="flex:1;font-size:29px;line-height:1.3;font-weight:600">{esc(b)}</div></div>''' for a, b in s['rows'])
    sub = f'<div style="font-size:30px;color:var(--ink2);margin-top:8px;font-weight:600">{esc(s["sub"])}</div>' if s.get('sub') else ''
    return f'''<div class="bg" style="background-image:url({uri})"></div><div class="wash" style="opacity:.7"></div>
<div class="scrim" style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(16,23,42,.2),rgba(16,23,42,0) 25%,rgba(16,23,42,.1) 55%,rgba(16,23,42,.35))"></div>
{top(spec, s)}{rep(146)}
<div class="glass" style="position:absolute;left:56px;right:56px;bottom:124px;padding:40px 44px 26px">
  <span class="pill">{esc(s['tag'])}</span>
  <div class="h" style="font-size:72px;line-height:1.02;margin-top:20px">{esc(s['title'])}</div>{sub}
  <div style="margin-top:22px">{rows}</div></div>
{foot(spec, i, n)}'''


def notes(spec, s, uri, i, n):
    few = len(s['items']) <= 3
    hp, bp, pad, gap, num = (38, 30, 42, 28, 66) if few else (33, 26, 32, 22, 58)
    items = ''.join(f'''<div class="glass glass2" style="display:flex;gap:26px;align-items:flex-start;border-radius:32px;padding:{pad}px 36px;margin-top:{gap}px">
  <div class="h" style="flex:none;width:{num}px;height:{num}px;border-radius:50%;background:var(--y);display:flex;align-items:center;justify-content:center;font-size:{num // 2}px">{k + 1}</div>
  <div style="flex:1"><div class="h" style="font-size:{hp}px;font-weight:800;letter-spacing:-.01em">{esc(a)}</div>
  <div style="font-size:{bp}px;line-height:1.42;color:var(--ink2);margin-top:6px">{esc(b)}</div></div></div>'''
                    for k, (a, b) in enumerate(s['items']))
    close = f'<div style="text-align:center;margin-top:44px"><span class="pill closepill" style="font-size:32px;padding:16px 34px;box-shadow:0 14px 34px rgba(16,23,42,.25)">{esc(s["close"])}</span></div>' if s.get('close') else ''
    return f'''<div class="blur" style="background-image:url({uri})"></div><div class="wash"></div>
{top(spec, s)}
<div style="position:absolute;left:56px;right:56px;top:176px;bottom:120px;display:flex;flex-direction:column;justify-content:center">
  <div class="h ntitle" style="font-size:{96 if few else 88}px;line-height:1;color:#fff;text-shadow:0 4px 24px rgba(16,23,42,.45)">{esc(s['title'])}</div>{items}{close}</div>
{foot(spec, i, n)}'''


def story(spec, s, uri, i, n):
    return f'''<div class="bg" style="background-image:url({uri})"></div><div class="wash" style="opacity:.7"></div>
<div class="scrim" style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(16,23,42,.2),rgba(16,23,42,0) 25%,rgba(16,23,42,.1) 55%,rgba(16,23,42,.35))"></div>
{top(spec, s)}{rep(146) if s.get('rep', True) else ''}
<div class="glass" style="position:absolute;left:56px;right:56px;bottom:124px;padding:42px 44px 40px">
  <span class="pill">{esc(s['tag'])}</span>
  <div class="h" style="font-size:72px;line-height:1.02;margin-top:20px">{s['title']}</div>
  <div style="font-size:31px;line-height:1.45;color:var(--ink);margin-top:20px;font-weight:500">{esc(s['body'])}</div></div>
{foot(spec, i, n)}'''


KINDS = {'story': story, 'cover': cover, 'list': list_, 'feature': feature, 'notes': notes}


def main(spec_path, out):
    from playwright.sync_api import sync_playwright
    spec = json.load(open(spec_path)); os.makedirs(out, exist_ok=True)
    cache = os.path.join(os.path.dirname(os.path.abspath(out)), '.photos'); n = len(spec['slides'])
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        for i, s in enumerate(spec['slides'], 1):
            THEME[0] = s.get('theme') or spec.get('theme', 'glass')
            body = KINDS[s['type']](spec, s, photo_uri(spec, s['photo'], cache), i, n)
            pg.set_content(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body class="{THEME[0]}">{body}</body></html>')
            pg.evaluate('document.fonts.ready'); f = os.path.join(out, f'{i:02d}-{s["type"]}.png')
            pg.screenshot(path=f); print(f)
        b.close()


if __name__ == '__main__':
    if len(sys.argv) != 3: raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
