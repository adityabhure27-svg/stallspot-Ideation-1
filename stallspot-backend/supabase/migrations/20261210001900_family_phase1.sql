-- StallSpot · 1900 · StallSpot family, phase 1: Gather (meetups + RSVP), Originals, Community groups
-- Additive. Existing events, leads and rules are unchanged. Owner decisions (10 Dec 2026): meetups are free to publish
-- (no plan credit), hosted by StallSpot or approved organizers; Originals are flagged by admins only.
--
-- Gather: a meetup is an event with category 'meetup' in 'lead_generation' mode, with an optional capacity.
--   An RSVP is a lead of type 'rsvp'. Going = open status and not waitlisted; Waitlist = waitlisted;
--   Attended = 'converted'; Cancelled by the attendee = 'closed'; Removed by the host = 'not_proceeding'.
--   When a going RSVP is cancelled or removed, the first person on the waitlist moves up and is told.
--   Reminder the day before (pg_cron, hourly). Cancelling a meetup tells everyone who RSVP'd.
-- Originals: events.is_original, set only through admin_set_original(). Badge + filter in discovery.
-- Community: community_groups (WhatsApp links by city), visible to signed-in users; admins manage them.

-- ---------- Gather ----------
alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category in ('flea_market', 'food_festival', 'art_craft', 'music', 'spiritual', 'exhibition', 'lifestyle', 'corporate', 'meetup', 'other'));
alter table public.events add column capacity int check (capacity is null or capacity between 1 and 5000);
alter table public.events add constraint events_meetup_mode check (category <> 'meetup' or operating_mode = 'lead_generation');
alter table public.events add column is_original boolean not null default false;

alter table public.vendor_alerts drop constraint if exists vendor_alerts_categories_check;
alter table public.vendor_alerts add constraint vendor_alerts_categories_check
  check (categories is null or categories <@ array['flea_market', 'food_festival', 'art_craft', 'music', 'spiritual', 'exhibition', 'lifestyle', 'corporate', 'meetup', 'other']);

alter table public.vendor_leads add column waitlisted boolean not null default false;
-- One open RSVP per person per meetup (an attendee who cancelled can RSVP again).
create unique index one_open_rsvp on public.vendor_leads (event_id, vendor_user_id)
  where lead_type = 'rsvp' and status in ('new', 'contacted', 'follow_up_required', 'converted');
create index rsvp_waitlist_idx on public.vendor_leads (event_id, created_at) where lead_type = 'rsvp' and waitlisted;

create or replace function private.meetup_going(p_event uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.vendor_leads
  where event_id = p_event and lead_type = 'rsvp' and not waitlisted
    and status in ('new', 'contacted', 'follow_up_required', 'converted')
$$;

-- RSVP to a meetup. Any signed-in account can RSVP (vendors, organizers). Returns the lead id; repeat calls return
-- the open RSVP instead of creating a second one.
create or replace function public.rsvp_meetup(p_event uuid, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); e public.events; lid uuid; is_full boolean;
begin
  select * into e from public.events where id = p_event for update;  -- serializes RSVPs per meetup (capacity)
  if e.id is null or not private.is_public_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if e.category <> 'meetup' then perform private.fail('SS409', 'This event isn''t a meetup'); end if;
  if e.status <> 'published' then perform private.fail('SS409', 'RSVPs are closed for this meetup'); end if;
  if e.starts_at is not null and e.starts_at < now() then perform private.fail('SS409', 'This meetup has already started'); end if;
  select id into lid from public.vendor_leads
    where event_id = p_event and vendor_user_id = uid and lead_type = 'rsvp'
      and status in ('new', 'contacted', 'follow_up_required', 'converted');
  if lid is not null then return lid; end if;
  perform private.check_rate(uid);
  is_full := e.capacity is not null and private.meetup_going(p_event) >= e.capacity;
  insert into public.vendor_leads (event_id, organizer_id, vendor_user_id, lead_type, message, waitlisted, source)
  values (p_event, e.organizer_id, uid, 'rsvp', nullif(left(trim(p_note), 500), ''), is_full, 'web')
  returning id into lid;
  perform private.log('rsvp.created', 'lead', lid, p_event, e.organizer_id, uid, null, case when is_full then 'waitlist' else 'going' end);
  perform private.notify(uid, 'rsvp.' || case when is_full then 'waitlist' else 'going' end, 'lead', lid, p_event,
    case when is_full then 'You’re on the waitlist' else 'You’re going' end,
    e.title || case when is_full then ': we’ll tell you if a spot opens.' else '' end, '/e/' || e.slug, 'rsvp-' || lid);
  perform private.notify_organizer(p_event, 'lead.new', 'lead', lid, case when is_full then 'New RSVP (waitlist)' else 'New RSVP' end,
    e.title, '/organizer/leads', 'lead-new-' || lid);
  return lid;
end $$;

-- The attendee cancels their own RSVP.
create or replace function public.cancel_rsvp(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); l public.vendor_leads;
begin
  select * into l from public.vendor_leads
    where event_id = p_event and vendor_user_id = uid and lead_type = 'rsvp' and status in ('new', 'contacted', 'follow_up_required')
    for update;
  if l.id is null then perform private.fail('SS404', 'You don’t have an RSVP for this meetup'); end if;
  update public.vendor_leads set status = 'closed' where id = l.id;
  perform private.log('rsvp.cancelled', 'lead', l.id, p_event, l.organizer_id, uid, 'open', 'closed');
end $$;

-- My RSVP for one meetup, plus how many are going and the capacity (for the event page).
create or replace function public.meetup_status(p_event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'going', private.meetup_going(e.id),
    'capacity', e.capacity,
    'mine', (select jsonb_build_object('id', l.id, 'waitlisted', l.waitlisted, 'status', l.status)
             from public.vendor_leads l
             where l.event_id = e.id and l.vendor_user_id = auth.uid() and l.lead_type = 'rsvp'
               and l.status in ('new', 'contacted', 'follow_up_required', 'converted')
             limit 1))
  from public.events e where e.id = p_event and e.category = 'meetup' and private.is_public_event(e.id)
$$;

-- Waitlist: when a going RSVP is cancelled or removed, the earliest waitlisted RSVP moves up.
create or replace function private.promote_meetup_waitlist() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e public.events; nxt public.vendor_leads;
begin
  if new.lead_type <> 'rsvp' or old.waitlisted or old.status = new.status
     or new.status not in ('closed', 'not_proceeding') or old.status not in ('new', 'contacted', 'follow_up_required') then
    return new;
  end if;
  select * into e from public.events where id = new.event_id;
  if e.status <> 'published' or (e.starts_at is not null and e.starts_at < now()) then return new; end if;
  if e.capacity is not null and private.meetup_going(e.id) >= e.capacity then return new; end if;
  select * into nxt from public.vendor_leads
    where event_id = e.id and lead_type = 'rsvp' and waitlisted and status in ('new', 'contacted', 'follow_up_required')
    order by created_at limit 1 for update skip locked;
  if nxt.id is null then return new; end if;
  update public.vendor_leads set waitlisted = false where id = nxt.id;
  perform private.log('rsvp.promoted', 'lead', nxt.id, e.id, e.organizer_id, nxt.vendor_user_id, 'waitlist', 'going');
  perform private.notify(nxt.vendor_user_id, 'rsvp.going', 'lead', nxt.id, e.id, 'A spot opened: you’re going', e.title, '/e/' || e.slug, 'rsvp-promoted-' || nxt.id);
  return new;
end $$;
create trigger rsvp_waitlist_promote after update of status on public.vendor_leads
  for each row execute function private.promote_meetup_waitlist();

-- A cancelled meetup tells everyone with an open RSVP.
create or replace function private.notify_meetup_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.category <> 'meetup' or new.status <> 'cancelled' or old.status = 'cancelled' then return new; end if;
  for r in select id, vendor_user_id from public.vendor_leads
           where event_id = new.id and lead_type = 'rsvp' and status in ('new', 'contacted', 'follow_up_required') loop
    perform private.notify(r.vendor_user_id, 'rsvp.cancelled', 'lead', r.id, new.id, 'Meetup cancelled', new.title, '/e/' || new.slug, 'rsvp-event-cancelled-' || r.id);
  end loop;
  return new;
end $$;
create trigger meetup_cancel_notify after update of status on public.events
  for each row execute function private.notify_meetup_cancel();

-- Reminder for going RSVPs, once, when the meetup starts within the next 24 hours.
create or replace function public.send_meetup_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  for r in select l.id, l.vendor_user_id, e.id as event_id, e.title, e.slug, e.venue_name
           from public.vendor_leads l join public.events e on e.id = l.event_id
           where e.category = 'meetup' and e.status = 'published' and e.starts_at between now() and now() + interval '24 hours'
             and l.lead_type = 'rsvp' and not l.waitlisted and l.status in ('new', 'contacted', 'follow_up_required') loop
    perform private.notify(r.vendor_user_id, 'rsvp.reminder', 'lead', r.id, r.event_id, 'Tomorrow: ' || r.title,
      coalesce('At ' || r.venue_name || '. ', '') || 'Can’t make it? Cancel your RSVP so someone on the waitlist can come.', '/e/' || r.slug, 'rsvp-reminder-' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.send_meetup_reminders() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('stallspot-meetup-reminders', '7 * * * *', 'select public.send_meetup_reminders()');
  end if;
exception when others then
  raise notice 'meetup reminders not scheduled (%)', sqlerrm;
end $$;

-- Meetups publish without a plan credit (owner decision 1) and don't count against the plan's event limit.
create or replace function public.publish_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; o public.organizer_profiles; sub public.organizer_subscriptions; used int;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  perform private.assert_state(e.status::text, array['draft'], 'Event');
  select * into o from public.organizer_profiles where id = e.organizer_id;
  if private.setting_bool('organizer_approval_required') and o.status <> 'approved' then
    perform private.fail('SS403', 'Your organizer account must be approved before publishing');
  end if;
  if e.venue_name is null or e.city is null or e.starts_at is null or e.ends_at is null then
    perform private.fail('SS422', 'Add venue, city, start and end before publishing');
  end if;
  if e.operating_mode in ('website_booking', 'combined') then
    if not exists (select 1 from public.event_stalls where event_id = p_event and base_status = 'available') then
      perform private.fail('SS422', 'Online booking needs at least one available stall');
    end if;
    if not exists (select 1 from public.event_payment_settings where event_id = p_event) then
      perform private.fail('SS422', 'Online booking needs payment instructions');
    end if;
  end if;
  if e.operating_mode = 'lead_generation' and e.category <> 'meetup' and not (e.allow_enquiry or e.allow_callback) then
    perform private.fail('SS422', 'Lead generation needs enquiries or callbacks switched on');
  end if;
  if e.category <> 'meetup' and private.setting_bool('require_active_subscription_to_publish') then
    select * into sub from public.organizer_subscriptions
      where organizer_id = e.organizer_id and status = 'active' and (ends_at is null or ends_at > now());
    if sub.id is null then perform private.fail('SS403', 'An active subscription is needed to publish'); end if;
    select count(*) into used from public.events
      where organizer_id = e.organizer_id and category <> 'meetup' and published_at is not null and published_at >= coalesce(sub.starts_at, '-infinity');
    if used >= sub.event_quota then perform private.fail('SS403', 'Your plan''s event limit has been reached'); end if;
  end if;
  update public.events set status = 'published', published_at = now() where id = p_event;
  perform private.log('event.published', 'event', p_event, p_event, e.organizer_id, null, 'draft', 'published');
end $$;

-- create_event / update_event accept "capacity" (same contract otherwise). Meetups always run in lead mode.
create or replace function private.events_meetup_defaults() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.category = 'meetup' then
    new.operating_mode := 'lead_generation';
  else
    new.capacity := null;
  end if;
  return new;
end $$;
create trigger events_meetup_defaults before insert or update of category, operating_mode, capacity on public.events
  for each row execute function private.events_meetup_defaults();

create or replace function public.set_event_capacity(p_event uuid, p_capacity int) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if e.category <> 'meetup' then perform private.fail('SS422', 'Only meetups have a capacity'); end if;
  if p_capacity is not null and p_capacity < private.meetup_going(p_event) then
    perform private.fail('SS422', 'More people are already going than that. Pick a number of at least ' || private.meetup_going(p_event) || '.');
  end if;
  update public.events set capacity = p_capacity where id = p_event;
end $$;

-- Brand alerts: a published meetup is announced as a meetup, not as "Stalls open". Same matching rules otherwise.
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
    perform private.notify(r.user_id, case when new.category = 'meetup' then 'event.meetup_new' else 'event.stalls_open' end, 'event', new.id, new.id,
      case when new.category = 'meetup' then 'New meetup: ' else 'Stalls open: ' end || new.title,
      concat_ws(' · ', host, new.venue_name, new.city, to_char(new.starts_at at time zone 'Asia/Kolkata', 'DD Mon')),
      '/e/' || new.slug, 'stalls-open-' || new.id);
    n := n + 1;
  end loop;
  if n > 0 then perform private.log('event.alerts_sent', 'event', new.id, new.id, new.organizer_id, null, null, null, null, jsonb_build_object('vendors', n)); end if;
  return new;
end $$;

-- ---------- Originals ----------
create or replace function public.admin_set_original(p_event uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); e public.events;
begin
  select * into e from public.events where id = p_event for update;
  if e.id is null then perform private.fail('SS404', 'Event not found'); end if;
  update public.events set is_original = coalesce(p_on, false) where id = p_event;
  perform private.log('event.original', 'event', p_event, p_event, e.organizer_id, null, e.is_original::text, coalesce(p_on, false)::text);
end $$;

-- Organizers can't set the flag: it is only written by admin_set_original (which runs as the owner).
create or replace function private.events_original_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_original is distinct from old.is_original and auth.uid() is not null and not private.is_admin() then
    new.is_original := old.is_original;
  end if;
  return new;
end $$;
create trigger events_original_guard before update of is_original on public.events
  for each row execute function private.events_original_guard();

-- Discovery: adds the Originals filter and returns is_original and capacity. Same contract otherwise.
drop function if exists public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int);
create function public.discover_events(
  p_q text default null, p_city text default null, p_category text default null,
  p_from timestamptz default null, p_to timestamptz default null,
  p_sort text default 'soonest', p_saved_only boolean default false,
  p_limit int default 12, p_offset int default 0, p_original boolean default false
) returns table (
  id uuid, slug text, title text, city text, venue_name text, starts_at timestamptz, ends_at timestamptz, timezone text,
  category text, operating_mode public.event_mode, status public.event_status, pricing_display text, cover_image_path text,
  organizer_name text, min_price numeric, published_at timestamptz, is_saved boolean, is_original boolean, capacity int, total_count bigint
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
      and (not p_saved_only or exists (select 1 from public.saved_events s where s.event_id = e.id and s.user_id = (select auth.uid())))
      and (not coalesce(p_original, false) or e.is_original)
  )
  select b.id, b.slug, b.title, b.city, b.venue_name, b.starts_at, b.ends_at, b.timezone, b.category, b.operating_mode, b.status,
         b.pricing_display, b.cover_image_path, b.organizer_name,
         (select min(s.price_amount) from public.event_stalls s where s.event_id = b.id and s.base_status = 'available'),
         b.published_at,
         exists (select 1 from public.saved_events s where s.event_id = b.id and s.user_id = (select auth.uid())),
         b.is_original, b.capacity,
         count(*) over ()
  from base b
  order by
    case when p_sort = 'newest' then b.published_at end desc nulls last,
    case when p_sort <> 'newest' then b.starts_at end asc nulls last,
    b.title
  limit least(greatest(coalesce(p_limit, 12), 1), 48) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ---------- Community ----------
create table public.community_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 3 and 80),
  city        text check (char_length(city) <= 60),               -- null = all of India
  audience    text not null default 'everyone' check (audience in ('vendors', 'organizers', 'everyone')),
  link        text not null check (link ~ '^https://(chat\.whatsapp\.com/[A-Za-z0-9]{10,40}|(www\.)?whatsapp\.com/channel/[A-Za-z0-9]{10,40})$'),
  moderator   text not null check (char_length(moderator) between 2 and 80),
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index community_groups_list_idx on public.community_groups (is_active, city, sort_order);
create index community_groups_created_by_idx on public.community_groups (created_by);
create trigger community_groups_touch before update on public.community_groups for each row execute function private.touch_updated_at();
alter table public.community_groups enable row level security;
-- Links are shown to signed-in people only (keeps them away from scrapers); admins also see retired groups.
create policy community_groups_read on public.community_groups for select to authenticated
  using (is_active or private.is_admin());
revoke all on public.community_groups from anon, authenticated;
grant select on public.community_groups to authenticated;

create or replace function public.admin_save_community_group(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); gid uuid := (p ->> 'id')::uuid;
begin
  if gid is null then
    insert into public.community_groups (name, city, audience, link, moderator, is_active, sort_order, created_by)
    values (trim(p ->> 'name'), nullif(trim(p ->> 'city'), ''), coalesce(p ->> 'audience', 'everyone'), trim(p ->> 'link'),
            trim(p ->> 'moderator'), coalesce((p ->> 'is_active')::boolean, true), coalesce((p ->> 'sort_order')::int, 0), uid)
    returning id into gid;
    perform private.log('community.group_added', 'community_group', gid, null, null, null, null, 'active');
  else
    update public.community_groups set
      name = coalesce(trim(p ->> 'name'), name),
      city = case when p ? 'city' then nullif(trim(p ->> 'city'), '') else city end,
      audience = coalesce(p ->> 'audience', audience),
      link = coalesce(trim(p ->> 'link'), link),
      moderator = coalesce(trim(p ->> 'moderator'), moderator),
      is_active = coalesce((p ->> 'is_active')::boolean, is_active),
      sort_order = coalesce((p ->> 'sort_order')::int, sort_order)
    where id = gid;
    if not found then perform private.fail('SS404', 'Group not found'); end if;
    perform private.log('community.group_updated', 'community_group', gid, null, null, null, null, null);
  end if;
  return gid;
end $$;

-- ---------- grants ----------
revoke execute on function public.rsvp_meetup(uuid, text), public.cancel_rsvp(uuid), public.set_event_capacity(uuid, int),
  public.admin_set_original(uuid, boolean), public.admin_save_community_group(jsonb) from public, anon;
grant execute on function public.rsvp_meetup(uuid, text), public.cancel_rsvp(uuid), public.set_event_capacity(uuid, int),
  public.admin_set_original(uuid, boolean), public.admin_save_community_group(jsonb) to authenticated;
grant execute on function public.meetup_status(uuid) to anon, authenticated;
grant execute on function public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int, boolean) to anon, authenticated;
