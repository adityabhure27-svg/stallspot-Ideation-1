-- Remove demo data (accounts with emails like '%@demo.stallspot.test') and everything that belongs to them.
-- SAFE BY DEFAULT: runs in one transaction, prints what it would remove, then ROLLS BACK.
--
--   Dry run:  psql "$DB" -v pattern='%@demo.stallspot.test' -f scripts/purge_demo_data.sql
--   For real: psql "$DB" -v pattern='%@demo.stallspot.test' -v confirm=yes -f scripts/purge_demo_data.sql
--
-- Kept on purpose: plans, coupons, platform settings, geo data, and every real account and its records.
-- Links from kept rows to demo accounts ("created by", "reviewed by", "handled by") are cleared, not deleted.
-- Needs the owner's go-ahead before running with confirm=yes on any shared database (CLAUDE.md: destructive).
\set ON_ERROR_STOP 1
\if :{?pattern}
\else
  \echo 'Set -v pattern=... (e.g. %@demo.stallspot.test)'
  \quit
\endif
\if :{?confirm}
\else
  \set confirm no
\endif

begin;
set local session_replication_role = 'origin';

create temp table demo_users on commit drop as select id from auth.users where email ilike :'pattern';
create temp table demo_orgs on commit drop as select id from public.organizer_profiles where owner_user_id in (select id from demo_users);
create temp table demo_events on commit drop as select id from public.events where organizer_id in (select id from demo_orgs);
create temp table demo_bookings on commit drop as
  select id from public.bookings where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
create temp table demo_requests on commit drop as
  select id from public.booking_requests where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
create temp table demo_assist on commit drop as
  select id from public.assistance_requests where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users)
    or booking_id in (select id from demo_bookings);

select 'demo accounts' as what, count(*) from demo_users
union all select 'demo organizers', count(*) from demo_orgs
union all select 'demo events', count(*) from demo_events
union all select 'bookings', count(*) from demo_bookings
union all select 'stall requests', count(*) from demo_requests
union all select 'help requests', count(*) from demo_assist
union all select 'demo community groups', count(*) from public.community_groups where name ilike '%(demo)%';

-- 1. kept rows that point at a demo account: clear the pointer
delete from public.community_groups where name ilike '%(demo)%';
update public.community_groups set created_by = null where created_by in (select id from demo_users);
update public.subscription_plans set created_by = null where created_by in (select id from demo_users);
update public.coupons set created_by = null where created_by in (select id from demo_users);
update public.platform_settings set updated_by = null where updated_by in (select id from demo_users);
update public.user_role_memberships set granted_by = null where granted_by in (select id from demo_users);
update public.organizer_private_details set reviewed_by = null where reviewed_by in (select id from demo_users);
update public.organizer_subscriptions set activated_by = null where activated_by in (select id from demo_users);
update public.plan_orders set reviewed_by = null where reviewed_by in (select id from demo_users);
update public.payment_evidence set reviewed_by = null where reviewed_by in (select id from demo_users);
update public.bookings set confirmed_by = null where confirmed_by in (select id from demo_users);
update public.allocation_proposals set proposed_by = null where proposed_by in (select id from demo_users);
update public.events set created_by = null where created_by in (select id from demo_users);
update public.events set compliance_declared_by = null where compliance_declared_by in (select id from demo_users);
update public.reports set handled_by = null where handled_by in (select id from demo_users);
update public.organizer_staff_memberships set created_by = null where created_by in (select id from demo_users);

-- 2. activity on demo events, and demo vendors' activity anywhere (children first)
delete from public.assistance_internal_notes where request_id in (select id from demo_assist) or author_id in (select id from demo_users);
delete from public.assistance_messages where request_id in (select id from demo_assist) or author_id in (select id from demo_users);
delete from public.assistance_requests where id in (select id from demo_assist);
delete from public.payment_evidence where booking_id in (select id from demo_bookings) or vendor_user_id in (select id from demo_users);
delete from public.bookings where id in (select id from demo_bookings);
delete from public.allocation_proposals where request_id in (select id from demo_requests) or event_id in (select id from demo_events);
delete from public.booking_requests where id in (select id from demo_requests);
delete from public.lead_internal_notes where author_id in (select id from demo_users)
  or lead_id in (select id from public.vendor_leads where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users));
delete from public.vendor_leads where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
delete from public.reports where event_id in (select id from demo_events) or reporter_id in (select id from demo_users);
delete from public.audit_logs where actor_id in (select id from demo_users) or event_id in (select id from demo_events)
  or organizer_id in (select id from demo_orgs) or vendor_user_id in (select id from demo_users);

-- 3. demo events (stalls, categories, layouts, payment settings, saved events and notifications go with them)
delete from public.events where id in (select id from demo_events);

-- 4. demo organizers
delete from public.plan_orders where organizer_id in (select id from demo_orgs);
delete from public.organizer_subscriptions where organizer_id in (select id from demo_orgs);
delete from public.organizer_staff_memberships where organizer_id in (select id from demo_orgs);
delete from public.user_role_memberships where organizer_id in (select id from demo_orgs);
delete from public.organizer_private_details where organizer_id in (select id from demo_orgs);
delete from public.organizer_profiles where id in (select id from demo_orgs);

-- 5. the demo accounts themselves (profiles, vendor profiles, roles, alerts, acceptances cascade)
delete from public.audit_logs where actor_id in (select id from demo_users);
delete from auth.users where id in (select id from demo_users);

select 'demo accounts left' as check, count(*) from auth.users where email ilike :'pattern';

\if :confirm
  commit;
  \echo 'Demo data removed.'
\else
  rollback;
  \echo 'Dry run only: nothing was changed. Re-run with -v confirm=yes to remove it.'
\endif
