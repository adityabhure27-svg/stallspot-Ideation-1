# Owner actions

Things only you can do. Nothing here blocks frontend work against StallSpot Dev.

## 1. Make yourself admin (needed before any admin screen works)
1. Sign up once in the app (or Supabase Dashboard → Authentication → Add user) for StallSpot Dev.
2. Dashboard → SQL Editor, run:
   `select public.provision_admin((select id from auth.users where email = 'YOUR-EMAIL'));`
There is deliberately no public or in-app way to become admin.

## 2. Sign-in provider: DECIDED 2026-12-01, Supabase Auth
The owner chose Supabase Auth. Live users from the Clerk-based site will re-verify by email when their data is migrated.

### Background
Your **live** StallSpot project stores `clerk_user_id` in `spot_requests` and has a `clerk_users` table, so the live site at least partly uses **Clerk**. StallSpot Dev uses **Supabase Auth**, because every security rule here keys off `auth.uid()`.
Options:
- **A. Move to Supabase Auth** (simplest for this backend; existing users re-verify by phone/email).
- **B. Keep Clerk** via Supabase's third-party auth integration (Clerk JWTs become `auth.uid()`). The policies keep working, but the integration needs configuring and testing.
Until you decide, don't migrate live data.

## 3. Configure Supabase Auth on StallSpot Dev (Dashboard → Authentication)
- Sign-in methods you want (email OTP and/or phone OTP; phone needs an SMS provider, which may cost money).
- Email confirmation on; turn on leaked-password protection if you use passwords.
- Site URL and redirect URLs for the website and the Expo app.

## 4. Approve subscription pricing
Plans exist as structure only. `admin_publish_plan` refuses any plan without a price. No subscription payment gateway is connected; `admin_activate_subscription` records a manual activation and requires a note saying how payment was confirmed.

## 5. Live-data migration plan (not done; needs your go-ahead)
The live project has 120 `vendor_signups`, 8 `spot_requests`, 4 `events`, 3 `organizers` and 1,184 `pageviews`. A safe path:
`vendor_signups` → vendor waitlist / invite list · `spot_requests` → `vendor_leads` (enquiries) · `events`/`categories` → `events`/`event_categories` after review. This needs the auth decision (#2) first, a dry run on Dev, and your approval before anything touches production.

## 6. Production
When you're ready: create or choose the production project, apply the same 8 migrations in order, provision admin, and configure Auth. Don't run these migrations on the existing live project as-is: its tables (`profiles`, `events`, `bookings`, `payments`, …) have the same names but different shapes. That needs a reconciliation migration first.

## Not configured yet
- Mobile push notifications (Expo): in-app notifications plus realtime work now; push needs Expo/APNs/FCM credentials and device testing.
- Email/SMS notifications: none are sent; don't promise them in the UI.
- Payment-evidence retention period: undefined, so nothing is auto-deleted.
