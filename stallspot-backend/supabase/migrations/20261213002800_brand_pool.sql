-- StallSpot · 2800 · brand census, part 2 (owner, 13 Dec 2026): also track EMERGING small brands that don't sell at
-- markets yet; show organizers the brand pool in their city as counts only (no names or contacts: these brands haven't
-- joined StallSpot or agreed to be contacted by organizers; once they join, organizers find them in Find vendors).
-- Additive.

alter table public.brand_prospects add column stage text not null default 'market' check (stage in ('market', 'emerging'));
create index brand_prospects_city_idx on public.brand_prospects (lower(city));

-- Census gains the market/emerging split.
create or replace function public.admin_brand_census() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.brand_prospects),
    'market', (select count(*) from public.brand_prospects where stage = 'market'),
    'emerging', (select count(*) from public.brand_prospects where stage = 'emerging'),
    'this_week', (select count(*) from public.brand_prospects where first_seen > current_date - 7),
    'today', (select count(*) from public.brand_prospects where first_seen = current_date),
    'invites_ready', (select count(*) from public.brand_prospects where status in ('drafted', 'no_contact') and invite_body is not null),
    'joined', (select count(*) from public.brand_prospects where status = 'joined'),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.brand_prospects group by 1) s),
    'by_city', (select coalesce(jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc), '[]') from (select coalesce(city, 'Unknown') city, count(*) n from public.brand_prospects group by 1) c),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'n', n) order by n desc), '[]') from (select coalesce(category, 'Other') category, count(*) n from public.brand_prospects group by 1 order by 2 desc limit 12) k));
end $$;

-- Organizers (and admins): how many small brands StallSpot has found in a city, by category. Counts only.
create or replace function public.brand_pool(p_city text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c text := nullif(trim(p_city), '');
begin
  if not private.is_admin()
     and not exists (select 1 from public.organizer_profiles o where o.owner_user_id = auth.uid())
     and not exists (select 1 from public.user_role_memberships m where m.user_id = auth.uid() and m.role = 'organizer' and m.status = 'active') then
    perform private.fail('SS403', 'Only organizers can see the brand pool');
  end if;
  return jsonb_build_object(
    'city', c,
    'total', (select count(*) from public.brand_prospects b where b.status not in ('opted_out', 'skip') and (c is null or lower(b.city) = lower(c))),
    'market', (select count(*) from public.brand_prospects b where b.stage = 'market' and b.status not in ('opted_out', 'skip') and (c is null or lower(b.city) = lower(c))),
    'emerging', (select count(*) from public.brand_prospects b where b.stage = 'emerging' and b.status not in ('opted_out', 'skip') and (c is null or lower(b.city) = lower(c))),
    'on_stallspot', (select count(*) from public.vendor_profiles v join public.user_role_memberships m on m.user_id = v.user_id and m.role = 'vendor' and m.status = 'active'
                     where v.open_to_invites and (c is null or lower(v.city) = lower(c))),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'n', n) order by n desc), '[]') from (
        select coalesce(b.category, 'Other') category, count(*) n from public.brand_prospects b
        where b.status not in ('opted_out', 'skip') and (c is null or lower(b.city) = lower(c)) group by 1 order by 2 desc limit 8) k));
end $$;

revoke execute on function public.brand_pool(text) from public, anon;
grant execute on function public.brand_pool(text) to authenticated;
