-- StallSpot · 2500 · vendor brand profiles, organizer invites (one or many), "Get me a stall" help on listed markets,
-- stall info on listings, alerts for new listings. Owner approved 12 Dec 2026 ("Yes" to ideas 1–4). Additive.
--
-- Brand profile  = the vendor profile plus a public handle (/v/<handle>), logo, cover, up to 8 product photos, price range
--                  and stall needs. Phone and email are never shown; organizers reach vendors only through invites.
--                  "Open to invites" and "public page" are the vendor's own switches (both on by default, explained on screen).
-- Invite         = an organizer asks a vendor to request a stall at a published event that takes stall requests.
--                  invite ≠ stall request ≠ proposed stall ≠ payment ≠ booking. Accepting an invite only SENDS a stall
--                  request (the normal flow follows); an invite can suggest a stall but never reserves it.
--                  Limits: 50 vendors per send, 200 per organizer per day, one open invite per vendor per event,
--                  7-day expiry. Vendors can mute an organizer or switch invites off.
-- Get me a stall = on a listed market, the vendor's "I want a stall here" also asks StallSpot to contact the organizer for
--                  them, sharing their business name, category and phone (said on the button). Admins see the list.

-- ---------- brand profile ----------
alter table public.vendor_profiles
  add column handle text check (handle ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  add column tagline text check (char_length(tagline) <= 120),
  add column logo_path text check (char_length(logo_path) <= 300),
  add column cover_path text check (char_length(cover_path) <= 300),
  add column gallery text[] not null default '{}' check (cardinality(gallery) <= 8),
  add column price_range text check (char_length(price_range) <= 40),
  add column stall_size text check (char_length(stall_size) <= 60),
  add column needs_power boolean not null default false,
  add column needs_table boolean not null default false,
  add column open_to_invites boolean not null default true,
  add column is_public boolean not null default true;
create unique index vendor_profiles_handle_key on public.vendor_profiles (handle) where handle is not null;

-- Give every existing vendor a handle from their business name (unique; a short suffix only when needed).
create or replace function private.make_handle(p_name text, p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare base text := trim(both '-' from left(regexp_replace(lower(coalesce(p_name, 'vendor')), '[^a-z0-9]+', '-', 'g'), 32)); h text;
begin
  if char_length(base) < 3 then base := 'vendor-' || coalesce(nullif(base, ''), 'x'); end if;
  h := base;
  while exists (select 1 from public.vendor_profiles where handle = h and user_id <> p_user) loop
    h := base || '-' || left(replace(gen_random_uuid()::text, '-', ''), 4);
  end loop;
  return h;
end $$;
update public.vendor_profiles set handle = private.make_handle(business_name, user_id) where handle is null;
create or replace function private.vendor_handle_default() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.handle is null then new.handle := private.make_handle(new.business_name, new.user_id); end if;
  return new;
end $$;
create trigger vendor_profiles_handle before insert on public.vendor_profiles for each row execute function private.vendor_handle_default();

-- Uploads for the brand page: vendor-media/{user_id}/… (public bucket, 5 MB, JPG/PNG/WebP). The audit (2000) turned
-- uploads off because nothing used them; brand pages do now.
drop policy if exists "vendor media: own folder" on storage.objects;
create policy "vendor media: own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'vendor-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create or replace function public.save_brand_profile(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); h text := lower(trim(p ->> 'handle')); g text[]; x text;
begin
  if not exists (select 1 from public.vendor_profiles where user_id = uid) then perform private.fail('SS403', 'Set up your vendor profile first'); end if;
  if h is not null and h !~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$' then perform private.fail('SS422', 'Your link can use small letters, numbers and dashes (3–40 characters)'); end if;
  if h is not null and exists (select 1 from public.vendor_profiles where handle = h and user_id <> uid) then perform private.fail('SS409', 'That link is taken. Try another'); end if;
  if p ? 'gallery' then
    select coalesce(array_agg(v), '{}') into g from jsonb_array_elements_text(p -> 'gallery') v;
    if cardinality(g) > 8 then perform private.fail('SS422', 'Add up to 8 product photos'); end if;
  end if;
  -- every photo must be in the vendor's own folder
  foreach x in array coalesce(g, '{}') || array_remove(array[p ->> 'logo_path', p ->> 'cover_path'], null) loop
    if split_part(x, '/', 1) <> uid::text then perform private.fail('SS422', 'Photos must be uploaded from your own account'); end if;
  end loop;
  update public.vendor_profiles set
    handle          = coalesce(h, handle),
    tagline         = case when p ? 'tagline' then nullif(trim(p ->> 'tagline'), '') else tagline end,
    description     = case when p ? 'description' then nullif(trim(p ->> 'description'), '') else description end,
    category        = case when p ? 'category' then nullif(trim(p ->> 'category'), '') else category end,
    city            = case when p ? 'city' then nullif(trim(p ->> 'city'), '') else city end,
    instagram       = case when p ? 'instagram' then nullif(trim(both '@' from trim(p ->> 'instagram')), '') else instagram end,
    website         = case when p ? 'website' then nullif(trim(p ->> 'website'), '') else website end,
    logo_path       = case when p ? 'logo_path' then nullif(p ->> 'logo_path', '') else logo_path end,
    cover_path      = case when p ? 'cover_path' then nullif(p ->> 'cover_path', '') else cover_path end,
    gallery         = coalesce(g, gallery),
    price_range     = case when p ? 'price_range' then nullif(trim(p ->> 'price_range'), '') else price_range end,
    stall_size      = case when p ? 'stall_size' then nullif(trim(p ->> 'stall_size'), '') else stall_size end,
    needs_power     = coalesce((p ->> 'needs_power')::boolean, needs_power),
    needs_table     = coalesce((p ->> 'needs_table')::boolean, needs_table),
    open_to_invites = coalesce((p ->> 'open_to_invites')::boolean, open_to_invites),
    is_public       = coalesce((p ->> 'is_public')::boolean, is_public)
  where user_id = uid
  returning handle into h;
  return h;
end $$;

-- ---------- invites ----------
create table public.event_vendor_invites (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  organizer_id    uuid not null references public.organizer_profiles(id) on delete cascade,
  vendor_user_id  uuid not null references public.vendor_profiles(user_id) on delete cascade,
  stall_id        uuid references public.event_stalls(id) on delete set null,   -- a suggestion, never a reservation
  message         text check (char_length(message) <= 500),
  status          text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'withdrawn', 'expired')),
  request_id      uuid references public.booking_requests(id) on delete set null,
  expires_at      timestamptz not null default now() + interval '7 days',
  created_by      uuid references public.profiles(id) on delete set null,
  responded_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index one_open_invite on public.event_vendor_invites (event_id, vendor_user_id) where status = 'sent';
create index vendor_invites_vendor_idx on public.event_vendor_invites (vendor_user_id, created_at desc);
create index vendor_invites_event_idx on public.event_vendor_invites (event_id);
create index vendor_invites_org_day_idx on public.event_vendor_invites (organizer_id, created_at);
create index vendor_invites_stall_idx on public.event_vendor_invites (stall_id);
create index vendor_invites_request_idx on public.event_vendor_invites (request_id);
create index vendor_invites_created_by_idx on public.event_vendor_invites (created_by);
create trigger event_vendor_invites_touch before update on public.event_vendor_invites for each row execute function private.touch_updated_at();
alter table public.event_vendor_invites enable row level security;
create policy vendor_invites_read on public.event_vendor_invites for select to authenticated
  using (vendor_user_id = (select auth.uid()) or private.can_operate_event(event_id) or private.is_admin());
revoke all on public.event_vendor_invites from anon, authenticated;
grant select on public.event_vendor_invites to authenticated;

create table public.vendor_muted_organizers (
  vendor_user_id uuid not null references public.vendor_profiles(user_id) on delete cascade,
  organizer_id   uuid not null references public.organizer_profiles(id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (vendor_user_id, organizer_id)
);
create index vendor_muted_org_idx on public.vendor_muted_organizers (organizer_id);
alter table public.vendor_muted_organizers enable row level security;
create policy vendor_muted_own on public.vendor_muted_organizers for select to authenticated using (vendor_user_id = (select auth.uid()));
revoke all on public.vendor_muted_organizers from anon, authenticated;
grant select on public.vendor_muted_organizers to authenticated;

-- Track record shown to organizers: events where the organizer confirmed the booking (can't be self-declared).
create or replace function private.vendor_stats(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'events_done', (select count(distinct b.event_id) from public.bookings b join public.events e on e.id = b.event_id
                    where b.vendor_user_id = p_user and b.status = 'confirmed' and coalesce(e.ends_at, e.starts_at) < now()),
    'upcoming', (select count(distinct b.event_id) from public.bookings b join public.events e on e.id = b.event_id
                 where b.vendor_user_id = p_user and b.status = 'confirmed' and coalesce(e.ends_at, e.starts_at) >= now()),
    'invites', (select count(*) from public.event_vendor_invites i where i.vendor_user_id = p_user and i.created_at < now() - interval '2 days'),
    'responded', (select count(*) from public.event_vendor_invites i where i.vendor_user_id = p_user and i.created_at < now() - interval '2 days' and i.status in ('accepted', 'declined')))
$$;

-- Public brand page (no sign-in). Only public profiles; never phone, email, FSSAI number or legal details.
create or replace function public.brand_profile(p_handle text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', v.user_id, 'handle', v.handle, 'business_name', v.business_name, 'tagline', v.tagline,
    'description', v.description, 'category', v.category, 'city', v.city, 'instagram', v.instagram, 'website', v.website,
    'logo_path', v.logo_path, 'cover_path', v.cover_path, 'gallery', to_jsonb(v.gallery), 'price_range', v.price_range,
    'stall_size', v.stall_size, 'needs_power', v.needs_power, 'needs_table', v.needs_table, 'open_to_invites', v.open_to_invites,
    'food_licensed', v.fssai_number is not null, 'since', v.created_at, 'stats', private.vendor_stats(v.user_id),
    'is_mine', coalesce(v.user_id = auth.uid(), false))
  from public.vendor_profiles v
  join public.user_role_memberships m on m.user_id = v.user_id and m.role = 'vendor' and m.status = 'active'
  where v.handle = lower(trim(p_handle)) and (v.is_public or v.user_id = auth.uid() or private.is_admin()
        or exists (select 1 from public.organizer_profiles o where o.owner_user_id = auth.uid() and o.status = 'approved'))
$$;

-- Organizers find vendors who are open to invites. With p_event: whether each is already invited / has a request, and
-- whether they have a confirmed stall elsewhere on those dates.
create or replace function public.find_vendors(p_event uuid default null, p_q text default null, p_category text default null,
                                               p_city text default null, p_limit int default 24, p_offset int default 0)
returns table (user_id uuid, handle text, business_name text, tagline text, category text, city text, logo_path text, cover_path text,
               gallery text[], price_range text, needs_power boolean, food_licensed boolean, stats jsonb,
               invited boolean, requested boolean, busy boolean, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
declare e public.events;
begin
  if not exists (select 1 from public.organizer_profiles o where o.owner_user_id = auth.uid())
     and not exists (select 1 from public.user_role_memberships m where m.user_id = auth.uid() and m.role = 'organizer' and m.status = 'active')
     and not private.is_admin() then
    perform private.fail('SS403', 'Only organizers can browse vendors');
  end if;
  if p_event is not null then
    select * into e from public.events where id = p_event;
    if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  end if;
  return query
  select v.user_id, v.handle, v.business_name, v.tagline, v.category, v.city, v.logo_path, v.cover_path, v.gallery, v.price_range,
    v.needs_power, v.fssai_number is not null, private.vendor_stats(v.user_id),
    e.id is not null and exists (select 1 from public.event_vendor_invites i where i.event_id = e.id and i.vendor_user_id = v.user_id and i.status = 'sent' and i.expires_at > now()),
    e.id is not null and exists (select 1 from public.booking_requests r where r.event_id = e.id and r.vendor_user_id = v.user_id and r.status in ('requested', 'under_review', 'more_info_required', 'approved')),
    e.id is not null and exists (select 1 from public.bookings b join public.events x on x.id = b.event_id
      where b.vendor_user_id = v.user_id and b.status = 'confirmed' and x.id <> e.id
        and x.starts_at <= coalesce(e.ends_at, e.starts_at) and coalesce(x.ends_at, x.starts_at) >= e.starts_at),
    count(*) over ()
  from public.vendor_profiles v
  join public.user_role_memberships m on m.user_id = v.user_id and m.role = 'vendor' and m.status = 'active'
  where v.open_to_invites and v.business_name <> 'Deleted vendor'
    and v.user_id <> auth.uid()
    and (p_q is null or v.business_name ilike '%' || p_q || '%' or v.category ilike '%' || p_q || '%' or v.tagline ilike '%' || p_q || '%')
    and (p_category is null or v.category ilike '%' || p_category || '%')
    and (p_city is null or v.city ilike p_city)
    and (e.id is null or not exists (select 1 from public.vendor_muted_organizers mu where mu.vendor_user_id = v.user_id and mu.organizer_id = e.organizer_id))
  order by (v.logo_path is not null) desc, cardinality(v.gallery) desc, v.updated_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Send invites to one vendor or many. Returns how many were sent and why any were skipped.
create or replace function public.invite_vendors(p_event uuid, p_vendors uuid[], p_message text default null, p_stall uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); e public.events; v uuid; sent int := 0; skipped int := 0; today int; iid uuid;
begin
  select * into e from public.events where id = p_event;
  if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if e.listing_only then perform private.fail('SS409', 'Claim this event before inviting vendors'); end if;
  if e.status <> 'published' or e.operating_mode = 'lead_generation' then
    perform private.fail('SS409', 'Publish the event with stall requests switched on before inviting vendors');
  end if;
  if coalesce(cardinality(p_vendors), 0) = 0 then perform private.fail('SS422', 'Choose at least one vendor'); end if;
  if cardinality(p_vendors) > 50 then perform private.fail('SS422', 'Invite up to 50 vendors at a time'); end if;
  if p_stall is not null and (cardinality(p_vendors) > 1 or not exists (select 1 from public.event_stalls where id = p_stall and event_id = p_event and base_status = 'available')) then
    perform private.fail('SS422', 'Suggest a stall only when inviting one vendor, and only an available one');
  end if;
  select count(*) into today from public.event_vendor_invites where organizer_id = e.organizer_id and created_at > now() - interval '1 day';
  if today + cardinality(p_vendors) > 200 then perform private.fail('SS429', 'You can send up to 200 invites a day. ' || greatest(200 - today, 0) || ' left today'); end if;
  -- expire old invites so a vendor can be invited again
  update public.event_vendor_invites set status = 'expired' where event_id = p_event and status = 'sent' and expires_at <= now();
  foreach v in array (select array_agg(distinct x) from unnest(p_vendors) x) loop
    if not exists (select 1 from public.vendor_profiles p join public.user_role_memberships m on m.user_id = p.user_id and m.role = 'vendor' and m.status = 'active'
                   where p.user_id = v and p.open_to_invites)
       or exists (select 1 from public.vendor_muted_organizers where vendor_user_id = v and organizer_id = e.organizer_id)
       or exists (select 1 from public.event_vendor_invites where event_id = p_event and vendor_user_id = v and status = 'sent')
       or exists (select 1 from public.booking_requests where event_id = p_event and vendor_user_id = v and status in ('requested', 'under_review', 'more_info_required', 'approved'))
       or exists (select 1 from public.bookings where event_id = p_event and vendor_user_id = v and status in ('awaiting_payment', 'payment_submitted', 'confirmed'))
       or v = uid then
      skipped := skipped + 1; continue;
    end if;
    insert into public.event_vendor_invites (event_id, organizer_id, vendor_user_id, stall_id, message, created_by)
    values (p_event, e.organizer_id, v, p_stall, nullif(left(trim(p_message), 500), ''), uid) returning id into iid;
    perform private.notify(v, 'invite.new', 'vendor_invite', iid, p_event, 'You’re invited: ' || e.title,
      concat_ws(' · ', (select display_name from public.organizer_profiles where id = e.organizer_id), e.city, to_char(e.starts_at at time zone 'Asia/Kolkata', 'DD Mon')),
      '/vendor/requests', 'invite-' || iid);
    sent := sent + 1;
  end loop;
  if sent > 0 then perform private.log('invite.vendors', 'event', p_event, p_event, e.organizer_id, null, null, null, null, jsonb_build_object('sent', sent, 'skipped', skipped)); end if;
  return jsonb_build_object('sent', sent, 'skipped', skipped);
end $$;

create or replace function public.withdraw_vendor_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.event_vendor_invites;
begin
  perform private.require_auth();
  select * into i from public.event_vendor_invites where id = p_invite for update;
  if i.id is null or not private.can_operate_event(i.event_id) then perform private.fail('SS404', 'Invite not found'); end if;
  if i.status <> 'sent' then perform private.fail('SS409', 'This invite has already been answered'); end if;
  update public.event_vendor_invites set status = 'withdrawn' where id = p_invite;
end $$;

-- The vendor answers. Accepting sends a normal stall request (with the suggested stall as their preference); it books nothing.
create or replace function public.respond_vendor_invite(p_invite uuid, p_accept boolean, p_notes text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); i public.event_vendor_invites; rid uuid;
begin
  select * into i from public.event_vendor_invites where id = p_invite and vendor_user_id = uid for update;
  if i.id is null then perform private.fail('SS404', 'Invite not found'); end if;
  if i.status <> 'sent' then perform private.fail('SS409', 'You’ve already answered this invite'); end if;
  if i.expires_at <= now() then update public.event_vendor_invites set status = 'expired' where id = i.id; perform private.fail('SS409', 'This invite has expired'); end if;
  if p_accept then
    rid := public.submit_booking_request(i.event_id, null,
      case when exists (select 1 from public.event_stalls s where s.id = i.stall_id and s.base_status = 'available') then i.stall_id end,
      (select needs_power from public.vendor_profiles where user_id = uid), (select stall_size from public.vendor_profiles where user_id = uid),
      coalesce(nullif(trim(p_notes), ''), 'Replying to your invite'), 'invite-' || i.id, 'web');
    update public.event_vendor_invites set status = 'accepted', request_id = rid, responded_at = now() where id = i.id;
  else
    update public.event_vendor_invites set status = 'declined', responded_at = now() where id = i.id;
  end if;
  perform private.log('invite.' || case when p_accept then 'accepted' else 'declined' end, 'vendor_invite', i.id, i.event_id, i.organizer_id, uid, 'sent', case when p_accept then 'accepted' else 'declined' end);
  return rid;
end $$;

create or replace function public.mute_organizer(p_organizer uuid, p_mute boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth();
begin
  if not exists (select 1 from public.vendor_profiles where user_id = uid) then perform private.fail('SS403', 'Set up your vendor profile first'); end if;
  if p_mute then
    insert into public.vendor_muted_organizers (vendor_user_id, organizer_id) values (uid, p_organizer) on conflict do nothing;
    update public.event_vendor_invites set status = 'declined', responded_at = now() where vendor_user_id = uid and organizer_id = p_organizer and status = 'sent';
  else
    delete from public.vendor_muted_organizers where vendor_user_id = uid and organizer_id = p_organizer;
  end if;
end $$;

-- ---------- listed markets: stall info, "Get me a stall", alerts ----------
alter table public.events add column booking_info text check (char_length(booking_info) <= 500);   -- how to get a stall (listed markets)
alter table public.vendor_leads add column wants_help boolean not null default false;              -- asked StallSpot to contact the organizer

drop function if exists public.want_stall(uuid, text);
create function public.want_stall(p_event uuid, p_note text default null, p_help boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); e public.events; lid uuid; helped boolean;
begin
  select * into e from public.events where id = p_event;
  if e.id is null or not private.is_public_event(p_event) or not e.listing_only then perform private.fail('SS404', 'Listing not found'); end if;
  select id, wants_help into lid, helped from public.vendor_leads where event_id = p_event and vendor_user_id = uid and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required');
  if lid is null then
    perform private.check_rate(uid);
    insert into public.vendor_leads (event_id, organizer_id, vendor_user_id, lead_type, message, source, wants_help)
    values (p_event, e.organizer_id, uid, 'interest', nullif(left(trim(p_note), 500), ''), 'web', coalesce(p_help, false)) returning id into lid;
    perform private.log('listing.interest', 'lead', lid, p_event, e.organizer_id, uid, null, 'new');
  elsif coalesce(p_help, false) and not helped then
    update public.vendor_leads set wants_help = true where id = lid;
  else
    return lid;
  end if;
  if coalesce(p_help, false) then
    perform private.notify_admins('listing.help', 'event', e.id, 'A vendor wants a stall at a listed market', e.title || ' · ' || coalesce(e.city, ''),
      '/admin/outreach', 'listing-help-' || e.id || '-' || to_char(now(), 'YYYYMMDD'));
  end if;
  return lid;
end $$;

-- Admins see who asked for help at a listed market, to contact the organizer on their behalf.
create or replace function public.admin_listing_vendors(p_event uuid) returns table (lead_id uuid, business_name text, category text, city text,
  phone text, handle text, wants_help boolean, status text, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select l.id, v.business_name, v.category, v.city, v.contact_phone, v.handle, l.wants_help, l.status::text, l.message, l.created_at
  from public.vendor_leads l join public.vendor_profiles v on v.user_id = l.vendor_user_id
  where l.event_id = p_event and l.lead_type = 'interest' order by l.wants_help desc, l.created_at;
end $$;

-- Overview gains the number of vendors asking for help (drop + recreate: new column).
drop function if exists public.admin_outreach_overview();
create function public.admin_outreach_overview() returns table (
  event_id uuid, slug text, title text, city text, starts_at timestamptz, listing_only boolean, external_url text,
  interested bigint, wants_help bigint, invite_id uuid, invite_status text, contact_name text, contact_email text, channel text, invite_created_at timestamptz, invites bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select e.id, e.slug, e.title, e.city, e.starts_at, e.listing_only, e.external_url,
    (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.status in ('new', 'contacted', 'follow_up_required')),
    (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.wants_help and l.status in ('new', 'contacted', 'follow_up_required')),
    li.id, li.status, li.contact_name, li.contact_email, li.channel, li.created_at,
    (select count(*) from public.event_claim_invites x where x.event_id = e.id)
  from public.events e
  left join lateral (select * from public.event_claim_invites x where x.event_id = e.id order by x.created_at desc limit 1) li on true
  where (e.listing_only and e.status = 'published') or e.id in (select x.event_id from public.event_claim_invites x where x.status = 'claimed')
  order by e.listing_only desc, 9 desc, e.starts_at nulls last;
end $$;

-- Alerts: also when a market is listed (insert, already published). A claimed listing that is later published
-- alerts again as "Stalls open" (published_at goes null → set), which is what vendors want to hear.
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
      and v.user_id <> (select owner_user_id from public.organizer_profiles where id = new.organizer_id)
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
create trigger events_alert_vendors_insert after insert on public.events
  for each row when (new.published_at is not null) execute function private.alert_vendors_on_publish();

-- ---------- grants ----------
revoke execute on function public.save_brand_profile(jsonb), public.find_vendors(uuid, text, text, text, int, int), public.invite_vendors(uuid, uuid[], text, uuid),
  public.withdraw_vendor_invite(uuid), public.respond_vendor_invite(uuid, boolean, text), public.mute_organizer(uuid, boolean),
  public.want_stall(uuid, text, boolean), public.admin_listing_vendors(uuid), public.admin_outreach_overview() from public, anon;
grant execute on function public.save_brand_profile(jsonb), public.find_vendors(uuid, text, text, text, int, int), public.invite_vendors(uuid, uuid[], text, uuid),
  public.withdraw_vendor_invite(uuid), public.respond_vendor_invite(uuid, boolean, text), public.mute_organizer(uuid, boolean),
  public.want_stall(uuid, text, boolean), public.admin_listing_vendors(uuid), public.admin_outreach_overview() to authenticated;
grant execute on function public.brand_profile(text) to anon, authenticated;
revoke execute on function private.make_handle(text, uuid), private.vendor_stats(uuid), private.vendor_handle_default() from public, anon, authenticated;
