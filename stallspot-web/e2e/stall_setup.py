"""Real end-to-end stall setup against StallSpot Dev (demo accounts). Usage: python3 stall_setup.py <base_url>

Organizer adds a row of stalls (size, price, what's included), edits one, then a visitor sees the row on the event's
stall board and opens a stall's details. The test row (code letter Z) is removed at the start and the end.
"""
import sys, json, urllib.request
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
ORG, SLUG, TITLE = 'kp-collective@demo.stallspot.test', 'aundh-books-art-weekend', 'Aundh Books'
results, errors = [], []
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"  # walkthroughs: tour_check.py
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None, method=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method=method or ('POST' if body is not None else 'GET'),
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
tok = api('/auth/v1/token?grant_type=password', {'email': ORG, 'password': PW})['access_token']
ev_id = api(f'/rest/v1/events?slug=eq.{SLUG}&select=id', token=tok)[0]['id']
cleanup = lambda: api(f'/rest/v1/event_stalls?event_id=eq.{ev_id}&code=like.Z-*', token=tok, method='DELETE')
cleanup()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        oc = b.new_context(viewport={'width': 1280, 'height': 900}); oc.add_init_script(NOTOUR); org = oc.new_page(); org.on('pageerror', lambda e: errors.append(str(e)))
        org.goto(f'{BASE}/signin?next=/organizer/events'); org.get_by_label('Email or mobile number', exact=True).fill(ORG); org.get_by_label('Password').fill(PW)
        org.get_by_role('button', name='Sign in', exact=True).click(); org.wait_for_url('**/organizer/events*', timeout=20000)
        org.get_by_role('link', name=TITLE).first.click()
        form = org.locator('form', has=org.get_by_text('Add a row of stalls'))
        form.get_by_label('Row name').fill('E2E test row'); form.get_by_label('Stall code letter').fill('Z')
        form.get_by_label('Stalls in this row').fill('2'); form.get_by_label('Size').fill('2 × 2 m')
        form.get_by_label('Price per stall (₹)').fill('1234'); form.get_by_label('What’s included').fill('1 table, E2E check')
        step('preview names the codes', form.get_by_text('Creates 2: Z-01, Z-02').count() == 1)
        form.get_by_role('button', name='Add 2 stalls').click()
        row = org.locator('tr', has_text='Z-02'); expect(row).to_be_visible(timeout=15000)
        step('organizer adds a row of stalls', org.locator('tr', has_text='Z-01').count() == 1 and '2 × 2 m' in row.inner_text())
        row.get_by_role('button', name='Edit').click()
        edit = org.locator('form', has=org.get_by_text('Edit Z-02')); edit.get_by_label('Price (₹)').fill('1500'); edit.get_by_role('button', name='Save').click()
        expect(org.locator('tr', has_text='Z-02')).to_contain_text('₹1,500', timeout=15000)
        step('organizer edits one stall', True)
        vc = b.new_context(viewport={'width': 390, 'height': 844}); vc.add_init_script(NOTOUR); v = vc.new_page(); v.on('pageerror', lambda e: errors.append(str(e)))
        v.goto(f'{BASE}/e/{SLUG}'); box = v.locator('.stall-box', has_text='Z-02'); expect(box).to_be_visible(timeout=20000)
        step('visitor sees the new row on the stall board', v.locator('.board-label', has_text='E2E test row').count() == 1)
        box.click(); card = v.locator('.stall-detail'); expect(card).to_contain_text('Stall Z-02')
        txt = card.inner_text()
        step('stall card shows size, price and inclusions', all(x in txt for x in ('2 × 2 m', '₹1,500', '1 table, E2E check')), txt.replace('\n', ' | ')[:160])
        step('card offers the request button', card.get_by_role('button', name='Request this stall').count() == 1)
    except Exception as e:
        step('run completed', False, str(e)[:300])
    finally:
        b.close(); cleanup()
left = api(f'/rest/v1/event_stalls?event_id=eq.{ev_id}&code=like.Z-*&select=id', token=tok)
step('test row cleaned up', not left)
print('page errors:', errors)
passed = sum(1 for r in results if r[1]); print(f'RESULT {passed}/{len(results)} passed')
sys.exit(0 if passed == len(results) and not errors else 1)
