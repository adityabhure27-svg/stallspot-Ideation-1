-- StallSpot · 0100 · core types, identity, memberships, settings, audit
-- One identity (auth.users) → profile → role memberships (vendor / organizer / admin).
-- Workspace switching is a UI context; every RPC re-checks real membership.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------- enums ----------
create type public.membership_role   as enum ('vendor', 'organizer', 'admin');
create type public.membership_status as enum ('pending', 'active', 'rejected', 'suspended', 'revoked');
create type public.organizer_status  as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.event_status      as enum ('draft', 'published', 'registration_closed', 'ongoing', 'completed', 'cancelled', 'archived');
create type public.event_mode        as enum ('lead_generation', 'website_booking', 'combined');
create type public.stall_presentation as enum ('individual_records', 'layout_with_list');
create type public.stall_base_status as enum ('available', 'unavailable');
create type public.lead_type         as enum ('enquiry', 'callback');
create type public.lead_status       as enum ('new', 'contacted', 'follow_up_required', 'converted', 'not_proceeding', 'closed');
create type public.request_status    as enum ('requested', 'under_review', 'more_info_required', 'approved', 'rejected', 'withdrawn', 'expired');
create type public.allocation_status as enum ('proposed', 'accepted', 'declined', 'expired', 'cancelled');
create type public.booking_status    as enum ('awaiting_payment', 'payment_submitted', 'confirmed', 'cancelled', 'expired');
create type public.payment_status    as enum ('submitted', 'verified', 'rejected', 'resubmission_requested');
create type public.assistance_status as enum ('new', 'acknowledged', 'assigned', 'in_progress', 'resolved', 'closed');
create type public.assistance_urgency as enum ('normal', 'urgent');
create type public.subscription_status as enum ('pending_payment', 'active', 'expired', 'suspended', 'cancelled');

-- ---------- updated_at helper ----------
create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ---------- error helper (stable, client-mappable codes) ----------
-- SS401 unauthenticated · SS403 forbidden · SS404 not found · SS409 conflict · SS422 invalid · SS429 rate limited
create or replace function private.fail(code text, msg text) returns void
language plpgsql set search_path = '' as $$
begin raise exception '%: %', code, msg using errcode = 'P0001', hint = code; end $$;

-- ---------- profiles ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  phone       text check (char_length(phone) <= 20),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function private.touch_updated_at();

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), new.phone)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();

-- ---------- vendor & organizer profiles ----------
create table public.vendor_profiles (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 2 and 120),
  category      text check (char_length(category) <= 60),
  city          text check (char_length(city) <= 60),
  description   text check (char_length(description) <= 2000),
  contact_phone text check (char_length(contact_phone) <= 20),
  instagram     text check (char_length(instagram) <= 100),
  website       text check (char_length(website) <= 200),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create trigger vendor_profiles_touch before update on public.vendor_profiles for each row execute function private.touch_updated_at();

create table public.organizer_profiles (
  id             uuid primary key default gen_random_uuid(),
  owner_user_id  uuid not null unique references public.profiles(id) on delete restrict,
  display_name   text not null check (char_length(display_name) between 2 and 120),
  city           text check (char_length(city) <= 60),
  status         public.organizer_status not null default 'pending',
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger organizer_profiles_touch before update on public.organizer_profiles for each row execute function private.touch_updated_at();

-- Business/contact details are private (owner + admin only), so the public row above can be listed safely.
create table public.organizer_private_details (
  organizer_id   uuid primary key references public.organizer_profiles(id) on delete cascade,
  legal_name     text check (char_length(legal_name) <= 160),
  contact_phone  text check (char_length(contact_phone) <= 20),
  contact_email  text check (char_length(contact_email) <= 160),
  gst_number     text check (char_length(gst_number) <= 20),
  status_reason  text check (char_length(status_reason) <= 500),
  reviewed_by    uuid references public.profiles(id),
  updated_at     timestamptz not null default now()
);

-- ---------- memberships ----------
create table public.user_role_memberships (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  role         public.membership_role not null,
  organizer_id uuid references public.organizer_profiles(id) on delete cascade,
  status       public.membership_status not null default 'active',
  granted_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, role),
  check ((role = 'organizer') = (organizer_id is not null))
);
create trigger urm_touch before update on public.user_role_memberships for each row execute function private.touch_updated_at();

-- Staff: scoped to an organizer, optionally a single event; least-privilege permission list.
create table public.organizer_staff_memberships (
  id           uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.organizer_profiles(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  event_id     uuid, -- FK added after events table exists; null = all events of organizer
  display_label text check (char_length(display_label) <= 80),
  permissions  text[] not null default array['assistance']::text[]
               check (permissions <@ array['assistance', 'leads', 'bookings_view', 'allocate', 'verify_payment']::text[]),
  status       public.membership_status not null default 'active',
  created_by   uuid references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index staff_unique_scope on public.organizer_staff_memberships (organizer_id, user_id, coalesce(event_id, '00000000-0000-0000-0000-000000000000'::uuid));
create trigger staff_touch before update on public.organizer_staff_memberships for each row execute function private.touch_updated_at();

-- ---------- platform settings (admin-configurable) ----------
create table public.platform_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now()
);
insert into public.platform_settings (key, value, description) values
  ('organizer_approval_required', 'true', 'Organizers must be approved by admin before publishing events.'),
  ('require_active_subscription_to_publish', 'true', 'Publishing an event needs an active subscription with remaining event quota.'),
  ('max_submissions_per_hour', '20', 'Per-user cap on leads, booking requests and help requests per hour.');

-- ---------- audit + unified state history ----------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles(id),
  actor_role   text,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  event_id     uuid,
  organizer_id uuid,
  vendor_user_id uuid,
  from_state   text,
  to_state     text,
  reason       text,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_event_idx on public.audit_logs (event_id, created_at desc);
create index audit_logs_org_idx on public.audit_logs (organizer_id, created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_vendor_idx on public.audit_logs (vendor_user_id, created_at desc);

-- ---------- membership helpers (security definer, stable) ----------
create or replace function private.is_admin(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_role_memberships m
                 where m.user_id = uid and m.role = 'admin' and m.status = 'active')
$$;

create or replace function private.is_vendor(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_role_memberships m
                 where m.user_id = uid and m.role = 'vendor' and m.status = 'active')
$$;

-- Organizer owner (any status) — used for reading own data.
create or replace function private.owns_organizer(org uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizer_profiles o
                 join public.user_role_memberships m on m.user_id = o.owner_user_id and m.role = 'organizer' and m.organizer_id = o.id
                 where o.id = org and o.owner_user_id = uid and m.status in ('active', 'pending'))
$$;

-- Organizer owner who may operate (not suspended / rejected).
create or replace function private.can_operate_organizer(org uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizer_profiles o
                 join public.user_role_memberships m on m.user_id = o.owner_user_id and m.role = 'organizer' and m.organizer_id = o.id
                 where o.id = org and o.owner_user_id = uid
                   and o.status in ('pending', 'approved') and m.status in ('active', 'pending'))
$$;

create or replace function private.log(
  p_action text, p_entity_type text, p_entity_id uuid,
  p_event_id uuid default null, p_organizer_id uuid default null, p_vendor uuid default null,
  p_from text default null, p_to text default null, p_reason text default null, p_meta jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, event_id, organizer_id, vendor_user_id, from_state, to_state, reason, metadata)
  values (auth.uid(), case when private.is_admin() then 'admin' else 'user' end,
          p_action, p_entity_type, p_entity_id, p_event_id, p_organizer_id, p_vendor, p_from, p_to, left(p_reason, 1000), coalesce(p_meta, '{}'::jsonb));
end $$;

create or replace function private.require_auth() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then perform private.fail('SS401', 'Sign in required'); end if;
  return uid;
end $$;

create or replace function private.setting_bool(k text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::boolean from public.platform_settings where key = k), true)
$$;
create or replace function private.setting_int(k text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::int from public.platform_settings where key = k), 20)
$$;

grant usage on schema private to authenticated, anon;
grant execute on all functions in schema private to authenticated, anon;
