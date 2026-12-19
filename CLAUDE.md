# StallSpot — working rules for Claude

This is the existing StallSpot product. Never create a new project, repository, database, Vercel project or deployment unless the owner explicitly asks.

## Infrastructure (use what exists)
- **GitHub:** `adityabhure27-svg/stallspot-Ideation-1`. `main` = production (protected). Development branch: `develop`. Ordinary changes never go straight to `main`.
- **Vercel:** project `stallspot.in` (id `prj_Ka2xcerHGzQ9w7k5uZHgXOCTg7lo`, renamed from `stallspot-webv2` on 14 Dec 2026; team `adhi-designs`), built from the repo root by `vercel.json` (installs and builds `stallspot-web`, serves `stallspot-web/dist`). Pushes to `develop` produce preview deployments; `main` produces production. Never replace the project.
- **Live site:** https://stallspot.in is served by this project's production (from `main`) since 14 Dec 2026, on the StallSpot Dev database below; `www.stallspot.in` redirects to it (308). Releases (owner's rule, 19 Dec 2026): Claude opens the PR `develop` → `main`, checks the preview, merges it and confirms stallspot.in, then reports. If GitHub refuses (permissions), give the owner the compare link instead.
- **Supabase:** StallSpot Dev (`fyqdyvkrxywhzerdcunx`, Mumbai). Do not touch the live StallSpot project (`xsqpxdpcwfpjjxjlmdzi`) or its data unless the owner explicitly says so.
- **Secrets:** only `VITE_SUPABASE_URL` and the publishable `VITE_SUPABASE_ANON_KEY` reach the browser, via Vercel env vars / local `.env` (git-ignored). Never commit `.env`. Never put the service-role key in frontend code.

## Layout
- `stallspot-web/` — Vite + React 18 + TypeScript + supabase-js. Pages in `src/pages/` (Discover, Public, Vendor, Organizer, Staff, Admin), shell in `src/App.tsx`, tokens in `src/styles.css`, brand assets in `public/brand/` (official logo master: `stallspot-logo-master.jpg`). Generated DB types live only in `src/lib/database.types.ts`. Upload limits live in `UPLOADS` in `src/lib/api.ts` and must match the storage buckets in migration 0700.
- `api/` — Vercel functions: `page.ts` writes each public page's title, description, preview image, canonical link and Event data into the HTML (real 404s for unknown addresses); `sitemap.ts` serves `/sitemap.xml` from the database. Shared logic in `stallspot-web/src/lib/seo.ts`. Routing in the root `vercel.json`.
- `stallspot-backend/` — versioned migrations in `supabase/migrations/`, SQL tests in `tests/`, docs in `docs/`.

## Workflow for every request
1. Inspect the existing implementation; list the pages/components that will change and any cross-portal impact **before** editing.
2. Keep the change to the requested scope. No unrelated redesigns. Don't remove features for convenience.
3. Make the change on `develop`.
4. Run checks in the cloud: `cd stallspot-web && npm ci && npm run check` (hygiene + tests + build). Backend changes: `stallspot-backend/tests/run_all.sh` against local Postgres. Workflow changes: `python3 stallspot-web/e2e/booking_flow.py <url>` `python3 stallspot-web/e2e/stall_setup.py <url>`, `python3 stallspot-web/e2e/guest_request.py <url>`, `python3 stallspot-web/e2e/plan_purchase.py <url>`, `python3 stallspot-web/e2e/layout_zoom.py <url>`, `python3 stallspot-web/e2e/brand_alerts.py <url>`, `python3 stallspot-web/e2e/compliance.py <url>`, `python3 stallspot-web/e2e/states.py <url>` (loading, offline and error screens), `python3 stallspot-web/e2e/help.py <url>` (Help & FAQ), `python3 stallspot-web/e2e/gather.py <url>` (meetups + RSVP, Originals, Community), `python3 stallspot-web/e2e/journeys.py <url>` (timed vendor/organizer journeys: report taps and seconds; flag any journey that gets longer) and `python3 stallspot-web/e2e/tour_check.py <url>` (first-time walkthroughs; run it whenever a page they point at changes) against StallSpot Dev. Fix anything you broke.
4a. Codebase hygiene on EVERY change, across the whole repo (not just touched files): `npm run hygiene` must pass (no unused code, exports, packages or CSS); also look for duplicate or conflicting files and config, stale docs, and mismatches between app and database rules (limits, statuses, messages). Delete what is clearly unused; report anything uncertain before deleting. List what was removed in the completion report and the EOD entry.
4b. Visual check on every UI change and every day: `python3 stallspot-web/e2e/visual_audit.py <url>` against StallSpot Dev demo data must report 0 issues. It screenshots every Public, Vendor, Organizer and Admin page at phone (360), tablet (768) and desktop (1280) widths and flags sideways scrolling, overlapping text, text hard to read on glass/gradient backgrounds (WCAG AA), tap targets under 40 px on phones, and content hidden behind the bottom bar. Also look at the screenshots: logo and button sizes consistent, nothing cramped. Demo data (`@demo.stallspot.test`) was removed from Dev on 12 Dec 2026 at the owner's request; Dev now holds the 57 listed markets and real accounts only. Browser suites that sign in as demo accounts are skipped (report them as skipped, not failed) until dedicated test accounts exist; never recreate demo data on Dev without the owner's OK.
5. Commit and push to `develop`; let Vercel deploy the preview.
6. Report success only after Vercel confirms the deployment.
7. Don't ask the owner to download files, install packages, open a terminal or upload anything.

## Database rules
- Preserve existing records. Never reset or recreate the database.
- Schema changes = new versioned migration file, tested locally first (`stallspot-backend/tests/run_all.sh` must pass). Owner's rule (19 Dec 2026): changes that only ADD (new tables, columns, functions, indexes, policies that don't loosen access) are applied to StallSpot Dev without asking, then listed in the completion report and EOD log. Ask first before anything that can lose or change existing data or widen access: drops, deletes, column type changes, renames, loosened RLS.
- Keep RLS and role permissions intact. Ask before anything destructive (drops, data deletes, column type changes).

## Product rules
- Phone first: vendors and organizers mostly use phones, so every screen is designed and checked at 360–390 px first.
- No sign-in wall for exploring: visitors browse events, layouts and stall details freely; sign-in is asked only when they send a request, enquiry or callback, in one short step on the same page (`QuickJoin`).
- Help & FAQ (`src/pages/Help.tsx`) answers must match the app: when a rule, price, status or step changes, update its answer. Anything a first-timer might not understand gets a one-line explanation where it appears, or a link to its answer (`/help#<id>`).
- Every new screen or step a first-time user meets gets a walkthrough step (`src/components/Tour.tsx`, anchored with `data-tour`), checked by `e2e/tour_check.py`.
- Separate Public, Vendor, Organizer (+ event staff) and Admin experiences. Never merge their permissions or navigation.
- All portals share the same event, inventory (stalls), lead, booking request, allocation, booking and payment-evidence records.
- Keep these states distinct: enquiry ≠ stall request ≠ proposed allocation ≠ payment submitted ≠ confirmed booking. Confirmation requires organizer-verified payment.
- Out of scope unless approved: commissions, platform fees, escrow, payment gateways, auto-allocation, AI layout parsing.
- Don't change agreed business logic without explaining the impact and getting approval.
- Legal compliance (see the Legal & Licensing guide): new data collected needs a line in the Privacy Policy (`src/pages/Legal.tsx`); new sign-up paths need the 18+/Terms `ConsentBox`; anything organizers publish needs their refund terms and permissions declaration; vendors never pay StallSpot for stalls and StallSpot never holds stall money.

## Completion report (after every change)
What changed · files modified · portals affected · tests/build results · hygiene result (what was removed) · database changes · commit/PR · Vercel status · preview URL · open issues.

## Daily EOD log
- The owner's progress log is the doc **StallSpot — Daily EOD Log**: https://claude.ai/artifact/4S3waXsrRfumwMq2sBb7re (launch plan: https://claude.ai/artifact/S7a8McJsqZRJ4w2NXmLHNR).
- At the end of each working day (or when the owner asks for the EOD), add a new entry at the top of its *Daily log* in the fixed 8-part format described in the doc's *Report format* section, and refresh *Where we are*, *Needed from you* and the plan timeline.
- Facts only: commits from `git log`, build status from Vercel, test results from actual runs that day.
- Target: all workflows complete and audited, website live on stallspot.in on 23 Dec 2026, phone app in store testing by 31 Dec 2026.

## Start-of-day and end-of-day routine (owner's rule)
**Start of day** — triggered by "start day", "good morning", "happy evening" or a similar greeting:
1. Pull `develop`; confirm the latest Vercel preview build is READY (Vercel connector).
2. Run the full checks: `npm ci && npm run check`, `stallspot-backend/tests/run_all.sh`, `e2e/booking_flow.py`, `e2e/stall_setup.py`, `e2e/guest_request.py`, `e2e/plan_purchase.py`, `e2e/layout_zoom.py`, `e2e/brand_alerts.py`, `e2e/compliance.py`, `e2e/states.py`, `e2e/help.py`, `e2e/gather.py`, `e2e/journeys.py`, `e2e/tour_check.py` and `e2e/visual_audit.py` (phone, tablet, desktop) against StallSpot Dev; confirm the demo data is still in place.
3. Read the EOD log: yesterday's *Next* and *Needed from you*; note anything the owner has done since.
4. Reply with a short start-of-day brief: status (on track / at risk), anything broken, what the owner owes, and today's plan.

**End of day** — triggered by "bye bye" (or "bye", "end day", "good night"):
1. Make sure all work is committed and pushed to `develop` and the preview build is READY.
2. Run the full checks plus the whole-repo hygiene pass (rule 4a) and the visual check on all three sizes (rule 4b); fix or report what they find.
3. Write today's EOD entry in the 8-part format (top of *Daily log*); refresh *Where we are*, *Needed from you* and the plan timeline.
4. Set up tomorrow: the *Next* line names the first task; open questions for the owner are listed.
5. Reply with a short end-of-day summary and the EOD link.
