-- StallSpot · 1500 · legal compliance (IT Rules 2021, DPDP Act 2023, Consumer Protection E-Commerce Rules 2020,
-- Google Play / Apple account deletion). Additive: no existing data is changed or removed.
--  1. Legal details (entity, Grievance Officer, GST status) kept in platform_settings so admins can fill them in.
--  2. Terms + Privacy acceptance with an 18+ confirmation, stored with version and time (also captured at sign-up).
--  3. Events: organizer cancellation & refund terms and a permissions declaration, required when an organizer publishes.
--  4. Seller (organizer) details shown to vendors on event pages, as the E-Commerce Rules require.
--  5. Reports and grievances with ticket numbers, admin acknowledgement and resolution times.
--  6. "Download my data" and "Delete my account" (personal data removed; booking and payment records kept, anonymised).
--  7. Optional FSSAI number on vendor profiles.

insert into public.platform_settings (key, value, description) values
  ('legal', '{"version": "2026-12-08", "entity_name": null, "entity_type": null, "address": null, "city": "Pune", "email": null, "phone": null,
     "grievance_officer": null, "grievance_designation": "Grievance Officer", "grievance_email": null, "grievance_phone": null,
     "gst_registered": false, "gstin": null}',
   'Who runs StallSpot, the Grievance Officer, GST status and the current Terms/Privacy version (shown on legal pages).')
on conflict (key) do nothing;

create or replace function public.get_legal_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.platform_settings where key = 'legal'
$$;
create or replace function private.legal_version() returns text
language sql stable security definer set search_path = '' as $$
  select value ->> 'version' from public.platform_settings where key = 'legal'
$$;

-- ---------- 2. acceptance of Terms + Privacy ----------
create table public.legal_acceptances (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  version        text not null check (char_length(version) between 4 and 20),
  age_confirmed  boolean not null,
  source         text not null default 'app' check (source in ('signup', 'app')),
  accepted_at    timestamptz not null default now(),
  unique (user_id, version)
);
alter table public.legal_acceptances enable row level security;
create policy legal_acceptances_read on public.legal_acceptances for select to authenticated using (user_id = auth.uid() or private.is_admin());
revoke all on public.legal_acceptances from anon, authenticated;
grant select on public.legal_acceptances to authenticated;

create or replace function public.accept_legal(p_version text, p_age_confirmed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth();
begin
  if p_version is distinct from private.legal_version() then perform private.fail('SS409', 'Our terms were just updated. Reload the page and try again.'); end if;
  if not coalesce(p_age_confirmed, false) then perform private.fail('SS422', 'StallSpot is for people aged 18 or over'); end if;
  insert into public.legal_acceptances (user_id, version, age_confirmed) values (uid, p_version, true) on conflict (user_id, version) do nothing;
end $$;

create or replace function public.my_legal_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('version', private.legal_version(),
    'accepted', exists (select 1 from public.legal_acceptances where user_id = auth.uid() and version = private.legal_version()))
$$;

-- Sign-up records acceptance even when email confirmation means there is no session yet.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), new.phone)
  on conflict (id) do nothing;
  if new.raw_user_meta_data ->> 'legal_version' is not null and (new.raw_user_meta_data ->> 'age_confirmed')::boolean is true then
    insert into public.legal_acceptances (user_id, version, age_confirmed, source)
    values (new.id, left(new.raw_user_meta_data ->> 'legal_version', 20), true, 'signup') on conflict (user_id, version) do nothing;
  end if;
  return new;
end $$;

-- ---------- 3. organizer terms and declaration on events ----------
alter table public.events
  add column cancellation_policy text check (char_length(cancellation_policy) <= 2000),
  add column compliance_declared_at timestamptz,
  add column compliance_declared_by uuid references public.profiles(id);

create or replace function public.declare_event_compliance(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); e public.events;
begin
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.owns_organizer(e.organizer_id) then perform private.fail('SS404', 'Event not found'); end if;
  update public.events set compliance_declared_at = now(), compliance_declared_by = uid where id = p_event;
  perform private.log('event.compliance_declared', 'event', p_event, p_event, e.organizer_id, null, null, null, null, '{}'::jsonb);
end $$;

create or replace function public.set_event_cancellation_policy(p_event uuid, p_policy text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  update public.events set cancellation_policy = nullif(trim(p_policy), '') where id = p_event;
end $$;

-- Applies to organizers publishing from the app (a signed-in user). Seeds and migrations run without a user.
create or replace function private.events_publish_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'draft' and new.status = 'published' and auth.uid() is not null then
    if new.compliance_declared_at is null then
      perform private.fail('SS422', 'Confirm you have the permissions this event needs before publishing');
    end if;
    if new.operating_mode in ('website_booking', 'combined') and coalesce(trim(new.cancellation_policy), '') = '' then
      perform private.fail('SS422', 'Add your cancellation and refund terms before publishing');
    end if;
  end if;
  return new;
end $$;
create trigger events_publish_guard before update of status on public.events for each row execute function private.events_publish_guard();

-- ---------- 4. seller details for vendors ----------
create or replace function public.event_seller(p_event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('display_name', o.display_name, 'host_type', o.host_type, 'city', o.city,
    'legal_name', d.legal_name, 'contact_email', d.contact_email, 'contact_phone', d.contact_phone,
    'gst_registered', d.gst_number is not null and d.gst_number <> '', 'since', o.created_at)
  from public.events e join public.organizer_profiles o on o.id = e.organizer_id
  left join public.organizer_private_details d on d.organizer_id = o.id
  where e.id = p_event and private.is_public_event(e.id)
$$;

-- ---------- 5. reports and grievances ----------
create type public.report_status as enum ('open', 'acknowledged', 'resolved', 'dismissed');
create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  ticket           text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  kind             text not null check (kind in ('event', 'grievance', 'privacy', 'other')),
  event_id         uuid references public.events(id) on delete set null,
  reason           text not null check (char_length(reason) between 2 and 80),
  message          text not null check (char_length(message) between 10 and 2000),
  reporter_id      uuid references public.profiles(id) on delete set null,
  reporter_name    text check (char_length(reporter_name) <= 120),
  reporter_contact text check (char_length(reporter_contact) <= 160),
  status           public.report_status not null default 'open',
  acknowledged_at  timestamptz,
  resolved_at      timestamptz,
  resolution       text check (char_length(resolution) <= 2000),
  handled_by       uuid references public.profiles(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger reports_touch before update on public.reports for each row execute function private.touch_updated_at();
create index reports_status_idx on public.reports (status, created_at);
alter table public.reports enable row level security;
create policy reports_read on public.reports for select to authenticated using (private.is_admin() or reporter_id = auth.uid());
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;

create or replace function public.submit_report(p_kind text, p_event uuid, p_reason text, p_message text,
  p_name text default null, p_contact text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r public.reports; a record; recent int;
begin
  if uid is null and coalesce(char_length(trim(p_contact)), 0) < 5 then
    perform private.fail('SS422', 'Add an email or phone number so we can reply');
  end if;
  select count(*) into recent from public.reports
    where created_at > now() - interval '1 hour' and ((uid is not null and reporter_id = uid) or (uid is null and lower(reporter_contact) = lower(trim(p_contact))));
  if recent >= 5 then perform private.fail('SS429', 'Too many reports in the last hour. Please try again later.'); end if;
  if p_event is not null and not private.is_public_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  insert into public.reports (kind, event_id, reason, message, reporter_id, reporter_name, reporter_contact)
  values (p_kind, p_event, trim(p_reason), trim(p_message), uid, nullif(trim(p_name), ''), nullif(trim(p_contact), ''))
  returning * into r;
  perform private.log('report.submitted', 'report', r.id, p_event, null, null, null, 'open', null, jsonb_build_object('ticket', r.ticket, 'kind', p_kind));
  for a in select m.user_id from public.user_role_memberships m where m.role = 'admin' and m.status = 'active' loop
    perform private.notify(a.user_id, 'report.new', 'report', r.id, p_event, 'New ' || case p_kind when 'event' then 'event report' else p_kind end || ' · ' || r.ticket,
      left(r.reason || ': ' || r.message, 200), '/admin/reports', 'report-' || r.id);
  end loop;
  return r.ticket;
end $$;

create or replace function public.admin_update_report(p_report uuid, p_status public.report_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); r public.reports;
begin
  select * into r from public.reports where id = p_report for update;
  if r.id is null then perform private.fail('SS404', 'Report not found'); end if;
  if p_status in ('resolved', 'dismissed') and coalesce(trim(p_note), '') = '' then perform private.fail('SS422', 'Write what was done, for the person who reported it'); end if;
  update public.reports set status = p_status, handled_by = uid,
    acknowledged_at = coalesce(acknowledged_at, now()),
    resolved_at = case when p_status in ('resolved', 'dismissed') then now() else null end,
    resolution = coalesce(nullif(trim(p_note), ''), resolution)
  where id = p_report;
  perform private.log('report.' || p_status::text, 'report', r.id, r.event_id, null, null, r.status::text, p_status::text, p_note, jsonb_build_object('ticket', r.ticket));
  if r.reporter_id is not null then
    perform private.notify(r.reporter_id, 'report.update', 'report', r.id, r.event_id, 'Your report ' || r.ticket || ': ' || p_status::text,
      coalesce(nullif(trim(p_note), ''), 'We have received it and are looking into it.'), '/legal/grievance', 'report-' || r.id || '-' || p_status::text);
  end if;
end $$;

-- ---------- 6. data rights ----------
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); oid uuid;
begin
  select id into oid from public.organizer_profiles where owner_user_id = uid;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at) from auth.users u where u.id = uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('role', role, 'status', status)), '[]') from public.user_role_memberships where user_id = uid),
    'legal_acceptances', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.legal_acceptances x where x.user_id = uid),
    'vendor_profile', (select to_jsonb(v) from public.vendor_profiles v where v.user_id = uid),
    'stall_alerts', (select to_jsonb(a) from public.vendor_alerts a where a.user_id = uid),
    'saved_events', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from public.saved_events s where s.user_id = uid),
    'enquiries_and_callbacks', (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from public.vendor_leads l where l.vendor_user_id = uid),
    'stall_requests', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.booking_requests r where r.vendor_user_id = uid),
    'bookings', (select coalesce(jsonb_agg(to_jsonb(b)), '[]') from public.bookings b where b.vendor_user_id = uid),
    'payment_proofs', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from public.payment_evidence e where e.vendor_user_id = uid),
    'help_requests', (select coalesce(jsonb_agg(to_jsonb(h)), '[]') from public.assistance_requests h where h.vendor_user_id = uid),
    'reports', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.reports r where r.reporter_id = uid),
    'organizer_profile', (select to_jsonb(o) from public.organizer_profiles o where o.id = oid),
    'organizer_business_details', (select to_jsonb(d) from public.organizer_private_details d where d.organizer_id = oid),
    'organizer_events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'status', e.status, 'starts_at', e.starts_at)), '[]') from public.events e where e.organizer_id = oid),
    'plan_orders', (select coalesce(jsonb_agg(to_jsonb(o2)), '[]') from public.plan_orders o2 where o2.organizer_id = oid),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('title', n.title, 'body', n.body, 'created_at', n.created_at)), '[]') from public.notifications n where n.recipient_id = uid)
  );
end $$;

-- Removes personal data and blocks sign-in. Booking, payment and plan records stay (anonymised) because organizers
-- and tax law need them; the Privacy Policy says so.
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); oid uuid; has_plans boolean;
begin
  if p_confirm is distinct from 'DELETE' then perform private.fail('SS422', 'Type DELETE to confirm'); end if;
  select id into oid from public.organizer_profiles where owner_user_id = uid;
  if oid is not null and exists (select 1 from public.events where organizer_id = oid and status in ('published', 'registration_closed', 'ongoing') and coalesce(ends_at, now()) > now()) then
    perform private.fail('SS409', 'You have upcoming events. Cancel or finish them before deleting your account.');
  end if;
  if exists (select 1 from public.bookings b where b.vendor_user_id = uid and b.status = 'confirmed'
             and exists (select 1 from public.events e where e.id = b.event_id and coalesce(e.ends_at, now()) > now())) then
    perform private.fail('SS409', 'You have confirmed stalls at upcoming events. Cancel them with the organizer first.');
  end if;
  update public.profiles set full_name = 'Deleted user', phone = null, avatar_url = null where id = uid;
  update public.vendor_profiles set business_name = 'Deleted vendor', category = null, city = null, description = null,
    contact_phone = null, instagram = null, website = null, fssai_number = null where user_id = uid;
  delete from public.vendor_alerts where user_id = uid;
  delete from public.saved_events where user_id = uid;
  delete from public.notifications where recipient_id = uid;
  update public.reports set reporter_name = null, reporter_contact = null where reporter_id = uid;
  update public.user_role_memberships set status = 'revoked' where user_id = uid;
  if oid is not null then
    has_plans := exists (select 1 from public.plan_orders where organizer_id = oid and status = 'active');
    update public.organizer_profiles set display_name = 'Deleted organizer', status = 'suspended' where id = oid;
    -- invoices for paid plans keep the legal name and GSTIN (tax records); contact details go
    update public.organizer_private_details set contact_phone = null, contact_email = null,
      legal_name = case when has_plans then legal_name else null end, gst_number = case when has_plans then gst_number else null end
    where organizer_id = oid;
  end if;
  update auth.users set email = 'deleted-' || uid || '@deleted.stallspot.invalid', phone = null, raw_user_meta_data = '{}'::jsonb where id = uid;
  perform private.scrub_auth_user(uid);
  perform private.log('account.deleted', 'profile', uid, null, oid, null, null, null, null, '{}'::jsonb);
end $$;

-- Ends sessions and blocks sign-in on hosted Supabase; a no-op where those auth objects don't exist (local tests).
create or replace function private.scrub_auth_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using p_user; end if;
  if to_regclass('auth.identities') is not null then execute 'delete from auth.identities where user_id = $1' using p_user; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'banned_until') then
    execute 'update auth.users set banned_until = ''infinity''::timestamptz, encrypted_password = '''' where id = $1' using p_user;
  end if;
end $$;

-- ---------- 7. FSSAI ----------
alter table public.vendor_profiles add column fssai_number text check (fssai_number ~ '^[0-9]{14}$');

-- ---------- grants ----------
revoke execute on function public.get_legal_info(), public.event_seller(uuid), public.submit_report(text, uuid, text, text, text, text) from public;
grant execute on function public.get_legal_info(), public.event_seller(uuid), public.submit_report(text, uuid, text, text, text, text) to anon, authenticated;
revoke execute on function public.accept_legal(text, boolean), public.my_legal_status(), public.declare_event_compliance(uuid), public.set_event_cancellation_policy(uuid, text),
  public.admin_update_report(uuid, public.report_status, text), public.export_my_data(), public.delete_my_account(text) from public, anon;
grant execute on function public.accept_legal(text, boolean), public.my_legal_status(), public.declare_event_compliance(uuid), public.set_event_cancellation_policy(uuid, text),
  public.admin_update_report(uuid, public.report_status, text), public.export_my_data(), public.delete_my_account(text) to authenticated;
