# End-to-end tests (real StallSpot Dev database)

`booking_flow.py` drives a real browser through the full booking workflow with the demo accounts
(see `DEMO_ACCOUNTS.md`, Dev only): request → proposal (shown under *Waiting for vendor*) → accept →
payment reference → organizer verifies → **Confirmed** → organizer cancels → vendor can request again.
It cleans up after itself (cancels the test booking, withdraws test requests tagged `E2E-`).

```bash
pip install playwright && python -m playwright install chromium
npm run dev                                   # or use a Vercel preview URL you can open
python e2e/booking_flow.py http://localhost:3000
```
Never point it at production.

## Visual audit (phone, tablet, desktop)

`visual_audit.py` signs in as the demo organizer, vendor and admin and visits every page at 360, 768 and 1280 px wide.
It saves a full-page screenshot of each and fails if it finds sideways scrolling, overlapping text, text below WCAG AA
contrast (glass layers are blended), phone tap targets under 40 px, or content left under the bottom bar.

```bash
python e2e/visual_audit.py http://localhost:5173 /tmp/visual-audit   # report.json + screenshots
```

## Stall setup (organizer → vendor)

`stall_setup.py` signs in as the demo organizer of *Aundh Books & Art Weekend*, adds a row of two stalls (code letter Z)
with size, price and inclusions, edits one, then checks that a visitor on a phone sees the row on the stall board and
the stall card shows every detail. The Z row is deleted at the start and the end.

```bash
python e2e/stall_setup.py http://localhost:5173
```
