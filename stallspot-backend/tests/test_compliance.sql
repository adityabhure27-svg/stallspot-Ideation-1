-- Legal compliance: terms acceptance, organizer declarations, seller details, reports, data export and account deletion.
\set ON_ERROR_STOP 1
select t.root();
-- sign-up records acceptance from the sign-up form (also when email confirmation means no session yet)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'newbie@example.com', '{"full_name": "New Bie", "legal_version": "2026-12-08", "age_confirmed": true}'),
  ('00000000-0000-0000-0000-0000000000c2', 'nocheck@example.com', '{"full_name": "No Check"}');
select t.put('newbie', '00000000-0000-0000-0000-0000000000c1'), t.put('nocheck', '00000000-0000-0000-0000-0000000000c2');
select t.ok((select source from public.legal_acceptances where user_id = t.get('newbie')) = 'signup', 'sign-up stores the Terms and 18+ acceptance');
select t.ok(not exists (select 1 from public.legal_acceptances where user_id = t.get('nocheck')), 'no acceptance is invented when the box was not ticked');

select t.login(t.get('nocheck'));
select t.ok((public.my_legal_status() ->> 'accepted')::boolean = false, 'a user who has not accepted the current terms is asked to');
select t.throws($$select public.accept_legal('2026-12-08', false)$$, 'SS422', 'under-18s cannot accept');
select t.throws($$select public.accept_legal('2020-01-01', true)$$, 'SS409', 'an old version of the terms cannot be accepted');
select public.accept_legal('2026-12-08', true);
select t.ok((public.my_legal_status() ->> 'accepted')::boolean, 'accepting the current terms is recorded');
select t.ok((select count(*) from public.legal_acceptances) = 1, 'users only see their own acceptances');

-- legal details are public, for the legal pages
select t.anon();
select t.ok(public.get_legal_info() ->> 'version' = '2026-12-08', 'anyone can read the legal details shown on legal pages');

-- seller details on a published event (E-Commerce Rules: name, address, contact)
select t.root();
update public.organizer_private_details set legal_name = 'Utsav Events LLP', contact_email = 'hello@utsav.test', contact_phone = '9800000001' where organizer_id = t.get('org_rohan');
select t.anon();
select t.ok(public.event_seller(t.get('mela')) ->> 'legal_name' = 'Utsav Events LLP' and public.event_seller(t.get('mela')) ->> 'contact_email' = 'hello@utsav.test', 'vendors can see who is selling the stall and how to reach them');
select t.ok(public.event_seller(t.get('draft_ev')) is null, 'seller details are not exposed for unpublished events');

-- only the owner can declare; staff and others cannot
select t.login(t.get('mallory'));
select t.throws($$select public.declare_event_compliance(t.get('draft_ev'))$$, 'SS404', 'only the organizer can declare an event''s permissions');

-- reports and grievances
select t.anon();
select t.throws($$select public.submit_report('event', t.get('mela'), 'Misleading listing', 'The venue on this page does not exist.')$$, 'SS422', 'a signed-out report needs a way to reply');
select t.ok(char_length(public.submit_report('event', t.get('mela'), 'Misleading listing', 'The venue on this page does not exist.', 'Asha', 'asha@example.com')) = 8, 'a report gets an 8-character ticket number');
select t.throws($$select public.submit_report('event', t.get('draft_ev'), 'Spam', 'This event is spam and fake.', 'Asha', 'asha@example.com')$$, 'SS404', 'reports only on public events');
select public.submit_report('other', null, 'Spam', 'Testing the hourly limit for reports.', 'Asha', 'asha@example.com') from generate_series(1, 4);
select t.throws($$select public.submit_report('other', null, 'Spam', 'One report too many this hour.', 'Asha', 'asha@example.com')$$, 'SS429', 'reports are rate limited per hour');
select t.login(t.get('meera'));
select t.ok(char_length(public.submit_report('grievance', null, 'Refund', 'The organizer has not refunded my cancelled stall.')) = 8, 'a signed-in vendor can raise a grievance');
select t.ok((select count(*) from public.reports) = 1, 'reporters see only their own reports');
select t.root();
select t.ok((select count(*) from public.notifications where kind = 'report.new' and recipient_id = t.get('admin')) >= 2, 'admins are notified of new reports');
select t.put('rep2', (select id from public.reports where kind = 'grievance' and reporter_id = t.get('meera')));
select t.login(t.get('meera'));
select t.throws($$select public.admin_update_report(t.get('rep2'), 'resolved', 'done')$$, 'SS403', 'only admins handle reports');
select t.login(t.get('admin'));
select public.admin_update_report(t.get('rep2'), 'acknowledged');
select t.ok((select acknowledged_at is not null and status = 'acknowledged' from public.reports where id = t.get('rep2')), 'acknowledging records the time (24-hour target)');
select t.throws($$select public.admin_update_report(t.get('rep2'), 'resolved')$$, 'SS422', 'resolving needs a note for the reporter');
select public.admin_update_report(t.get('rep2'), 'resolved', 'Organizer refunded the stall fee on 9 Dec.');
select t.root();
select t.ok((select count(*) from public.notifications where recipient_id = t.get('meera') and kind = 'report.update') = 2, 'the reporter hears back at each step');

-- data export
select t.login(t.get('meera'));
select t.ok(public.export_my_data() -> 'vendor_profile' ->> 'business_name' is not null and jsonb_array_length(public.export_my_data() -> 'reports') = 1, 'users can download their own data');

-- FSSAI number format
select t.throws($$update public.vendor_profiles set fssai_number = '123' where user_id = t.get('meera')$$, '23514', 'an FSSAI number has 14 digits');
update public.vendor_profiles set fssai_number = '12345678901234' where user_id = t.get('meera');

-- account deletion
select t.login(t.get('rohan'));
select t.throws($$select public.delete_my_account('DELETE')$$, 'SS409', 'an organizer with upcoming events cannot delete the account yet');
select t.login(t.get('nocheck'));
select t.throws($$select public.delete_my_account('yes')$$, 'SS422', 'deletion needs the word DELETE');
select t.login(t.get('meera'));
select t.throws($$select public.delete_my_account('DELETE')$$, 'SS409', 'a vendor with a confirmed stall at an upcoming event cannot delete yet');
select t.root();
insert into public.vendor_profiles (user_id, business_name, city, contact_phone, fssai_number) values (t.get('newbie'), 'Newbie Snacks', 'Pune', '9800000002', '12345678901234');
insert into public.user_role_memberships (user_id, role, status) values (t.get('newbie'), 'vendor', 'active');
select private.notify(t.get('newbie'), 'test', 'profile', t.get('newbie'), null, 'Hello', 'Test', '/vendor', 'test-newbie');
select t.login(t.get('newbie'));
select public.delete_my_account('DELETE');
select t.root();
select t.ok((select full_name = 'Deleted user' and phone is null from public.profiles where id = t.get('newbie')), 'deleting removes the name and phone');
select t.ok((select business_name = 'Deleted vendor' and contact_phone is null and fssai_number is null from public.vendor_profiles where user_id = t.get('newbie')), 'deleting removes vendor business and contact details');
select t.ok((select email like 'deleted-%@deleted.stallspot.invalid' from auth.users where id = t.get('newbie')), 'the sign-in email is removed');
select t.ok(not exists (select 1 from public.user_role_memberships where user_id = t.get('newbie') and status = 'active'), 'the deleted account has no active roles');
select t.ok(not exists (select 1 from public.notifications where recipient_id = t.get('newbie')), 'notifications are deleted');
select t.ok(exists (select 1 from public.legal_acceptances where user_id = t.get('newbie')), 'the record of accepting the terms is kept (legal record)');
