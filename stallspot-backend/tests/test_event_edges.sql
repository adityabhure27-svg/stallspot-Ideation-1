-- Edge cases from the 8 Dec workflow audit: ended events and cancelled events.
\set ON_ERROR_STOP 1

-- 1. an event that has ended takes no new stall requests or enquiries, even with no registration close date
select t.root();
update public.events set starts_at = now() - interval '3 days', ends_at = now() - interval '1 day', registration_closes_at = null where id in (t.get('mela'), t.get('bazaar'));
select t.throws($$insert into public.booking_requests (event_id, organizer_id, vendor_user_id) values (t.get('mela'), t.get('org_rohan'), t.get('meera'))$$,
  'SS409', 'a stall request for an event that has ended is refused');
select t.login(t.get('meera'));
select t.throws($$select public.submit_lead(t.get('bazaar'), 'enquiry', 'Is there space left for a candle stall?')$$, 'SS409', 'an enquiry for an event that has ended is refused');
select t.root();
update public.events set starts_at = now() + interval '20 days', ends_at = now() + interval '21 days' where id in (t.get('mela'), t.get('bazaar'));
select t.login(t.get('meera'));
select t.ok(public.submit_lead(t.get('bazaar'), 'enquiry', 'Is there space left for a candle stall?') is not null, 'once the dates are in the future, enquiries work again');

-- 2. cancelling an event closes open requests and live offers, and tells those vendors
select t.root();
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e1', 'edge@example.com', '{"full_name": "Edge Vendor"}');
select t.put('edge', '00000000-0000-0000-0000-0000000000e1');
select t.login(t.get('edge'));
select public.become_vendor('Edge Crafts', null, null, null);
select t.put('req_edge', public.submit_booking_request(t.get('mela'), p_notes => 'edge-case test'));
select t.root();
select t.ok((select count(*) from public.booking_requests where event_id = t.get('mela') and status in ('requested', 'under_review', 'more_info_required', 'approved')) > 0,
  'before cancelling, the event has open requests');
select t.login(t.get('rohan'));
select public.set_event_status(t.get('mela'), 'cancelled', 'Venue flooded');
select t.root();
select t.ok(not exists (select 1 from public.booking_requests r where r.event_id = t.get('mela') and (r.status in ('requested', 'under_review', 'more_info_required')
  or (r.status = 'approved' and not exists (select 1 from public.bookings b where b.request_id = r.id and b.status in ('awaiting_payment', 'payment_submitted', 'confirmed'))))),
  'cancelling the event closes every open request');
select t.ok((select status_reason from public.booking_requests where id = t.get('req_edge')) = 'Event cancelled: Venue flooded', 'closed requests carry the organizer''s reason');
select t.ok(not exists (select 1 from public.allocation_proposals where event_id = t.get('mela') and status = 'proposed'), 'unanswered stall offers are withdrawn');
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('edge') and kind = 'request.closed'), 'vendors with open requests are told');
select t.ok(exists (select 1 from public.audit_logs where entity_id = t.get('req_edge') and action = 'request.closed'), 'each closure is in the audit log');
select t.login(t.get('edge'));
select t.throws($$select public.submit_booking_request(t.get('mela'))$$, 'SS404', 'a cancelled event is no longer public, so it takes no new requests');

select t.root();
