-- Edge cases found in the 8 Dec workflow audit.
-- 1. An event that has already ended no longer takes stall requests or enquiries, even when the organizer
--    never set a registration close date (12 published events on Dev had none).
-- 2. Cancelling an event closes what's still open: open stall requests are rejected with the reason
--    "Event cancelled: <reason>", live (unanswered) stall offers are cancelled, and those vendors are notified.
--    Bookings are left as they are: refunds follow the organizer's terms, and booked vendors are already notified.
-- No data is changed by this migration itself.

create or replace function private.refuse_after_event_end() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ends timestamptz;
begin
  select ends_at into ends from public.events where id = new.event_id;
  if ends is not null and ends < now() then
    perform private.fail('SS409', 'This event has already ended');
  end if;
  return new;
end $$;

drop trigger if exists requests_after_event_end on public.booking_requests;
create trigger requests_after_event_end before insert on public.booking_requests
  for each row execute function private.refuse_after_event_end();
drop trigger if exists leads_after_event_end on public.vendor_leads;
create trigger leads_after_event_end before insert on public.vendor_leads
  for each row execute function private.refuse_after_event_end();

create or replace function private.close_open_on_event_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
declare why text; r record; a record;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then return new; end if;
  why := 'Event cancelled' || coalesce(': ' || nullif(trim(current_setting('stallspot.cancel_reason', true)), ''), '');

  for a in update public.allocation_proposals set status = 'cancelled', responded_at = coalesce(responded_at, now())
            where event_id = new.id and status = 'proposed' returning id, vendor_user_id loop
    perform private.log('allocation.cancelled', 'allocation', a.id, new.id, new.organizer_id, a.vendor_user_id, 'proposed', 'cancelled', why);
  end loop;

  for r in update public.booking_requests set status = 'rejected', status_reason = why
            where event_id = new.id and (status in ('requested', 'under_review', 'more_info_required')
              or (status = 'approved' and not exists (select 1 from public.bookings b where b.request_id = booking_requests.id
                                                       and b.status in ('awaiting_payment', 'payment_submitted', 'confirmed'))))
            returning id, vendor_user_id loop
    perform private.log('request.closed', 'booking_request', r.id, new.id, new.organizer_id, r.vendor_user_id, null, 'rejected', why);
    perform private.notify(r.vendor_user_id, 'request.closed', 'booking_request', r.id, new.id, new.title || ' has been cancelled',
      'Your stall request is closed. Nothing was booked and nothing is owed.', '/vendor/requests', 'request-closed-' || r.id);
  end loop;
  return new;
end $$;

drop trigger if exists events_cancel_closes_open on public.events;
create trigger events_cancel_closes_open after update of status on public.events
  for each row execute function private.close_open_on_event_cancel();

-- Unchanged except one line: hands the cancellation reason to the trigger above.
create or replace function public.set_event_status(p_event uuid, p_status public.event_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; allowed text[]; b record;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not (private.can_operate_event(p_event) or private.is_admin()) then perform private.fail('SS404', 'Event not found'); end if;
  allowed := case e.status
    when 'published' then array['registration_closed', 'ongoing', 'cancelled']
    when 'registration_closed' then array['published', 'ongoing', 'cancelled']
    when 'ongoing' then array['completed', 'cancelled']
    when 'completed' then array['archived']
    when 'cancelled' then array['archived']
    when 'draft' then array['archived']
    else array[]::text[] end;
  if not (p_status::text = any (allowed)) then perform private.fail('SS409', format('Event cannot move from %s to %s', e.status, p_status)); end if;
  if p_status = 'cancelled' and coalesce(trim(p_reason), '') = '' then perform private.fail('SS422', 'Give a reason for cancelling'); end if;
  perform set_config('stallspot.cancel_reason', coalesce(p_reason, ''), true); -- read by private.close_open_on_event_cancel
  update public.events set status = p_status where id = p_event;
  perform private.log('event.status_changed', 'event', p_event, p_event, e.organizer_id, null, e.status::text, p_status::text, p_reason);
  if p_status = 'cancelled' then
    -- Flag affected participants. No refund outcome is promised (no policy defined).
    for b in select distinct vendor_user_id from public.bookings where event_id = p_event and status in ('awaiting_payment', 'payment_submitted', 'confirmed') loop
      perform private.notify(b.vendor_user_id, 'event.cancelled', 'event', p_event, p_event, e.title || ' has been cancelled',
        'The organizer will contact you about next steps.', '/vendor/activity', 'event-cancelled-' || p_event);
    end loop;
  end if;
end $$;
