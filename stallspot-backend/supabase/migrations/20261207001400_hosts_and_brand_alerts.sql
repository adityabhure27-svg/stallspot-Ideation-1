-- StallSpot · 1400 · offices, cafeterias and venues as hosts; brand alerts when stalls open
-- Additive. Existing organizers become 'event_organizer'; existing events keep their category.
-- Brand alerts: when an event is first published (public), vendors who match it get an in-app notification.
--   Match = alerts on (default) AND city matches (their chosen cities, or their profile city when they chose none)
--           AND category matches (their chosen event types, or any when none chosen).
-- No change to publish_event, bookings, payments or plans.

alter table public.organizer_profiles add column host_type text not null default 'event_organizer'
  check (host_type in ('event_organizer', 'company', 'venue', 'individual'));

alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category in ('flea_market', 'food_festival', 'art_craft', 'music', 'spiritual', 'exhibition', 'lifestyle', 'corporate', 'other'));

create table public.vendor_alerts (
  user_id     uuid primary key references public.vendor_profiles(user_id) on delete cascade,
  is_on       boolean not null default true,
  cities      text[] check (cities is null or (cardinality(cities) <= 20 and array_position(cities, null) is null)),
  categories  text[] check (categories is null or categories <@ array['flea_market', 'food_festival', 'art_craft', 'music', 'spiritual', 'exhibition', 'lifestyle', 'corporate', 'other']),
  updated_at  timestamptz not null default now()
);
create trigger vendor_alerts_touch before update on public.vendor_alerts for each row execute function private.touch_updated_at();
alter table public.vendor_alerts enable row level security;
create policy vendor_alerts_own on public.vendor_alerts for select to authenticated using (user_id = auth.uid());
revoke all on public.vendor_alerts from anon, authenticated;
grant select on public.vendor_alerts to authenticated;

create or replace function public.set_vendor_alerts(p_on boolean, p_cities text[] default null, p_categories text[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); c text[];
begin
  if not exists (select 1 from public.vendor_profiles where user_id = uid) then perform private.fail('SS403', 'Set up your vendor profile first'); end if;
  select array_agg(distinct initcap(trim(x))) into c from unnest(coalesce(p_cities, '{}')) x where trim(x) <> '';
  if cardinality(c) > 20 then perform private.fail('SS422', 'Choose up to 20 cities'); end if;
  insert into public.vendor_alerts (user_id, is_on, cities, categories)
  values (uid, coalesce(p_on, true), c, nullif(p_categories, '{}'))
  on conflict (user_id) do update set is_on = excluded.is_on, cities = excluded.cities, categories = excluded.categories;
end $$;
revoke execute on function public.set_vendor_alerts(boolean, text[], text[]) from public, anon;
grant execute on function public.set_vendor_alerts(boolean, text[], text[]) to authenticated;

create or replace function private.alert_vendors_on_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; host text; n int := 0;
begin
  if old.published_at is not null or new.published_at is null or new.visibility <> 'public' or new.city is null then return new; end if;
  select display_name, host_type into r from public.organizer_profiles where id = new.organizer_id;
  host := case r.host_type when 'company' then 'Office' when 'venue' then 'Venue' else null end;
  for r in
    select v.user_id from public.vendor_profiles v
      join public.user_role_memberships m on m.user_id = v.user_id and m.role = 'vendor' and m.status = 'active'
      left join public.vendor_alerts a on a.user_id = v.user_id
    where coalesce(a.is_on, true)
      and (case when a.cities is not null and cardinality(a.cities) > 0 then lower(new.city) = any (select lower(x) from unnest(a.cities) x)
                else lower(trim(v.city)) = lower(trim(new.city)) end)
      and (a.categories is null or cardinality(a.categories) = 0 or new.category = any (a.categories))
      and v.user_id <> (select owner_user_id from public.organizer_profiles where id = new.organizer_id)
    limit 5000
  loop
    perform private.notify(r.user_id, 'event.stalls_open', 'event', new.id, new.id,
      'Stalls open: ' || new.title,
      concat_ws(' · ', host, new.venue_name, new.city, to_char(new.starts_at at time zone 'Asia/Kolkata', 'DD Mon')),
      '/e/' || new.slug, 'stalls-open-' || new.id);
    n := n + 1;
  end loop;
  if n > 0 then perform private.log('event.alerts_sent', 'event', new.id, new.id, new.organizer_id, null, null, null, null, jsonb_build_object('vendors', n)); end if;
  return new;
end $$;
create trigger events_alert_vendors after update of published_at on public.events
  for each row execute function private.alert_vendors_on_publish();
