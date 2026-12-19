"""First-time walkthroughs, checked for real against StallSpot Dev. Usage: python3 tour_check.py <base_url>

For each walkthrough (home, event page, vendor workspace, organizer workspace, organizer event setup, plans & billing) at phone (390)
and desktop (1280) widths: it starts on its own for a first-time visitor, every planned step finds its element,
the card stays fully on screen and never covers the highlighted element, Back/Next/Done work, and it doesn't come
back once finished. Demo accounts' "seen" list is reset at the end so the team still gets the tours.
"""
import sys, json, urllib.request
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
VENDOR, ORG = 'candle-craft-co@demo.stallspot.test', 'kp-collective@demo.stallspot.test'
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None, method=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method=method or ('POST' if body is not None else 'GET'),
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
def reset(email):
    tok = api('/auth/v1/token?grant_type=password', {'email': email, 'password': PW})['access_token']
    api('/auth/v1/user', {'data': {'tours_seen': []}}, tok, 'PUT'); return tok
for e in (VENDOR, ORG): reset(e)
org_tok = api('/auth/v1/token?grant_type=password', {'email': ORG, 'password': PW})['access_token']
ev_id = api('/rest/v1/events?slug=eq.koregaon-park-winter-flea&select=id', token=org_tok)[0]['id']

TOURS = [  # name, who signs in, path, planned steps
    ('home', None, '/', 8), ('event', None, '/e/koregaon-park-winter-flea', 7),
    ('vendor', VENDOR, '/vendor', 8), ('organizer', ORG, '/organizer', 8), ('org-event', ORG, f'/organizer/events/{ev_id}', 6),
    ('plans', ORG, '/organizer/plans', 3), ('help', None, '/help', 2), ('family', None, '/family', 1), ('gifting', None, '/family/gifting', 1),
    ('brand-edit', VENDOR, '/vendor/brand', 2), ('find-vendors', ORG, '/organizer/vendors', 2), ('verify', None, '/verify', 1), ('org-staff', ORG, '/organizer/staff', 1),
]
WALK = r"""() => { const c = document.querySelector('.tour-card'); if (!c) return null; const s = document.querySelector('.tour-spot');
  const r = c.getBoundingClientRect(), q = s ? s.getBoundingClientRect() : null;
  const inside = r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
  const covers = q ? Math.min(r.right, q.right - 8) - Math.max(r.left, q.left + 8) > 4 && Math.min(r.bottom, q.bottom - 8) - Math.max(r.top, q.top + 8) > 4 : false;
  return { count: c.querySelector('.tour-count').textContent, title: c.querySelector('h3').textContent, inside, covers, spot: !!q }; }"""

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        for size, (w, h) in (('phone', (390, 844)), ('desktop', (1280, 900))):
            for name, who, path, planned in TOURS:
                ctx = b.new_context(viewport={'width': w, 'height': h}); ctx.add_init_script("try { sessionStorage.setItem('stallspot.intro', '1') } catch (e) {}"); pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
                if who:
                    api('/auth/v1/user', {'data': {'tours_seen': []}}, api('/auth/v1/token?grant_type=password', {'email': who, 'password': PW})['access_token'], 'PUT')
                    pg.goto(f'{BASE}/signin?next={path}'); pg.get_by_label('Email or mobile number', exact=True).fill(who); pg.get_by_label('Password').fill(PW)
                    pg.get_by_role('button', name='Sign in', exact=True).click(); pg.wait_for_url(f'**{path}', timeout=20000)
                else:
                    pg.goto(BASE + path)
                try: pg.wait_for_selector('.tour-card', timeout=20000); started = True  # waits for the page's data (Dev database)
                except Exception: started = False
                step(f'{name} @{size}: starts on first visit', started)
                if not started: ctx.close(); continue
                seen, bad = [], []
                for _ in range(planned + 2):
                    pg.wait_for_timeout(1400)  # smooth scroll settles
                    st = pg.evaluate(WALK)
                    if not st: break
                    seen.append(st['title'])
                    if not st['inside']: bad.append(f"'{st['title']}' off screen")
                    if st['covers']: bad.append(f"'{st['title']}' covers its target")
                    if not st['spot']: bad.append(f"'{st['title']}' has no highlight")
                    if len(seen) == 2:  # Back works once
                        pg.locator('.tour-card').get_by_role('button', name='Back').click(); pg.wait_for_timeout(400)
                        back_ok = pg.evaluate(WALK)['title'] == seen[0]
                        if not back_ok: bad.append('Back did not return to step 1')
                        pg.locator('.tour-card').get_by_role('button', name='Next').click(); pg.wait_for_timeout(400)
                    btn = pg.locator('.tour-card').get_by_role('button', name='Done')
                    if btn.count(): btn.click(); break
                    pg.locator('.tour-card').get_by_role('button', name='Next').click()
                step(f'{name} @{size}: all {planned} steps shown', len(seen) == planned, ' → '.join(seen))
                step(f'{name} @{size}: card on screen, target visible', not bad, '; '.join(bad))
                pg.wait_for_timeout(500); pg.reload(); pg.wait_for_timeout(3500)
                step(f'{name} @{size}: does not repeat once done', pg.locator('.tour-card').count() == 0)
                help_btn = pg.locator('[data-tour="tour-help"]:visible').first
                help_btn.click()
                try: pg.wait_for_selector('.tour-card', timeout=10000); replayed = True
                except Exception: replayed = False
                step(f'{name} @{size}: ? replays it', replayed and pg.locator('.tour-card').count() == 1)
                pg.keyboard.press('Escape')
                try: pg.wait_for_selector('.tour-card', state='detached', timeout=3000); closed = True
                except Exception: closed = False
                step(f'{name} @{size}: Esc closes it', closed)
                ctx.close()
    except Exception as e:
        step('run completed', False, str(e)[:300])
    finally:
        b.close()
        for e in (VENDOR, ORG): reset(e)
print('page errors:', errors)
passed = sum(1 for r in results if r[1]); print(f'RESULT {passed}/{len(results)} passed')
sys.exit(0 if passed == len(results) and not errors else 1)
