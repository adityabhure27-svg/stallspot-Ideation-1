-- StallSpot · 0200 · events, categories, layouts, stalls, markers, payment settings, subscriptions

create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  organizer_id        uuid not null references public.organizer_profiles(id) on delete restrict,
  title               text not null check (char_length(title) between 3 and 140),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  description         text check (char_length(description) <= 5000),
  venue_name          text check (char_length(venue_name) <= 160),
  venue_address       text check (char_length(venue_address) <= 400),
  city                text check (char_length(city) <= 60),
  region              text check (char_length(region) <= 60),
  country             text not null default 'IN',
  timezone            text not null default 'Asia/Kolkata',
  starts_at           timestamptz,
  ends_at             timestamptz,
  registration_opens_at  timestamptz,
  registration_closes_at timestamptz,
  operating_mode      public.event_mode not null default 'combined',
  stall_presentation  public.stall_presentation not null default 'individual_records',
  booking_requires_approval boolean not null default true,
  proposal_hold_hours int check (proposal_hold_hours is null or proposal_hold_hours between 1 and 720), -- null = no hold/expiry configured
  allow_enquiry       boolean not null default true,
  allow_callback      boolean not null default true,
  status              public.event_status not null default 'draft',
  visibility          text not null default 'public' check (visibility in ('public', 'unlisted')),
  cover_image_path    text,
  rules               text check (char_length(rules) <= 5000),
  pricing_display     text check (char_length(pricing_display) <= 200),
  published_at        timestamptz,
  created_by          uuid references public.profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at >= starts_at),
  check (registration_closes_at is null or registration_opens_at is null or registration_closes_at >= registration_opens_at)
);
create index events_org_idx on public.events (organizer_id, status);
create index events_public_idx on public.events (status, starts_at) where visibility = 'public';
create trigger events_touch before update on public.events for each row execute function private.touch_updated_at();

alter table public.organizer_staff_memberships
  add constraint staff_event_fk foreign key (event_id) references public.events(id) on delete cascade;

create table public.event_categories (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 60),
  target_count  int check (target_count is null or target_count >= 0),
  max_count     int check (max_count is null or max_count >= 0),
  is_open       boolean not null default true,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  unique (event_id, name)
);

create table public.event_layouts (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  storage_path  text not null check (char_length(storage_path) <= 400),
  mime_type     text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  width_px      int check (width_px > 0),
  height_px     int check (height_px > 0),
  is_current    boolean not null default true,
  created_at    timestamptz not null default now()
);
create unique index one_current_layout on public.event_layouts (event_id) where is_current;

create table public.event_stalls (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events(id) on delete cascade,
  code          text not null check (code ~ '^[A-Za-z0-9][A-Za-z0-9 _\-\.]{0,19}$'),
  category_id   uuid references public.event_categories(id) on delete set null,
  zone          text check (char_length(zone) <= 60),
  price_amount  numeric(12, 2) check (price_amount is null or price_amount >= 0),
  currency      text not null default 'INR',
  dimensions    text check (char_length(dimensions) <= 40),
  has_power     boolean not null default false,
  description   text check (char_length(description) <= 500),
  base_status   public.stall_base_status not null default 'available',
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (event_id, code)
);
create unique index event_stalls_id_event on public.event_stalls (id, event_id);
create trigger event_stalls_touch before update on public.event_stalls for each row execute function private.touch_updated_at();

create table public.event_stall_markers (
  stall_id   uuid primary key references public.event_stalls(id) on delete cascade,
  layout_id  uuid not null references public.event_layouts(id) on delete cascade,
  x          numeric(6, 5) not null check (x >= 0 and x <= 1),
  y          numeric(6, 5) not null check (y >= 0 and y <= 1),
  created_at timestamptz not null default now()
);

-- Private: only organizer, staff with booking perms, admin, and vendors with an active booking may read.
create table public.event_payment_settings (
  event_id      uuid primary key references public.events(id) on delete cascade,
  instructions  text not null check (char_length(instructions) between 5 and 2000),
  upi_id        text check (char_length(upi_id) <= 80),
  payee_name    text check (char_length(payee_name) <= 120),
  updated_at    timestamptz not null default now()
);

-- ---------- subscriptions (admin-configured, no fixed prices) ----------
create table public.subscription_plans (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique check (char_length(name) between 2 and 60),
  description   text check (char_length(description) <= 500),
  price_amount  numeric(12, 2) check (price_amount is null or price_amount >= 0), -- null = not set / not approved
  currency      text not null default 'INR',
  duration_days int not null check (duration_days between 1 and 1095),
  event_quota   int not null check (event_quota between 1 and 1000),
  is_published  boolean not null default false,
  is_active     boolean not null default true,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (not is_published or price_amount is not null)
);
create trigger plans_touch before update on public.subscription_plans for each row execute function private.touch_updated_at();

create table public.organizer_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  organizer_id    uuid not null references public.organizer_profiles(id) on delete cascade,
  plan_id         uuid not null references public.subscription_plans(id),
  plan_snapshot   jsonb not null,
  status          public.subscription_status not null default 'pending_payment',
  starts_at       timestamptz,
  ends_at         timestamptz,
  event_quota     int not null,
  activation_note text check (char_length(activation_note) <= 500),
  activated_by    uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index one_active_subscription on public.organizer_subscriptions (organizer_id) where status = 'active';
create trigger subs_touch before update on public.organizer_subscriptions for each row execute function private.touch_updated_at();

-- ---------- event-scoped helpers ----------
create or replace function private.event_org(ev uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select organizer_id from public.events where id = ev
$$;

create or replace function private.owns_event(ev uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.owns_organizer(private.event_org(ev), uid)
$$;

create or replace function private.can_operate_event(ev uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_operate_organizer(private.event_org(ev), uid)
$$;

create or replace function private.staff_has(ev uuid, perm text, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organizer_staff_memberships s
    join public.organizer_profiles o on o.id = s.organizer_id and o.status = 'approved'
    where s.user_id = uid and s.status = 'active'
      and s.organizer_id = private.event_org(ev)
      and (s.event_id is null or s.event_id = ev)
      and perm = any (s.permissions))
$$;

create or replace function private.is_public_event(ev uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e
                 join public.organizer_profiles o on o.id = e.organizer_id and o.status = 'approved'
                 where e.id = ev and e.status in ('published', 'registration_closed', 'ongoing', 'completed'))
$$;
