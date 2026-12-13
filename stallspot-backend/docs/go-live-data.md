# Going live with real data

The repo's `supabase/migrations/` folder is the single source of truth for the database. The live project is built from it in order; nothing is created by hand.

## Removing demo data (StallSpot Dev)

Demo accounts all use `@demo.stallspot.test` emails. On 8 Dec 2026 Dev held 76 demo accounts, 12 demo organizers and 33 demo events, plus one real account (the owner's).

1. Make the owner's real account an admin first. The demo admin is removed with the rest.
2. Dry run, which changes nothing and prints what would go:
   `psql "$DEV_DB_URL" -v pattern='%@demo.stallspot.test' -f scripts/purge_demo_data.sql`
3. With the owner's go-ahead (destructive):
   `psql "$DEV_DB_URL" -v pattern='%@demo.stallspot.test' -v confirm=yes -f scripts/purge_demo_data.sql`
4. Remove demo files in Storage (layout pictures, payment screenshots, covers) under the demo events' folders. The script removes database rows only.
5. Turn off the e2e tests that depend on demo accounts, or point them at a fresh test project.

Kept: plans, coupons, platform settings, geo data and every real account. Links from kept rows to demo accounts ("created by", "reviewed by") are cleared, not deleted. Tested locally on 8 Dec: 15 accounts with events, requests and bookings removed; nothing left dangling; other data unchanged.

## Live project (`xsqpxdpcwfpjjxjlmdzi`)

- Apply every file in `supabase/migrations/`, in order, to the live project. Never apply demo seed data there.
- Supabase Pro plan, so the database never pauses.
- Auth: turn on leaked-password protection, use your own email sender (Resend), and set the site URL to https://stallspot.in.
- Fill the `legal` and `payment` platform settings from the admin Settings page.
- Grant the owner the admin role (`provision_admin`), from the SQL editor only.

## Not StallSpot

The Buzz tracker's objects (`buzz_*` functions, the `buzz_settings` table and 2 migrations) live in StallSpot Dev but aren't in this repo, and their functions are callable without signing in. They should move to Buzz's own project. Removing them is the owner's call.
