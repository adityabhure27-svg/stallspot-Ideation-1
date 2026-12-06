-- Locations: countries → states → cities for India and the rest of the world (read-only reference data).
--
-- Data: Countries States Cities Database (dr5hn, ODbL-1.0), loaded by stallspot-backend/scripts/load_geo.py
-- through public.admin_load_geo (admin only). Kept lean on purpose: no translations, native names or wiki ids;
-- a city stores its own time zone only when it differs from its state's.
--
-- Events and profiles keep their free-text city/region; new nullable geo_* columns link them to the list.
-- Triggers fill the links whenever the text changes, so no screen has to change. A city that isn't in the list
-- stays as typed with geo_city_id null; admins see those in public.admin_unlisted_places().

create table public.geo_countries (
  code       char(2) primary key check (code ~ '^[A-Z]{2}$'),
  name       text not null,
  phone_code text,
  currency   text,
  emoji      text,
  timezone   text
);

create table public.geo_states (
  id           integer primary key,
  country_code char(2) not null references public.geo_countries(code),
  code         text,
  name         text not null,
  kind         text,
  lat          real,
  lng          real,
  timezone     text
);
create index geo_states_country_idx on public.geo_states (country_code, lower(name));

create table public.geo_cities (
  id           integer primary key,
  state_id     integer not null references public.geo_states(id),
  country_code char(2) not null references public.geo_countries(code),
  name         text not null,
  lat          real,
  lng          real,
  population   integer,
  timezone     text
);
create index geo_cities_state_idx on public.geo_cities (state_id);
-- exact match and type-ahead prefix search within a country
create index geo_cities_name_idx on public.geo_cities (country_code, lower(name) text_pattern_ops);

alter table public.geo_countries enable row level security;
alter table public.geo_states    enable row level security;
alter table public.geo_cities    enable row level security;
create policy geo_countries_read on public.geo_countries for select to anon, authenticated using (true);
create policy geo_states_read    on public.geo_states    for select to anon, authenticated using (true);
create policy geo_cities_read    on public.geo_cities    for select to anon, authenticated using (true);
revoke all on public.geo_countries, public.geo_states, public.geo_cities from anon, authenticated;
grant select on public.geo_countries, public.geo_states, public.geo_cities to anon, authenticated;

-- links on existing records (nullable; nothing existing changes meaning)
alter table public.events
  add column geo_city_id  integer references public.geo_cities(id),
  add column geo_state_id integer references public.geo_states(id);
alter table public.organizer_profiles add column geo_city_id integer references public.geo_cities(id);
alter table public.vendor_profiles    add column geo_city_id integer references public.geo_cities(id);
create index events_geo_city_idx  on public.events (geo_city_id);
create index events_geo_state_idx on public.events (geo_state_id);

-- Best match for typed text: same country, same name (any case); the named state wins, then the larger city.
create or replace function private.geo_match(p_city text, p_region text, p_country text,
  out city_id integer, out state_id integer)
language sql stable security definer set search_path = '' as $$
  with q as (select nullif(trim(p_city), '') as city, nullif(trim(p_region), '') as region,
                    coalesce(upper(nullif(trim(p_country), '')), 'IN') as country),
  c as (
    select c.id, c.state_id from q join public.geo_cities c on c.country_code = q.country and lower(c.name) = lower(q.city)
    join public.geo_states s on s.id = c.state_id
    order by (q.region is not null and (lower(s.name) = lower(q.region) or lower(s.code) = lower(q.region))) desc,
             c.population desc nulls last, c.id
    limit 1),
  s as (
    select s.id from q join public.geo_states s on s.country_code = q.country
    where q.region is not null and (lower(s.name) = lower(q.region) or lower(s.code) = lower(q.region))
    order by s.id limit 1)
  select (select id from c), coalesce((select state_id from c), (select id from s))
$$;

create or replace function private.events_geo_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select m.city_id, m.state_id into new.geo_city_id, new.geo_state_id
  from private.geo_match(new.city, new.region, new.country) m;
  return new;
end $$;
create trigger events_geo_link before insert or update of city, region, country on public.events
  for each row execute function private.events_geo_link();

-- Profiles have no country field: StallSpot is India-first, so they match against India.
create or replace function private.profile_geo_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.geo_city_id := (select m.city_id from private.geo_match(new.city, null, 'IN') m);
  return new;
end $$;
create trigger organizer_profiles_geo_link before insert or update of city on public.organizer_profiles
  for each row execute function private.profile_geo_link();
create trigger vendor_profiles_geo_link before insert or update of city on public.vendor_profiles
  for each row execute function private.profile_geo_link();

-- Admin loader: upserts one batch of reference rows. p_kind: 'countries' | 'states' | 'cities'.
create or replace function public.admin_load_geo(p_kind text, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.is_admin() then perform private.fail('SS403', 'Only admins can load location data'); end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 10000 then
    perform private.fail('SS422', 'Send an array of at most 10,000 rows');
  end if;
  if p_kind = 'countries' then
    insert into public.geo_countries as g (code, name, phone_code, currency, emoji, timezone)
    select upper(code), name, phone_code, currency, emoji, timezone
    from jsonb_to_recordset(p_rows) as r(code text, name text, phone_code text, currency text, emoji text, timezone text)
    on conflict (code) do update set name = excluded.name, phone_code = excluded.phone_code, currency = excluded.currency,
      emoji = excluded.emoji, timezone = excluded.timezone;
  elsif p_kind = 'states' then
    insert into public.geo_states as g (id, country_code, code, name, kind, lat, lng, timezone)
    select id, upper(country_code), code, name, kind, lat, lng, timezone
    from jsonb_to_recordset(p_rows) as r(id integer, country_code text, code text, name text, kind text, lat real, lng real, timezone text)
    on conflict (id) do update set country_code = excluded.country_code, code = excluded.code, name = excluded.name,
      kind = excluded.kind, lat = excluded.lat, lng = excluded.lng, timezone = excluded.timezone;
  elsif p_kind = 'cities' then
    insert into public.geo_cities as g (id, state_id, country_code, name, lat, lng, population, timezone)
    select id, state_id, upper(country_code), name, lat, lng, population, timezone
    from jsonb_to_recordset(p_rows) as r(id integer, state_id integer, country_code text, name text, lat real, lng real, population integer, timezone text)
    on conflict (id) do update set state_id = excluded.state_id, country_code = excluded.country_code, name = excluded.name,
      lat = excluded.lat, lng = excluded.lng, population = excluded.population, timezone = excluded.timezone;
  else
    perform private.fail('SS422', 'Unknown location kind');
  end if;
  get diagnostics n = row_count;
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, metadata)
  values (auth.uid(), 'admin', 'geo.loaded', 'geo', jsonb_build_object('kind', p_kind, 'rows', n));
  return n;
end $$;
revoke execute on function public.admin_load_geo(text, jsonb) from public, anon;
grant execute on function public.admin_load_geo(text, jsonb) to authenticated;

-- Re-link every existing event and profile to the list (run after a load). Returns how many records changed.
create or replace function public.admin_relink_geo() returns integer
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; c integer;
begin
  if not private.is_admin() then perform private.fail('SS403', 'Only admins can re-link locations'); end if;
  update public.events e set geo_city_id = m.city_id, geo_state_id = m.state_id
  from public.events x cross join lateral private.geo_match(x.city, x.region, x.country) m
  where x.id = e.id and (e.geo_city_id, e.geo_state_id) is distinct from (m.city_id, m.state_id);
  get diagnostics a = row_count;
  update public.organizer_profiles p set geo_city_id = (select m.city_id from private.geo_match(p.city, null, 'IN') m)
  where p.geo_city_id is distinct from (select m.city_id from private.geo_match(p.city, null, 'IN') m);
  get diagnostics b = row_count;
  update public.vendor_profiles p set geo_city_id = (select m.city_id from private.geo_match(p.city, null, 'IN') m)
  where p.geo_city_id is distinct from (select m.city_id from private.geo_match(p.city, null, 'IN') m);
  get diagnostics c = row_count;
  return a + b + c;
end $$;
revoke execute on function public.admin_relink_geo() from public, anon;
grant execute on function public.admin_relink_geo() to authenticated;

-- Places typed by users that aren't in the list yet (for admin review).
create or replace function public.admin_unlisted_places()
returns table (source text, city text, region text, country text, records bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then perform private.fail('SS403', 'Only admins can see unlisted places'); end if;
  return query
    select 'event'::text, e.city, e.region, e.country, count(*) from public.events e
    where nullif(trim(e.city), '') is not null and e.geo_city_id is null group by 2, 3, 4
    union all
    select 'organizer', p.city, null, 'IN', count(*) from public.organizer_profiles p
    where nullif(trim(p.city), '') is not null and p.geo_city_id is null group by 2
    union all
    select 'vendor', p.city, null, 'IN', count(*) from public.vendor_profiles p
    where nullif(trim(p.city), '') is not null and p.geo_city_id is null group by 2
    order by 5 desc, 2;
end $$;
revoke execute on function public.admin_unlisted_places() from public, anon;
grant execute on function public.admin_unlisted_places() to authenticated;
