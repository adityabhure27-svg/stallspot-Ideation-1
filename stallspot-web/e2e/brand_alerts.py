"""Office/cafeteria hosts and brand alerts. Usage: python3 brand_alerts.py <base_url>

A vendor (candle-craft-co demo, phone 390 px) turns on stall alerts for a test city and "Office & Cafeteria Days" in
their profile. An organizer (camp-makers demo, phone) sets "You host as: Company or office" in Settings. The organizer
publishes an office brand day in that city (API, enquiry-only so no stalls or payment setup are needed). The vendor gets
a "Stalls open" notification, and the public event page says it is hosted by an office. Afterwards the event is
cancelled and both profiles are set back. Each run uses one event from this demo organizer's plan on Dev.
"""
import sys, json, time, urllib.request
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
VENDOR, ORG = 'candle-craft-co@demo.stallspot.test', 'camp-makers@demo.stallspot.test'
CITY = 'Alertpur'  # a test city no other demo vendor uses
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None, method=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method=method or ('POST' if body is not None else 'GET'),
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}', 'Prefer': 'return=minimal'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
def login(email): return api('/auth/v1/token?grant_type=password', {'email': email, 'password': PW})['access_token']
vtok, otok = login(VENDOR), login(ORG)
vid = api('/auth/v1/user', token=vtok)['id']
oid = api('/rest/v1/rpc/my_workspaces', {}, token=otok)['organizer']['organizer_id']
before_alerts = api('/rest/v1/vendor_alerts?select=is_on,cities,categories', token=vtok)
ev = None

def sign_in(ctx, email):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(BASE + '/signin'); pg.get_by_label('Email or mobile number', exact=True).fill(email); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in', exact=True).click(); pg.wait_for_timeout(3500); return pg

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        vctx = b.new_context(viewport={'width': 390, 'height': 844}); vctx.add_init_script(NOTOUR)
        v = sign_in(vctx, VENDOR); v.goto(BASE + '/vendor/profile')
        card = v.locator('.card', has=v.get_by_role('heading', name='Stall alerts')); expect(card).to_be_visible(timeout=20000)
        if not card.get_by_label('Notify me').is_checked(): card.get_by_label('Notify me').check()
        card.get_by_label('Cities').fill(CITY.lower())
        pill = card.get_by_role('button', name='Office & Cafeteria Days')
        if pill.get_attribute('aria-pressed') != 'true': pill.click()
        card.get_by_role('button', name='Save alerts').click(); v.wait_for_timeout(1500)
        saved = api('/rest/v1/vendor_alerts?select=is_on,cities,categories', token=vtok)[0]
        step('vendor saves alert cities and event types', saved['is_on'] and saved['cities'] == [CITY] and 'corporate' in saved['categories'], json.dumps(saved))

        octx = b.new_context(viewport={'width': 390, 'height': 844}); octx.add_init_script(NOTOUR)
        o = sign_in(octx, ORG); o.goto(BASE + '/organizer/settings')
        o.get_by_label('You host as').select_option('company'); o.get_by_role('button', name='Save settings').click(); o.wait_for_timeout(1500)
        host = api(f'/rest/v1/organizer_profiles?id=eq.{oid}&select=host_type', token=otok)[0]['host_type']
        step('organizer sets "host as company or office"', host == 'company')

        start = datetime.now(timezone.utc) + timedelta(days=12)
        slug = f'e2e-office-brand-day-{int(time.time())}'
        ev = api('/rest/v1/rpc/create_event', {'p': {'title': 'Tower B cafeteria brand day', 'slug': slug, 'venue_name': 'Tower B cafeteria', 'city': CITY, 'category': 'corporate',
            'operating_mode': 'lead_generation', 'starts_at': start.isoformat(), 'ends_at': (start + timedelta(hours=6)).isoformat(), 'description': 'E2E test event (brand_alerts.py)'}}, token=otok)
        api('/rest/v1/rpc/declare_event_compliance', {'p_event': ev}, token=otok)
        api('/rest/v1/rpc/publish_event', {'p_event': ev}, token=otok)
        v.goto(BASE + '/vendor'); v.wait_for_timeout(1500)
        notes = api(f'/rest/v1/notifications?recipient_id=eq.{vid}&entity_id=eq.{ev}&select=title,body,deep_link', token=vtok)
        step('vendor is notified that stalls are open', len(notes) == 1 and notes[0]['title'].startswith('Stalls open:') and notes[0]['body'].startswith('Office · Tower B cafeteria'), json.dumps(notes)[:200])
        step('alert links to the event page', bool(notes) and notes[0]['deep_link'] == f'/e/{slug}')
        pctx = b.new_context(viewport={'width': 390, 'height': 844}); pctx.add_init_script(NOTOUR)
        pub = pctx.new_page(); pub.on('pageerror', lambda e: errors.append(str(e))); pub.goto(f'{BASE}/e/{slug}')
        expect(pub.get_by_text('Office & cafeteria host')).to_be_visible(timeout=20000)
        step('event page says an office is hosting', True)
        sw = pub.evaluate('document.documentElement.scrollWidth'); step('no sideways scroll at 390 px', sw <= 390, f'{sw} px')
    except Exception as e:
        step('flow ran without error', False, str(e)[:300])
    finally:
        b.close()
        if ev: api('/rest/v1/rpc/set_event_status', {'p_event': ev, 'p_status': 'cancelled', 'p_reason': 'E2E test event'}, token=otok)
        api(f'/rest/v1/organizer_profiles?id=eq.{oid}', {'host_type': 'event_organizer'}, token=otok, method='PATCH')
        b0 = before_alerts[0] if before_alerts else {'is_on': True, 'cities': None, 'categories': None}
        api('/rest/v1/rpc/set_vendor_alerts', {'p_on': b0['is_on'], 'p_cities': b0['cities'], 'p_categories': b0['categories']}, token=vtok)
step('no page errors', not errors, '; '.join(errors[:3]))
fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} checks passed'); sys.exit(1 if fails else 0)
