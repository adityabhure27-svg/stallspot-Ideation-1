"""City market guide carousels: a JSON spec in, one 1080x1350 PNG per slide out (Instagram 4:5).

Usage:  python3 make_guide.py spec.json OUT_DIR

Editorial "knowledge post" look (owner, 19 Dec 2026): real photography, serif headlines, paper tones, no cartoons,
no launch lines, no website plugs. One city per post; facts only from the Buzz market tracker.
Photos: free-licence Unsplash only, labelled "Representative photo" with the photographer's name on every slide.
They are downloaded into OUT_DIR/../.photos (git-ignored) from images.unsplash.com by id.
Fonts: DM Serif Display (Google Fonts, OFL) in ~/.fonts, Inter.

Spec: {"series", "caption", "source", "photos": {key: {id, by, page}}, "slides": [...]}   (titles may use <em>)
  cover   {photo, kicker, title, dates, facts: [[number, label], ...]}
  list    {photo, kicker, title, groups: [{label, rows: [[name, place, entry], ...]}]}
  feature {photo, tag, title, sub?, rows: [[label, value], ...]}
  notes   {photo, title, items: [[heading, text], ...], close?}
"""
import base64, html, json, os, subprocess, sys

W, H = 1080, 1350
CSS = """
:root{--ink:#16130F;--ink2:#5E564C;--paper:#F3EDE2;--rule:#D9CFBF;--gold:#E2A43B;--rust:#A8492A}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1350px;overflow:hidden;background:var(--paper);color:var(--ink);font-family:Inter,sans-serif}
.serif{font-family:'DM Serif Display',serif;font-weight:400}
em{font-style:italic;color:var(--gold)}
.ph{position:absolute;left:0;top:0;width:1080px;background-size:cover;background-position:center}
.credit{position:absolute;right:28px;font-size:17px;letter-spacing:.02em;color:rgba(255,255,255,.9);text-shadow:0 1px 3px rgba(0,0,0,.85),0 0 10px rgba(0,0,0,.5)}
.foot{position:absolute;left:64px;right:64px;bottom:44px;display:flex;justify-content:space-between;font-size:19px;
      letter-spacing:.16em;text-transform:uppercase;color:var(--ink2);font-weight:600}
.kick{font-size:22px;letter-spacing:.22em;text-transform:uppercase;font-weight:700}
.tag{display:inline-block;background:var(--gold);color:var(--ink);font-weight:700;font-size:22px;letter-spacing:.16em;
     text-transform:uppercase;padding:12px 22px;border-radius:4px}
"""


def esc(s): return html.escape(str(s), quote=False)


def photo_uri(spec, key, cache):
    p = spec['photos'][key]; f = os.path.join(cache, p['id'] + '.jpg')
    if not os.path.exists(f):
        os.makedirs(cache, exist_ok=True)
        subprocess.run(['curl', '-sSfL', '-m', '90', '-o', f, f"https://images.unsplash.com/{p['id']}?fm=jpg&q=85&w=1600"], check=True)
    return 'data:image/jpeg;base64,' + base64.b64encode(open(f, 'rb').read()).decode()


def credit(spec, key): return f"Representative photo · {esc(spec['photos'][key]['by'])} / Unsplash"


def foot(spec, i, n, dark=False):
    c = ' style="color:rgba(255,255,255,.78)"' if dark else ''
    return f'<div class="foot"{c}><span>{esc(spec["series"])}</span><span>{i:02d} / {n:02d}</span></div>'


def cover(spec, s, uri, i, n):
    facts = ''.join(f'<div style="flex:1;border-top:2px solid rgba(255,255,255,.5);padding-top:18px">'
                    f'<div class="serif" style="font-size:92px;line-height:1;color:var(--gold)">{esc(a)}</div>'
                    f'<div style="font-size:26px;line-height:1.3;margin-top:8px;color:#fff;max-width:440px">{esc(b)}</div></div>'
                    for a, b in s['facts'])
    return f'''<div class="ph" style="height:1350px;background-image:url({uri})"></div>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,11,8,.55) 0%,rgba(14,11,8,.05) 30%,rgba(14,11,8,.35) 52%,rgba(14,11,8,.92) 78%,rgba(14,11,8,.96) 100%)"></div>
<div style="position:absolute;left:64px;top:64px;right:64px;display:flex;justify-content:space-between;color:#fff">
  <span class="kick">{esc(s['kicker'])}</span><span class="kick" style="opacity:.8">{esc(s['dates'])}</span></div>
<div style="position:absolute;left:64px;right:64px;bottom:150px;color:#fff">
  <div class="serif" style="font-size:132px;line-height:.98;letter-spacing:-.01em">{s['title']}</div>
  <div style="display:flex;gap:48px;margin-top:48px">{facts}</div></div>
<div class="credit" style="top:118px">{credit(spec, s['photo'])}</div>
{foot(spec, i, n, dark=True)}'''


def list_(spec, s, uri, i, n):
    groups = ''
    for g in s['groups']:
        rows = ''.join(f'''<div style="display:flex;align-items:baseline;gap:24px;padding:14px 0;border-bottom:1px solid var(--rule)">
  <div style="flex:1"><div style="font-size:29px;font-weight:700;line-height:1.2">{esc(a)}</div>
  <div style="font-size:22px;color:var(--ink2);margin-top:4px">{esc(b)}</div></div>
  <div style="font-size:22px;font-weight:600;color:var(--rust);white-space:nowrap">{esc(c)}</div></div>''' for a, b, c in g['rows'])
        groups += f'<div style="margin-top:22px"><div class="kick" style="font-size:18px;color:var(--rust)">{esc(g["label"])}</div>{rows}</div>'
    return f'''<div class="ph" style="height:330px;background-image:url({uri})"></div>
<div style="position:absolute;left:0;top:0;width:1080px;height:330px;background:linear-gradient(180deg,rgba(14,11,8,.35),rgba(14,11,8,.0) 40%,rgba(14,11,8,.45))"></div>
<div class="credit" style="top:290px">{credit(spec, s['photo'])}</div>
<div style="position:absolute;left:64px;top:56px;color:#fff" class="kick">{esc(s['kicker'])}</div>
<div style="position:absolute;left:64px;right:64px;top:362px">
  <div class="serif" style="font-size:74px;line-height:1">{esc(s['title'])}</div>{groups}</div>
{foot(spec, i, n)}'''


def feature(spec, s, uri, i, n):
    rows = ''.join(f'''<div style="display:flex;gap:28px;padding:18px 0;border-top:1px solid var(--rule)">
  <div class="kick" style="width:130px;font-size:19px;color:var(--rust);padding-top:7px">{esc(a)}</div>
  <div style="flex:1;font-size:31px;line-height:1.3;font-weight:500">{esc(b)}</div></div>''' for a, b in s['rows'])
    sub = f'<div class="serif" style="font-size:40px;font-style:italic;color:var(--ink2);margin-top:6px">{esc(s["sub"])}</div>' if s.get('sub') else ''
    return f'''<div class="ph" style="height:780px;background-image:url({uri})"></div>
<div style="position:absolute;left:0;top:0;width:1080px;height:780px;background:linear-gradient(180deg,rgba(14,11,8,.25),rgba(14,11,8,0) 35%,rgba(14,11,8,0) 70%,rgba(14,11,8,.5))"></div>
<div style="position:absolute;left:64px;top:700px"><span class="tag">{esc(s['tag'])}</span></div>
<div class="credit" style="top:740px">{credit(spec, s['photo'])}</div>
<div style="position:absolute;left:64px;right:64px;top:826px">
  <div class="serif" style="font-size:80px;line-height:1.0">{esc(s['title'])}</div>{sub}
  <div style="margin-top:30px">{rows}</div></div>
{foot(spec, i, n)}'''


def notes(spec, s, uri, i, n):
    items = ''.join(f'''<div style="display:flex;gap:30px;padding:26px 0;border-top:1px solid var(--rule)">
  <div class="serif" style="font-size:58px;line-height:.9;color:var(--gold);width:56px">{k + 1}</div>
  <div style="flex:1"><div style="font-size:31px;font-weight:700">{esc(a)}</div>
  <div style="font-size:26px;line-height:1.38;color:var(--ink2);margin-top:6px">{esc(b)}</div></div></div>'''
                    for k, (a, b) in enumerate(s['items']))
    close = f'<div class="serif" style="font-size:46px;font-style:italic;color:var(--rust);border-top:1px solid var(--rule);padding-top:28px">{esc(s["close"])}</div>' if s.get('close') else ''
    return f'''<div class="ph" style="height:300px;background-image:url({uri});background-position:center 12%"></div>
<div class="credit" style="top:262px">{credit(spec, s['photo'])}</div>
<div style="position:absolute;left:64px;right:64px;top:350px">
  <div class="serif" style="font-size:86px;line-height:1;margin-bottom:26px">{esc(s['title'])}</div>{items}{close}</div>
{foot(spec, i, n)}'''


KINDS = {'cover': cover, 'list': list_, 'feature': feature, 'notes': notes}


def main(spec_path, out):
    from playwright.sync_api import sync_playwright
    spec = json.load(open(spec_path)); os.makedirs(out, exist_ok=True)
    cache = os.path.join(os.path.dirname(os.path.abspath(out)), '.photos'); n = len(spec['slides'])
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        for i, s in enumerate(spec['slides'], 1):
            body = KINDS[s['type']](spec, s, photo_uri(spec, s['photo'], cache), i, n)
            pg.set_content(f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{body}</body></html>')
            pg.evaluate('document.fonts.ready'); f = os.path.join(out, f'{i:02d}-{s["type"]}.png')
            pg.screenshot(path=f); print(f)
        b.close()


if __name__ == '__main__':
    if len(sys.argv) != 3: raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
