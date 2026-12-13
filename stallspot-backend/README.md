# StallSpot Backend (Supabase)

Database, security rules and server-side workflows for the StallSpot MVP, built from the *StallSpot Complete Autonomous Build Package* (2026-12-01).

**Live dev project:** `StallSpot Dev` · ref `fyqdyvkrxywhzerdcunx` · Mumbai (ap-south-1) · API URL `https://fyqdyvkrxywhzerdcunx.supabase.co`
**Status (12 Dec 2026):** 23 migrations applied to StallSpot Dev (2200 lead type `interest`, 2300 listed markets & claim links, 2400 cover photo credit, applied 12 Dec at the owner's request). 57 upcoming Indian markets from the Buzz tracker are listed. 298 database checks + 85 flow/security checks pass.
**Not touched:** the live `StallSpot` project (`xsqpxdpcwfpjjxjlmdzi`). It gets built from these migrations at launch; see `docs/go-live-data.md`. Open owner actions live in the Daily EOD Log (*Needed from you*).

## What's inside

```
supabase/migrations/   SQL migrations, applied in filename order (the single source of truth)
(types)                  generated into stallspot-web/src/lib/database.types.ts (single copy)
tests/                 local Postgres test suite (flows, RLS isolation, concurrency)
scripts/               geo data loader; demo-data removal (dry run by default)
docs/                  decisions, security review, locations, going live with real data
```

## Design in one paragraph

Clients **read** through Row Level Security and **write** through `security definer` RPCs. Each RPC checks who's calling, derives the organizer from the event row (never from the client), validates the state transition, then writes an audit row and in-app notifications. Lead, booking request, allocation, payment evidence, booking and assistance each have their **own** state machine. The database itself blocks double allocation (partial unique indexes plus a row lock) and blocks confirming a booking without verified payment (a trigger), even for privileged callers.

## Roles

| Role | How granted | Notes |
|---|---|---|
| Vendor | `become_vendor()` after sign-up | One identity can also be an organizer |
| Organizer | `apply_as_organizer()` → admin approval | Pending organizers can draft but not publish |
| Event staff | Organizer calls `invite_staff(email, event, permissions)` | Least-privilege: `assistance`, `leads`, `bookings_view`, `allocate`, `verify_payment` |
| Admin | **Only** `provision_admin(user_id)` from the SQL editor / service role | Not callable by any signed-in user |

`my_workspaces()` returns what the Vendor ↔ Organizer switcher should show. It grants nothing; every RPC re-checks.

## RPC catalogue (call with `supabase.rpc(name, args)`)

**Identity:** `become_vendor`, `apply_as_organizer`, `my_workspaces`, `mark_notifications_read`
**Events:** `create_event`, `update_event`, `publish_event`, `set_event_status`, `get_stall_availability` (public), `get_category_balance`
**Inventory** (direct table writes, RLS-guarded): `event_categories`, `event_layouts`, `event_stalls`, `event_stall_markers`, `event_payment_settings`
**Staff:** `invite_staff`, `revoke_staff`
**Leads:** `submit_lead` (enquiry / callback), `update_lead` (status, vendor-visible reply, private note)
**Booking:** `submit_booking_request`, `review_booking_request`, `vendor_update_request`, `withdraw_booking_request`, `propose_allocation`, `respond_to_allocation`, `cancel_allocation`, `submit_payment_evidence`, `review_payment`, `cancel_booking`
**Assistance:** `create_assistance_request`, `assign_assistance`, `set_assistance_status`, `post_assistance_message` (vendor-visible), `add_assistance_internal_note` (private)
**Admin:** `admin_set_organizer_status`, `admin_upsert_plan`, `admin_publish_plan`, `admin_activate_subscription`, `admin_set_subscription_status`, `admin_set_setting`
**System:** `expire_allocations` (pg_cron every 10 min), `provision_admin` (service role only)

Submission RPCs accept an `idempotency_key`, so a retried network call returns the same record.

## Error codes

Errors come back as `P0001` with the code at the start of the message and in `hint`:
`SS401` sign in · `SS403` not allowed · `SS404` not found (also used to avoid revealing other tenants' records) · `SS409` wrong state / conflict · `SS422` invalid input · `SS429` rate limited.

## Storage

| Bucket | Public | Path | Who can write |
|---|---|---|---|
| `event-media` | yes | `{event_id}/…` | that event's organizer |
| `event-layouts` | yes | `{event_id}/…` | that event's organizer |
| `vendor-media` | yes | `{user_id}/…` | that user |
| `payment-evidence` | **no** | `{booking_id}/…` | that booking's vendor while awaiting payment |
| `assistance-attachments` | **no** | `{event_id}/{vendor_user_id}/…` | vendors with a confirmed stall |

Private files are read with signed URLs. MIME types and size limits are enforced per bucket.

## Client setup

```ts
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../stallspot-web/src/lib/database.types'
export const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,      // https://fyqdyvkrxywhzerdcunx.supabase.co
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!  // publishable key from Dashboard → Project Settings → API
)
```
Environment variable names only: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Expo: `EXPO_PUBLIC_…`). The service-role key must never reach a browser or app build.

## Running the tests locally

Needs PostgreSQL 16 on port 54322 (socket `/tmp`). `tests/_supabase_shim.sql` mimics Supabase's `auth`/`storage` schemas and roles for testing only.

```bash
./tests/run_all.sh   # fresh DB → migrations → 85 flow/security checks, 266 feature checks → 10-way concurrency race
```
