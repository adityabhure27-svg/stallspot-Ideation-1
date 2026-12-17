"""Loading, offline and error screens. Usage: python3 states.py <base_url>

Phone (390 px):
- A slow page shows the stall loader (after its short delay), then the content.
- Losing the connection shows a small "Offline" chip; getting it back shows "Back online".
- A page opened while offline shows the offline screen, and loads by itself when the connection returns.
- A failing server shows the "having a moment" screen with Try again, which recovers.
- Unknown addresses and unknown events show the "This spot is empty" page.
- Moving to another page (bottom tabs) opens it at the top; Back returns to the earlier scroll position.
- Reduced motion: the loader's animation is switched off.
- The production build ships the offline page and service worker.
"""
import sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
SLUG = 'koregaon-park-winter-flea'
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

        # 1. slow data: the loader appears, then the event
        def slow(route): pg.wait_for_timeout(1500); route.continue_()
        pg.route(re.compile(r'supabase\.co/rest/v1/events\?'), slow)
        pg.goto(BASE + f'/e/{SLUG}')
        check('slow load shows the stall loader', lambda: expect(pg.locator('.stall-loader.on')).to_be_visible(timeout=1400))
        check('then the event appears', lambda: expect(pg.locator('h1').first).not_to_have_text('', timeout=15000))
        pg.unroute(re.compile(r'supabase\.co/rest/v1/events\?'))

        # 2. connection drops and returns
        pg.goto(BASE + '/explore'); pg.wait_for_timeout(1500)
        ctx.set_offline(True)
        check('offline chip appears', lambda: expect(pg.locator('.conn-off')).to_contain_text('offline', timeout=4000))
        ctx.set_offline(False)
        check('"Back online" appears', lambda: expect(pg.locator('.conn-back')).to_contain_text('Back online', timeout=4000))
        check('"Back online" fades by itself', lambda: expect(pg.locator('.conn-chip')).to_have_count(0, timeout=6000))

        # 3. a page opened while offline (client-side navigation), then recovery without tapping anything
        pg.goto(BASE + '/'); pg.wait_for_timeout(1500)
        ctx.set_offline(True)
        pg.evaluate(f"history.pushState({{}}, '', '/e/{SLUG}'); dispatchEvent(new PopStateEvent('popstate'))")
        check('offline screen with plain words', lambda: expect(pg.locator('.state-offline h2')).to_have_text('You’re offline', timeout=10000))
        check('offline screen offers Try again', lambda: expect(pg.locator('.state-offline').get_by_role('button', name='Try again')).to_be_visible())
        ctx.set_offline(False)
        check('page loads by itself once back online', lambda: expect(pg.locator('.state-card')).to_have_count(0, timeout=12000))

        # 4. server trouble, then Try again
        fails = {'n': 0}
        def boom(route):
            fails['n'] += 1
            route.fulfill(status=503, body='{"message":"Service temporarily unavailable"}', headers={'content-type': 'application/json'})
        pat = re.compile(r'supabase\.co/rest/v1/events\?')
        pg.route(pat, boom)
        pg.goto(BASE + f'/e/{SLUG}')
        check('server error screen shows', lambda: expect(pg.locator('.state-card[role=alert]')).to_be_visible(timeout=10000))
        pg.unroute(pat)
        def retry(): pg.locator('.state-card').get_by_role('button', name='Try again').click(); expect(pg.locator('.state-card')).to_have_count(0, timeout=10000)
        check('Try again recovers', retry)

        # 5. not found
        pg.goto(BASE + '/no-such-page')
        check('unknown address: empty-spot page', lambda: expect(pg.get_by_role('heading', name='This spot is empty')).to_be_visible(timeout=8000))
        check('empty-spot page links to Explore', lambda: expect(pg.get_by_role('link', name='Explore events')).to_be_visible())
        pg.goto(BASE + '/e/no-such-event-anywhere')
        check('unknown event: empty-spot page', lambda: expect(pg.get_by_role('heading', name='This spot is empty')).to_be_visible(timeout=10000))

        # 6. page changes start at the top; Back returns to where you were
        pg.goto(BASE + '/'); pg.wait_for_timeout(2500)
        pg.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)'); pg.wait_for_timeout(400)
        was = pg.evaluate('scrollY')
        pg.locator('.tabbar').get_by_role('link', name='Explore').click(); pg.wait_for_timeout(1500)
        check('tab change opens the page at the top', lambda: (_ for _ in ()).throw(AssertionError(f"at {pg.evaluate('scrollY')}px")) if pg.evaluate('scrollY') > 2 else None)
        pg.go_back(); pg.wait_for_timeout(2500)
        check('Back returns to the earlier spot', lambda: (_ for _ in ()).throw(AssertionError(f"at {pg.evaluate('scrollY')}px, was {was}px")) if abs(pg.evaluate('scrollY') - was) > 60 else None)

        # 7. reduced motion
        rm = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce'); rm.add_init_script(NOTOUR)
        rp = rm.new_page()
        rp.route(re.compile(r'supabase\.co/rest/v1/events\?'), lambda r: (rp.wait_for_timeout(2500), r.continue_()) if not rp.is_closed() else None)
        rp.goto(BASE + f'/e/{SLUG}')
        def still():
            expect(rp.locator('.stall-loader.on')).to_be_visible(timeout=2000)
            anim = rp.evaluate("getComputedStyle(document.querySelector('.sl-stall')).animationName")
            assert anim == 'none', f'animation still {anim}'
        check('reduced motion: loader holds still', still)
        rp.unroute_all(behavior='ignoreErrors'); rm.close()

        check('no page errors', lambda: (_ for _ in ()).throw(AssertionError('; '.join(errors[:3]))) if errors else None)
    finally:
        b.close()

# 8. the offline fallback ships with the site
pub = Path(__file__).resolve().parent.parent / 'public'
step('offline page and service worker present', (pub / 'offline.html').exists() and (pub / 'sw.js').exists() and 'offline.html' in (pub / 'sw.js').read_text())

ok = sum(1 for _, o, _ in results if o)
print(f'\n{ok}/{len(results)} checks passed')
sys.exit(0 if ok == len(results) else 1)
