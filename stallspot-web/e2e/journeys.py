"""Timed journeys, done the way a person would on a phone. Usage: python3 journeys.py <base_url> [report.json]

Starts from the home screen (vendors) or the workspace overview (organizers) each time, uses only taps and typing (no direct addresses), and counts taps,
typed fields, screens and seconds. Seconds are the app's own time; "human time" adds a standard estimate
(Keystroke-Level Model: ~1.5 s per tap incl. finding the button, 0.3 s per typed character, ~2 s per new screen read).
Journeys:
  1. Vendor: home → find the event → pick a stall → send the request
  2. Organizer: workspace → open the request → offer the vendor's chosen stall
  3. Vendor: home → see the offer → accept
  4. Vendor: home → submit payment reference
  5. Organizer: home → verify the payment (booking confirmed)
Everything created is cleaned up afterwards.
"""
import sys, time, json, urllib.request
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/'); OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/journeys.json'
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
VENDOR, ORG = 'candle-craft-co@demo.stallspot.test', 'rohan@demo.stallspot.test'
TAG = f'JRN-{int(time.time())}'
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
def api(path, body=None, token=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method='POST' if body is not None else 'GET',
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
def tok(email): return api('/auth/v1/token?grant_type=password', {'email': email, 'password': PW})['access_token']
EV = api('/rest/v1/rpc/discover_events', {'p_q': 'Winter Makers', 'p_limit': 1})[0]

class Journey:
    def __init__(self, name, pg): self.name, self.pg, self.taps, self.fields, self.chars, self.screens, self.log = name, pg, 0, 0, 0, 1, []; self.t0 = time.time(); self.url = pg.url
    def _screen(self):
        self.pg.wait_for_timeout(250)
        if self.pg.url.split('?')[0] != self.url.split('?')[0]: self.screens += 1; self.url = self.pg.url
    def tap(self, loc, what): loc.scroll_into_view_if_needed(timeout=15000); loc.click(timeout=15000); self.taps += 1; self.log.append(f'tap {what}'); self._screen()
    def type(self, loc, text, what): loc.click(timeout=15000); loc.fill(text); self.taps += 1; self.fields += 1; self.chars += len(text); self.log.append(f'type {what} ({len(text)} chars)')
    def pick(self, loc, value, what): loc.select_option(value); self.taps += 2; self.log.append(f'pick {what}')
    def done(self, ok=True, note=''):
        app = round(time.time() - self.t0, 1)
        human = round(self.taps * 1.5 + self.chars * 0.3 + self.screens * 2.0, 1)
        r = {'journey': self.name, 'ok': ok, 'taps': self.taps, 'typed_fields': self.fields, 'screens': self.screens, 'app_seconds': app, 'human_seconds_est': human, 'steps': self.log, 'note': note}
        print(('PASS ' if ok else 'FAIL ') + f"{self.name}: {self.taps} taps, {self.fields} typed fields, {self.screens} screens, app {app}s, human ≈ {human}s" + (f' — {note}' if note else ''), flush=True)
        return r

def signed_in(ctx, email, home='/'):
    pg = ctx.new_page(); pg.goto(BASE + '/signin'); pg.get_by_label('Email or mobile number', exact=True).fill(email); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in', exact=True).click(); pg.wait_for_timeout(3500); pg.goto(BASE + home); pg.wait_for_timeout(2000); return pg

results = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    vctx = b.new_context(viewport={'width': 390, 'height': 844}); octx = b.new_context(viewport={'width': 390, 'height': 844})
    for c in (vctx, octx): c.add_init_script(NOTOUR)
    v, o = signed_in(vctx, VENDOR), signed_in(octx, ORG, '/organizer')
    try:
        # 1. vendor finds the event and requests a stall
        j = Journey('Vendor requests a stall', v)
        j.tap(v.locator('.tabbar').get_by_role('link', name='Explore'), 'Explore tab')
        box = v.get_by_role('searchbox', name='Search events by name, city or venue').first
        j.type(box, 'Winter Makers', 'search'); box.press('Enter'); j.taps += 1; j.log.append('tap Search key'); j._screen()
        v.wait_for_timeout(1500)
        j.tap(v.get_by_role('link', name=EV['title']).first, 'event card')
        v.locator('.stall-box').first.wait_for(timeout=20000)  # the stall map is already on screen: no tap needed
        free = v.locator('button[aria-label^="Stall "][aria-label*="Available"]').first
        j.tap(free, 'an available stall')
        j.tap(v.locator('.stall-detail').get_by_role('button', name='Request this stall'), 'Request this stall')
        j.type(v.get_by_label('Notes for the organizer (optional)'), f'{TAG} timed journey', 'note')
        j.tap(v.get_by_role('button', name='Send request'), 'Send request')
        v.wait_for_url('**/vendor**', timeout=20000)
        results.append(j.done())

        # 2. organizer offers a stall
        j = Journey('Organizer offers a stall', o)
        j.tap(o.locator('.tabbar').get_by_role('link', name='Bookings'), 'Bookings tab')
        card = o.locator('.card', has_text=TAG).first; expect(card).to_be_visible(timeout=15000)
        j.tap(card.get_by_role('button', name='Offer their pick'), 'Offer their pick (one tap)')
        expect(o.get_by_text('Proposal sent')).to_be_visible(timeout=15000)
        results.append(j.done())

        # 3. vendor accepts
        v.goto(BASE + '/'); v.wait_for_timeout(1500)
        j = Journey('Vendor accepts the offer', v)
        j.tap(v.locator('.tabbar').get_by_role('link', name='Workspace'), 'Workspace tab')
        j.tap(v.locator('.offer-item').get_by_role('button', name='Accept').first, 'Accept (on Overview)')
        v.wait_for_timeout(2000)
        results.append(j.done())

        # 4. vendor submits the payment reference
        v.goto(BASE + '/'); v.wait_for_timeout(1500)
        j = Journey('Vendor submits payment', v)
        j.tap(v.locator('.tabbar').get_by_role('link', name='Workspace'), 'Workspace tab')
        j.tap(v.locator('a.list-item', has_text='Pay ₹').first, '"Pay ₹…" in Needs your attention')
        j.type(v.get_by_label('UPI / UTR / bank reference').first, f'{TAG}-UTR', 'UTR reference')
        j.tap(v.get_by_role('button', name='Submit payment evidence').first, 'Submit payment evidence')
        expect(v.get_by_text(f'{TAG}-UTR')).to_be_visible(timeout=15000)
        results.append(j.done(note='uploading a screenshot instead adds ~3 taps in the phone gallery'))

        # 5. organizer verifies
        o.goto(BASE + '/organizer'); o.wait_for_timeout(1500)
        j = Journey('Organizer verifies payment', o)
        pc = o.locator('.card', has_text=f'{TAG}-UTR').first
        if not pc.is_visible():
            more = o.locator('.tabbar').get_by_role('button', name='More')
            if more.count(): j.tap(more, 'More')
            j.tap(o.get_by_role('link', name='Payments').last, 'Payments')
        pc = o.locator('.card', has_text=f'{TAG}-UTR').first
        j.tap(pc.get_by_role('button', name='Verify & confirm booking'), 'Verify & confirm booking')
        j.tap(pc.get_by_role('button', name='Yes'), 'Yes')
        o.wait_for_timeout(2500)
        results.append(j.done())
    except Exception as e:
        results.append(j.done(False, str(e).split('\n')[0][:200]))
        v.screenshot(path='/tmp/jrn-vendor-fail.png'); o.screenshot(path='/tmp/jrn-org-fail.png')
    finally:
        b.close()

# clean-up: release everything this run created
try:
    ot, vt = tok(ORG), tok(VENDOR)
    for rq in api(f'/rest/v1/booking_requests?select=id,status&notes=like.{TAG}*', token=ot):
        for bk in api(f"/rest/v1/bookings?select=id,status&request_id=eq.{rq['id']}", token=ot):
            if bk['status'] != 'cancelled': api('/rest/v1/rpc/cancel_booking', {'p_booking': bk['id'], 'p_reason': 'Automated journey clean-up'}, token=ot)
        for al in api(f"/rest/v1/allocation_proposals?select=id&request_id=eq.{rq['id']}&status=eq.proposed", token=ot):
            api('/rest/v1/rpc/cancel_allocation', {'p_allocation': al['id'], 'p_reason': 'Automated journey clean-up'}, token=ot)
    for rq in api(f'/rest/v1/booking_requests?select=id,status&notes=like.{TAG}*', token=vt):
        if rq['status'] in ('requested', 'under_review', 'more_info_required', 'approved'): api('/rest/v1/rpc/withdraw_booking_request', {'p_request': rq['id']}, token=vt)
    print('cleanup done')
except Exception as e: print('cleanup failed:', e)
json.dump(results, open(OUT, 'w'), indent=1)
ok = sum(r['ok'] for r in results)
total = {k: sum(r[k] for r in results) for k in ('taps', 'typed_fields', 'app_seconds', 'human_seconds_est')}
print(f"TOTAL vendor+organizer to a confirmed booking: {total['taps']} taps, {total['typed_fields']} typed fields, app {round(total['app_seconds'],1)}s, human ≈ {round(total['human_seconds_est'])}s")
print(f'{ok}/5 journeys completed'); sys.exit(0 if ok == 5 else 1)
