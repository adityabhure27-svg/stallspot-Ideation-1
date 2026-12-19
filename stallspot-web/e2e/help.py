"""Help & FAQ. Usage: python3 help.py <base_url>

Phone (390 px), signed out unless noted:
- The footer links to Help & FAQ; the page lists topics and answers.
- Searching ("refund", "UTR") narrows the answers; a word with no match says so and points to the contact page.
- The "How booking works" link on an event's request form opens /help#how-book with that answer open and in view.
- Organizers (camp-makers demo) see the event type chooser with its "Which should I pick?" link to the answer.
- Workspace menus include Help & FAQ.
"""
import sys
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
PW = 'Demo-34fesufDb8BWlE'
NOTOUR = "try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.city.asked', '1'); sessionStorage.setItem('stallspot.intro', '1'); if (!localStorage.getItem('stallspot.city')) localStorage.setItem('stallspot.city', 'All India') } catch (e) {}"
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
def check(name, fn):
    try: fn(); step(name, True)
    except Exception as e: step(name, False, str(e).split('\n')[0][:160])

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script(NOTOUR)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(BASE + '/'); pg.wait_for_timeout(1500)
        def footer():
            l = pg.locator('footer').get_by_role('link', name='Help & FAQ'); l.scroll_into_view_if_needed(); l.click()
            expect(pg.get_by_role('heading', name='Help & FAQ', level=1)).to_be_visible(timeout=8000)
        check('footer opens Help & FAQ', footer)
        check('answers are grouped by topic', lambda: expect(pg.locator('.help-page section h2')).to_have_count(5))
        box = pg.get_by_role('searchbox', name='Search help')
        def search_refund():
            box.fill('refund'); expect(pg.locator('details.faq').filter(has_text='Who handles refunds?')).to_be_visible()
            assert pg.locator('details.faq').count() < 8, f"{pg.locator('details.faq').count()} answers still shown"
        check('search narrows the answers', search_refund)
        def search_utr(): box.fill('UTR'); expect(pg.locator('details.faq').filter(has_text='How do I pay?')).to_be_visible()
        check('search finds answers by everyday words (UTR)', search_utr)
        def no_match(): box.fill('zzqx'); expect(pg.get_by_text('No answers match')).to_be_visible(); expect(pg.locator('.help-page p a', has_text='ask us')).to_be_visible()
        check('no match says so and offers the contact page', no_match)
        box.fill('')

        pg.goto(BASE + '/e/koregaon-park-winter-flea'); pg.wait_for_timeout(2500)
        def from_form():
            expect(pg.locator('.stall-box').first).to_be_attached(timeout=20000)
            pg.locator('button[aria-label^="Stall "][aria-label*="Available"]').first.click()
            pg.locator('.stall-detail').get_by_role('button', name='Request this stall').click()
            link = pg.get_by_role('link', name='How booking works'); link.scroll_into_view_if_needed(); link.click()
            ans = pg.locator('details#how-book'); expect(ans).to_have_attribute('open', '', timeout=8000)
            pg.wait_for_timeout(800); top = ans.evaluate('e => e.getBoundingClientRect().top')
            assert 0 <= top < 400, f'answer is at {top}px, not in view'
        check('"How booking works" opens that answer, in view', from_form)

        oc = b.new_context(viewport={'width': 390, 'height': 844}); oc.add_init_script(NOTOUR)
        op = oc.new_page(); op.goto(BASE + '/signin'); op.get_by_label('Email or mobile number', exact=True).fill('camp-makers@demo.stallspot.test'); op.get_by_label('Password').fill(PW)
        op.get_by_role('button', name='Sign in', exact=True).click(); op.wait_for_timeout(3500)
        op.goto(BASE + '/organizer/events'); op.wait_for_timeout(2500)
        def chooser():
            expect(op.locator('.mode-card')).to_have_count(3)
            op.locator('.mode-card', has_text='Collect leads').click(); expect(op.locator('.mode-card.on')).to_contain_text('Collect leads')
            op.get_by_role('link', name='Which should I pick?').click(); expect(op.locator('details#modes')).to_have_attribute('open', '', timeout=8000)
        check('organizer sees three event types with a "Which should I pick?" answer', chooser)
        def menu():
            op.goto(BASE + '/organizer'); op.wait_for_timeout(2000)
            more = op.locator('.tabbar').get_by_role('link', name='More')
            if more.count(): more.click()
            expect(op.get_by_role('link', name='Help & FAQ').first).to_be_visible(timeout=5000)
        check('workspace menu includes Help & FAQ', menu)
        oc.close()
        check('no page errors', lambda: (_ for _ in ()).throw(AssertionError('; '.join(errors[:3]))) if errors else None)
    finally:
        b.close()
ok = sum(1 for _, o, _ in results if o)
print(f'\n{ok}/{len(results)} checks passed')
sys.exit(0 if ok == len(results) else 1)
