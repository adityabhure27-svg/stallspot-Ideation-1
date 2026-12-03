-- StallSpot · 0700a · storage buckets + policies

create or replace function private.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin return t::uuid; exception when others then return null; end $$;

-- ---------- buckets ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('event-media',            'event-media',            true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('event-layouts',          'event-layouts',          true,  10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('vendor-media',           'vendor-media',           true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('payment-evidence',       'payment-evidence',       false, 5242880,  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('assistance-attachments', 'assistance-attachments', false, 5242880,  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Path conventions (first folder is always the owning entity id; never trust client-chosen ownership):
--   event-media/{event_id}/…            event-layouts/{event_id}/…        vendor-media/{user_id}/…
--   payment-evidence/{booking_id}/…     assistance-attachments/{event_id}/{vendor_user_id}/…

create policy "event media: organizer writes" on storage.objects for insert to authenticated
  with check (bucket_id in ('event-media', 'event-layouts') and private.can_operate_event(private.try_uuid((storage.foldername(name))[1])));
create policy "event media: organizer updates" on storage.objects for update to authenticated
  using (bucket_id in ('event-media', 'event-layouts') and private.can_operate_event(private.try_uuid((storage.foldername(name))[1])));
create policy "event media: organizer deletes" on storage.objects for delete to authenticated
  using (bucket_id in ('event-media', 'event-layouts') and private.can_operate_event(private.try_uuid((storage.foldername(name))[1])));

create policy "vendor media: own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'vendor-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "vendor media: own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'vendor-media' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "payment evidence: vendor uploads to own awaiting booking" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-evidence' and exists (
    select 1 from public.bookings b where b.id = private.try_uuid((storage.foldername(name))[1])
      and b.vendor_user_id = auth.uid() and b.status = 'awaiting_payment'));
create policy "payment evidence: authorised read" on storage.objects for select to authenticated
  using (bucket_id = 'payment-evidence' and exists (
    select 1 from public.bookings b where b.id = private.try_uuid((storage.foldername(name))[1])
      and (b.vendor_user_id = auth.uid() or private.owns_event(b.event_id) or private.staff_has(b.event_id, 'verify_payment') or private.is_admin())));

create policy "assistance attachments: vendor uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'assistance-attachments' and (storage.foldername(name))[2] = auth.uid()::text
              and exists (select 1 from public.bookings b where b.event_id = private.try_uuid((storage.foldername(name))[1])
                          and b.vendor_user_id = auth.uid() and b.status = 'confirmed'));
create policy "assistance attachments: authorised read" on storage.objects for select to authenticated
  using (bucket_id = 'assistance-attachments' and (
    (storage.foldername(name))[2] = auth.uid()::text
    or private.owns_event(private.try_uuid((storage.foldername(name))[1]))
    or private.is_admin()
    or exists (select 1 from public.assistance_requests ar where ar.attachment_path = name and private.is_assigned_staff(ar.id))));

