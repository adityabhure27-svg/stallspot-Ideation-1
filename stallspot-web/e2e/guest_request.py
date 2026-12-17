"""A vendor who isn't signed in, on a phone: no wall while exploring, sign-in only when sending. Usage: python3 guest_request.py <base_url>

Opens an event page signed out at 390 px, sees the stall map on the first screen, taps an available stall, requests it, fills the
request form, and only then meets the one-step sign-in (existing demo vendor). Checks the request reaches the
database with the chosen stall, then withdraws it. Also checks a callback about a stall carries the stall in its
message. (The new-account path needs email delivery on Dev; it's covered once email is set up.)
"""
import sys, json, urllib.request
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
VENDOR, SLUG = 'mitti-tales-pottery@demo.stallspot.test', 'koregaon-park-winter-flea'
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None, method=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method=method or ('POST' if body is not None else 'GET'),
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
tok = api('/auth/v1/token?grant_type=password', {'email': VENDOR, 'password': PW})['access_token']
uid = api('/auth/v1/user', token=tok)['id']
ev_id = api(f'/rest/v1/events?slug=eq.{SLUG}&select=id')[0]['id']
def cleanup():
    for r in api(f'/rest/v1/booking_requests?event_id=eq.{ev_id}&vendor_user_id=eq.{uid}&status=in.(requested,under_review,more_info_required)&select=id', token=tok) or []:
        api('/rest/v1/rpc/withdraw_booking_request', {'p_request': r['id']}, token=tok)
cleanup()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(NOTOUR)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(f'{BASE}/e/{SLUG}')
        expect(pg.locator('.stall-box').first).to_be_attached(timeout=20000); pg.wait_for_timeout(900)
        y = pg.locator('#layout').bounding_box()['y'] + pg.evaluate('scrollY')
        step('the stall map starts on the first screen (no scrolling past event details)', y < 844 * 0.7, f'at {int(y)} px')
        step('one yellow button at a time: bottom bar waits while the stall map fills the screen', 'ev-bar-off' in (pg.locator('.ev-bar').get_attribute('class') or ''))
        pg.locator('.ev-tabs').get_by_role('link', name='About').click(); pg.wait_for_timeout(1200)
        step('phone bottom bar offers the next step once past the map', 'ev-bar-off' not in (pg.locator('.ev-bar').get_attribute('class') or '') and pg.locator('.ev-bar').get_by_role('button', name='Choose a stall').is_visible())
        pg.locator('.ev-bar').get_by_role('button', name='Choose a stall').click(); pg.wait_for_timeout(1000)
        step('no sign-in wall while exploring', pg.get_by_text('Sign in to continue').count() == 0)
        box = pg.locator('.stall-box.available').first; code = box.locator('b').inner_text(); box.click()
        card = pg.locator('.stall-detail'); expect(card).to_contain_text(f'Stall {code}')
        card.get_by_role('button', name='Request this stall').click()
        form = pg.locator('form', has=pg.get_by_role('heading', name='Request a stall')); expect(form).to_be_visible()
        step('stall request form opens signed out, stall pre-chosen', code in form.locator('select').first.evaluate('s => s.options[s.selectedIndex].text'))
        form.get_by_role('button', name='Send request').click()
        join = pg.locator('.quick-join'); expect(join).to_be_visible()
        step('sign-up appears only at send time, 4 fields', join.locator('input:not([type=checkbox])').count() == 4)
        create = join.get_by_role('button', name='Create account & send request')
        step('new accounts must tick 18+ and the Terms first', join.get_by_role('checkbox').count() == 1 and create.is_disabled())
        join.get_by_role('button', name='I have an account').click()
        join.get_by_label('Email').fill(VENDOR); join.get_by_label('Password').fill(PW)
        join.get_by_role('button', name='Sign in & send request').click()
        pg.wait_for_url('**/vendor', timeout=20000)
        rq = api(f'/rest/v1/booking_requests?event_id=eq.{ev_id}&vendor_user_id=eq.{uid}&status=eq.requested&select=id,preferred_stall_id', token=tok)
        st = api(f"/rest/v1/event_stalls?id=eq.{rq[0]['preferred_stall_id']}&select=code", token=tok) if rq else []
        step('request reaches the organizer with the chosen stall', bool(st) and st[0]['code'] == code, f'stall {code}')
        # callback about a stall, already signed in now
        pg.goto(f'{BASE}/e/{SLUG}'); expect(pg.locator('.stall-box').first).to_be_attached(timeout=20000)
        pg.locator('.stall-box').nth(3).click()
        pg.locator('.stall-detail').get_by_role('button', name='Request a callback about this stall').click()
        msg = pg.locator('textarea').first.input_value()
        step('callback form carries the stall', msg.startswith('About stall '), msg)
    except Exception as e:
        step('run completed', False, str(e)[:300])
    finally:
        b.close(); cleanup()
print('page errors:', errors)
passed = sum(1 for r in results if r[1]); print(f'RESULT {passed}/{len(results)} passed')
sys.exit(0 if passed == len(results) and not errors else 1)
