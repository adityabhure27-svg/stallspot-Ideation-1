-- StallSpot · 0600 · RPCs: leads, booking requests, allocation, payment, booking, assistance
-- Organizer is ALWAYS derived from the event row. Clients never send organizer_id.

create or replace function private.require_vendor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_auth();
begin
  if not private.is_vendor(uid) then perform private.fail('SS403', 'Set up your vendor profile first'); end if;
  return uid;
end $$;

-- ============ leads ============
create or replace function public.submit_lead(
  p_event uuid, p_type public.lead_type, p_message text default null, p_callback_window text default null,
  p_idempotency_key text default null, p_source text default 'web'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_vendor(); e public.events; lid uuid;
begin
  if p_idempotency_key is not null then
    select id into lid from public.vendor_leads where vendor_user_id = uid and idempotency_key = p_idempotency_key;
    if lid is not null then return lid; end if;
  end if;
  select * into e from public.events where id = p_event;
  if e.id is null or not private.is_public_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if e.status not in ('published', 'registration_closed', 'ongoing') then perform private.fail('SS409', 'This event is not taking enquiries'); end if;
  if e.operating_mode = 'website_booking' then perform private.fail('SS409', 'This event takes online booking requests only'); end if;
  if p_type = 'enquiry' and not e.allow_enquiry then perform private.fail('SS409', 'Enquiries are switched off for this event'); end if;
  if p_type = 'callback' and not e.allow_callback then perform private.fail('SS409', 'Callback requests are switched off for this event'); end if;
  if p_type = 'enquiry' and coalesce(trim(p_message), '') = '' then perform private.fail('SS422', 'Write your question'); end if;
  perform private.check_rate(uid);
  insert into public.vendor_leads (event_id, organizer_id, vendor_user_id, lead_type, message, callback_window, idempotency_key, source)
  values (p_event, e.organizer_id, uid, p_type, nullif(trim(p_message), ''), p_callback_window, p_idempotency_key, coalesce(p_source, 'web'))
  returning id into lid;
  perform private.log('lead.created', 'lead', lid, p_event, e.organizer_id, uid, null, 'new', null, jsonb_build_object('type', p_type));
  perform private.notify_organizer(p_event, 'lead.new', 'lead', lid,
    case p_type when 'callback' then 'New callback request' else 'New enquiry' end, e.title, '/organizer/leads/' || lid, 'lead-new-' || lid);
  return lid;
end $$;

create or replace function public.update_lead(p_lead uuid, p_status public.lead_status default null, p_vendor_reply text default null, p_internal_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); l public.vendor_leads;
begin
  select * into l from public.vendor_leads where id = p_lead for update;
  if l.id is null or not (private.can_operate_event(l.event_id) or private.staff_has(l.event_id, 'leads')) then
    perform private.fail('SS404', 'Lead not found');
  end if;
  if p_status is not null and p_status <> l.status then
    perform private.assert_state(l.status::text,
      case p_status
        when 'contacted' then array['new', 'follow_up_required']
        when 'follow_up_required' then array['new', 'contacted']
        when 'converted' then array['new', 'contacted', 'follow_up_required']
        when 'not_proceeding' then array['new', 'contacted', 'follow_up_required']
        when 'closed' then array['new', 'contacted', 'follow_up_required', 'converted', 'not_proceeding']
        when 'new' then array[]::text[] end, 'Lead');
    update public.vendor_leads set status = p_status where id = p_lead;
    perform private.log('lead.status', 'lead', p_lead, l.event_id, l.organizer_id, l.vendor_user_id, l.status::text, p_status::text);
  end if;
  if p_vendor_reply is not null and trim(p_vendor_reply) <> '' then
    update public.vendor_leads set vendor_reply = trim(p_vendor_reply) where id = p_lead;
    perform private.notify(l.vendor_user_id, 'lead.reply', 'lead', p_lead, l.event_id, 'The organizer replied to your enquiry', left(trim(p_vendor_reply), 200),
      '/vendor/activity', 'lead-reply-' || p_lead || '-' || md5(p_vendor_reply));
  end if;
  if p_internal_note is not null and trim(p_internal_note) <> '' then
    insert into public.lead_internal_notes (lead_id, author_id, body) values (p_lead, uid, trim(p_internal_note));
  end if;
end $$;

-- ============ booking requests ============
create or replace function public.submit_booking_request(
  p_event uuid, p_category uuid default null, p_preferred_stall uuid default null, p_needs_power boolean default false,
  p_space_needs text default null, p_notes text default null, p_idempotency_key text default null, p_source text default 'web'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_vendor(); e public.events; rid uuid;
begin
  if p_idempotency_key is not null then
    select id into rid from public.booking_requests where vendor_user_id = uid and idempotency_key = p_idempotency_key;
    if rid is not null then return rid; end if;
  end if;
  select * into e from public.events where id = p_event;
  if e.id is null or not private.is_public_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if e.operating_mode = 'lead_generation' then perform private.fail('SS409', 'This event isn''t taking online booking requests. Send an enquiry instead.'); end if;
  if e.status <> 'published' then perform private.fail('SS409', 'Vendor registration is closed for this event'); end if;
  if (e.registration_opens_at is not null and now() < e.registration_opens_at) or (e.registration_closes_at is not null and now() > e.registration_closes_at) then
    perform private.fail('SS409', 'Vendor registration is not open right now');
  end if;
  if p_category is not null and not exists (select 1 from public.event_categories where id = p_category and event_id = p_event and is_open) then
    perform private.fail('SS422', 'That category is not open for this event');
  end if;
  if p_preferred_stall is not null and not exists (select 1 from public.event_stalls where id = p_preferred_stall and event_id = p_event) then
    perform private.fail('SS422', 'That stall is not part of this event');
  end if;
  if exists (select 1 from public.booking_requests where event_id = p_event and vendor_user_id = uid
             and status in ('requested', 'under_review', 'more_info_required', 'approved')) then
    perform private.fail('SS409', 'You already have an open request for this event');
  end if;
  perform private.check_rate(uid);
  insert into public.booking_requests (event_id, organizer_id, vendor_user_id, category_id, preferred_stall_id, needs_power, space_needs, notes, idempotency_key, source)
  values (p_event, e.organizer_id, uid, p_category, p_preferred_stall, coalesce(p_needs_power, false), p_space_needs, p_notes, p_idempotency_key, coalesce(p_source, 'web'))
  returning id into rid;
  perform private.log('request.created', 'booking_request', rid, p_event, e.organizer_id, uid, null, 'requested', null,
    jsonb_build_object('preferred_stall_id', p_preferred_stall));
  perform private.notify_organizer(p_event, 'request.new', 'booking_request', rid, 'New booking request', e.title, '/organizer/bookings/' || rid, 'req-new-' || rid);
  return rid;
end $$;

create or replace function private.can_handle_requests(ev uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_operate_event(ev) or private.staff_has(ev, 'allocate')
$$;

create or replace function public.review_booking_request(p_request uuid, p_action public.request_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.booking_requests;
begin
  perform private.require_auth();
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or not private.can_handle_requests(r.event_id) then perform private.fail('SS404', 'Request not found'); end if;
  if p_action not in ('under_review', 'more_info_required', 'rejected') then perform private.fail('SS422', 'Unsupported action'); end if;
  perform private.assert_state(r.status::text,
    case p_action when 'under_review' then array['requested'] else array['requested', 'under_review', 'approved'] end, 'Request');
  if p_action in ('more_info_required', 'rejected') and coalesce(trim(p_reason), '') = '' then
    perform private.fail('SS422', 'Tell the vendor why');
  end if;
  if r.status = 'approved' and exists (select 1 from public.allocation_proposals where request_id = p_request and status in ('proposed', 'accepted')) then
    perform private.fail('SS409', 'Cancel the live stall proposal first');
  end if;
  update public.booking_requests set status = p_action, status_reason = coalesce(nullif(trim(p_reason), ''), status_reason) where id = p_request;
  perform private.log('request.' || p_action::text, 'booking_request', p_request, r.event_id, r.organizer_id, r.vendor_user_id, r.status::text, p_action::text, p_reason);
  if p_action <> 'under_review' then
    perform private.notify(r.vendor_user_id, 'request.' || p_action::text, 'booking_request', p_request, r.event_id,
      case p_action when 'rejected' then 'Your booking request was not selected' else 'The organizer needs more information' end,
      p_reason, '/vendor/activity', 'req-' || p_action::text || '-' || p_request || '-' || extract(epoch from now())::bigint);
  end if;
end $$;

create or replace function public.vendor_update_request(p_request uuid, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_vendor(); r public.booking_requests;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or r.vendor_user_id <> uid then perform private.fail('SS404', 'Request not found'); end if;
  perform private.assert_state(r.status::text, array['more_info_required'], 'Request');
  update public.booking_requests set notes = coalesce(p_notes, notes), status = 'under_review' where id = p_request;
  perform private.log('request.resubmitted', 'booking_request', p_request, r.event_id, r.organizer_id, uid, r.status::text, 'under_review');
  perform private.notify_organizer(r.event_id, 'request.resubmitted', 'booking_request', p_request, 'Vendor added the information you asked for', null,
    '/organizer/bookings/' || p_request, 'req-resub-' || p_request || '-' || extract(epoch from now())::bigint);
end $$;

create or replace function public.withdraw_booking_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); r public.booking_requests;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or r.vendor_user_id <> uid then perform private.fail('SS404', 'Request not found'); end if;
  perform private.assert_state(r.status::text, array['requested', 'under_review', 'more_info_required'], 'Request');
  update public.booking_requests set status = 'withdrawn' where id = p_request;
  perform private.log('request.withdrawn', 'booking_request', p_request, r.event_id, r.organizer_id, uid, r.status::text, 'withdrawn');
end $$;

-- ============ allocation (atomic) ============
create or replace function public.propose_allocation(p_request uuid, p_stall uuid, p_price numeric default null, p_message text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); r public.booking_requests; e public.events; s public.event_stalls; aid uuid;
begin
  select * into r from public.booking_requests where id = p_request for update;
  if r.id is null or not private.can_handle_requests(r.event_id) then perform private.fail('SS404', 'Request not found'); end if;
  perform private.assert_state(r.status::text, array['requested', 'under_review', 'approved'], 'Request');
  select * into e from public.events where id = r.event_id;
  if e.status not in ('published', 'registration_closed', 'ongoing') then perform private.fail('SS409', 'Event is not accepting allocations'); end if;
  -- Lock the stall row: concurrent proposals for the same stall serialize here.
  select * into s from public.event_stalls where id = p_stall and event_id = r.event_id for update;
  if s.id is null then perform private.fail('SS404', 'Stall not found in this event'); end if;
  if s.base_status <> 'available' then perform private.fail('SS409', 'That stall is marked unavailable'); end if;
  if exists (select 1 from public.allocation_proposals where stall_id = p_stall and status in ('proposed', 'accepted'))
     or exists (select 1 from public.bookings where stall_id = p_stall and status in ('awaiting_payment', 'payment_submitted', 'confirmed')) then
    perform private.fail('SS409', 'That stall is already proposed or booked');
  end if;
  begin
    insert into public.allocation_proposals (request_id, event_id, stall_id, vendor_user_id, price_amount, status, expires_at, organizer_message, proposed_by)
    values (p_request, r.event_id, p_stall, r.vendor_user_id, coalesce(p_price, s.price_amount), 'proposed',
            case when e.proposal_hold_hours is not null then now() + make_interval(hours => e.proposal_hold_hours) end,
            p_message, uid)
    returning id into aid;
  exception when unique_violation then
    perform private.fail('SS409', 'That stall is already proposed or booked');
  end;
  update public.booking_requests set status = 'approved' where id = p_request;
  perform private.log('allocation.proposed', 'allocation', aid, r.event_id, r.organizer_id, r.vendor_user_id, r.status::text, 'proposed', null,
    jsonb_build_object('stall', s.code, 'preferred_stall_id', r.preferred_stall_id, 'expires_hours', e.proposal_hold_hours));
  perform private.notify(r.vendor_user_id, 'allocation.proposed', 'allocation', aid, r.event_id, 'Stall ' || s.code || ' proposed for ' || e.title,
    case when e.proposal_hold_hours is not null then 'Respond within ' || e.proposal_hold_hours || ' hours.' end, '/vendor/activity', 'alloc-proposed-' || aid);
  return aid;
end $$;

create or replace function public.respond_to_allocation(p_allocation uuid, p_accept boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); a public.allocation_proposals; r public.booking_requests; bid uuid; code text;
begin
  select * into a from public.allocation_proposals where id = p_allocation for update;
  if a.id is null or a.vendor_user_id <> uid then perform private.fail('SS404', 'Proposal not found'); end if;
  perform private.assert_state(a.status::text, array['proposed'], 'Proposal');
  select * into r from public.booking_requests where id = a.request_id for update;
  select s.code into code from public.event_stalls s where s.id = a.stall_id;
  if a.expires_at is not null and a.expires_at < now() then
    update public.allocation_proposals set status = 'expired' where id = p_allocation;
    update public.booking_requests set status = 'under_review' where id = a.request_id and status = 'approved';
    perform private.log('allocation.expired', 'allocation', p_allocation, a.event_id, r.organizer_id, uid, 'proposed', 'expired');
    return null; -- caller sees null + status 'expired'
  end if;
  if p_accept then
    update public.allocation_proposals set status = 'accepted', responded_at = now() where id = p_allocation;
    insert into public.bookings (allocation_id, request_id, event_id, organizer_id, stall_id, vendor_user_id, amount_due, status)
    values (a.id, a.request_id, a.event_id, r.organizer_id, a.stall_id, uid, a.price_amount, 'awaiting_payment')
    returning id into bid;
    perform private.log('allocation.accepted', 'allocation', p_allocation, a.event_id, r.organizer_id, uid, 'proposed', 'accepted');
    perform private.log('booking.created', 'booking', bid, a.event_id, r.organizer_id, uid, null, 'awaiting_payment');
    perform private.notify_organizer(a.event_id, 'allocation.accepted', 'allocation', p_allocation, 'Stall ' || code || ' accepted', 'Waiting for payment evidence.', '/organizer/bookings', 'alloc-accepted-' || p_allocation);
    return bid;
  else
    update public.allocation_proposals set status = 'declined', responded_at = now() where id = p_allocation;
    update public.booking_requests set status = 'under_review' where id = a.request_id and status = 'approved';
    perform private.log('allocation.declined', 'allocation', p_allocation, a.event_id, r.organizer_id, uid, 'proposed', 'declined');
    perform private.notify_organizer(a.event_id, 'allocation.declined', 'allocation', p_allocation, 'Stall ' || code || ' declined and released', null, '/organizer/bookings', 'alloc-declined-' || p_allocation);
    return null;
  end if;
end $$;

create or replace function public.cancel_allocation(p_allocation uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.allocation_proposals;
begin
  perform private.require_auth();
  select * into a from public.allocation_proposals where id = p_allocation for update;
  if a.id is null or not private.can_handle_requests(a.event_id) then perform private.fail('SS404', 'Proposal not found'); end if;
  perform private.assert_state(a.status::text, array['proposed'], 'Proposal');
  update public.allocation_proposals set status = 'cancelled' where id = p_allocation;
  update public.booking_requests set status = 'under_review' where id = a.request_id and status = 'approved';
  perform private.log('allocation.cancelled', 'allocation', p_allocation, a.event_id, private.event_org(a.event_id), a.vendor_user_id, 'proposed', 'cancelled', p_reason);
  perform private.notify(a.vendor_user_id, 'allocation.cancelled', 'allocation', p_allocation, a.event_id, 'A stall proposal was withdrawn', p_reason, '/vendor/activity', 'alloc-cancelled-' || p_allocation);
end $$;

-- Releases overdue proposals. Scheduled via pg_cron where available; safe to call any time.
create or replace function public.expire_allocations() returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; a record;
begin
  for a in select * from public.allocation_proposals where status = 'proposed' and expires_at is not null and expires_at < now() for update skip locked loop
    update public.allocation_proposals set status = 'expired' where id = a.id;
    update public.booking_requests set status = 'under_review' where id = a.request_id and status = 'approved';
    insert into public.audit_logs (actor_role, action, entity_type, entity_id, event_id, organizer_id, vendor_user_id, from_state, to_state)
    values ('system', 'allocation.expired', 'allocation', a.id, a.event_id, private.event_org(a.event_id), a.vendor_user_id, 'proposed', 'expired');
    perform private.notify(a.vendor_user_id, 'allocation.expired', 'allocation', a.id, a.event_id, 'A stall proposal expired', null, '/vendor/activity', 'alloc-expired-' || a.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.expire_allocations() from public, anon, authenticated;

-- ============ payment evidence ============
create or replace function public.submit_payment_evidence(p_booking uuid, p_reference text, p_amount numeric default null, p_storage_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); b public.bookings; pid uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or b.vendor_user_id <> uid then perform private.fail('SS404', 'Booking not found'); end if;
  perform private.assert_state(b.status::text, array['awaiting_payment'], 'Booking');
  if p_storage_path is not null and p_storage_path not like (p_booking::text || '/%') then
    perform private.fail('SS422', 'Upload the screenshot to this booking''s folder');
  end if;
  insert into public.payment_evidence (booking_id, vendor_user_id, reference, amount_paid, storage_path)
  values (p_booking, uid, trim(p_reference), p_amount, p_storage_path) returning id into pid;
  update public.bookings set status = 'payment_submitted' where id = p_booking;
  perform private.log('payment.submitted', 'payment_evidence', pid, b.event_id, b.organizer_id, uid, 'awaiting_payment', 'payment_submitted');
  perform private.notify_organizer(b.event_id, 'payment.submitted', 'payment_evidence', pid, 'Payment evidence to verify', 'Ref ' || trim(p_reference), '/organizer/bookings/' || p_booking, 'pay-sub-' || pid);
  return pid;
end $$;

create or replace function public.review_payment(p_evidence uuid, p_decision public.payment_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); pe public.payment_evidence; b public.bookings;
begin
  select * into pe from public.payment_evidence where id = p_evidence for update;
  if pe.id is null then perform private.fail('SS404', 'Payment evidence not found'); end if;
  select * into b from public.bookings where id = pe.booking_id for update;
  if not (private.can_operate_event(b.event_id) or private.staff_has(b.event_id, 'verify_payment')) then
    perform private.fail('SS404', 'Payment evidence not found');
  end if;
  perform private.assert_state(pe.status::text, array['submitted'], 'Payment evidence');
  if p_decision not in ('verified', 'rejected', 'resubmission_requested') then perform private.fail('SS422', 'Unsupported decision'); end if;
  if p_decision <> 'verified' and coalesce(trim(p_reason), '') = '' then perform private.fail('SS422', 'Tell the vendor why'); end if;
  update public.payment_evidence set status = p_decision, review_reason = p_reason, reviewed_by = uid, reviewed_at = now() where id = p_evidence;
  if p_decision = 'verified' then
    update public.bookings set status = 'confirmed', confirmed_at = now(), confirmed_by = uid where id = b.id; -- trigger re-checks
    perform private.log('payment.verified', 'payment_evidence', p_evidence, b.event_id, b.organizer_id, b.vendor_user_id, 'submitted', 'verified');
    perform private.log('booking.confirmed', 'booking', b.id, b.event_id, b.organizer_id, b.vendor_user_id, b.status::text, 'confirmed');
    perform private.notify(b.vendor_user_id, 'booking.confirmed', 'booking', b.id, b.event_id, 'Booking confirmed · ' || b.reference, 'Payment verified by the organizer.', '/vendor/activity', 'booking-confirmed-' || b.id);
  else
    update public.bookings set status = 'awaiting_payment' where id = b.id;
    perform private.log('payment.' || p_decision::text, 'payment_evidence', p_evidence, b.event_id, b.organizer_id, b.vendor_user_id, 'submitted', p_decision::text, p_reason);
    perform private.notify(b.vendor_user_id, 'payment.' || p_decision::text, 'payment_evidence', p_evidence, b.event_id, 'Payment couldn''t be verified', p_reason, '/vendor/activity', 'pay-review-' || p_evidence);
  end if;
end $$;

create or replace function public.cancel_booking(p_booking uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; by_vendor boolean;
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
  perform private.log('booking.cancelled', 'booking', p_booking, b.event_id, b.organizer_id, b.vendor_user_id, b.status::text, 'cancelled', p_reason);
  if by_vendor then
    perform private.notify_organizer(b.event_id, 'booking.cancelled', 'booking', p_booking, 'Vendor cancelled booking ' || b.reference, p_reason, '/organizer/bookings', 'booking-cancelled-' || p_booking);
  else
    perform private.notify(b.vendor_user_id, 'booking.cancelled', 'booking', p_booking, b.event_id, 'Booking ' || b.reference || ' was cancelled', p_reason, '/vendor/activity', 'booking-cancelled-' || p_booking);
  end if;
end $$;

-- ============ event-day assistance ============
create or replace function public.create_assistance_request(
  p_event uuid, p_category text, p_description text, p_urgency public.assistance_urgency default 'normal',
  p_attachment_path text default null, p_idempotency_key text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); e public.events; b public.bookings; rid uuid;
begin
  if p_idempotency_key is not null then
    select id into rid from public.assistance_requests where vendor_user_id = uid and idempotency_key = p_idempotency_key;
    if rid is not null then return rid; end if;
  end if;
  select * into e from public.events where id = p_event;
  if e.id is null then perform private.fail('SS404', 'Event not found'); end if;
  if e.status in ('completed', 'cancelled', 'archived', 'draft') then perform private.fail('SS409', 'Help requests are closed for this event'); end if;
  select * into b from public.bookings where event_id = p_event and vendor_user_id = uid and status = 'confirmed' order by confirmed_at desc limit 1;
  if b.id is null then perform private.fail('SS403', 'Help requests are for vendors with a confirmed stall at this event'); end if;
  if p_attachment_path is not null and p_attachment_path not like (p_event::text || '/' || uid::text || '/%') then
    perform private.fail('SS422', 'Invalid attachment path');
  end if;
  perform private.check_rate(uid);
  insert into public.assistance_requests (event_id, organizer_id, vendor_user_id, booking_id, stall_id, category, urgency, description, attachment_path, idempotency_key)
  values (p_event, e.organizer_id, uid, b.id, b.stall_id, p_category, coalesce(p_urgency, 'normal'), trim(p_description), p_attachment_path, p_idempotency_key)
  returning id into rid;
  perform private.log('assistance.created', 'assistance', rid, p_event, e.organizer_id, uid, null, 'new', null, jsonb_build_object('category', p_category, 'urgency', p_urgency));
  perform private.notify_organizer(p_event, 'assistance.new', 'assistance', rid,
    case when p_urgency = 'urgent' then 'URGENT help request' else 'New help request' end, left(trim(p_description), 200), '/organizer/assistance/' || rid, 'assist-new-' || rid);
  return rid;
end $$;

create or replace function public.assign_assistance(p_request uuid, p_staff_membership uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ar public.assistance_requests; s public.organizer_staff_memberships;
begin
  perform private.require_auth();
  select * into ar from public.assistance_requests where id = p_request for update;
  if ar.id is null or not private.can_operate_event(ar.event_id) then perform private.fail('SS404', 'Request not found'); end if;
  perform private.assert_state(ar.status::text, array['new', 'acknowledged', 'assigned', 'in_progress'], 'Help request');
  select * into s from public.organizer_staff_memberships where id = p_staff_membership;
  if s.id is null or s.organizer_id <> ar.organizer_id or s.status <> 'active'
     or (s.event_id is not null and s.event_id <> ar.event_id) or not ('assistance' = any (s.permissions)) then
    perform private.fail('SS422', 'That person isn''t authorised staff for this event');
  end if;
  update public.assistance_requests set assigned_staff_id = p_staff_membership, status = 'assigned' where id = p_request;
  perform private.log('assistance.assigned', 'assistance', p_request, ar.event_id, ar.organizer_id, ar.vendor_user_id, ar.status::text, 'assigned', null,
    jsonb_build_object('staff_membership_id', p_staff_membership));
  perform private.notify(s.user_id, 'assistance.assigned', 'assistance', p_request, ar.event_id, 'Help request assigned to you', left(ar.description, 200), '/staff/assistance/' || p_request, 'assist-assigned-' || p_request || '-' || p_staff_membership);
end $$;

create or replace function public.set_assistance_status(p_request uuid, p_status public.assistance_status) returns void
language plpgsql security definer set search_path = '' as $$
declare ar public.assistance_requests; is_owner boolean; is_staff boolean; allowed text[];
begin
  perform private.require_auth();
  select * into ar from public.assistance_requests where id = p_request for update;
  if ar.id is null then perform private.fail('SS404', 'Request not found'); end if;
  is_owner := private.can_operate_event(ar.event_id);
  is_staff := private.is_assigned_staff(p_request);
  if not (is_owner or is_staff) then perform private.fail('SS404', 'Request not found'); end if;
  allowed := case p_status
    when 'acknowledged' then array['new']
    when 'in_progress' then array['acknowledged', 'assigned']
    when 'resolved' then array['new', 'acknowledged', 'assigned', 'in_progress']
    when 'closed' then case when is_owner then array['resolved'] else array[]::text[] end
    else array[]::text[] end;
  if p_status = 'in_progress' and is_owner and ar.status = 'resolved' then allowed := array['resolved']; end if; -- reopen
  perform private.assert_state(ar.status::text, allowed, 'Help request');
  update public.assistance_requests set status = p_status where id = p_request;
  perform private.log('assistance.status', 'assistance', p_request, ar.event_id, ar.organizer_id, ar.vendor_user_id, ar.status::text, p_status::text);
  if p_status in ('acknowledged', 'in_progress', 'resolved') then
    perform private.notify(ar.vendor_user_id, 'assistance.status', 'assistance', p_request, ar.event_id,
      case p_status when 'resolved' then 'Your help request is resolved' when 'in_progress' then 'Someone is on your help request' else 'Your help request was seen' end,
      null, '/vendor/assistance/' || p_request, 'assist-status-' || p_request || '-' || p_status::text);
  end if;
end $$;

create or replace function public.post_assistance_message(p_request uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); ar public.assistance_requests; side text; mid uuid;
begin
  select * into ar from public.assistance_requests where id = p_request;
  if ar.id is null then perform private.fail('SS404', 'Request not found'); end if;
  if ar.vendor_user_id = uid then side := 'vendor';
  elsif private.can_operate_event(ar.event_id) or private.is_assigned_staff(p_request) then side := 'event_team';
  else perform private.fail('SS404', 'Request not found'); end if;
  if ar.status = 'closed' then perform private.fail('SS409', 'This request is closed'); end if;
  insert into public.assistance_messages (request_id, author_id, author_side, body) values (p_request, uid, side, trim(p_body)) returning id into mid;
  if side = 'event_team' then
    perform private.notify(ar.vendor_user_id, 'assistance.reply', 'assistance', p_request, ar.event_id, 'Reply from the event team', left(trim(p_body), 200), '/vendor/assistance/' || p_request, 'assist-msg-' || mid);
  else
    perform private.notify_organizer(ar.event_id, 'assistance.reply', 'assistance', p_request, 'Vendor replied on a help request', left(trim(p_body), 200), '/organizer/assistance/' || p_request, 'assist-msg-' || mid);
  end if;
  return mid;
end $$;

create or replace function public.add_assistance_internal_note(p_request uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); ar public.assistance_requests; nid uuid;
begin
  select * into ar from public.assistance_requests where id = p_request;
  if ar.id is null or not (private.can_operate_event(ar.event_id) or private.is_assigned_staff(p_request) or private.is_admin()) then
    perform private.fail('SS404', 'Request not found');
  end if;
  insert into public.assistance_internal_notes (request_id, author_id, body) values (p_request, uid, trim(p_body)) returning id into nid;
  -- Audit action prefixed internal.* so vendors never see it in their audit feed.
  perform private.log('internal.assistance_note', 'assistance', p_request, ar.event_id, ar.organizer_id, ar.vendor_user_id);
  return nid;
end $$;
