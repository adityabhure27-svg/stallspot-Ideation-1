-- StallSpot · 2000 · hardening from the 10 Dec audit. Additive: no data changes, no behaviour change for honest use.
--  1. Table privileges: anon and signed-in users no longer hold TRUNCATE, TRIGGER or REFERENCES on StallSpot tables
--     (TRUNCATE ignores row-level security; the API never needs these).
--  2. Organizers can only edit the profile fields the app edits. Review fields (status_reason, reviewed_by,
--     reviewed_at) can no longer be written by the organizer themselves.
--  3. Internal helper functions that only triggers or admin RPCs call can't be executed directly by users.
--  4. One payment reference (UTR) can back only one booking: the same UTR can't be submitted for a second booking
--     while it is pending or verified elsewhere.
--  5. The public vendor-media bucket is unused by the app (empty on Dev), so it stops taking uploads; anyone signed in
--     could otherwise host images there. The bucket itself is queued for removal (owner decision); Gifting can reuse it.

-- 1 ---------------------------------------------------------------------------------------------------------------
do $$ declare t record; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname not like 'buzz%' loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t.relname);
  end loop;
end $$;

-- 2 ---------------------------------------------------------------------------------------------------------------
revoke insert, update on public.organizer_profiles from authenticated;
grant update (display_name, city, host_type, updated_at) on public.organizer_profiles to authenticated;
revoke insert, update on public.organizer_private_details from authenticated;
grant update (legal_name, contact_phone, contact_email, gst_number, updated_at) on public.organizer_private_details to authenticated;

-- 3 ---------------------------------------------------------------------------------------------------------------
revoke execute on function private.activate_plan_order(uuid, uuid, text), private.scrub_auth_user(uuid),
  private.alert_vendors_on_publish(), private.close_open_on_event_cancel(), private.events_geo_link(),
  private.profile_geo_link(), private.events_publish_guard(), private.refuse_after_event_end(),
  private.promote_meetup_waitlist(), private.notify_meetup_cancel(), private.events_meetup_defaults(), private.events_original_guard()
  from public, anon, authenticated;

-- 4 ---------------------------------------------------------------------------------------------------------------
create unique index payment_reference_once on public.payment_evidence (lower(trim(reference))) where status in ('submitted', 'verified');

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
  if exists (select 1 from public.payment_evidence where lower(trim(reference)) = lower(trim(p_reference)) and status in ('submitted', 'verified')) then
    perform private.fail('SS409', 'This payment reference is already used for another booking. Check the UTR number from your UPI app.');
  end if;
  insert into public.payment_evidence (booking_id, vendor_user_id, reference, amount_paid, storage_path)
  values (p_booking, uid, trim(p_reference), p_amount, p_storage_path) returning id into pid;
  update public.bookings set status = 'payment_submitted' where id = p_booking;
  perform private.log('payment.submitted', 'payment_evidence', pid, b.event_id, b.organizer_id, uid, 'awaiting_payment', 'payment_submitted');
  perform private.notify_organizer(b.event_id, 'payment.submitted', 'payment_evidence', pid, 'Payment evidence to verify', 'Ref ' || trim(p_reference), '/organizer/bookings/' || p_booking, 'pay-sub-' || pid);
  return pid;
end $$;

-- 5 ---------------------------------------------------------------------------------------------------------------
drop policy if exists "vendor media: own folder" on storage.objects;
