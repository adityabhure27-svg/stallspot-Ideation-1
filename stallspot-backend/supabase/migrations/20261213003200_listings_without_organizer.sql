-- StallSpot · 3200 · Listed markets belong to no organizer (owner, 13 Dec 2026)
-- Listed markets are StallSpot's own listings from public pages, run by admins. They belong to no organizer until a
-- real organizer claims one through their private link ("Yes"). "No" on that link takes the listing off the site at once.
-- Replaces the placeholder "StallSpot" holding organizer (platform setting listing_organizer_id), whose suspension hid
-- every listing. Also carries the meetup rule from 2600 (never applied on Dev) in discover_events.

-- 1. Events and interest leads may have no organizer, but only listed markets / interest leads.
alter table public.events alter column organizer_id drop not null;
alter table public.events add constraint events_owner_or_listing check (organizer_id is not null or listing_only);
alter table public.vendor_leads alter column organizer_id drop not null;
alter table public.vendor_leads add constraint leads_owner_or_interest check (organizer_id is not null or lead_type = 'interest');

-- 2. Move today's listings (and their interest leads) off the placeholder organizer.
update public.vendor_leads l set organizer_id = null
  from public.events e where e.id = l.event_id and e.listing_only and l.lead_type = 'interest'
   and e.organizer_id = (select nullif(value #>> '{}', '')::uuid from public.platform_settings where key = 'listing_organizer_id');
update public.events set organizer_id = null
 where listing_only and organizer_id = (select nullif(value #>> '{}', '')::uuid from public.platform_settings where key = 'listing_organizer_id');
delete from public.platform_settings where key = 'listing_organizer_id';
drop function if exists private.listing_org();

-- 3. A listed market is public on its own; an organizer's event needs an approved organizer, as before.
create or replace function private.is_public_event(ev uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e
                 left join public.organizer_profiles o on o.id = e.organizer_id
                 where e.id = ev and e.status in ('published', 'registration_closed', 'ongoing', 'completed')
                   and ((e.listing_only and e.organizer_id is null) or o.status = 'approved'))
$$;

drop function if exists public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int, boolean);
create function public.discover_events(
  p_q text default null, p_city text default null, p_category text default null,
  p_from timestamptz default null, p_to timestamptz default null,
  p_sort text default 'soonest', p_saved_only boolean default false,
  p_limit int default 12, p_offset int default 0, p_original boolean default false
) returns table (
  id uuid, slug text, title text, city text, venue_name text, starts_at timestamptz, ends_at timestamptz, timezone text,
  category text, operating_mode public.event_mode, status public.event_status, pricing_display text, cover_image_path text,
  organizer_name text, min_price numeric, published_at timestamptz, is_saved boolean, is_original boolean, capacity int,
  listing_only boolean, total_count bigint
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
      and (p_category is null or p_category = 'all' or e.category = p_category)
      and (p_from is null or coalesce(e.ends_at, e.starts_at) >= p_from)
      and (p_to is null or e.starts_at <= p_to)
      and (not p_saved_only or exists (select 1 from public.saved_events s where s.event_id = e.id and s.user_id = (select auth.uid())))
      and (not coalesce(p_original, false) or e.is_original)
      and (e.category <> 'meetup' or p_category = 'meetup' or p_saved_only)   -- Gather meetups live on their own page, not in event cards
  )
  select b.id, b.slug, b.title, b.city, b.venue_name, b.starts_at, b.ends_at, b.timezone, b.category, b.operating_mode, b.status,
         b.pricing_display, b.cover_image_path, case when b.listing_only then null else b.organizer_name end,
         (select min(s.price_amount) from public.event_stalls s where s.event_id = b.id and s.base_status = 'available'),
         b.published_at,
         exists (select 1 from public.saved_events s where s.event_id = b.id and s.user_id = (select auth.uid())),
         b.is_original, b.capacity, b.listing_only,
         count(*) over ()
  from base b
  order by
    b.listing_only,
    case when p_sort = 'newest' then b.published_at end desc nulls last,
    case when p_sort <> 'newest' then b.starts_at end asc nulls last,
    b.title
  limit least(greatest(coalesce(p_limit, 12), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

grant execute on function public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int, boolean) to anon, authenticated;

create or replace function public.admin_upsert_listed_market(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); eid uuid; src text := nullif(trim(p ->> 'listed_from'), '');
begin
  if coalesce(trim(p ->> 'title'), '') = '' or coalesce(trim(p ->> 'external_url'), '') !~ '^https://' then
    perform private.fail('SS422', 'A listed market needs a name and the organizer''s https link');
  end if;
  select id into eid from public.events where listed_from = src and src is not null;
  if eid is null then
    insert into public.events (organizer_id, title, slug, description, venue_name, city, category, operating_mode, starts_at, ends_at,
                               status, published_at, visibility, listing_only, external_url, listed_from, allow_enquiry, allow_callback, created_by)
    values (null, trim(p ->> 'title'),
            coalesce(nullif(trim(p ->> 'slug'), ''), trim(both '-' from left(regexp_replace(lower(trim(p ->> 'title') || ' ' || coalesce(p ->> 'city', '')), '[^a-z0-9]+', '-', 'g'), 60)) || '-' || left(replace(gen_random_uuid()::text, '-', ''), 5)), nullif(trim(p ->> 'description'), ''), nullif(trim(p ->> 'venue_name'), ''), nullif(trim(p ->> 'city'), ''),
            coalesce(nullif(p ->> 'category', ''), 'flea_market'), 'lead_generation', (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz,
            'published', now(), 'public', true, trim(p ->> 'external_url'), src, false, false, uid)
    returning id into eid;
    perform private.log('listing.added', 'event', eid, eid, null, null, null, 'published');
  else
    update public.events set title = trim(p ->> 'title'), venue_name = nullif(trim(p ->> 'venue_name'), ''), city = nullif(trim(p ->> 'city'), ''),
      starts_at = (p ->> 'starts_at')::timestamptz, ends_at = (p ->> 'ends_at')::timestamptz, external_url = trim(p ->> 'external_url'),
      description = coalesce(nullif(trim(p ->> 'description'), ''), description)
    where id = eid and listing_only;   -- a claimed event belongs to its organizer: never overwritten
  end if;
  return eid;
end $$;

-- New-market alerts: with no organizer there is no owner to leave out (a NULL comparison used to skip everyone).
create or replace function private.alert_vendors_on_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; host text; n int := 0; was timestamptz;
begin
  if tg_op = 'UPDATE' then was := old.published_at; end if;
  if was is not null or new.published_at is null or new.visibility <> 'public' or new.city is null or new.status <> 'published' then return new; end if;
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
      and v.user_id is distinct from (select owner_user_id from public.organizer_profiles where id = new.organizer_id)
    limit 5000
  loop
    perform private.notify(r.user_id,
      case when new.category = 'meetup' then 'event.meetup_new' when new.listing_only then 'event.listed' else 'event.stalls_open' end, 'event', new.id, new.id,
      case when new.category = 'meetup' then 'New meetup: ' when new.listing_only then 'New market: ' else 'Stalls open: ' end || new.title,
      concat_ws(' · ', case when new.listing_only then null else host end, new.venue_name, new.city, to_char(new.starts_at at time zone 'Asia/Kolkata', 'DD Mon')),
      '/e/' || new.slug, case when new.listing_only then 'listed-' else 'stalls-open-' end || new.id);
    n := n + 1;
  end loop;
  if n > 0 then perform private.log('event.alerts_sent', 'event', new.id, new.id, new.organizer_id, null, null, null, null, jsonb_build_object('vendors', n)); end if;
  return new;
end $$;

-- 4. The organizer's private link: "No, don't list it" takes the market off StallSpot immediately and we never write again.
alter table public.event_claim_invites drop constraint if exists event_claim_invites_status_check;
alter table public.event_claim_invites add constraint event_claim_invites_status_check
  check (status in ('draft', 'sent', 'opened', 'watching', 'claimed', 'declined', 'opted_out', 'expired'));
alter table public.event_claim_invites add column if not exists watch_until timestamptz;

create or replace function public.claim_invite_decline(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites; e public.events;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then perform private.fail('SS404', 'This link isn''t valid'); end if;
  if i.status = 'claimed' then perform private.fail('SS409', 'This market was already claimed; manage it from your organizer workspace'); end if;
  select * into e from public.events where id = i.event_id for update;
  if e.listing_only and e.status <> 'archived' then
    update public.events set status = 'archived' where id = e.id;
    update public.vendor_leads set status = 'closed' where event_id = e.id and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required');
  end if;
  update public.event_claim_invites set status = 'declined' where id = i.id;
  update public.event_claim_invites set status = 'expired', expires_at = now() where event_id = i.event_id and id <> i.id and status not in ('claimed', 'opted_out', 'declined');
  if i.contact_email is not null then
    insert into public.outreach_opt_outs (email_hash) values (private.hash_text(i.contact_email)) on conflict do nothing;
    update public.event_claim_invites set contact_email = null where contact_email = i.contact_email;
  end if;
  perform private.log('listing.declined', 'event', e.id, e.id, null, null, 'published', 'archived', 'Organizer said no on their link');
  perform private.notify_admins('listing.declined', 'event', e.id, 'Organizer asked us not to list their market', coalesce(e.title, 'A market') || ' was taken off StallSpot', '/admin/outreach', 'listing-declined-' || e.id);
end $$;
revoke execute on function public.claim_invite_decline(text) from public;
grant execute on function public.claim_invite_decline(text) to anon, authenticated;

-- The link page shows a 'no' answer, and a declined or removed listing can't be claimed with an old link.
create or replace function public.get_claim_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites; e public.events; n int;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then return jsonb_build_object('state', 'invalid'); end if;
  if i.status in ('claimed', 'opted_out', 'declined') then return jsonb_build_object('state', i.status); end if;
  select * into e from public.events where id = i.event_id;
  if i.expires_at < now() or not e.listing_only or coalesce(e.ends_at, e.starts_at, now()) < now() - interval '1 day' then
    if i.status <> 'expired' then update public.event_claim_invites set status = 'expired' where id = i.id; end if;
    return jsonb_build_object('state', 'expired');
  end if;
  if i.opened_at is null then update public.event_claim_invites set opened_at = now(), status = 'opened' where id = i.id; end if;
  select count(*) into n from public.vendor_leads where event_id = e.id and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required');
  return jsonb_build_object('state', 'open', 'interested', n, 'contact_name', i.contact_name, 'expires_at', i.expires_at,
    'event', jsonb_build_object('id', e.id, 'slug', e.slug, 'title', e.title, 'city', e.city, 'venue_name', e.venue_name, 'category', e.category,
                                'starts_at', e.starts_at, 'ends_at', e.ends_at, 'timezone', e.timezone, 'external_url', e.external_url));
end $$;

create or replace function public.claim_event(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org uuid; i public.event_claim_invites; e public.events; r record;
begin
  select id into org from public.organizer_profiles where owner_user_id = uid;
  if org is null then perform private.fail('SS403', 'Set up your organizer profile first, then claim the event'); end if;
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then perform private.fail('SS404', 'This invite link isn''t valid'); end if;
  if i.status in ('claimed', 'opted_out', 'declined', 'expired') or i.expires_at < now() then perform private.fail('SS409', 'This invite link has expired or was already used'); end if;
  select * into e from public.events where id = i.event_id for update;
  if not e.listing_only then perform private.fail('SS409', 'This event has already been claimed'); end if;
  if e.status = 'archived' then perform private.fail('SS409', 'This listing was taken down'); end if;
  update public.events set organizer_id = org, listing_only = false, status = 'draft', published_at = null,
    compliance_declared_at = null, compliance_declared_by = null, cancellation_policy = null, allow_enquiry = true, created_by = uid
  where id = e.id;
  update public.vendor_leads set organizer_id = org where event_id = e.id;
  update public.event_claim_invites set status = 'claimed', claimed_at = now(), claimed_by_org = org where id = i.id;
  update public.event_claim_invites set status = 'expired', expires_at = now() where event_id = e.id and id <> i.id and status not in ('claimed', 'opted_out');
  perform private.log('invite.claimed', 'event', e.id, e.id, org, null, 'listed', 'draft');
  for r in select id, vendor_user_id from public.vendor_leads where event_id = e.id and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required') loop
    perform private.notify(r.vendor_user_id, 'listing.claimed', 'lead', r.id, e.id, 'The organizer joined StallSpot', e.title || ': stall booking will open here soon.', '/e/' || e.slug, 'listing-claimed-' || r.id);
  end loop;
  return e.id;
end $$;

-- 5. "Show me insights first": the organizer watches real numbers for 3 days before deciding.
-- Views are counted per listing per day only (no visitor, device or IP is stored).
create table public.listing_views (event_id uuid not null references public.events(id) on delete cascade, day date not null, n int not null default 0, primary key (event_id, day));
alter table public.listing_views enable row level security;
create policy "listing views: admins read" on public.listing_views for select to authenticated using (private.is_admin());
revoke insert, update, delete on public.listing_views from anon, authenticated;

create or replace function public.record_listing_view(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.events e where e.id = p_event and e.listing_only and private.is_public_event(e.id)) then return; end if;
  insert into public.listing_views (event_id, day, n) values (p_event, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (event_id, day) do update set n = public.listing_views.n + 1;
end $$;

create or replace function public.claim_invite_watch(p_token text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites; e public.events;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then perform private.fail('SS404', 'This link isn''t valid'); end if;
  if i.status in ('claimed', 'declined', 'opted_out', 'expired') or i.expires_at < now() then perform private.fail('SS409', 'This link can''t be used any more'); end if;
  if i.status = 'watching' then return i.watch_until; end if;
  select * into e from public.events where id = i.event_id;
  update public.event_claim_invites set status = 'watching', watch_until = now() + interval '3 days', opened_at = coalesce(opened_at, now()) where id = i.id returning watch_until into i.watch_until;
  perform private.log('listing.watching', 'event', e.id, e.id, null, null, i.status, 'watching', 'Organizer chose to see insights for 3 days');
  perform private.notify_admins('listing.watching', 'event', e.id, 'Organizer is watching insights before deciding', coalesce(e.title, 'A market') || ' · decide by ' || to_char(i.watch_until at time zone 'Asia/Kolkata', 'DD Mon'), '/admin/outreach', 'listing-watching-' || e.id);
  return i.watch_until;
end $$;

-- The link page: event, live insights (7 days of views, saves, interested vendors, call requests), and the state.
create or replace function public.get_claim_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites; e public.events; v jsonb; total int;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then return jsonb_build_object('state', 'invalid'); end if;
  if i.status in ('claimed', 'opted_out', 'declined') then return jsonb_build_object('state', i.status); end if;
  select * into e from public.events where id = i.event_id;
  if i.expires_at < now() or not e.listing_only or e.status = 'archived' or coalesce(e.ends_at, e.starts_at, now()) < now() - interval '1 day' then
    if i.status <> 'expired' then update public.event_claim_invites set status = 'expired' where id = i.id; end if;
    return jsonb_build_object('state', 'expired');
  end if;
  if i.opened_at is null then update public.event_claim_invites set opened_at = now(), status = case when status in ('draft', 'sent') then 'opened' else status end where id = i.id; end if;
  select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(x.n, 0)) order by d), '[]'::jsonb) into v
    from generate_series((now() at time zone 'Asia/Kolkata')::date - 6, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d
    left join public.listing_views x on x.event_id = e.id and x.day = d::date;
  select coalesce(sum(n), 0) into total from public.listing_views where event_id = e.id;
  return jsonb_build_object('state', case when i.status = 'watching' then 'watching' else 'open' end, 'watch_until', i.watch_until,
    'contact_name', i.contact_name, 'expires_at', i.expires_at,
    'insights', jsonb_build_object(
      'views_total', total, 'views', v,
      'saves', (select count(*) from public.saved_events s where s.event_id = e.id),
      'interested', (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.status in ('new', 'contacted', 'follow_up_required')),
      'calls', (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.wants_help and l.status in ('new', 'contacted', 'follow_up_required'))),
    'interested', (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.status in ('new', 'contacted', 'follow_up_required')),
    'event', jsonb_build_object('id', e.id, 'slug', e.slug, 'title', e.title, 'city', e.city, 'venue_name', e.venue_name, 'category', e.category,
                                'starts_at', e.starts_at, 'ends_at', e.ends_at, 'timezone', e.timezone, 'external_url', e.external_url));
end $$;

revoke execute on function public.record_listing_view(uuid), public.claim_invite_watch(text) from public;
grant execute on function public.record_listing_view(uuid), public.claim_invite_watch(text) to anon, authenticated;
