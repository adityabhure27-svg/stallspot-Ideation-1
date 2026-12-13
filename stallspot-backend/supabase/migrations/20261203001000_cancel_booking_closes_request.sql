-- Bug fix (approved by owner 2026-12-03): cancelling a booking left its stall request in 'approved',
-- which the duplicate-request rule treats as open, so the vendor could never request that event again.
-- Now: vendor cancels -> request 'withdrawn'; organizer/admin cancels -> request 'rejected' with the reason.
-- Either way the vendor can send a fresh request. Declined/withdrawn/expired proposals are unchanged
-- (they already return the request to 'under_review').

create or replace function public.cancel_booking(p_booking uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; by_vendor boolean; req_from text;
begin
  perform private.require_auth();
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null then perform private.fail('SS404', 'Booking not found'); end if;
  by_vendor := b.vendor_user_id = auth.uid();
  if not (by_vendor or private.can_operate_event(b.event_id) or private.is_admin()) then perform private.fail('SS404', 'Booking not found'); end if;
  if by_vendor and b.status = 'confirmed' then perform private.fail('SS409', 'Contact the organizer to cancel a confirmed booking'); end if;
  perform private.assert_state(b.status::text, array['awaiting_payment', 'payment_submitted', 'confirmed'], 'Booking');
  if coalesce(trim(p_reason), '') = '' then perform private.fail('SS422', 'A reason is required'); end if;
  update public.bookings set status = 'cancelled', cancelled_reason = p_reason where id = p_booking;
  update public.allocation_proposals set status = 'cancelled' where id = b.allocation_id;
  update public.payment_evidence set status = 'rejected', review_reason = 'Booking cancelled' where booking_id = p_booking and status = 'submitted';
  -- close the originating request so the vendor isn't blocked from requesting again
  select status::text into req_from from public.booking_requests where id = b.request_id for update;
  if req_from = 'approved' then
    update public.booking_requests
       set status = case when by_vendor then 'withdrawn'::public.request_status else 'rejected'::public.request_status end,
           status_reason = left(case when by_vendor then 'Booking cancelled by vendor: ' else 'Booking cancelled: ' end || trim(p_reason), 1000)
     where id = b.request_id;
    perform private.log('request.closed_by_cancellation', 'booking_request', b.request_id, b.event_id, b.organizer_id, b.vendor_user_id,
      req_from, case when by_vendor then 'withdrawn' else 'rejected' end, p_reason);
  end if;
  perform private.log('booking.cancelled', 'booking', p_booking, b.event_id, b.organizer_id, b.vendor_user_id, b.status::text, 'cancelled', p_reason);
  if by_vendor then
    perform private.notify_organizer(b.event_id, 'booking.cancelled', 'booking', p_booking, 'Vendor cancelled booking ' || b.reference, p_reason, '/organizer/bookings', 'booking-cancelled-' || p_booking);
  else
    perform private.notify(b.vendor_user_id, 'booking.cancelled', 'booking', p_booking, b.event_id, 'Booking ' || b.reference || ' was cancelled',
      'You can send a new request for this event. Reason: ' || p_reason, '/vendor/bookings', 'booking-cancelled-' || p_booking);
  end if;
end $$;

-- Repair records already stuck: an 'approved' request with no live proposal and no live booking.
with stuck as (
  select r.id, r.vendor_user_id,
         (select b.cancelled_reason from public.bookings b where b.request_id = r.id order by b.updated_at desc limit 1) as why,
         exists (select 1 from public.audit_logs l join public.bookings b on b.id = l.entity_id
                 where b.request_id = r.id and l.action = 'booking.cancelled' and l.actor_id = r.vendor_user_id) as by_vendor
  from public.booking_requests r
  where r.status = 'approved'
    and exists (select 1 from public.bookings b where b.request_id = r.id)
    and not exists (select 1 from public.bookings b where b.request_id = r.id and b.status <> 'cancelled')
    and not exists (select 1 from public.allocation_proposals a where a.request_id = r.id and a.status in ('proposed', 'accepted'))
)
update public.booking_requests r
   set status = case when s.by_vendor then 'withdrawn'::public.request_status else 'rejected'::public.request_status end,
       status_reason = left('Booking cancelled' || coalesce(': ' || s.why, ''), 1000)
  from stuck s where s.id = r.id;
