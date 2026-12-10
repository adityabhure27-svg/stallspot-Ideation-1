# StallSpot web app

The working StallSpot website for every role (vendor, organizer, event staff, admin), connected to the **StallSpot Dev** Supabase project. Built with React + TypeScript + Vite + supabase-js.

*Discover. Book. Grow.* · *Explore More, Live More.*

**Look and feel (Dec 2026 revamp):** glassmorphism used with restraint; colours are CSS variables at the top of `src/styles.css` (Yellow #FECF03, Red #DE252D (matched to the official logo), Navy #10172A, Cream #FFF7ED, Sage #2E7D6B, Coral #FF8A65 plus neutrals). Headings use Plus Jakarta Sans and body text uses Inter. The logo is the official StallSpot logo (`public/brand/stallspot-logo-master.jpg`), never typed text. It comes in three transparent versions made from that master: `-light` for white and cream backgrounds, `-dark` (white "stall") for navy, and `-original` (white rays) for yellow. Events with no uploaded photo show a branded category cover.

## Run it (5 minutes)

Needs Node.js 18 or newer.

```bash
npm install
npm run dev        # opens on http://localhost:3000
```

`.env` is already filled in for StallSpot Dev. It holds only the **publishable** key, which is safe in browsers; the database enforces who can see and do what. Never put the service-role key in this app.

Then sign in with the demo accounts in `DEMO_ACCOUNTS.md`, or create your own account.

## Try the whole flow

1. **Meera (vendor)** → open *Sunday Craft Bazaar (demo)* → *Request a callback*. Then open *Winter Makers Mela (demo)* → *Request a stall*, picking a preferred stall.
2. **Rohan (organizer)** → *Leads*: reply, add a private note, mark *Contacted* → *Bookings*: *Propose a stall* (try a different one from Meera's preference).
3. **Meera** → *My stall requests*: accept the stall → *Payments*: → enter a payment reference (optionally attach a screenshot).
4. **Rohan** → *Payments*: open the private screenshot link → *Verify & confirm booking*.
5. **Rohan** → *Events → Winter Makers Mela* → *Status*: *Mark live (event day)*.
6. **Meera** → *Event assistance* → pick the event (e.g. Electricity, urgent).
7. **Rohan** → *Event assistance*: assign to *Zone C volunteer (demo)*, add an internal note.
8. **Arjun (staff)** → *Assignments*: sees only that request and the internal note; replies and marks it resolved. **Priya** sees nothing unless assigned.
9. **Rohan** → *Event assistance*: close it. Use the workspace switch at the top to see Rohan's vendor side without signing out.
10. **Admin** → go to `/admin/login` (separate entry) → approve *Rangmanch Fairs (demo)*, review plans (no prices set), read the audit log.

Also try: the homepage search and category cards, *Explore* filters and *Load more*, the heart (saved events, under *Saved*), Rohan's *Analytics*, and uploading a cover photo in an event's editor.

To try layout markers: as Rohan, open the Mela event → *Layout* → upload any image → pick a stall → tap the map.

## Deployment (already set up)

The Vercel project `stallspot-webv2` is connected to this GitHub repo. Every push to `develop` builds a preview; `main` is production and only changes through an approved pull request. The repo-root `vercel.json` builds this folder and routes every path to the app. `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Vercel for Production and Preview.

## What's where

```
src/lib/supabase.ts        client + generated database types
src/lib/api.ts             typed RPC calls, friendly error messages, upload helpers
src/lib/session.tsx        sign-in state, workspaces (from the database), live notifications
src/styles.css             design tokens (CSS variables), glass surfaces with blur fallback, layouts
src/components/Brand.tsx   logo, icon set, event categories, branded cover art, hero illustration
src/pages/Discover.tsx     homepage, Explore (search, filters, sort, pagination), Saved, event cards, footer
src/pages/Public.tsx       event page, enquiry/callback/stall request, sign-in, separate admin login, onboarding
src/pages/Vendor.tsx       overview, stall requests, bookings, payments, event assistance, profile
src/pages/Organizer.tsx    overview, events (cover photo, category, details, mode, stalls, layout markers, payment instructions), leads, bookings, payments, analytics, help, staff, settings
src/pages/Staff.tsx        assigned help requests only
src/pages/Admin.tsx        overview, organizer approval + subscriptions, plans, audit log, settings
src/components/StallPicker.tsx  layout markers + accessible dropdown fallback
```

## How it's checked (every change)

- `npm run check` = `npm run hygiene` + unit tests + production build.
- `npm run hygiene` = type check with no unused variables or parameters, **knip** (no unused files, exports or packages), and a dead-CSS check (`scripts/check-css.mjs`).
- `e2e/booking_flow.py`: the full booking workflow in a real browser against StallSpot Dev.
- Backend: `stallspot-backend/tests/run_all.sh` (108 database checks plus a 10-session race test).

## Known gaps
- **Email for real users:** Supabase's built-in email only delivers to your Supabase team members. Before inviting real vendors, add a custom SMTP provider (Supabase → Authentication → SMTP).
- **Mobile app:** this is the responsive website (bottom tab bar on phones). The Expo Android/iOS app is the next build and will use the same backend.
- **Push notifications:** in-app notifications update live; phone push needs Expo setup.
- **Live StallSpot project** isn't set up yet; see the backend's `docs/go-live-data.md`.

## Hosting on Cloudflare Pages (free, business use allowed)
Vercel's free Hobby plan is for non-commercial use only, so the public site moves to Cloudflare Pages (owner decision, 10 Dec 2026).
- Project settings: root directory `stallspot-web`, build command `npm run build`, output directory `dist`, production branch `main` (previews for `develop`).
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable key only), `SITE_URL=https://stallspot.in` (production).
- Set up by the owner on 10 Dec 2026 (GitHub app limited to this repo). Vercel stays until the Cloudflare site is verified.
- No `404.html` is built, so Cloudflare serves `index.html` for every route (single-page app). Caching and security headers live in `public/_headers`.
