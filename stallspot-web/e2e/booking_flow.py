"""Real end-to-end booking flow against StallSpot Dev (demo accounts). Usage: python3 booking_flow.py <base_url>"""
import sys, time, json, urllib.request
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
TAG = f"E2E-{int(time.time())}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None, method=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method=method or ('POST' if body is not None else 'GET'),
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
ev = api('/rest/v1/rpc/discover_events', {'p_q': 'Winter Makers', 'p_limit': 1})[0]
slug = ev['slug']
def login(ctx, email, next_path):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(f'{email}: {e}'))
    pg.goto(f'{BASE}/signin?next={next_path}'); pg.get_by_label('Email').fill(email); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in', exact=True).click(); pg.wait_for_url(f'**{next_path}*', timeout=20000); return pg
def available_value(select):
    select.locator('option').nth(2).wait_for(state='attached', timeout=15000)  # stall list loaded
    for o in select.locator('option').all():
        v, t = o.get_attribute('value'), o.inner_text()
        if v and not any(w in t.lower() for w in ('on hold', 'booked', 'not for sale', 'taken', 'unavailable', 'held')): return v, t
    return None, None
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    vendor, org = b.new_context(viewport={'width': 1280, 'height': 900}), b.new_context(viewport={'width': 1280, 'height': 900})
    for c in (vendor, org): c.add_init_script("try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.intro', '1') } catch (e) {}")  # tours: tour_check.py
    shot = lambda pg, n: pg.screenshot(path=f'/home/claude/e2e/{n}.png', full_page=False)
    try:
        m = login(vendor, 'meera@demo.stallspot.test', f'/e/{slug}'); step('Vendor signs in and returns to the event', True, slug)
        m.get_by_role('button', name='Request a stall').click()
        sel = m.locator('form select').first; v, t = available_value(sel); sel.select_option(v)
        m.locator('form textarea').fill(f'{TAG} automated test request'); m.get_by_role('button', name='Send request').click()
        m.wait_for_timeout(1500); print('  after send, url =', m.url, '| error box:', (m.locator('.error-note').all_inner_texts() or [''])[0][:200], flush=True)
        m.wait_for_url('**/vendor', timeout=20000); step('Vendor sends a stall request', True, f'preferred {t}'); shot(m, '1-vendor-after-request')
        r = login(org, 'rohan@demo.stallspot.test', '/organizer/bookings'); r.wait_for_timeout(2500)
        card = r.locator('.card', has_text=TAG).first; expect(card).to_be_visible(timeout=15000); step('Organizer sees the request in Bookings', True)
        card.get_by_role('button', name='Pick a different stall').click(); psel = card.locator('select').first; pv, pt = available_value(psel); psel.select_option(pv)
        card.get_by_role('button', name='Send proposal').click(); expect(r.get_by_text('Proposal sent')).to_be_visible(timeout=15000); r.get_by_role('button', name='Waiting for vendor').click(); expect(r.locator('.card', has_text=TAG).first.get_by_text('Waiting for the vendor')).to_be_visible(timeout=15000); step('Organizer proposes a stall; it shows under Waiting for vendor', True, pt); shot(r, '2-org-proposed')
        m.goto(f'{BASE}/vendor/requests'); m.wait_for_timeout(2500)
        acc = m.get_by_role('button', name='Accept').first; expect(acc).to_be_visible(timeout=15000); acc.click(); m.wait_for_timeout(2500); step('Vendor accepts the proposal', True)
        m.goto(f'{BASE}/vendor/payments'); m.wait_for_timeout(2500)
        m.get_by_label('UPI / UTR / bank reference').first.fill(f'{TAG}-UTR'); m.get_by_role('button', name='Submit payment evidence').first.click()
        expect(m.get_by_text(f'{TAG}-UTR')).to_be_visible(timeout=15000); step('Vendor submits payment reference (shown as not verified)', True); shot(m, '3-vendor-paid')
        r.goto(f'{BASE}/organizer/payments'); r.wait_for_timeout(2500)
        pc = r.locator('.card', has_text=f'{TAG}-UTR').first; expect(pc).to_be_visible(timeout=15000)
        pc.get_by_role('button', name='Verify & confirm booking').click(); pc.get_by_role('button', name='Yes').click(); r.wait_for_timeout(3000); step('Organizer verifies the payment', True); shot(r, '4-org-verified')
        m.goto(f'{BASE}/vendor/bookings'); m.wait_for_timeout(2500)
        bc = m.locator('.card', has_text=ev['title']).filter(has_text='Confirmed').first; expect(bc).to_be_visible(timeout=15000); step('Vendor sees the booking as Confirmed', True); shot(m, '5-vendor-confirmed')
        r.goto(f'{BASE}/organizer/bookings'); r.wait_for_timeout(2000); r.get_by_role('button', name='All requests').click()
        cc = r.locator('.card', has_text=TAG).first; cc.get_by_placeholder('Reason, if cancelling this booking').fill('E2E: layout changed')
        cc.get_by_role('button', name='Cancel booking').click(); cc.get_by_role('button', name='Yes').click()
        expect(r.get_by_text('Booking cancelled').first).to_be_visible(timeout=15000); step('Organizer cancels the booking with a reason', True); shot(r, '6-org-cancelled')
        m.goto(f'{BASE}/e/{slug}'); m.wait_for_timeout(1500); m.get_by_role('button', name='Request a stall').click()
        sel = m.locator('form select').first; v, t = available_value(sel); sel.select_option(v)
        m.locator('form textarea').fill(f'{TAG} second request after cancellation'); m.get_by_role('button', name='Send request').click()
        m.wait_for_timeout(1500); err = (m.locator('.error-note').all_inner_texts() or [''])[0]
        m.wait_for_url('**/vendor', timeout=15000); step('Vendor can request the same event again after cancellation (bug fix)', True, err or 'no error')
    except Exception as e:
        step('Flow stopped', False, str(e).split('\n')[0][:300])
        for pg in vendor.pages + org.pages: shot(pg, f'fail-{pg.url.split("/")[-1] or "home"}')
    finally:
        b.close()
# clean up: organizer cancels the test booking so the demo stall is free again
try:
    tok = api('/auth/v1/token?grant_type=password', {'email': 'rohan@demo.stallspot.test', 'password': PW})['access_token']
    req = api(f'/rest/v1/booking_requests?select=id&notes=like.{TAG}*', token=tok)
    for rq in req:
        for bk in api(f"/rest/v1/bookings?select=id,status&request_id=eq.{rq['id']}", token=tok):
            if bk['status'] != 'cancelled': api('/rest/v1/rpc/cancel_booking', {'p_booking': bk['id'], 'p_reason': 'Automated test clean-up'}, token=tok)
        for al in api(f"/rest/v1/allocation_proposals?select=id,status&request_id=eq.{rq['id']}&status=eq.proposed", token=tok):
            api('/rest/v1/rpc/cancel_allocation', {'p_allocation': al['id'], 'p_reason': 'Automated test clean-up'}, token=tok)
    mt = api('/auth/v1/token?grant_type=password', {'email': 'meera@demo.stallspot.test', 'password': PW})['access_token']
    for rq in api('/rest/v1/booking_requests?select=id,status&notes=like.E2E-*', token=mt):
        if rq['status'] in ('requested', 'under_review', 'more_info_required', 'approved'):
            try: api('/rest/v1/rpc/withdraw_booking_request', {'p_request': rq['id']}, token=mt)
            except Exception as e: print('  withdraw failed', rq['status'], e)
    print('cleanup: test booking released, test requests withdrawn', flush=True)
except Exception as e: print('cleanup failed:', e)
print('page errors:', errors[:5]); print(f"RESULT {sum(ok for _, ok, _ in results)}/{len(results)} passed")
