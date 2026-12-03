-- Cancelling a booking closes its request so the vendor can request again (runs after the other test files).
\set ON_ERROR_STOP 1
select t.root();
-- vendor-side cancellation: Mallory's request (under review after her decline) gets a new proposal
select t.login(t.get('rohan'));
select t.put('alloc_m3', public.propose_allocation(t.get('req_mallory'), t.get('stall_B13')));
select t.login(t.get('mallory'));
select t.put('booking_m', public.respond_to_allocation(t.get('alloc_m3'), true));
select t.ok((select status from public.booking_requests where id = t.get('req_mallory')) = 'approved', 'accepted proposal leaves the request approved');
select public.cancel_booking(t.get('booking_m'), 'Plans changed');
select t.ok((select status from public.booking_requests where id = t.get('req_mallory')) = 'withdrawn', 'vendor cancelling a booking withdraws the request');
select t.ok((select status_reason from public.booking_requests where id = t.get('req_mallory')) like 'Booking cancelled by vendor:%', 'withdrawal carries the vendor''s reason');
select t.ok((select availability from public.get_stall_availability(t.get('mela')) where code = 'B-13') = 'available', 'cancelled booking releases the stall');
select t.put('req_m2', public.submit_booking_request(t.get('mela'), t.get('cat_crafts'), t.get('stall_B13')));
select t.ok(t.get('req_m2') is not null, 'vendor can send a fresh request after cancelling');
-- organizer-side cancellation
select t.login(t.get('rohan'));
select t.put('alloc_m4', public.propose_allocation(t.get('req_m2'), t.get('stall_B13')));
select t.login(t.get('mallory'));
select t.put('booking_m2', public.respond_to_allocation(t.get('alloc_m4'), true));
select t.login(t.get('rohan'));
select t.throws($$select public.cancel_booking(t.get('booking_m2'), '  ')$$, 'SS422', 'organizer must give a reason to cancel');
select public.cancel_booking(t.get('booking_m2'), 'Stall layout changed');
select t.ok((select status from public.booking_requests where id = t.get('req_m2')) = 'rejected', 'organizer cancelling a booking closes the request as rejected');
select t.ok((select status_reason from public.booking_requests where id = t.get('req_m2')) = 'Booking cancelled: Stall layout changed', 'vendor sees the organizer''s reason');
select t.ok(exists (select 1 from public.audit_logs where action = 'request.closed_by_cancellation' and entity_id = t.get('req_m2')), 'request closure is audited');
select t.login(t.get('mallory'));
select t.ok((select body from public.notifications where entity_id = t.get('booking_m2') and kind = 'booking.cancelled' limit 1) like '%send a new request%', 'vendor is told they can request again');
select t.ok(public.submit_booking_request(t.get('mela'), t.get('cat_crafts')) is not null, 'vendor can request again after an organizer cancellation');
select t.root();
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from t.results;
