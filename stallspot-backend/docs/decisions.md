# Decisions (backend)

| # | Decision | Why |
|---|---|---|
| D1 | New dev project, live project untouched | Owner chose a fresh project; the live project has real data and an incompatible schema (single `profiles.role`, Clerk ids). |
| D2 | Supabase Auth on Dev | RLS needs a trusted `auth.uid()`. Clerk can be added later via third-party auth (owner decision, see owner-actions #2). |
| D3 | Reads through RLS, writes through `security definer` RPCs | Status transitions, organizer derivation and audit can't be bypassed by a crafted client request. Inventory setup (stalls, categories, markers, layouts, payment instructions) stays direct-write for low organizer burden. |
| D4 | Separate state machines per entity | Spec doc 09: enquiry ≠ request ≠ proposal ≠ payment evidence ≠ booking. |
| D5 | Double allocation blocked by partial unique indexes plus `FOR UPDATE` on the stall row | Works under concurrency even if a caller bypasses the RPC (tested with 10 parallel sessions). |
| D6 | Booking confirmation guarded by trigger | `confirmed` requires verified payment evidence and an accepted allocation, whoever runs the update. |
| D7 | No default hold on proposals | Spec: "No default hold duration is approved." `events.proposal_hold_hours` is null unless the organizer sets it; then pg_cron expires overdue proposals every 10 minutes. |
| D8 | Organizer business details split into `organizer_private_details` | Public event pages can show organizer names without exposing GST, phone or legal name. |
| D9 | Internal notes are separate tables (`lead_internal_notes`, `assistance_internal_notes`) with no vendor policy | Spec doc 10: separation at schema, API and RLS level. Internal-note audit rows use an `internal.*` action that vendors can't read. |
| D10 | Staff see only assistance requests assigned to them | Spec: least privilege. Organizer keeps oversight; revoking a staff member immediately returns their open requests to the organizer. |
| D11 | Help requests need a confirmed stall at a live event | Spec: "verify participation/eligibility". |
| D12 | Category caps produce warnings only (`get_category_balance`) | Spec: never auto-reject. |
| D13 | Plans have a nullable price and can't be published without one | Earlier ₹2,499 / ₹5,999 / ₹11,999 prices aren't approved. |
| D14 | One unified `audit_logs` table instead of per-entity history tables | Simpler RLS and querying; carries actor, from/to state, reason and entity. |
| D15 | Platform settings (`organizer_approval_required`, `require_active_subscription_to_publish`, `max_submissions_per_hour`) | Spec leaves these as configurable business rules; the admin changes them through `admin_set_setting`. |
| D16 | Rate limit: 20 submissions per user per hour across leads, requests and help | Basic abuse control; tune in settings. IP-level limits belong to Supabase Auth / captcha. |
