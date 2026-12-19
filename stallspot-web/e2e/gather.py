"""StallSpot family phase 1: Gather (meetups + RSVP), Originals, Community. Usage: python3 gather.py <base_url>

Phone (390 px). A visitor finds the demo meetup "Pricing your stall" on /family/gather and opens it (free RSVP, count of
people going). A demo vendor signs in, RSVPs, sees "You're going", and the host's Leads inbox gets the RSVP; the vendor
then cancels. Explore's Originals filter shows the demo Original with its badge. Community shows group links only after
sign-in. The admin's StallSpot family page lists Originals and groups. Leaves Dev as it found it.
"""
import sys, json, urllib.request, urllib.error
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
VENDOR, HOST, ADMIN = 'candle-craft-co@demo.stallspot.test', 'kp-collective@demo.stallspot.test', 'admin@demo.stallspot.test'
SLUG = 'pricing-your-stall-vendor-meetup-demo'
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method='POST' if body is not None else 'GET',
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
def login(email): return api('/auth/v1/token?grant_type=password', {'email': email, 'password': PW})['access_token']
vtok, htok = login(VENDOR), login(HOST)
vid = api('/auth/v1/user', token=vtok)['id']
meet = api(f'/rest/v1/events?slug=eq.{SLUG}&select=id')[0]['id']
def cancel():
    try: api('/rest/v1/rpc/cancel_rsvp', {'p_event': meet}, token=vtok)
    except urllib.error.HTTPError: pass
cancel()  # start clean

def sign_in(ctx, email, next_path):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'{BASE}/signin?next={next_path}'); pg.get_by_label('Email or mobile number', exact=True).fill(email); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in', exact=True).click(); pg.wait_for_timeout(3500); return pg

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        g = b.new_context(viewport={'width': 390, 'height': 844}); g.add_init_script(NOTOUR)
        pg = g.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(BASE + '/family/gather')
        card = pg.locator('a', has_text='Pricing your stall').first
        expect(card).to_be_visible(timeout=20000); step('visitor finds the meetup on /family/gather', True)
        card.click(); pg.wait_for_url(f'**/e/{SLUG}', timeout=15000)
        rsvp = pg.get_by_role('button', name='RSVP, it’s free').first
        expect(rsvp).to_be_visible(timeout=15000)
        expect(pg.get_by_text(' going').first).to_be_visible(timeout=15000)
        step('meetup page shows a free RSVP and how many are going', pg.get_by_text('Free · RSVP').first.is_visible())
        rsvp.click(); pg.wait_for_timeout(800)
        step('a visitor who isn’t signed in joins in one step on the same page', pg.get_by_label('Email').first.is_visible())

        pg.goto(BASE + '/family/community')
        step('community links are hidden until sign-in', pg.get_by_text('Sign in to see the group links', exact=True).is_visible())
        pg.goto(BASE + '/explore?originals=1')
        orig = pg.locator('a', has_text='Aundh Books & Art Weekend').first
        expect(orig).to_be_visible(timeout=15000)
        step('Explore’s Originals filter shows the Original with its badge', pg.get_by_text('StallSpot Original').first.is_visible())

        vctx = b.new_context(viewport={'width': 390, 'height': 844}); vctx.add_init_script(NOTOUR)
        v = sign_in(vctx, VENDOR, f'/e/{SLUG}')
        v.goto(f'{BASE}/e/{SLUG}')
        v.get_by_role('button', name='RSVP, it’s free').first.click()
        expect(v.get_by_text('You’re going').first).to_be_visible(timeout=15000)
        st = api('/rest/v1/rpc/meetup_status', {'p_event': meet}, token=vtok)
        step('a signed-in vendor RSVPs in one tap', bool(st and st['mine']) and not st['mine']['waitlisted'], json.dumps(st))
        lead = api(f'/rest/v1/vendor_leads?event_id=eq.{meet}&vendor_user_id=eq.{vid}&lead_type=eq.rsvp&select=status', token=htok)
        step('the host sees the RSVP in Leads', len(lead) >= 1 and lead[-1]['status'] == 'new', json.dumps(lead))
        v.get_by_role('button', name='Cancel my RSVP').first.click()
        expect(v.get_by_text('You’re going')).to_have_count(0, timeout=15000)
        expect(v.get_by_role('button', name='RSVP, it’s free')).to_have_count(2, timeout=15000)
        st = api('/rest/v1/rpc/meetup_status', {'p_event': meet}, token=vtok)
        step('the vendor cancels, freeing the spot', st['mine'] is None)

        v.goto(BASE + '/family/community')
        join = v.get_by_role('link', name='Join on WhatsApp').first
        expect(join).to_be_visible(timeout=15000)
        step('signed-in members see WhatsApp group links', (join.get_attribute('href') or '').startswith('https://'))

        actx = b.new_context(viewport={'width': 1280, 'height': 900}); actx.add_init_script(NOTOUR)
        a = sign_in(actx, ADMIN, '/admin/family'); a.goto(BASE + '/admin/family')
        expect(a.get_by_role('heading', name='Originals')).to_be_visible(timeout=20000)
        expect(a.get_by_text('Pune vendors (demo)').first).to_be_visible(timeout=15000)
        expect(a.get_by_role('button', name='Remove Original').first).to_be_visible(timeout=15000)
        step('admin manages Originals and community groups', True)
    except Exception as e:
        step('run completed', False, str(e)[:300])
    finally:
        cancel(); b.close()

step('no page errors', not errors, '; '.join(errors[:3]))
ok = sum(1 for r in results if r[1]); print(f'{ok}/{len(results)} checks passed'); sys.exit(0 if ok == len(results) else 1)
