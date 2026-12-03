-- Removes every demo account (emails ending @demo.stallspot.test) and everything they created.
-- Run in Supabase Dashboard → SQL Editor on StallSpot Dev. Safe to re-run.
begin;
create temp table demo_users on commit drop as select id from auth.users where email like '%@demo.stallspot.test';
create temp table demo_orgs on commit drop as select id from public.organizer_profiles where owner_user_id in (select id from demo_users);
create temp table demo_events on commit drop as select id from public.events where organizer_id in (select id from demo_orgs);

delete from public.assistance_requests where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
delete from public.payment_evidence where booking_id in (select id from public.bookings where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users));
delete from public.bookings where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
delete from public.allocation_proposals where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
delete from public.booking_requests where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
delete from public.vendor_leads where event_id in (select id from demo_events) or vendor_user_id in (select id from demo_users);
delete from public.notifications where recipient_id in (select id from demo_users) or event_id in (select id from demo_events);
delete from public.events where id in (select id from demo_events);
delete from public.organizer_subscriptions where organizer_id in (select id from demo_orgs);
delete from public.organizer_staff_memberships where organizer_id in (select id from demo_orgs) or user_id in (select id from demo_users);
delete from public.user_role_memberships where user_id in (select id from demo_users);
delete from public.organizer_profiles where id in (select id from demo_orgs);
delete from public.subscription_plans p where p.name like '%(draft)' and not exists (select 1 from public.organizer_subscriptions s where s.plan_id = p.id);
update public.audit_logs set actor_id = null where actor_id in (select id from demo_users);
delete from auth.users where id in (select id from demo_users);  -- cascades profiles, vendor profiles, identities
commit;
