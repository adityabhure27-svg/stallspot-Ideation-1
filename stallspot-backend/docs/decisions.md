# Decisions (backend)

| # | Decision | Why |
|---|---|---|
| D1 | New dev project, live project untouched | Owner chose a fresh project; the live project has real data and an incompatible schema (single `profiles.role`, Clerk ids). |
| D2 | Supabase Auth | RLS needs a trusted `auth.uid()`. Kept for launch; Clerk is not used. |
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
| D13 | Plans have a nullable price and can't be published without one | Launch prices set on Dev: ₹199 / ₹499 / ₹899 / ₹1,999, with FIRSTEVENT and LAUNCH50 coupons (owner to confirm). |
| D14 | One unified `audit_logs` table instead of per-entity history tables | Simpler RLS and querying; carries actor, from/to state, reason and entity. |
| D15 | Platform settings (`organizer_approval_required`, `require_active_subscription_to_publish`, `max_submissions_per_hour`) | Spec leaves these as configurable business rules; the admin changes them through `admin_set_setting`. |
| D16 | Rate limit: 20 submissions per user per hour across leads, requests and help | Basic abuse control; tune in settings. IP-level limits belong to Supabase Auth / captcha. |
| D17 | Sign-up records an 18+ and Terms acceptance per legal version (`legal_acceptances`) | DPDP and IT Rules; a new legal version asks existing users to accept again. |
| D18 | Publishing requires the organizer's refund terms (booking events) and a permissions declaration | Consumer protection: vendors see refund terms before requesting. Enforced by a trigger. |
| D19 | Account deletion scrubs personal data and keeps records others rely on | Bookings, payments and audit rows stay for the other party and for tax; blocked while upcoming bookings or live events exist. |
| D20 | Reports and grievances get tickets with 24 h acknowledge / 15 day resolve targets | IT Rules 2021 grievance timelines. |
| D21 | Demo data is removed by `scripts/purge_demo_data.sql`, dry run by default | Destructive; needs explicit `confirm=yes` and the owner's go-ahead. |
| D22 | A meetup (StallSpot Gather) is an event with category `meetup` in lead mode; an RSVP is a lead of type `rsvp`; full meetups take a waitlist | Reuses events, the Leads inbox, staff and notifications instead of a parallel system. Owner, 10 Dec: meetups are free to publish (no plan credit), hosted by StallSpot or approved organizers. |
| D23 | StallSpot Originals are ordinary events with `is_original`, set only by admins | Same booking flow for vendors; the badge can't be faked. Until the LLP has a bank account, Originals run in lead mode. |
| D24 | Community groups are WhatsApp links managed by admins, shown only to signed-in users | Keeps links away from scrapers; every group has a named moderator. |
| D25 | Gifting, Spotlight and Connect stay "coming soon" (no data collected) until phases 2–3 | Plan: *StallSpot Family — Workflow & Build Plan*. Selling boxes needs the LLP, GST and a gateway. |
| D26 | Other organizers' public markets may be listed as "Listed by StallSpot": an event with `listing_only`, owned by a holding organizer (`platform_settings.listing_organizer_id`), lead mode, no stalls, linking to the organizer's own page | Owner, 12 Dec: supply before launch. Facts only (no copied photos or text), removed on request within 2 working days, bookable events always rank first. |
| D27 | Vendors show demand with "I want a stall here" (lead type `interest`); organizers claim a listing through a private, single-use claim link (only its SHA-256 hash is stored, 30-day expiry) | Claiming moves the event and its interest leads to the organizer as a **draft**; refund terms, permissions declaration and plan rules still apply before publishing. |
| D28 | Organizer invites are drafted by Claude and sent by a founder from their own email; an opt-out deletes the address and keeps only its hash to block future invites | No automated sending. Owner, 12 Dec: from adityabhure27@gmail.com until hello@stallspot.in exists. |
| D29 | Vendor brand pages (/v/<handle>) and organizer invites: an invite is a new step before a stall request; accepting only sends a stall request | Owner, 12 Dec ("Yes"). invite ≠ request ≠ proposed stall ≠ payment ≠ booking. Limits 50 per send, 200 a day, 7-day expiry; vendors can switch invites off, hide their page or mute an organizer. Phone/email never shown. |
| D30 | "Get me a stall here" on listed markets: StallSpot contacts the organizer for the vendor, sharing business name, category and phone (stated on the button) | Closes the cold-start gap: vendors get a path to a stall before organizers join, and pooled demand is what makes organizers claim listings. Manual by a founder at first. |
| D31 | Listed markets alert matching vendors when added ("New market"), and again as "Stalls open" if claimed and published | Uses the existing Stall alerts settings. |
