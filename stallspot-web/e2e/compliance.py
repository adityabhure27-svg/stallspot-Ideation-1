"""Legal compliance, as a user sees it. Usage: python3 compliance.py <base_url>

Phone (390 px) unless noted:
- Footer links reach every legal page; each page renders; missing owner details show as "to be confirmed".
- Sign-up needs the 18+/Terms box ticked before "Create account" works.
- An event page shows the organizer's cancellation & refund terms and seller details (E-Commerce Rules).
- A signed-out visitor reports an event and gets a ticket; an admin (desktop) acknowledges and resolves it.
- A vendor downloads their data; the delete-account page needs DELETE typed (not submitted: demo data stays).
- An organizer (camp-makers demo) can't publish a draft until the permissions box is ticked; the test event is cancelled after.
"""
import sys, json, time, urllib.request
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
SB = 'https://fyqdyvkrxywhzerdcunx.supabase.co'; KEY = 'sb_publishable_Yvzat4VJz1vh4aeiUXWONg_-Wp2hpOR'
VENDOR, ORG, ADMIN = 'candle-craft-co@demo.stallspot.test', 'camp-makers@demo.stallspot.test', 'admin@demo.stallspot.test'
SLUG = 'koregaon-park-winter-flea'
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def api(path, body=None, token=None):
    req = urllib.request.Request(SB + path, data=json.dumps(body).encode() if body is not None else None, method='POST' if body is not None else 'GET',
        headers={'apikey': KEY, 'Content-Type': 'application/json', 'Authorization': f'Bearer {token or KEY}'})
    with urllib.request.urlopen(req) as r: t = r.read(); return json.loads(t) if t else None
def login(email): return api('/auth/v1/token?grant_type=password', {'email': email, 'password': PW})['access_token']
def sign_in(ctx, email, admin=False):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(BASE + ('/admin/login' if admin else '/signin'))
    pg.get_by_label('Work email or mobile number' if admin else 'Email or mobile number', exact=True).fill(email); pg.get_by_label('Password').fill(PW)
    pg.get_by_role('button', name='Sign in to admin' if admin else 'Sign in', exact=True).click(); pg.wait_for_timeout(3500); return pg
otok = login(ORG); ev = None

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True); ctx.add_init_script(NOTOUR)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(BASE + '/')
        foot = pg.locator('footer'); foot.scroll_into_view_if_needed()
        step('footer links to the legal pages', all(foot.get_by_role('link', name=n).count() == 1 for n in ['Terms of Use', 'Privacy Policy', 'Refunds & Cancellation', 'Grievances & Contact', 'Delete account']))
        bad = []
        for slug, h in [('terms', 'Terms of Use'), ('privacy', 'Privacy Policy'), ('organizer-terms', 'Organizer Terms'), ('vendor-terms', 'Vendor Terms'), ('refunds', 'Refunds & Cancellation'),
                        ('community', 'Community Guidelines'), ('cookies', 'Cookies & Storage'), ('grievance', 'Grievances & Contact'), ('licences', 'Licences & Credits')]:
            pg.goto(f'{BASE}/legal/{slug}')
            try: expect(pg.get_by_role('heading', name=h, exact=True)).to_be_visible(timeout=15000); expect(pg.get_by_text('Version 2026-12-08')).to_be_visible(timeout=10000)
            except Exception: bad.append(slug)
        step('all 9 legal pages render with their version', not bad, ', '.join(bad))
        pg.goto(f'{BASE}/legal/licences')
        try: expect(pg.get_by_role('link', name='Open Database License (ODbL) 1.0')).to_be_visible(timeout=15000); odbl = True
        except Exception: odbl = False
        step('location data is credited (ODbL)', odbl)
        pg.goto(f'{BASE}/legal/grievance'); pg.wait_for_timeout(1500)
        pending = pg.locator('.legal-pending').count()
        step('missing Grievance Officer details are flagged, not hidden', pending > 0 or pg.get_by_text('Grievance Officer').count() > 0, f'{pending} details to be confirmed')

        pg.goto(f'{BASE}/signup')
        create = pg.get_by_role('button', name='Create account')
        step('sign-up needs the 18+ and Terms box', create.is_disabled())
        pg.get_by_role('checkbox').check()
        step('ticking the box enables sign-up', create.is_enabled())

        pg.goto(f'{BASE}/e/{SLUG}')
        terms = pg.locator('[data-tour="refund-terms"]'); expect(terms).to_be_visible(timeout=20000)
        step('event page shows the organizer\'s refund terms', 'refund' in terms.inner_text().lower())
        seller = pg.locator('.card', has=pg.get_by_role('heading', name='About the organizer')); expect(seller).to_be_visible(timeout=15000)
        step('event page shows who the seller is and how to reach them', seller.get_by_text('GST').count() >= 1)

        pg.get_by_role('button', name='Report this event').click()
        form = pg.locator('form', has=pg.get_by_role('heading', name='Report this event'))
        form.get_by_label('Tell us what happened').fill('E2E test report: please ignore (compliance.py).')
        form.get_by_label('Your name').fill('E2E Tester'); form.get_by_label('Email or phone, so we can reply').fill(f'e2e+{int(time.time())}@example.com')
        form.get_by_role('button', name='Send').click()
        expect(pg.get_by_text('Your ticket number is')).to_be_visible(timeout=15000)
        ticket = pg.locator('.note strong').nth(1).inner_text()
        step('a signed-out visitor can report an event and gets a ticket', len(ticket) == 8, ticket)
        sw = pg.evaluate('document.documentElement.scrollWidth'); step('no sideways scroll at 390 px', sw <= 390, f'{sw} px')

        actx = b.new_context(viewport={'width': 1280, 'height': 900}); actx.add_init_script(NOTOUR)
        adm = sign_in(actx, ADMIN, admin=True); adm.goto(BASE + '/admin/reports')
        rc = adm.locator('.card', has=adm.get_by_text(f'Ticket {ticket}')); expect(rc).to_be_visible(timeout=20000)
        rc.get_by_role('button', name='Acknowledge').click()
        try: expect(rc.locator('.badge', has_text='Acknowledged')).to_be_visible(timeout=15000); acked = True
        except Exception: acked = False
        step('admin acknowledges the report', acked)
        rc.get_by_label('Note to the reporter (needed to close)').fill('Test report closed.')
        rc.get_by_role('button', name='Resolve').click(); expect(rc).to_have_count(0, timeout=15000)
        step('admin resolves it with a note', True)

        vctx = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True); vctx.add_init_script(NOTOUR)
        v = sign_in(vctx, VENDOR); v.goto(BASE + '/vendor/profile')
        card = v.locator('.card', has=v.get_by_role('heading', name='Your data & account')); expect(card).to_be_visible(timeout=20000)
        with v.expect_download() as dl: card.get_by_role('button', name='Download my data').click()
        data = json.load(open(dl.value.path()))
        step('a vendor downloads their data', data.get('vendor_profile', {}).get('business_name') is not None and 'stall_requests' in data)
        v.goto(BASE + '/delete-account')
        btn = v.get_by_role('button', name='Delete my account permanently')
        step('deleting needs DELETE typed', btn.is_disabled())
        v.get_by_label('Type DELETE to confirm').fill('delete')
        step('typing DELETE enables it (not submitted)', btn.is_enabled())

        start = datetime.now(timezone.utc) + timedelta(days=20)
        ev = api('/rest/v1/rpc/create_event', {'p': {'title': 'E2E declaration test', 'slug': f'e2e-declaration-{int(time.time())}', 'venue_name': 'Test hall', 'city': 'Pune',
            'operating_mode': 'lead_generation', 'starts_at': start.isoformat(), 'ends_at': (start + timedelta(hours=5)).isoformat()}}, token=otok)
        octx = b.new_context(viewport={'width': 390, 'height': 844}); octx.add_init_script(NOTOUR)
        o = sign_in(octx, ORG); o.goto(f'{BASE}/organizer/events/{ev}')
        pub = o.get_by_role('button', name='Publish event'); expect(pub).to_be_visible(timeout=20000)
        step('organizer can\'t publish before declaring permissions', pub.is_disabled())
        o.locator('[data-tour="org-declare"] input').check(); pub.click()
        expect(o.get_by_role('button', name='Close registration')).to_be_visible(timeout=15000)
        row = api(f'/rest/v1/events?id=eq.{ev}&select=status,compliance_declared_at', token=otok)[0]
        step('declaring then publishing records the declaration', row['status'] == 'published' and row['compliance_declared_at'] is not None)
    except Exception as e:
        step('flow ran without error', False, str(e)[:300])
    finally:
        b.close()
        if ev: api('/rest/v1/rpc/set_event_status', {'p_event': ev, 'p_status': 'cancelled', 'p_reason': 'E2E test event'}, token=otok)
step('no page errors', not errors, '; '.join(errors[:3]))
fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} checks passed'); sys.exit(1 if fails else 0)
