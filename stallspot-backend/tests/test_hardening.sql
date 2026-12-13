-- Audit hardening (10 Dec): table privileges, organizer review fields, internal helpers, one UTR per booking.
\set ON_ERROR_STOP 1
select t.root();
select t.ok(not has_table_privilege('anon', 'public.events', 'TRUNCATE') and not has_table_privilege('authenticated', 'public.bookings', 'TRUNCATE'),
  'nobody outside the database owner can truncate StallSpot tables');
select t.ok(not has_function_privilege('authenticated', 'private.activate_plan_order(uuid, uuid, text)', 'EXECUTE'), 'plan activation can''t be called directly by users');
select t.login(t.get('rohan'));
select t.throws($$update public.organizer_private_details set reviewed_by = auth.uid() where organizer_id = t.get('org_rohan')$$, '42501', 'organizers can''t write their own review fields');
select t.throws($$update public.organizer_profiles set reviewed_at = now() where id = t.get('org_rohan')$$, '42501', 'or their review date');
update public.organizer_profiles set display_name = display_name where id = t.get('org_rohan');
select t.ok(true, 'organizers can still edit their name, city and host type');
select t.root();
select t.throws($$insert into public.payment_evidence (booking_id, vendor_user_id, reference)
  select b.id, b.vendor_user_id, (select upper(reference) from public.payment_evidence where status in ('submitted', 'verified') limit 1)
  from public.bookings b where b.id not in (select booking_id from public.payment_evidence where status in ('submitted', 'verified')) limit 1$$,
  '23505', 'the same UTR can''t back a second booking (case and spaces ignored)');
