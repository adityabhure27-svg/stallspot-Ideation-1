# Security review (backend)

## Verified
- RLS enabled on all 35 StallSpot tables (checked on StallSpot Dev, 9 Dec 2026).
- Anonymous visitors: read-only access to published events, categories, stalls, markers, layouts, approved organizer names and stall availability. No access to private tables (privileges revoked as well as RLS). They can't call write RPCs.
- Privilege escalation: vendors can't self-provision admin, insert memberships, self-approve as organizer, or call admin RPCs.
- Cross-tenant isolation: organizer B can't read or modify organizer A's leads, requests, bookings, evidence, events or stalls. Vendors see only their own records.
- Payment: vendors can't verify their own payment or confirm a booking (no write privilege, and the trigger guard blocks it). Admin can't verify vendor payments in the normal flow.
- Concurrency: 10 simultaneous proposals for one stall give exactly 1 success and 9 × SS409. A direct duplicate insert bypassing the RPC is blocked by the unique index.
- Internal notes are invisible to vendors, including through the audit log. Staff see nothing until assigned, and lose access immediately when revoked.
- Storage: private buckets for payment evidence and assistance attachments; path-scoped write and read policies.
- `provision_admin` and `expire_allocations` aren't executable by signed-in users.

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
9. **Performance**: 45 foreign keys without an index and RLS calling `auth.uid()` per row; fixed in `20261208001700_performance_indexes_rls.sql` (awaiting approval).
