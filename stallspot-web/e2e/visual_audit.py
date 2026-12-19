"""Visual audit: every portal page at phone, tablet and desktop widths, against StallSpot Dev demo data.

For each page and width it saves a screenshot and flags:
  overflow  - the page scrolls sideways, or an element sticks out past the screen edge
  overlap   - two pieces of text drawn on top of each other
  contrast  - text below WCAG AA against its (blended, glass) background
  tap       - buttons / links / fields shorter than 40 px on phones
  image     - a picture that fails to load (missing file or wrong path), e.g. the StallSpot logo
Usage:  python e2e/visual_audit.py http://localhost:5173 [out_dir]
Exit code 1 if anything is flagged. Never point it at production.
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else 'http://localhost:5173'
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/visual-audit')
PW = 'Demo-34fesufDb8BWlE'
SIZES = {'phone': (360, 780), 'tablet': (768, 1024), 'desktop': (1280, 800)}
PAGES = {
    None: ['/', '/explore', '/legal', '/legal/privacy', '/legal/grievance', '/delete-account', '/help', '/family', '/family/gifting', '/family/spotlight', '/family/gather', '/family/community', '/explore?originals=1', '/e/pricing-your-stall-vendor-meetup-demo', '/no-such-page', '/e/koregaon-park-winter-flea', '/e/viman-nagar-sunday-popup', '/e/pashan-lakeside-organic-market',
           '/saved', '/signin', '/signup', '/admin/login', '/verify', '/v/candle-craft-co'],
    'candle-craft-co': ['/vendor', '/vendor/requests', '/vendor/bookings', '/vendor/payments', '/vendor/help', '/vendor/brand', '/vendor/profile'],
    'kp-collective': ['/organizer', '/organizer/events', '/organizer/events/#first', '/organizer/leads', '/organizer/vendors', '/organizer/bookings',
                      '/organizer/payments', '/organizer/plans', '/organizer/analytics', '/organizer/help', '/organizer/staff', '/organizer/settings'],
    'admin': ['/admin', '/admin/customers', '/admin/support', '/admin/sales', '/admin/setup', '/admin/organizers', '/admin/plans', '/admin/payments', '/admin/reports', '/admin/audit', '/admin/family', '/admin/outreach', '/admin/brands', '/admin/team', '/admin/settings'],
}

# Yellow buttons actually on screen together at the current scroll position (pinned bars can hide themselves while the
# page's own main button is in view, so the estimate in PROBE is confirmed by really scrolling: see confirm_buttons).
ON_SCREEN = r"""() => [...document.querySelectorAll('.btn-primary')].filter(e => { if (e.closest('.tour-card')) return false;
  for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (+s.opacity < 0.05 || s.visibility === 'hidden' || s.display === 'none') return false }
  const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight)) return false;
  // counts only if most of it can be seen: 2 of 3 points down its middle are on screen and not covered by a bar
  const x = r.left + r.width / 2;
  const hits = [0.25, 0.5, 0.75].map(f => r.top + r.height * f).filter(y => y > 0 && y < innerHeight)
    .filter(y => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)) }).length;
  return hits >= 2 }).map(e => e.textContent.trim().slice(0, 24))"""

def confirm_buttons(pg):
    """Scroll through the page as a person would; return the largest set of yellow buttons seen at once."""
    worst, h, H = [], pg.evaluate('innerHeight'), pg.evaluate('document.scrollingElement.scrollHeight')
    for y in range(0, max(1, H - h + 80), max(80, h // 3)):
        pg.evaluate(f'window.scrollTo(0, {y})'); pg.wait_for_timeout(180)
        seen = pg.evaluate(ON_SCREEN)
        if len(seen) > len(worst): worst = seen
    pg.evaluate('window.scrollTo(0, 0)')
    return worst

PROBE = r"""(isPhone) => {
  const W = innerWidth, out = [];
  const vis = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 1 && r.height > 1; };
  const name = el => (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')
    + ' "' + (el.innerText || el.getAttribute('aria-label') || el.alt || '').trim().slice(0, 40).replace(/\s+/g, ' ') + '"');
  const scrollsX = el => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return p !== document.body && p !== document.documentElement; } return false; };
  if (document.scrollingElement.scrollWidth > W + 1) out.push(['overflow', `page is ${document.scrollingElement.scrollWidth}px wide on a ${W}px screen`]);
  const all = [...document.querySelectorAll('body *')].filter(vis);
  for (const el of all) { const r = el.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !scrollsX(el) && getComputedStyle(el).position !== 'fixed' && !el.closest('[aria-hidden=true]'))
      { out.push(['overflow', name(el) + ` spans ${Math.round(r.left)}..${Math.round(r.right)}`]); if (out.length > 40) break; } }
  // text leaves
  const hidden = el => { for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p);
      if (s.clip !== 'auto' || s.clipPath !== 'none' || (p.tagName === 'DETAILS' && !p.open && p !== el.closest('summary')?.parentElement)) return true; } return false; };
  const pinned = el => { for (let p = el; p && p !== document.body; p = p.parentElement) { const q = getComputedStyle(p).position; if (q === 'fixed' || q === 'sticky') return true; } return false; };
  const texts = all.filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !el.closest('svg,[aria-hidden=true],option,select') && !hidden(el));
  const rect = el => { const rg = document.createRange(); rg.selectNodeContents(el); const rs = [...rg.getClientRects()].filter(x => x.width > 2); return rs; };
  const boxes = texts.map(el => [el, rect(el)]);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, ra] = boxes[i], [b, rb] = boxes[j]; if (a.contains(b) || b.contains(a) || pinned(a) || pinned(b)) continue;  // pinned bars are checked by the end-of-page test
    if (ra.some(x => rb.some(y => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 4 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 4)))
      out.push(['overlap', name(a) + '  ×  ' + name(b)]); }
  // contrast against blended backgrounds (glass = translucent layers)
  const rgba = s => { const m = s.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1] : [0, 0, 0, 0]; };
  const lum = ([r, g, b]) => { const f = c => (c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, bot) => { const a = top[3]; return [0, 1, 2].map(k => top[k] * a + bot[k] * (1 - a)).concat(1); };
  const bgOf = el => { const layers = []; let img = false;
    for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); const c = rgba(s.backgroundColor);
      if (s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('url')) img = true;
      if (c[3] > 0) layers.push(c); if (c[3] >= 1) break; }
    let col = [255, 255, 255, 1]; for (const l of layers.reverse()) col = over(l, col); return [col, img]; };
  for (const el of texts) { const s = getComputedStyle(el); let fg = rgba(s.color); const [bg, img] = bgOf(el); fg = over(fg, bg);
    const L1 = lum(fg), L2 = lum(bg), cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    if (cr < (big ? 3 : 4.5) && !el.closest('button:disabled,[disabled]')) out.push(['contrast', `${cr.toFixed(2)}:1 ${name(el)}${img ? ' (on gradient)' : ''}`]); }
  // broken pictures: an <img> that finished loading with no pixels (missing file, wrong path)
  for (const im of document.querySelectorAll('img')) if (im.complete && im.naturalWidth === 0 && !hidden(im)) out.push(['image', `broken ${(im.getAttribute('src') || '').slice(0, 80)} ${name(im)}`]);
  if (isPhone) for (const el of all.filter(e => e.matches('button, input:not([type=checkbox]):not([type=radio]), select, textarea, a.btn, [role=button], nav a, .tab, a[class*=btn]')).filter(e => !hidden(e))) {
    const r = el.getBoundingClientRect(); if (r.height < 40 || r.width < 40) out.push(['tap', `${Math.round(r.width)}×${Math.round(r.height)} ${name(el)}`]); }
  // button hierarchy: at most one yellow (primary) button on any phone screen (see BUTTONS in styles.css)
  if (isPhone) { const shown = e => { for (let p = e; p; p = p.parentElement) if (+getComputedStyle(p).opacity < 0.05) return false; return true };
    const prim = all.filter(e => e.matches('.btn-primary') && vis(e) && shown(e) && !e.closest('.tour-card'));
    const fixedN = prim.filter(pinned).length, ys = prim.filter(e => !pinned(e)).map(e => e.getBoundingClientRect().top + scrollY);
    const docH = document.scrollingElement.scrollHeight; let worst = 0;
    for (let y = 0; y < docH; y += 80) worst = Math.max(worst, fixedN + ys.filter(v => v >= y && v < y + innerHeight - 160).length);
    if (worst > 1) out.push(['buttons', `${worst} yellow buttons on one screen: ${prim.map(e => e.textContent.trim().slice(0, 24)).join(' | ')}`]); }
  // nothing may stay hidden behind a pinned bottom bar once you scroll to the end
  const bars = all.filter(el => getComputedStyle(el).position === 'fixed' && el.getBoundingClientRect().bottom >= innerHeight - 2 && el.getBoundingClientRect().height < 140);
  if (bars.length) { window.scrollTo(0, 1e7); const top = Math.min(...bars.map(b => b.getBoundingClientRect().top));
    const main = document.querySelector('main') || document.body; const last = [...main.querySelectorAll('*')].filter(e => vis(e) && !bars.some(b => b.contains(e)) && !pinned(e));
    const low = last.reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
    if (low > top + 2) out.push(['overflow', `end of page sits ${Math.round(low - top)}px under the bottom bar`]); window.scrollTo(0, 0); }
  const logo = [...document.querySelectorAll('img')].find(i => /stallspot/i.test(i.alt + i.src) && vis(i));
  return { issues: out, logo: logo ? Math.round(logo.getBoundingClientRect().height) : null };
}"""


def sign_in(ctx, who):
    pg = ctx.new_page()
    url = '/admin/login' if who == 'admin' else '/signin'
    pg.goto(BASE + url); pg.get_by_label('Work email or mobile number' if who == 'admin' else 'Email or mobile number', exact=True).fill(f'{who}@demo.stallspot.test'); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in to admin' if who == 'admin' else 'Sign in', exact=True).click(); pg.wait_for_timeout(4000); return pg


def main():
    OUT.mkdir(parents=True, exist_ok=True); report = {}; total = 0
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for who, paths in PAGES.items():
            ctx = br.new_context(viewport={'width': 1280, 'height': 800}); ctx.add_init_script("try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.intro', '1') } catch (e) {}")  # tours: tour_check.py
            pg = sign_in(ctx, who) if who else ctx.new_page()
            errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            for path in paths:
                if path.endswith('#first'):
                    pg.set_viewport_size({'width': 1280, 'height': 800}); pg.goto(BASE + '/organizer/events'); pg.wait_for_timeout(3000)
                    href = pg.locator('a[href^="/organizer/events/"]').first.get_attribute('href'); path = href or '/organizer/events'
                for size, (w, h) in SIZES.items():
                    pg.set_viewport_size({'width': w, 'height': h}); pg.goto(BASE + path); pg.wait_for_timeout(3500)
                    res = pg.evaluate(PROBE, size == 'phone')
                    seen = set(); issues = [i for i in res['issues'] if not (tuple(i) in seen or seen.add(tuple(i)))]
                    if any(k == 'buttons' for k, _ in issues):  # confirm by really scrolling
                        real = confirm_buttons(pg)
                        issues = [i for i in issues if i[0] != 'buttons'] + ([['buttons', f'{len(real)} yellow buttons on screen together: ' + ' | '.join(real)]] if len(real) > 1 else [])
                    key = f'{who or "public"} {path} @{size}'
                    report[key] = {'logo_px': res['logo'], 'issues': issues}; total += len(issues)
                    pg.screenshot(path=str(OUT / f"{(who or 'public')}{path.replace('/', '_') or '_home'}@{size}.png"), full_page=True)
            if errors: report[f'{who or "public"} page errors'] = {'issues': [['error', e] for e in errors]}; total += len(errors)
            ctx.close()
        br.close()
    (OUT / 'report.json').write_text(json.dumps(report, indent=1))
    for k, v in report.items():
        for kind, msg in v['issues']: print(f'{kind:9} {k}: {msg}')
    print(f'\n{total} issue(s) across {len(report)} page/size checks · screenshots in {OUT}')
    sys.exit(1 if total else 0)


if __name__ == '__main__':
    main()
