"""An organizer buys a plan on a phone and StallSpot verifies the payment. Usage: python3 plan_purchase.py <base_url>

Admin makes a one-off coupon for this run (API). The organizer (camp-makers demo, 390 px) opens Plans & billing,
types the coupon, chooses Starter 3, sees the discounted price, continues to pay, sees StallSpot's UPI details and
sends a UTR. Admin (desktop) rejects it with a note in Plan payments; the organizer sees why, sends the right UTR;
admin verifies; the organizer's new plan has 3 events plus any unused ones. The coupon is paused afterwards.
Each run adds a verified test order and 3 events to this demo organizer on Dev (demo data only).
"""
import sys, json, time, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
ORG, ADMIN = 'camp-makers@demo.stallspot.test', 'admin@demo.stallspot.test'
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method='POST' if body is not None else 'GET',
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
def login(email): return api('/auth/v1/token?grant_type=password', {'email': email, 'password': PW})['access_token']
otok, atok = login(ORG), login(ADMIN)
oid = api('/rest/v1/rpc/my_workspaces', {}, token=otok)['organizer']['organizer_id']
starter = api('/rest/v1/subscription_plans?name=eq.Starter%203&select=id', token=otok)[0]['id']
code = f'E2E{int(time.time()) % 10**7}'
args = dict(p_id=None, p_code=code, p_description='E2E test coupon (plan_purchase.py)', p_percent_off=90, p_amount_off=None, p_plan_ids=[starter],
            p_first_purchase_only=False, p_max_redemptions=1, p_starts_at=None, p_ends_at=None, p_is_active=True)
cid = api('/rest/v1/rpc/admin_upsert_coupon', args, token=atok)
for o in api(f'/rest/v1/plan_orders?organizer_id=eq.{oid}&status=in.(awaiting_payment,rejected)&select=id', token=otok) or []:
    api('/rest/v1/rpc/cancel_plan_order', {'p_order': o['id']}, token=otok)
def sub(): return (api(f'/rest/v1/organizer_subscriptions?organizer_id=eq.{oid}&status=eq.active&select=event_quota,starts_at', token=otok) or [{'event_quota': 0, 'starts_at': None}])[0]
def unused():
    s = sub()
    if not s['starts_at']: return 0
    since = urllib.parse.quote(s['starts_at'])
    used = len(api(f'/rest/v1/events?organizer_id=eq.{oid}&published_at=gte.{since}&select=id', token=otok) or [])
    return max(0, s['event_quota'] - used)
left = unused()
utr1, utr2 = f'99{int(time.time())}', f'77{int(time.time())}'

def sign_in(ctx, email, admin=False):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(BASE + ('/admin/login' if admin else '/signin'))
    pg.get_by_label('Work email or mobile number' if admin else 'Email or mobile number', exact=True).fill(email); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in to admin' if admin else 'Sign in', exact=True).click(); pg.wait_for_timeout(3500); return pg

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        octx = b.new_context(viewport={'width': 390, 'height': 844}); octx.add_init_script(NOTOUR)
        org = sign_in(octx, ORG); org.goto(BASE + '/organizer/plans')
        expect(org.get_by_role('heading', name='Plans & billing')).to_be_visible(timeout=20000)
        step('plans show in rupees', org.get_by_text('₹499').count() > 0 and org.get_by_text('₹199').count() > 0)
        org.get_by_label('Have a coupon?').fill(code)
        card = org.locator('.card', has=org.get_by_role('heading', name='Starter 3'))
        card.get_by_role('button', name='Choose Starter 3').click()
        expect(card.locator('.quote')).to_contain_text('To pay', timeout=15000)
        step('coupon takes 90% off Starter 3', card.locator('.quote').get_by_text('₹50').count() > 0, card.locator('.quote dl').inner_text().replace('\n', ' '))
        card.get_by_role('button', name='Continue to pay ₹50').click()
        upi = org.get_by_text('stallspot@okdemo'); expect(upi).to_be_visible(timeout=15000)
        step('payment step shows StallSpot UPI and amount', org.get_by_role('link', name='Open my UPI app').get_attribute('href').startswith('upi://pay?pa=stallspot%40okdemo') and 'am=50.00' in org.get_by_role('link', name='Open my UPI app').get_attribute('href'))
        org.get_by_label('UPI reference (UTR)').fill(utr1)
        org.get_by_role('button', name='I’ve paid: send for verification').click()
        expect(org.get_by_text('We’re checking your payment')).to_be_visible(timeout=15000)
        step('organizer sees payment being checked', True)
        sw = org.evaluate('document.documentElement.scrollWidth')
        step('no sideways scroll at 390 px', sw <= 390, f'{sw} px')

        actx = b.new_context(viewport={'width': 1280, 'height': 900}); actx.add_init_script(NOTOUR)
        adm = sign_in(actx, ADMIN, admin=True); adm.goto(BASE + '/admin/payments')
        rc = adm.locator('.card', has=adm.get_by_text(utr1)); expect(rc).to_be_visible(timeout=20000)
        step('admin sees the payment to verify', rc.get_by_text('Camp Makers Guild').count() > 0)
        rc.get_by_label('Note (needed to reject)').fill('No payment with this UTR received')
        rc.get_by_role('button', name='Reject').click(); expect(rc).to_have_count(0, timeout=15000)

        org.reload(); expect(org.get_by_text('No payment with this UTR received')).to_be_visible(timeout=15000)
        step('organizer sees why it was rejected', True)
        org.get_by_label('UPI reference (UTR)').fill(utr2)
        org.get_by_role('button', name='I’ve paid: send for verification').click()
        expect(org.get_by_text('We’re checking your payment')).to_be_visible(timeout=15000)

        adm.reload(); rc = adm.locator('.card', has=adm.get_by_text(utr2)); expect(rc).to_be_visible(timeout=20000)
        rc.get_by_role('button', name='Verify & start plan').click(); expect(rc).to_have_count(0, timeout=15000)
        after = sub()['event_quota']
        step('verified: new plan has 3 events plus the unused ones', after == left + 3, f'{left} unused + 3 = {after}')
        org.reload(); expect(org.locator('.card', has=org.get_by_role('heading', name='Order history'))).to_contain_text('Active', timeout=15000)
        step('organizer order history shows it active', True)
    except Exception as e:
        step('flow ran without error', False, str(e)[:300])
    finally:
        b.close()
        api('/rest/v1/rpc/admin_upsert_coupon', {**args, 'p_id': cid, 'p_is_active': False}, token=atok)
step('no page errors', not errors, '; '.join(errors[:3]))
fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} checks passed'); sys.exit(1 if fails else 0)
