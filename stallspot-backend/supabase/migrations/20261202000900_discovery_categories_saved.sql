-- StallSpot · 0900 · visitor discovery: event categories, saved events, paginated discovery feed, cities
-- Additive only. Existing data keeps working: every event gets category 'other' until its organizer picks one.

alter table public.events add column category text not null default 'other'
  check (category in ('flea_market', 'food_festival', 'art_craft', 'music', 'spiritual', 'exhibition', 'lifestyle', 'other'));
create index events_discovery_idx on public.events (category, city, starts_at) where visibility = 'public';

-- create_event / update_event now accept "category" (same contract otherwise).
create or replace function public.create_event(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org uuid := private.my_operable_org(); ev uuid;
begin
  insert into public.events (organizer_id, title, slug, description, venue_name, venue_address, city, region, timezone,
    starts_at, ends_at, registration_opens_at, registration_closes_at, operating_mode, stall_presentation,
    booking_requires_approval, proposal_hold_hours, allow_enquiry, allow_callback, visibility, rules, pricing_display, cover_image_path, created_by, category)
  values (org, p ->> 'title', p ->> 'slug', p ->> 'description', p ->> 'venue_name', p ->> 'venue_address', p ->> 'city', p ->> 'region',
    coalesce(p ->> 'timezone', 'Asia/Kolkata'),
    (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz,
    (p ->> 'registration_opens_at')::timestamptz, (p ->> 'registration_closes_at')::timestamptz,
    coalesce((p ->> 'operating_mode')::public.event_mode, 'combined'),
    coalesce((p ->> 'stall_presentation')::public.stall_presentation, 'individual_records'),
    coalesce((p ->> 'booking_requires_approval')::boolean, true),
    (p ->> 'proposal_hold_hours')::int,
    coalesce((p ->> 'allow_enquiry')::boolean, true), coalesce((p ->> 'allow_callback')::boolean, true),
    coalesce(p ->> 'visibility', 'public'), p ->> 'rules', p ->> 'pricing_display', p ->> 'cover_image_path', uid, coalesce(p ->> 'category', 'other'))
  returning id into ev;
  perform private.log('event.created', 'event', ev, ev, org, null, null, 'draft');
  return ev;
end $$;

create or replace function public.update_event(p_event uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if p ? 'slug' and e.status <> 'draft' then perform private.fail('SS422', 'Slug can only change while the event is a draft'); end if;
  update public.events set
    title = coalesce(p ->> 'title', title),
    slug = coalesce(p ->> 'slug', slug),
    description = case when p ? 'description' then p ->> 'description' else description end,
    venue_name = case when p ? 'venue_name' then p ->> 'venue_name' else venue_name end,
    venue_address = case when p ? 'venue_address' then p ->> 'venue_address' else venue_address end,
    city = case when p ? 'city' then p ->> 'city' else city end,
    region = case when p ? 'region' then p ->> 'region' else region end,
    timezone = coalesce(p ->> 'timezone', timezone),
    starts_at = case when p ? 'starts_at' then (p ->> 'starts_at')::timestamptz else starts_at end,
    ends_at = case when p ? 'ends_at' then (p ->> 'ends_at')::timestamptz else ends_at end,
    registration_opens_at = case when p ? 'registration_opens_at' then (p ->> 'registration_opens_at')::timestamptz else registration_opens_at end,
    registration_closes_at = case when p ? 'registration_closes_at' then (p ->> 'registration_closes_at')::timestamptz else registration_closes_at end,
    operating_mode = coalesce((p ->> 'operating_mode')::public.event_mode, operating_mode),
    stall_presentation = coalesce((p ->> 'stall_presentation')::public.stall_presentation, stall_presentation),
    booking_requires_approval = coalesce((p ->> 'booking_requires_approval')::boolean, booking_requires_approval),
    proposal_hold_hours = case when p ? 'proposal_hold_hours' then (p ->> 'proposal_hold_hours')::int else proposal_hold_hours end,
    allow_enquiry = coalesce((p ->> 'allow_enquiry')::boolean, allow_enquiry),
    allow_callback = coalesce((p ->> 'allow_callback')::boolean, allow_callback),
    visibility = coalesce(p ->> 'visibility', visibility),
    rules = case when p ? 'rules' then p ->> 'rules' else rules end,
    pricing_display = case when p ? 'pricing_display' then p ->> 'pricing_display' else pricing_display end,
    cover_image_path = case when p ? 'cover_image_path' then p ->> 'cover_image_path' else cover_image_path end,
    category = coalesce(p ->> 'category', category)
  where id = p_event;
  if p ? 'operating_mode' and (p ->> 'operating_mode') is distinct from e.operating_mode::text then
    perform private.log('event.mode_changed', 'event', p_event, p_event, e.organizer_id, null, e.operating_mode::text, p ->> 'operating_mode');
  else
    perform private.log('event.updated', 'event', p_event, p_event, e.organizer_id, null, null, null, null, jsonb_build_object('fields', (select jsonb_agg(k) from jsonb_object_keys(p) k)));
  end if;
end $$;


-- ---------- saved events (a visitor's or vendor's shortlist; private to them) ----------
create table public.saved_events (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  event_id   uuid not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index saved_events_event_idx on public.saved_events (event_id);
alter table public.saved_events enable row level security;
create policy saved_read on public.saved_events for select to authenticated using (user_id = auth.uid());
create policy saved_insert on public.saved_events for insert to authenticated with check (user_id = auth.uid() and private.is_public_event(event_id));
create policy saved_delete on public.saved_events for delete to authenticated using (user_id = auth.uid());
revoke all on public.saved_events from anon;
revoke update on public.saved_events from authenticated;

-- ---------- discovery feed: public events only, paginated, filtered server-side ----------
create or replace function public.discover_events(
  p_q text default null, p_city text default null, p_category text default null,
  p_from timestamptz default null, p_to timestamptz default null,
  p_sort text default 'soonest', p_saved_only boolean default false,
  p_limit int default 12, p_offset int default 0
) returns table (
  id uuid, slug text, title text, city text, venue_name text, starts_at timestamptz, ends_at timestamptz, timezone text,
  category text, operating_mode public.event_mode, status public.event_status, pricing_display text, cover_image_path text,
  organizer_name text, min_price numeric, published_at timestamptz, is_saved boolean, total_count bigint
) language sql stable security definer set search_path = '' as $$
  with base as (
    select e.*, o.display_name as organizer_name
    from public.events e join public.organizer_profiles o on o.id = e.organizer_id and o.status = 'approved'
    where e.visibility = 'public'
      and e.status in ('published', 'registration_closed', 'ongoing')
      and coalesce(e.ends_at, e.starts_at, now()) >= now() - interval '1 day'
      and (p_q is null or e.title ilike '%' || p_q || '%' or e.city ilike '%' || p_q || '%' or e.venue_name ilike '%' || p_q || '%')
      and (p_city is null or e.city ilike p_city)
      and (p_category is null or p_category = 'all' or e.category = p_category)
      and (p_from is null or coalesce(e.ends_at, e.starts_at) >= p_from)
      and (p_to is null or e.starts_at <= p_to)
      and (not p_saved_only or exists (select 1 from public.saved_events s where s.event_id = e.id and s.user_id = auth.uid()))
  )
  select b.id, b.slug, b.title, b.city, b.venue_name, b.starts_at, b.ends_at, b.timezone, b.category, b.operating_mode, b.status,
         b.pricing_display, b.cover_image_path, b.organizer_name,
         (select min(s.price_amount) from public.event_stalls s where s.event_id = b.id and s.base_status = 'available'),
         b.published_at,
         exists (select 1 from public.saved_events s where s.event_id = b.id and s.user_id = auth.uid()),
         count(*) over ()
  from base b
  order by
    case when p_sort = 'newest' then b.published_at end desc nulls last,
    case when p_sort <> 'newest' then b.starts_at end asc nulls last,
    b.title
  limit least(greatest(coalesce(p_limit, 12), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

create or replace function public.public_event_cities()
returns table (city text, event_count bigint)
language sql stable security definer set search_path = '' as $$
  select initcap(trim(e.city)), count(*)
  from public.events e join public.organizer_profiles o on o.id = e.organizer_id and o.status = 'approved'
  where e.visibility = 'public' and e.status in ('published', 'registration_closed', 'ongoing') and e.city is not null and trim(e.city) <> ''
    and coalesce(e.ends_at, e.starts_at, now()) >= now() - interval '1 day'
  group by initcap(trim(e.city)) order by count(*) desc, 1
$$;

grant execute on function public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int), public.public_event_cities() to anon, authenticated;
grant select, insert, delete on public.saved_events to authenticated;
