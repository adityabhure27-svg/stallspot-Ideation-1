-- End-to-end flow + security tests. Run after reset_local.sh and test_helpers.sql.
\set ON_ERROR_STOP 1
set client_min_messages = notice;

create or replace function t.root() returns void language plpgsql as $$
begin perform set_config('role', 'none', false); perform set_config('request.jwt.claims', '', false); end $$;
grant execute on function t.root() to anon, authenticated;

-- ---------- users (as if created by Supabase Auth) ----------
insert into auth.users (id, email, raw_user_meta_data) values
 ('a0000000-0000-0000-0000-000000000001', 'ops@stallspot.test',   '{"full_name":"Platform Admin"}'),
 ('a0000000-0000-0000-0000-000000000002', 'meera@test.in',        '{"full_name":"Meera Joshi"}'),
 ('a0000000-0000-0000-0000-000000000003', 'rohan@test.in',        '{"full_name":"Rohan Kale"}'),
 ('a0000000-0000-0000-0000-000000000004', 'arjun@test.in',        '{"full_name":"Arjun"}'),
 ('a0000000-0000-0000-0000-000000000005', 'priya@test.in',        '{"full_name":"Priya"}'),
 ('a0000000-0000-0000-0000-000000000006', 'neha@otherorg.in',     '{"full_name":"Neha (other organizer)"}'),
 ('a0000000-0000-0000-0000-000000000007', 'mallory@test.in',      '{"full_name":"Mallory (other vendor)"}');
select t.put('admin', 'a0000000-0000-0000-0000-000000000001'), t.put('meera', 'a0000000-0000-0000-0000-000000000002'),
       t.put('rohan', 'a0000000-0000-0000-0000-000000000003'), t.put('arjun', 'a0000000-0000-0000-0000-000000000004'),
       t.put('priya', 'a0000000-0000-0000-0000-000000000005'), t.put('neha',  'a0000000-0000-0000-0000-000000000006'),
       t.put('mallory', 'a0000000-0000-0000-0000-000000000007');
select t.ok((select count(*) from public.profiles) = 7, 'signup trigger creates a profile per user');
select public.provision_admin(t.get('admin'));

-- ================= 1. identity, roles, escalation =================
select t.login(t.get('meera'));
select public.become_vendor('Meera''s Clay Studio', 'Handmade crafts', 'Nagpur', '+919800000210', 'Hand-thrown pottery');
select t.throws($$select public.provision_admin(auth.uid())$$, '42501', 'vendor cannot self-provision admin');
select t.throws($$insert into public.user_role_memberships (user_id, role) values (auth.uid(), 'admin')$$, '42501', 'vendor cannot insert an admin membership directly');
select t.throws($$select public.admin_set_organizer_status('00000000-0000-0000-0000-000000000000', 'approved')$$, 'SS403', 'vendor cannot call admin RPCs');
select t.ok(not (public.my_workspaces() ->> 'admin')::boolean, 'my_workspaces reports no admin for vendor');

select t.login(t.get('mallory'));
select public.become_vendor('Mallory Trinkets', 'Handmade crafts', 'Nagpur');

select t.login(t.get('rohan'));
select t.put('org_rohan', public.apply_as_organizer('Utsav Events', 'Nagpur', 'Utsav Events LLP', '+919811111111', 'rohan@test.in', '27ABCDE1234F1Z5'));
select public.become_vendor('Rohan''s Chai Cart', 'Food & beverages', 'Nagpur');
select t.ok(public.my_workspaces() -> 'vendor' is not null and public.my_workspaces() -> 'organizer' is not null, 'dual-role user has vendor + organizer workspaces');
select t.throws($$update public.organizer_profiles set status = 'approved' where id = t.get('org_rohan')$$, '42501', 'organizer cannot self-approve (status is not an editable column)');

select t.login(t.get('neha'));
select t.put('org_neha', public.apply_as_organizer('Rangmanch Fairs', 'Pune'));

-- ================= 2. events, approval, subscription =================
select t.login(t.get('rohan'));
select t.put('mela', public.create_event(jsonb_build_object(
  'title', 'Winter Makers Mela', 'slug', 'winter-makers-mela-2026', 'venue_name', 'Reshimbagh Ground', 'city', 'Nagpur',
  'starts_at', '2027-12-26T16:00:00+05:30', 'ends_at', '2027-12-28T22:00:00+05:30', 'operating_mode', 'combined',
  'stall_presentation', 'layout_with_list')));
select t.throws($$select public.publish_event(t.get('mela'))$$, 'SS403', 'pending organizer cannot publish');

select t.login(t.get('admin'));
select public.admin_set_organizer_status(t.get('org_rohan'), 'approved');
select t.put('plan', public.admin_upsert_plan(null, 'Growth', 'Draft plan', null, 180, 10));
select t.throws($$select public.admin_publish_plan(t.get('plan'), true)$$, 'SS422', 'plan without an approved price cannot be published');

select t.login(t.get('rohan'));
select t.ok((select count(*) from public.subscription_plans where id = t.get('plan')) = 0 and (select count(*) from public.subscription_plans where not is_published) = 0, 'organizers cannot see unpublished plans');
-- inventory via RLS-guarded direct writes
insert into public.event_categories (event_id, name, target_count, max_count) values
  (t.get('mela'), 'Handmade crafts', 1, 2), (t.get('mela'), 'Food & beverages', 4, 6);
insert into public.event_layouts (event_id, storage_path, mime_type, width_px, height_px)
  values (t.get('mela'), t.get('mela') || '/layout.png', 'image/png', 1600, 900);
insert into public.event_stalls (event_id, code, zone, price_amount, has_power, category_id)
  select t.get('mela'), c, case when c like 'B%' then 'Zone B' else 'Zone C' end,
         case when c like 'B%' then 4500 else 5500 end, true,
         (select id from public.event_categories where event_id = t.get('mela') and name = 'Handmade crafts')
  from unnest(array['B-12', 'B-13', 'C-02', 'C-04']) c;
insert into public.event_stall_markers (stall_id, layout_id, x, y)
  select s.id, l.id, 0.4, 0.3 from public.event_stalls s join public.event_layouts l on l.event_id = s.event_id where s.code = 'B-12';
select t.put('stall_B12', (select id from public.event_stalls where code = 'B-12'));
select t.put('stall_B13', (select id from public.event_stalls where code = 'B-13'));
select t.put('stall_C04', (select id from public.event_stalls where code = 'C-04'));
select t.put('cat_crafts', (select id from public.event_categories where name = 'Handmade crafts'));
select t.throws($$select public.publish_event(t.get('mela'))$$, 'SS422', 'booking event cannot publish without payment instructions');
insert into public.event_payment_settings (event_id, instructions, upi_id, payee_name)
  values (t.get('mela'), 'Pay by UPI within 48 hours of accepting your stall.', 'utsav@upi', 'Utsav Events');
select t.throws($$select public.publish_event(t.get('mela'))$$, 'SS403', 'cannot publish without an active subscription');

select t.login(t.get('admin'));
select t.throws($$select public.admin_activate_subscription(t.get('org_rohan'), t.get('plan'), '')$$, 'SS422', 'manual activation requires a payment note');
select public.admin_activate_subscription(t.get('org_rohan'), t.get('plan'), 'Bank transfer seen in StallSpot account (test)');

select t.login(t.get('rohan'));
select t.throws($$select public.publish_event(t.get('mela'))$$, 'SS422', 'cannot publish before declaring the event''s permissions');
select public.declare_event_compliance(t.get('mela'));
select t.throws($$select public.publish_event(t.get('mela'))$$, 'SS422', 'a booking event cannot publish without cancellation and refund terms');
select public.set_event_cancellation_policy(t.get('mela'), 'Full refund up to 7 days before the event; 50% after that.');
select public.publish_event(t.get('mela'));
select t.put('bazaar', public.create_event(jsonb_build_object(
  'title', 'Sunday Craft Bazaar', 'slug', 'sunday-craft-bazaar', 'venue_name', 'Koregaon Park', 'city', 'Pune',
  'starts_at', '2027-01-10T10:00:00+05:30', 'ends_at', '2027-01-10T20:00:00+05:30', 'operating_mode', 'lead_generation')));
select public.declare_event_compliance(t.get('bazaar'));
select public.publish_event(t.get('bazaar'));
select t.put('draft_ev', public.create_event(jsonb_build_object('title', 'Secret Draft Fair', 'slug', 'secret-draft-fair')));

-- Mallory cannot touch Rohan's inventory
select t.login(t.get('mallory'));
select t.throws($$insert into public.event_stalls (event_id, code) values (t.get('mela'), 'X-1')$$, '42501', 'vendor cannot add stalls to an organizer''s event');
select t.ok((select count(*) from public.event_stalls where event_id = t.get('mela')) = 4, 'vendor can read stalls of a published event');

-- ================= 3. anonymous discovery =================
select t.anon();
select t.ok((select count(*) from public.events) = 2, 'anon sees only the 2 published events (not drafts)');
select t.throws($$select * from public.event_payment_settings$$, '42501', 'anon cannot read payment instructions');
select t.ok((select count(*) from public.organizer_profiles) = 1, 'anon sees only approved organizers');
select t.throws($$select * from public.organizer_private_details$$, '42501', 'anon cannot read organizer private details');
select t.ok((select availability from public.get_stall_availability(t.get('mela')) where code = 'B-12') = 'available', 'anon can see stall availability');
select t.throws($$select public.submit_lead(t.get('bazaar'), 'enquiry', 'hi')$$, '42501', 'anon cannot submit leads');
select t.root();

-- ================= 4. leads =================
select t.login(t.get('meera'));
select t.put('lead', public.submit_lead(t.get('bazaar'), 'callback', 'Space for a pottery stall?', 'Evening 5–8 pm', 'idem-lead-1'));
select t.ok(public.submit_lead(t.get('bazaar'), 'callback', 'dup', null, 'idem-lead-1') = t.get('lead'), 'lead submission is idempotent');
select t.throws($$select public.submit_booking_request(t.get('bazaar'))$$, 'SS409', 'lead-generation event refuses booking requests');

select t.login(t.get('mallory'));
select t.ok((select count(*) from public.vendor_leads) = 0, 'another vendor cannot see Meera''s lead');

select t.login(t.get('neha'));
select t.ok((select count(*) from public.vendor_leads) = 0, 'another organizer cannot see Rohan''s leads');
select t.throws($$select public.update_lead(t.get('lead'), 'contacted')$$, 'SS404', 'another organizer cannot update Rohan''s lead');

select t.login(t.get('rohan'));
select t.ok((select count(*) from public.notifications where kind = 'lead.new') = 1, 'organizer notified of new lead');
select t.ok((select full_name from public.profiles where id = t.get('meera')) = 'Meera Joshi', 'organizer can see contact of a vendor who enquired');
select public.update_lead(t.get('lead'), 'contacted', 'Thanks Meera, calling you this evening.', 'Wants corner spot; follow up Friday');
select public.update_lead(t.get('lead'), 'converted');
select t.throws($$select public.update_lead(t.get('lead'), 'contacted')$$, 'SS409', 'lead cannot go back from converted to contacted');
select t.ok((select count(*) from public.booking_requests) = 0, 'converting a lead does not create a booking');

select t.login(t.get('meera'));
select t.ok((select vendor_reply from public.vendor_leads where id = t.get('lead')) like 'Thanks Meera%', 'vendor sees organizer''s reply');
select t.ok((select count(*) from public.lead_internal_notes) = 0, 'vendor cannot see organizer''s private lead notes');

-- ================= 5. booking request → allocation =================
select t.login(t.get('meera'));
select t.put('req_meera', public.submit_booking_request(t.get('mela'), t.get('cat_crafts'), t.get('stall_B12'), true, '3x3 m', 'Corner if possible', 'idem-req-1'));
select t.throws($$select public.submit_booking_request(t.get('mela'), t.get('cat_crafts'))$$, 'SS409', 'one open request per vendor per event');
select t.ok((select availability from public.get_stall_availability(t.get('mela')) where code = 'B-12') = 'available', 'preferred stall is NOT reserved by a request');

select t.login(t.get('mallory'));
select t.put('req_mallory', public.submit_booking_request(t.get('mela'), t.get('cat_crafts'), t.get('stall_C04')));
select t.ok((select count(*) from public.booking_requests) = 1, 'vendor sees only their own booking requests');

select t.login(t.get('neha'));
select t.throws($$select public.propose_allocation(t.get('req_meera'), t.get('stall_C04'))$$, 'SS404', 'another organizer cannot allocate on Rohan''s event');

select t.login(t.get('rohan'));
select public.review_booking_request(t.get('req_meera'), 'under_review');
select t.throws($$select public.review_booking_request(t.get('req_meera'), 'rejected')$$, 'SS422', 'rejection needs a reason');
select t.put('alloc_meera', public.propose_allocation(t.get('req_meera'), t.get('stall_C04'), null, 'Corner of Zone C'));
select t.throws($$select public.propose_allocation(t.get('req_mallory'), t.get('stall_C04'))$$, 'SS409', 'same stall cannot be proposed to a second vendor');
select t.ok((select warning from public.get_category_balance(t.get('mela')) where name = 'Handmade crafts') is null, 'category balance has no warning before acceptance');

select t.login(t.get('meera'));
select t.ok((select status from public.allocation_proposals where id = t.get('alloc_meera')) = 'proposed', 'vendor sees the proposal');
select t.put('booking', public.respond_to_allocation(t.get('alloc_meera'), true));
select t.ok((select status from public.bookings where id = t.get('booking')) = 'awaiting_payment', 'acceptance creates a booking awaiting payment (not confirmed)');
select t.throws($$update public.bookings set status = 'confirmed' where id = t.get('booking')$$, '42501', 'vendor cannot confirm their own booking by direct update');
select t.ok((select status from public.bookings where id = t.get('booking')) = 'awaiting_payment', 'booking is still awaiting payment');
select t.ok((select count(*) from public.event_payment_settings) = 1, 'vendor with an active booking can read payment instructions');
select t.root();
select t.throws($$update public.bookings set status = 'confirmed' where id = t.get('booking')$$, 'SS409', 'database refuses confirmation without verified payment, even for privileged callers');

select t.login(t.get('rohan'));
select t.ok((select warning from public.get_category_balance(t.get('mela')) where name = 'Handmade crafts') = 'Target reached', 'category target produces a warning, not a rejection');

-- ================= 6. payment evidence =================
select t.login(t.get('meera'));
select t.throws($$select public.submit_payment_evidence(t.get('booking'), 'UTR412988301176', 5500, 'someone-else/x.png')$$, 'SS422', 'evidence path must be inside the booking folder');
select t.put('ev1', public.submit_payment_evidence(t.get('booking'), 'UTR412988301176', 5500, t.get('booking') || '/screenshot.png'));
select t.throws($$select public.review_payment(t.get('ev1'), 'verified')$$, 'SS404', 'vendor cannot verify their own payment');

select t.login(t.get('mallory'));
select t.ok((select count(*) from public.payment_evidence) = 0, 'other vendor cannot read payment evidence');
select t.login(t.get('neha'));
select t.ok((select count(*) from public.payment_evidence) = 0 and (select count(*) from public.bookings) = 0, 'other organizer cannot read bookings or evidence');

select t.login(t.get('admin'));
select t.ok((select count(*) from public.bookings) = 1, 'admin can oversee bookings');
select t.throws($$select public.review_payment(t.get('ev1'), 'verified')$$, 'SS404', 'admin does not verify vendor payments in the normal flow');

select t.login(t.get('rohan'));
select t.throws($$select public.review_payment(t.get('ev1'), 'resubmission_requested')$$, 'SS422', 'payment rejection needs a reason');
select public.review_payment(t.get('ev1'), 'resubmission_requested', 'Reference not found in our UPI history');
select t.login(t.get('meera'));
select t.ok((select status from public.bookings where id = t.get('booking')) = 'awaiting_payment', 'resubmission request returns booking to awaiting payment');
select t.put('ev2', public.submit_payment_evidence(t.get('booking'), 'UTR412988301177', 5500));
select t.login(t.get('rohan'));
select public.review_payment(t.get('ev2'), 'verified');
select t.ok((select status from public.bookings where id = t.get('booking')) = 'confirmed', 'verified payment confirms the booking');
select t.ok((select availability from public.get_stall_availability(t.get('mela')) where code = 'C-04') = 'booked', 'confirmed stall shows as booked');
select t.login(t.get('meera'));
select t.ok((select count(*) from public.notifications where kind = 'booking.confirmed') = 1, 'vendor notified of confirmation');

-- ================= 7. event-day assistance + staff =================
select t.login(t.get('mallory'));
select t.throws($$select public.create_assistance_request(t.get('mela'), 'electricity', 'help')$$, 'SS403', 'vendor without a confirmed stall cannot raise help requests');

select t.login(t.get('meera'));
select t.put('assist', public.create_assistance_request(t.get('mela'), 'electricity', 'Power socket not working at my stall', 'urgent', null, 'idem-assist-1'));
select t.ok((select stall_id from public.assistance_requests where id = t.get('assist')) = t.get('stall_C04'), 'organizer and stall are derived server-side');

select t.login(t.get('rohan'));
select t.put('staff_arjun', public.invite_staff('arjun@test.in', t.get('mela'), array['assistance'], 'Zone C volunteer'));
select t.put('staff_priya', public.invite_staff('priya@test.in', t.get('mela'), array['assistance'], 'Electrician'));
select t.throws($$select public.invite_staff('nobody@nowhere.in')$$, 'SS404', 'invite needs an existing account');

select t.login(t.get('arjun'));
select t.ok((select count(*) from public.assistance_requests) = 0, 'staff see nothing before assignment');
select t.ok((select count(*) from public.bookings) = 0 and (select count(*) from public.vendor_leads) = 0, 'assistance-only staff cannot see bookings or leads');

select t.login(t.get('rohan'));
select public.assign_assistance(t.get('assist'), t.get('staff_priya'));
select t.login(t.get('arjun'));
select t.ok((select count(*) from public.assistance_requests) = 0, 'staff cannot see a request assigned to someone else');
select t.login(t.get('rohan'));
select public.assign_assistance(t.get('assist'), t.get('staff_arjun'));
select public.add_assistance_internal_note(t.get('assist'), 'Check the C-row junction box first.');

select t.login(t.get('arjun'));
select t.ok((select count(*) from public.assistance_requests) = 1, 'assigned staff sees the request');
select t.ok((select count(*) from public.assistance_internal_notes) = 1, 'assigned staff sees the internal note');
select t.ok((select count(*) from public.notifications where kind = 'assistance.assigned') = 1, 'staff notified of assignment');
select public.set_assistance_status(t.get('assist'), 'in_progress');
select public.post_assistance_message(t.get('assist'), 'On my way to C-04 with a spare socket strip.');
select public.set_assistance_status(t.get('assist'), 'resolved');
select t.throws($$select public.set_assistance_status(t.get('assist'), 'closed')$$, 'SS409', 'staff cannot close; organizer keeps oversight');

select t.login(t.get('meera'));
select t.ok((select count(*) from public.assistance_messages) = 1, 'vendor sees the event team''s reply');
select t.ok((select count(*) from public.assistance_internal_notes) = 0, 'vendor never sees internal notes');
select t.ok((select count(*) from public.audit_logs where action like 'internal.%') = 0, 'internal-note audit entries are hidden from the vendor');
select t.ok((select count(*) from public.audit_logs) > 0, 'vendor sees their own audit trail');

select t.login(t.get('rohan'));
select public.set_assistance_status(t.get('assist'), 'closed');
select public.revoke_staff(t.get('staff_arjun'));
select t.login(t.get('arjun'));
select t.ok((select count(*) from public.assistance_requests) = 0 and (select count(*) from public.assistance_internal_notes) = 0, 'revoked staff lose access immediately');

-- ================= 8. expiry, decline, suspension, cross-tenant =================
select t.login(t.get('rohan'));
select public.update_event(t.get('mela'), '{"proposal_hold_hours": 24}');
select t.put('alloc_mallory', public.propose_allocation(t.get('req_mallory'), t.get('stall_B13')));
select t.ok((select expires_at is not null from public.allocation_proposals where id = t.get('alloc_mallory')), 'hold deadline set only because the event configures one');
select t.root();
update public.allocation_proposals set expires_at = now() - interval '1 minute' where id = t.get('alloc_mallory');
select t.ok(public.expire_allocations() = 1, 'overdue proposal expires');
select t.ok((select availability from public.get_stall_availability(t.get('mela')) where code = 'B-13') = 'available', 'expired proposal releases the stall');
select t.ok((select status from public.booking_requests where id = t.get('req_mallory')) = 'under_review', 'request returns to organizer review after expiry');

select t.login(t.get('rohan'));
select t.put('alloc_mallory2', public.propose_allocation(t.get('req_mallory'), t.get('stall_B13')));
select t.login(t.get('mallory'));
select t.ok(public.respond_to_allocation(t.get('alloc_mallory2'), false) is null, 'vendor can decline');
select t.ok((select availability from public.get_stall_availability(t.get('mela')) where code = 'B-13') = 'available', 'declined proposal releases the stall');

select t.login(t.get('neha'));
select t.throws($$select public.update_event(t.get('mela'), '{"title": "Hijacked"}')$$, 'SS404', 'another organizer cannot edit Rohan''s event');
select t.ok((select count(*) from public.events where status = 'draft') = 0, 'another organizer cannot see Rohan''s drafts');
select t.login(t.get('admin'));
select public.admin_set_organizer_status(t.get('org_neha'), 'suspended', 'Test suspension');
select t.login(t.get('neha'));
select t.throws($$select public.create_event('{"title":"Nope fair","slug":"nope-fair"}')$$, 'SS403', 'suspended organizer cannot create events');

select t.login(t.get('meera'));
select t.ok((select count(*) from public.notifications where recipient_id <> auth.uid()) = 0, 'users only ever see their own notifications');
select t.ok(public.mark_notifications_read() > 0, 'vendor can mark notifications read');

select t.root();
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from t.results;
