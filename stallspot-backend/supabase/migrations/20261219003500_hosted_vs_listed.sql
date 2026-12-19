-- StallSpot · 3500 · Hosted vs listed events (owner, 19 Dec 2026).
-- Hosted events (an approved organizer takes bookings on StallSpot) must stand clearly apart from markets StallSpot
-- lists automatically from public pages. discover_events gains:
--   p_hosted   true = only events bookable on StallSpot, false = only listed markets, null = both (hosted first, as before)
--   stalls_left  stalls a vendor can still request on a hosted event (not on hold or booked); null for listed and lead-only events
drop function if exists public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int, boolean, text[]);
create function public.discover_events(
  p_q text default null, p_city text default null, p_category text default null,
  p_from timestamptz default null, p_to timestamptz default null,
  p_sort text default 'soonest', p_saved_only boolean default false,
  p_limit int default 12, p_offset int default 0, p_original boolean default false, p_cities text[] default null, p_hosted boolean default null
) returns table (
  id uuid, slug text, title text, city text, venue_name text, starts_at timestamptz, ends_at timestamptz, timezone text,
  category text, operating_mode public.event_mode, status public.event_status, pricing_display text, cover_image_path text,
  organizer_name text, min_price numeric, published_at timestamptz, is_saved boolean, is_original boolean, capacity int,
  listing_only boolean, stalls_left bigint, total_count bigint
) language sql stable security definer set search_path = '' as $$
  with base as (
    select e.*, o.display_name as organizer_name
    from public.events e left join public.organizer_profiles o on o.id = e.organizer_id
    where e.visibility = 'public'
      and ((e.listing_only and e.organizer_id is null) or o.status = 'approved')
      and e.status in ('published', 'registration_closed', 'ongoing')
      and coalesce(e.ends_at, e.starts_at, now()) >= now() - interval '1 day'
      and (p_q is null or e.title ilike '%' || p_q || '%' or e.city ilike '%' || p_q || '%' or e.venue_name ilike '%' || p_q || '%')
      and (p_city is null or e.city ilike p_city)
      and (p_cities is null or cardinality(p_cities) = 0 or lower(trim(e.city)) = any (select lower(trim(x)) from unnest(p_cities) x))
      and (p_category is null or p_category = 'all' or e.category = p_category)
      and (p_from is null or coalesce(e.ends_at, e.starts_at) >= p_from)
      and (p_to is null or e.starts_at <= p_to)
      and (not p_saved_only or exists (select 1 from public.saved_events s where s.event_id = e.id and s.user_id = (select auth.uid())))
      and (not coalesce(p_original, false) or e.is_original)
      and (p_hosted is null or e.listing_only = not p_hosted)
      and (e.category <> 'meetup' or p_category = 'meetup' or p_saved_only)   -- Gather meetups live on their own page, not in event cards
  )
  select b.id, b.slug, b.title, b.city, b.venue_name, b.starts_at, b.ends_at, b.timezone, b.category, b.operating_mode, b.status,
         b.pricing_display, b.cover_image_path, case when b.listing_only then null else b.organizer_name end,
         (select min(s.price_amount) from public.event_stalls s where s.event_id = b.id and s.base_status = 'available'),
         b.published_at,
         exists (select 1 from public.saved_events s where s.event_id = b.id and s.user_id = (select auth.uid())),
         b.is_original, b.capacity, b.listing_only,
         case when b.listing_only or b.operating_mode = 'lead_generation' then null else
           (select count(*) from public.event_stalls s where s.event_id = b.id and s.base_status = 'available'
              and not exists (select 1 from public.bookings k where k.stall_id = s.id and k.status in ('awaiting_payment', 'payment_submitted', 'confirmed'))
              and not exists (select 1 from public.allocation_proposals a where a.stall_id = s.id and a.status = 'proposed')) end,
         count(*) over ()
  from base b
  order by
    b.listing_only,
    case when p_sort = 'newest' then b.published_at end desc nulls last,
    case when p_sort <> 'newest' then b.starts_at end asc nulls last,
    b.title
  limit least(greatest(coalesce(p_limit, 12), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

grant execute on function public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int, boolean, text[], boolean) to anon, authenticated;
