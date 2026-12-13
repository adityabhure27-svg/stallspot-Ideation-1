# Security review (backend)

## Verified
- RLS enabled on all 35 StallSpot tables (checked on StallSpot Dev, 9 Dec 2026); `community_groups` (migration 1900) makes 36, also with RLS.
- Anonymous visitors: read-only access to published events, categories, stalls, markers, layouts, approved organizer names and stall availability. No access to private tables (privileges revoked as well as RLS). They can't call write RPCs.
- Privilege escalation: vendors can't self-provision admin, insert memberships, self-approve as organizer, or call admin RPCs.
- Cross-tenant isolation: organizer B can't read or modify organizer A's leads, requests, bookings, evidence, events or stalls. Vendors see only their own records.
- Payment: vendors can't verify their own payment or confirm a booking (no write privilege, and the trigger guard blocks it). Admin can't verify vendor payments in the normal flow.
- Concurrency: 10 simultaneous proposals for one stall give exactly 1 success and 9 × SS409. A direct duplicate insert bypassing the RPC is blocked by the unique index.
- Internal notes are invisible to vendors, including through the audit log. Staff see nothing until assigned, and lose access immediately when revoked.
- Storage: private buckets for payment evidence and assistance attachments; path-scoped write and read policies.
- `provision_admin` and `expire_allocations` aren't executable by signed-in users.
- Audit, 10 Dec 2026 (migration 2000, tests in `test_hardening.sql`): anon and signed-in users no longer hold TRUNCATE, TRIGGER or REFERENCES on StallSpot tables; organizers can update only `display_name`, `city`, `host_type` on their profile and only `legal_name`, `contact_phone`, `contact_email`, `gst_number` on private details (review fields are admin-only); trigger-only helpers and `activate_plan_order` aren't executable by users; one UTR can back only one booking; the unused public `vendor-media` bucket no longer takes uploads.
- StallSpot family phase 1 (migrations 1800–1900, `test_family.sql`): RSVPs go through `rsvp_meetup` (capacity enforced under a row lock, one open RSVP per person per meetup); attendees can't see each other's RSVPs; only admins set `is_original` or manage `community_groups`; group links are readable only by signed-in users and must be WhatsApp group or channel links.

## Supabase advisor findings (accepted, by design)
The security advisor raises **WARN** (not ERROR) items:
- *Signed-in users can execute SECURITY DEFINER functions* (~65 RPCs). This is the intended API surface. Each function starts with `private.require_auth()` / `require_vendor()` / `require_admin()` and checks ownership against the database.
- *Anon can execute* `discover_events`, `get_stall_availability`, `public_event_cities`, `public_plans`, `get_legal_info`, `event_seller` and `submit_report`. All are intended for public pages: they return published, non-personal data only. `submit_report` requires contact details when signed out and is rate-limited.
- The `buzz_*` functions and the `buzz_settings` table also flagged on Dev belong to the separate Buzz app, not StallSpot. Moving them out is an owner decision.

## Residual risks / to do
1. **Leaked-password protection** is off in Supabase Auth; turn it on before launch.
2. **Uploads**: bucket MIME and size limits only, with no malware scanning or image re-encoding. Add an Edge Function if needed.
3. **Rate limiting** is per user per hour in SQL; there's no IP or device throttling beyond Supabase Auth defaults. Consider captcha on sign-up.
4. **Retention** of payment evidence and attachments is undefined.
5. **Staff invites** need the person to have an account already (lookup by email). Pending email invites aren't built.
6. **Realtime**: notification rows are protected by RLS, and Supabase Realtime respects RLS for postgres_changes. Verify in the client before relying on it for private channels.
7. Policy-heavy reads call helper functions per row; fine at MVP scale. Revisit indexes and helpers once the inbox lists hold thousands of rows.
8. **Log retention**: Supabase and Vercel platform logs are kept for days, not the 1 year DPDP asks for; the in-database `audit_logs` keeps every action.
9. **Performance**: 45 foreign keys without an index and RLS calling `auth.uid()` per row; fixed in `20261208001700_performance_indexes_rls.sql` (applied 9 Dec).
- 10 Dec 2026: the Buzz tables (a separate app that had been parked in StallSpot Dev) moved to their own project and were dropped from Dev (migration 2100). StallSpot Dev now holds only StallSpot objects.
