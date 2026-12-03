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

## Deploy to Vercel

1. Push this folder to a GitHub repo, then in Vercel choose **Add New → Project → Import** that repo (framework: Vite, detected automatically).
2. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as `.env`).
3. Deploy. `vercel.json` already routes every path to the app.
4. In Supabase → **Authentication → URL Configuration**, set *Site URL* to your Vercel URL and add it (plus `http://localhost:3000`) under *Redirect URLs*.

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

## How it was checked
- `npm run typecheck`: passes against types generated from the live StallSpot Dev database.
- `npm test`: 13 unit tests (error mapping, stall-code ranges, marker maths, upload paths and limits, labels, dates).
- `npm run build`: passes.
- Rendered in Chrome at 1280 px and 390 px with no horizontal overflow: 14 screens across public, vendor and organizer views (using sample data, because this build machine can't reach Supabase).
- Text contrast checked against WCAG AA: every text/background pair is 5:1 or higher, except the large red hero headline at 3.75:1, which meets the 3:1 rule for large text. Animations respect *reduce motion*. Glass panels fall back to solid white where blur isn't supported or reduced transparency is on.
- Analytics use only live records, one measure per chart in a single colour, with a table view for each chart. No chart library was added.
- The backend flows behind every button were tested separately: 99 database checks plus a live smoke test (see the backend package).

**Not yet tested:** clicking through the app against the live project from a browser. That's the first thing to do with the walkthrough above. Report anything odd and I'll fix it.

## Known gaps
- **Email for real users:** Supabase's built-in email only delivers to your Supabase team members. Before inviting real vendors, add a custom SMTP provider (Supabase → Authentication → SMTP).
- **Mobile app:** this is the responsive website (bottom tab bar on phones). The Expo Android/iOS app is the next build and will use the same backend.
- **Push notifications:** in-app notifications update live; phone push needs Expo setup.
- **Live StallSpot data** isn't migrated yet (see the backend's `docs/owner-actions.md`).
