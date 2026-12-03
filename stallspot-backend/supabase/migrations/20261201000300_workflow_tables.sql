-- StallSpot · 0300 · leads, booking requests, allocations, bookings, payment evidence, assistance, notifications
-- Separate state machines; never one collapsed status field.

-- ---------- leads (enquiry / callback) ----------
create table public.vendor_leads (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events(id) on delete cascade,
  organizer_id     uuid not null references public.organizer_profiles(id), -- derived from event server-side
  vendor_user_id   uuid not null references public.profiles(id) on delete cascade,
  lead_type        public.lead_type not null,
  message          text check (char_length(message) <= 2000),
  callback_window  text check (char_length(callback_window) <= 60),
  status           public.lead_status not null default 'new',
  vendor_reply     text check (char_length(vendor_reply) <= 2000),   -- organizer → vendor, vendor-visible
  idempotency_key  text check (char_length(idempotency_key) <= 80),
  source           text not null default 'web' check (source in ('web', 'mobile')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (vendor_user_id, idempotency_key)
);
create index leads_inbox_idx on public.vendor_leads (organizer_id, event_id, status, created_at desc);
create index leads_vendor_idx on public.vendor_leads (vendor_user_id, created_at desc);
create trigger leads_touch before update on public.vendor_leads for each row execute function private.touch_updated_at();

-- Organizer-private follow-up notes live in their own table so row-level policies can hide them from vendors.
create table public.lead_internal_notes (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.vendor_leads(id) on delete cascade,
  author_id   uuid not null references public.profiles(id),
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index lead_notes_idx on public.lead_internal_notes (lead_id, created_at);

-- ---------- booking / reservation requests ----------
create table public.booking_requests (
  id                 uuid primary key default gen_random_uuid(),
  event_id           uuid not null references public.events(id) on delete cascade,
  organizer_id       uuid not null references public.organizer_profiles(id),
  vendor_user_id     uuid not null references public.profiles(id) on delete cascade,
  category_id        uuid references public.event_categories(id) on delete set null,
  preferred_stall_id uuid references public.event_stalls(id) on delete set null, -- a preference, never a reservation
  needs_power        boolean not null default false,
  space_needs        text check (char_length(space_needs) <= 200),
  notes              text check (char_length(notes) <= 2000),
  status             public.request_status not null default 'requested',
  status_reason      text check (char_length(status_reason) <= 1000), -- vendor-visible reason (info request / rejection)
  idempotency_key    text check (char_length(idempotency_key) <= 80),
  source             text not null default 'web' check (source in ('web', 'mobile')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (vendor_user_id, idempotency_key)
);
create unique index one_open_request_per_vendor_event on public.booking_requests (event_id, vendor_user_id)
  where status in ('requested', 'under_review', 'more_info_required', 'approved');
create index requests_inbox_idx on public.booking_requests (organizer_id, event_id, status, created_at desc);
create trigger requests_touch before update on public.booking_requests for each row execute function private.touch_updated_at();

-- ---------- allocation proposals ----------
create table public.allocation_proposals (
  id               uuid primary key default gen_random_uuid(),
  request_id       uuid not null references public.booking_requests(id) on delete cascade,
  event_id         uuid not null references public.events(id) on delete cascade,
  stall_id         uuid not null,
  vendor_user_id   uuid not null references public.profiles(id) on delete cascade,
  price_amount     numeric(12, 2) check (price_amount is null or price_amount >= 0),
  status           public.allocation_status not null default 'proposed',
  expires_at       timestamptz, -- only when the event configures a hold
  organizer_message text check (char_length(organizer_message) <= 1000),
  proposed_by      uuid references public.profiles(id),
  responded_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (stall_id, event_id) references public.event_stalls(id, event_id) on delete restrict
);
-- THE double-allocation guard: one live proposal/acceptance per stall, enforced by the database.
create unique index one_active_allocation_per_stall on public.allocation_proposals (stall_id) where status in ('proposed', 'accepted');
create unique index one_live_proposal_per_request on public.allocation_proposals (request_id) where status in ('proposed', 'accepted');
create trigger alloc_touch before update on public.allocation_proposals for each row execute function private.touch_updated_at();

-- ---------- bookings ----------
create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  reference         text not null unique default ('SS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  allocation_id     uuid not null unique references public.allocation_proposals(id),
  request_id        uuid not null references public.booking_requests(id),
  event_id          uuid not null references public.events(id) on delete restrict,
  organizer_id      uuid not null references public.organizer_profiles(id),
  stall_id          uuid not null,
  vendor_user_id    uuid not null references public.profiles(id),
  amount_due        numeric(12, 2),
  currency          text not null default 'INR',
  status            public.booking_status not null default 'awaiting_payment',
  confirmed_at      timestamptz,
  confirmed_by      uuid references public.profiles(id),
  cancelled_reason  text check (char_length(cancelled_reason) <= 1000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (stall_id, event_id) references public.event_stalls(id, event_id) on delete restrict
);
create unique index one_active_booking_per_stall on public.bookings (stall_id) where status in ('awaiting_payment', 'payment_submitted', 'confirmed');
create index bookings_org_idx on public.bookings (organizer_id, event_id, status);
create index bookings_vendor_idx on public.bookings (vendor_user_id, created_at desc);
create trigger bookings_touch before update on public.bookings for each row execute function private.touch_updated_at();

-- ---------- payment evidence ----------
create table public.payment_evidence (
  id              uuid primary key default gen_random_uuid(),
  booking_id      uuid not null references public.bookings(id) on delete cascade,
  vendor_user_id  uuid not null references public.profiles(id),
  reference       text not null check (char_length(reference) between 4 and 60),
  amount_paid     numeric(12, 2) check (amount_paid is null or amount_paid >= 0),
  storage_path    text check (char_length(storage_path) <= 400), -- private bucket path, optional
  status          public.payment_status not null default 'submitted',
  review_reason   text check (char_length(review_reason) <= 1000),
  reviewed_by     uuid references public.profiles(id),
  reviewed_at     timestamptz,
  created_at      timestamptz not null default now()
);
create unique index one_pending_evidence_per_booking on public.payment_evidence (booking_id) where status = 'submitted';
create unique index one_verified_evidence_per_booking on public.payment_evidence (booking_id) where status = 'verified';

-- Confirmed requires verified evidence — enforced in the database, regardless of caller.
create or replace function private.guard_booking_confirmation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'confirmed' and (old.status is distinct from 'confirmed') then
    if not exists (select 1 from public.payment_evidence pe where pe.booking_id = new.id and pe.status = 'verified') then
      raise exception 'SS409: Booking cannot be confirmed without verified payment evidence' using errcode = 'P0001', hint = 'SS409';
    end if;
    if not exists (select 1 from public.allocation_proposals a where a.id = new.allocation_id and a.status = 'accepted') then
      raise exception 'SS409: Booking cannot be confirmed without an accepted allocation' using errcode = 'P0001', hint = 'SS409';
    end if;
  end if;
  return new;
end $$;
create trigger bookings_confirm_guard before update on public.bookings for each row execute function private.guard_booking_confirmation();

-- ---------- event-day assistance ----------
create table public.assistance_requests (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events(id) on delete cascade,
  organizer_id     uuid not null references public.organizer_profiles(id),
  vendor_user_id   uuid not null references public.profiles(id) on delete cascade,
  booking_id       uuid references public.bookings(id),
  stall_id         uuid references public.event_stalls(id),
  category         text not null check (category in ('water', 'electricity', 'stall_setup', 'infrastructure', 'cleaning', 'security', 'event_rules', 'supplies', 'other')),
  urgency          public.assistance_urgency not null default 'normal',
  description      text not null check (char_length(description) between 3 and 1000),
  attachment_path  text check (char_length(attachment_path) <= 400),
  status           public.assistance_status not null default 'new',
  assigned_staff_id uuid references public.organizer_staff_memberships(id) on delete set null,
  idempotency_key  text check (char_length(idempotency_key) <= 80),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (vendor_user_id, idempotency_key)
);
create index assistance_inbox_idx on public.assistance_requests (organizer_id, event_id, status, created_at desc);
create index assistance_staff_idx on public.assistance_requests (assigned_staff_id, status);
create trigger assistance_touch before update on public.assistance_requests for each row execute function private.touch_updated_at();

-- Vendor-visible replies.
create table public.assistance_messages (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.assistance_requests(id) on delete cascade,
  author_id   uuid not null references public.profiles(id),
  author_side text not null check (author_side in ('vendor', 'event_team')),
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index assistance_messages_req_idx on public.assistance_messages (request_id, created_at);

-- Private notes: separate table, separate policy. Never returned to vendors.
create table public.assistance_internal_notes (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.assistance_requests(id) on delete cascade,
  author_id   uuid not null references public.profiles(id),
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index assistance_notes_req_idx on public.assistance_internal_notes (request_id, created_at);

-- ---------- notifications ----------
create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  kind         text not null,
  entity_type  text not null,
  entity_id    uuid,
  event_id     uuid references public.events(id) on delete cascade,
  title        text not null check (char_length(title) <= 160),
  body         text check (char_length(body) <= 500),
  deep_link    text check (char_length(deep_link) <= 300),
  dedupe_key   text not null,
  read_at      timestamptz,
  created_at   timestamptz not null default now(),
  unique (recipient_id, dedupe_key)
);
create index notifications_inbox_idx on public.notifications (recipient_id, read_at, created_at desc);

create or replace function private.notify(
  p_recipient uuid, p_kind text, p_entity_type text, p_entity_id uuid, p_event uuid,
  p_title text, p_body text, p_link text, p_dedupe text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_recipient is null then return; end if;
  insert into public.notifications (recipient_id, kind, entity_type, entity_id, event_id, title, body, deep_link, dedupe_key)
  values (p_recipient, p_kind, p_entity_type, p_entity_id, p_event, left(p_title, 160), left(p_body, 500), p_link, p_dedupe)
  on conflict (recipient_id, dedupe_key) do nothing;
end $$;

-- Notify organizer owner (the event's organizer, derived server-side).
create or replace function private.notify_organizer(
  p_event uuid, p_kind text, p_entity_type text, p_entity_id uuid, p_title text, p_body text, p_link text, p_dedupe text
) returns void language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  select o.owner_user_id into owner from public.events e join public.organizer_profiles o on o.id = e.organizer_id where e.id = p_event;
  perform private.notify(owner, p_kind, p_entity_type, p_entity_id, p_event, p_title, p_body, p_link, p_dedupe);
end $$;

-- Rate limiting across the three vendor submission types.
create or replace function private.check_rate(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  select (select count(*) from public.vendor_leads where vendor_user_id = uid and created_at > now() - interval '1 hour')
       + (select count(*) from public.booking_requests where vendor_user_id = uid and created_at > now() - interval '1 hour')
       + (select count(*) from public.assistance_requests where vendor_user_id = uid and created_at > now() - interval '1 hour')
    into n;
  if n >= private.setting_int('max_submissions_per_hour') then
    perform private.fail('SS429', 'Too many submissions. Please try again later.');
  end if;
end $$;
