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

## First-time walkthroughs

`tour_check.py` checks the six walkthroughs (home, event page, vendor workspace, organizer workspace, plans & billing, organizer event
setup) at phone and desktop widths: each starts on its own for a first-time visitor, every step finds its element, the
card stays on screen without covering what it points at, Back/Next/Done/Esc work, it doesn't repeat once finished, and
the **?** button replays it. Demo accounts' "seen" lists are reset afterwards. The other tests switch walkthroughs off
(`localStorage.ss_tours_off = '1'`) so the popups never block their clicks.

```bash
python e2e/tour_check.py http://localhost:5173
```

## Guest to request (phone)

`guest_request.py` opens an event signed out at 390 px: checks "Choose your stall" is near the top and the bottom
bar offers the next step, taps an available stall, requests it, and meets sign-in only at *Send request* (one step,
inside the form). It signs in as a demo vendor there, checks the request reached the database with that stall,
checks a callback about a stall is pre-filled, and withdraws the test request.

```bash
python e2e/guest_request.py http://localhost:5173
```

## Plans, zoom and brand alerts

`plan_purchase.py`: an organizer (camp-makers demo, 390 px) applies a one-off coupon made for the run, chooses Starter 3,
pays by UPI reference; admin rejects it with a note, the organizer resends, admin verifies; the new plan holds 3 events
plus any unused ones. The coupon is paused afterwards. Each run adds a verified test order on Dev.

`layout_zoom.py`: signed out on a phone, the venue layout zooms with + / − / Fit, double-tap and drag, opens full screen
and closes with Close or Escape, with no sideways scrolling and the stall board still working below.

`brand_alerts.py`: a vendor turns on stall alerts for a test city and office brand days; an organizer hosts as a company;
publishing an office brand day there notifies the vendor and the event page shows the office host. The event is
cancelled and both profiles are reset afterwards. Each run uses one event from the demo organizer's plan.

```
python e2e/plan_purchase.py http://localhost:5173
python e2e/layout_zoom.py http://localhost:5173
python e2e/brand_alerts.py http://localhost:5173
```

## Compliance

`compliance.py`: footer links and all 9 legal pages (with version; missing owner details flagged as "to be confirmed");
sign-up blocked until the 18+/Terms box is ticked; event pages show refund terms and seller details; a signed-out visitor
reports an event and gets a ticket, which an admin acknowledges and resolves; a vendor downloads their data; the
delete-account page needs DELETE typed (not submitted); an organizer can't publish until the permissions box is ticked
(test event cancelled afterwards).

```
python e2e/compliance.py http://localhost:5173
```

## Loading, offline and error screens

`states.py`: a slow page shows the stall loader, then content; losing the connection shows the offline banner and
"Back online" when it returns; a page opened offline shows the offline screen and loads by itself once back; a server
error shows the "having a moment" screen and Try again recovers; unknown addresses and events show "This spot is empty";
with reduced motion the loader holds still; the offline page and service worker ship with the site.

```
python e2e/states.py http://localhost:5173
```

## Help & FAQ

`help.py`: footer link, topics, search (including everyday words like "UTR"), no-match message, the "How booking works"
link on the request form opening that answer in view, the organizer's event type chooser with its "Which should I pick?"
answer, and Help & FAQ in workspace menus.

## Timed journeys

`journeys.py`: five journeys done like a person on a phone (taps and typing only, starting from home or the workspace):
vendor requests a stall, organizer offers it, vendor accepts, vendor submits payment, organizer verifies. Prints taps,
typed fields, screens, app seconds and an estimated human time (Keystroke-Level Model), writes a JSON report, and cleans
up. 8 Dec baseline: 20 taps, 3 typed fields, ~72 s of hands-on time from finding the event to a confirmed booking.

```
python e2e/help.py http://localhost:5173
python e2e/journeys.py http://localhost:5173 /tmp/journeys.json
```
