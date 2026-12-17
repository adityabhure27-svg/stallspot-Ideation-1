"""Zooming the venue layout on a phone (390 px), signed out. Usage: python3 layout_zoom.py <base_url>

On an event with a layout picture: + zooms in, a drag moves the picture, − zooms out, Fit resets, double-tap zooms,
⤢ opens a full-screen view that Close (and Escape) leave, and the page never scrolls sideways.
"""
import sys
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1].rstrip('/')
SLUG = 'koregaon-park-winter-flea'
results, errors = [], []
def step(name, ok, detail=''): results.append((name, ok, detail)); print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''), flush=True)
SCALE = "() => { const m = getComputedStyle(document.querySelector('.zoom-layer')).transform; if (m === 'none') return [1, 0, 0]; const v = m.slice(7, -1).split(',').map(Number); return [v[0], v[4], v[5]] }"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    try:
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); ctx.add_init_script("try { localStorage.setItem('ss_tours_off', '1'); sessionStorage.setItem('stallspot.intro', '1') } catch (e) {}")
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(f'{BASE}/e/{SLUG}')
        z = pg.locator('.zoom').first; expect(z).to_be_visible(timeout=20000); z.scroll_into_view_if_needed()
        ctl = z.locator('.zoom-ctl')
        step('zoom buttons are big enough to tap', all(ctl.locator('button').nth(i).bounding_box()['height'] >= 40 for i in range(4)))
        ctl.get_by_role('button', name='Zoom in').tap(); ctl.get_by_role('button', name='Zoom in').tap(); pg.wait_for_timeout(200)
        s, x, y = pg.evaluate(SCALE); step('+ zooms in', s > 2, f'scale {s:.2f}')
        box = z.locator('.zoom-box').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 80, cy + 30, steps=6); pg.mouse.up()
        s2, x2, y2 = pg.evaluate(SCALE); step('drag moves the zoomed picture', abs(x2 - x) > 20, f'x {x:.0f} → {x2:.0f}')
        ctl.get_by_role('button', name='Zoom out').tap(); pg.wait_for_timeout(150)
        step('− zooms out', pg.evaluate(SCALE)[0] < s2)
        ctl.get_by_role('button', name='Fit to screen').tap(); pg.wait_for_timeout(150)
        step('Fit resets the view', pg.evaluate(SCALE) == [1, 0, 0])
        z.locator('.zoom-box').dblclick(); pg.wait_for_timeout(150)
        step('double-tap zooms in', pg.evaluate(SCALE)[0] > 2)
        ctl.get_by_role('button', name='Fit to screen').tap()
        ctl.get_by_role('button', name='Open full screen').tap()
        full = pg.locator('.zoom-full'); expect(full).to_be_visible()
        fb = full.bounding_box(); step('full-screen view fills the phone', fb['width'] >= 389 and fb['height'] >= 800, f"{fb['width']:.0f}×{fb['height']:.0f}")
        full.get_by_role('button', name='Zoom in').tap(); pg.wait_for_timeout(150)
        step('zoom works in full screen', pg.evaluate(SCALE)[0] > 1)
        full.get_by_role('button', name='Close').tap(); expect(pg.locator('.zoom-full')).to_have_count(0)
        ctl.get_by_role('button', name='Open full screen').tap(); pg.keyboard.press('Escape')
        step('Close and Escape leave full screen', pg.locator('.zoom-full').count() == 0)
        sw = pg.evaluate('document.documentElement.scrollWidth'); step('no sideways scroll', sw <= 390, f'{sw} px')
        pg.locator('.stall-box.available').first.click()
        step('stall board still works below the layout', pg.locator('.stall-detail').count() == 1)
    except Exception as e:
        step('flow ran without error', False, str(e)[:300])
    finally:
        b.close()
step('no page errors', not errors, '; '.join(errors[:3]))
fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} checks passed'); sys.exit(1 if fails else 0)
