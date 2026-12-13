-- StallSpot · 2300 · Organizer & event supply: listed markets, "I want a stall here", claim invites, opt-outs.
-- Additive. Owner decisions (12 Dec 2026): other organizers' public markets may be listed as "Listed by StallSpot"
-- (facts only, link to the organizer, removed on request); invites are drafted by Claude and sent by a founder.
--
-- Listed market  = an event with listing_only = true, owned by the holding organizer "Listed by StallSpot"
--                  (platform_settings.listing_organizer_id), lead mode, no stalls, link to the organizer's page.
-- Stall interest = a lead of type 'interest' on a listed market (one open per person per market).
-- Claim invite   = a private link (token stored only as a SHA-256 hash, 30-day expiry). Claiming moves the event
--                  and its interest leads to the organizer's account as a draft; they add layout, prices, refund
--                  terms and the permissions declaration, and it is published after the usual checks.
-- Opt-out        = the invitee's email, stored only as a hash, blocks any further invite to it.

-- ---------- listed markets ----------
alter table public.events add column listing_only boolean not null default false;
alter table public.events add column external_url text check (external_url is null or external_url ~ '^https://');
alter table public.events add column listed_from text;           -- source id (e.g. the Buzz tracker row), for re-imports
create unique index events_listed_from_key on public.events (listed_from) where listed_from is not null;
alter table public.events add constraint events_listing_mode check (not listing_only or operating_mode = 'lead_generation');

create or replace function private.listing_org() returns uuid
language sql stable security definer set search_path = '' as $$
  select nullif(value #>> '{}', '')::uuid from public.platform_settings where key = 'listing_organizer_id'
$$;

-- Admins add or refresh a listed market. Facts only: name, dates, venue, city, category, organizer's link.
create or replace function public.admin_upsert_listed_market(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); org uuid := private.listing_org(); eid uuid; src text := nullif(trim(p ->> 'listed_from'), '');
begin
  if org is null then perform private.fail('SS409', 'Set listing_organizer_id in platform settings first'); end if;
  if coalesce(trim(p ->> 'title'), '') = '' or coalesce(trim(p ->> 'external_url'), '') !~ '^https://' then
    perform private.fail('SS422', 'A listed market needs a name and the organizer''s https link');
  end if;
  select id into eid from public.events where listed_from = src and src is not null;
  if eid is null then
    insert into public.events (organizer_id, title, slug, description, venue_name, city, category, operating_mode, starts_at, ends_at,
                               status, published_at, visibility, listing_only, external_url, listed_from, allow_enquiry, allow_callback, created_by)
    values (org, trim(p ->> 'title'),
            coalesce(nullif(trim(p ->> 'slug'), ''), trim(both '-' from left(regexp_replace(lower(trim(p ->> 'title') || ' ' || coalesce(p ->> 'city', '')), '[^a-z0-9]+', '-', 'g'), 60)) || '-' || left(replace(gen_random_uuid()::text, '-', ''), 5)), nullif(trim(p ->> 'description'), ''), nullif(trim(p ->> 'venue_name'), ''), nullif(trim(p ->> 'city'), ''),
            coalesce(nullif(p ->> 'category', ''), 'flea_market'), 'lead_generation', (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz,
            'published', now(), 'public', true, trim(p ->> 'external_url'), src, false, false, uid)
    returning id into eid;
    perform private.log('listing.added', 'event', eid, eid, org, null, null, 'published');
  else
    update public.events set title = trim(p ->> 'title'), venue_name = nullif(trim(p ->> 'venue_name'), ''), city = nullif(trim(p ->> 'city'), ''),
      starts_at = (p ->> 'starts_at')::timestamptz, ends_at = (p ->> 'ends_at')::timestamptz, external_url = trim(p ->> 'external_url'),
      description = coalesce(nullif(trim(p ->> 'description'), ''), description)
    where id = eid and listing_only;   -- a claimed event belongs to its organizer: never overwritten
  end if;
  return eid;
end $$;

-- Take a listing down (organizer asked, or it's no longer happening). Archived listings leave discovery; claimed events can't be touched here.
create or replace function public.admin_unlist_market(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin();
begin
  update public.events set status = 'archived' where id = p_event and listing_only;
  if not found then perform private.fail('SS404', 'Listed market not found'); end if;
  update public.event_claim_invites set status = 'expired', expires_at = now() where event_id = p_event and status not in ('claimed', 'opted_out');
  perform private.log('listing.removed', 'event', p_event, p_event, null, null, 'published', 'archived');
end $$;

-- "Are you the organizer?": they ask to claim the listing (we send them a claim link) or to take it down. Admins act on it.
create or replace function public.listing_contact_request(p_event uuid, p_kind text, p_contact text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event and listing_only;
  if e.id is null then perform private.fail('SS404', 'Listing not found'); end if;
  if p_kind not in ('claim', 'remove') then perform private.fail('SS422', 'Choose claim or remove'); end if;
  if coalesce(trim(p_contact), '') = '' then perform private.fail('SS422', 'Add an email or phone so we can confirm it''s you'); end if;
  perform private.log('listing.' || p_kind || '_requested', 'event', e.id, e.id, e.organizer_id, auth.uid(), null, null, left(trim(p_contact), 200) || coalesce(': ' || left(trim(p_note), 500), ''));
  perform private.notify_admins('listing.' || p_kind, 'event', e.id,
    case p_kind when 'claim' then 'Organizer wants to claim a listing' else 'Listing removal requested' end,
    e.title || ' · ' || left(trim(p_contact), 120), '/admin/outreach', 'listing-' || p_kind || '-' || e.id || '-' || to_char(now(), 'YYYYMMDDHH24MI'));
end $$;

-- ---------- "I want a stall here" ----------
create unique index one_open_interest on public.vendor_leads (event_id, vendor_user_id)
  where lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required');

create or replace function public.want_stall(p_event uuid, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); e public.events; lid uuid;
begin
  select * into e from public.events where id = p_event;
  if e.id is null or not private.is_public_event(p_event) or not e.listing_only then perform private.fail('SS404', 'Listing not found'); end if;
  select id into lid from public.vendor_leads where event_id = p_event and vendor_user_id = uid and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required');
  if lid is not null then return lid; end if;
  perform private.check_rate(uid);
  insert into public.vendor_leads (event_id, organizer_id, vendor_user_id, lead_type, message, source)
  values (p_event, e.organizer_id, uid, 'interest', nullif(left(trim(p_note), 500), ''), 'web') returning id into lid;
  perform private.log('listing.interest', 'lead', lid, p_event, e.organizer_id, uid, null, 'new');
  return lid;
end $$;

create or replace function public.withdraw_stall_interest(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth();
begin
  update public.vendor_leads set status = 'closed'
  where event_id = p_event and vendor_user_id = uid and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required');
end $$;

create or replace function public.listing_status(p_event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'interested', (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.status in ('new', 'contacted', 'follow_up_required')),
    'mine', exists (select 1 from public.vendor_leads l where l.event_id = e.id and l.vendor_user_id = auth.uid() and l.lead_type = 'interest' and l.status in ('new', 'contacted', 'follow_up_required')))
  from public.events e where e.id = p_event and e.listing_only and private.is_public_event(e.id)
$$;

-- ---------- claim invites and opt-outs ----------
create table public.event_claim_invites (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  token_hash      text not null unique,
  contact_name    text check (char_length(contact_name) <= 120),
  contact_email   text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  channel         text not null default 'email' check (channel in ('email', 'instagram', 'whatsapp', 'in_person', 'other')),
  status          text not null default 'draft' check (status in ('draft', 'sent', 'opened', 'claimed', 'opted_out', 'expired')),
  note            text check (char_length(note) <= 500),
  expires_at      timestamptz not null default now() + interval '30 days',
  created_by      uuid references public.profiles(id) on delete set null,
  sent_at         timestamptz,
  opened_at       timestamptz,
  claimed_at      timestamptz,
  claimed_by_org  uuid references public.organizer_profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index event_claim_invites_event_idx on public.event_claim_invites (event_id);
create index event_claim_invites_created_by_idx on public.event_claim_invites (created_by);
create index event_claim_invites_org_idx on public.event_claim_invites (claimed_by_org);
create trigger event_claim_invites_touch before update on public.event_claim_invites for each row execute function private.touch_updated_at();
alter table public.event_claim_invites enable row level security;
create policy claim_invites_admin_read on public.event_claim_invites for select to authenticated using (private.is_admin());
revoke all on public.event_claim_invites from anon, authenticated;
grant select on public.event_claim_invites to authenticated;

create table public.outreach_opt_outs (
  email_hash  text primary key,                  -- sha256 of the lower-cased, trimmed email; the address itself is not kept
  created_at  timestamptz not null default now()
);
alter table public.outreach_opt_outs enable row level security;
create policy opt_outs_admin_read on public.outreach_opt_outs for select to authenticated using (private.is_admin());
revoke all on public.outreach_opt_outs from anon, authenticated;
grant select on public.outreach_opt_outs to authenticated;

create or replace function private.hash_text(p text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(lower(trim(p)), 'UTF8')), 'hex') $$;

-- Admin creates an invite for a listed market. Returns the plain token once (only its hash is stored).
create or replace function public.admin_create_claim_invite(p_event uuid, p_contact_email text default null, p_contact_name text default null,
                                                           p_channel text default 'email', p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); tok text; iid uuid;
begin
  if not exists (select 1 from public.events where id = p_event and listing_only) then perform private.fail('SS404', 'Listed market not found'); end if;
  if nullif(trim(p_contact_email), '') is not null and exists (select 1 from public.outreach_opt_outs where email_hash = private.hash_text(p_contact_email)) then
    perform private.fail('SS409', 'This contact asked not to be contacted again');
  end if;
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.event_claim_invites (event_id, token_hash, contact_email, contact_name, channel, note, created_by)
  values (p_event, private.hash_text(tok), nullif(lower(trim(p_contact_email)), ''), nullif(trim(p_contact_name), ''), coalesce(p_channel, 'email'), nullif(trim(p_note), ''), uid)
  returning id into iid;
  perform private.log('invite.created', 'claim_invite', iid, p_event, null, null, null, 'draft');
  return tok;
end $$;

create or replace function public.admin_set_invite_status(p_invite uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); i public.event_claim_invites;
begin
  select * into i from public.event_claim_invites where id = p_invite for update;
  if i.id is null then perform private.fail('SS404', 'Invite not found'); end if;
  if p_status not in ('sent', 'expired') or i.status in ('claimed', 'opted_out') then perform private.fail('SS409', 'This invite can''t change to that'); end if;
  update public.event_claim_invites set status = p_status, sent_at = case when p_status = 'sent' then coalesce(sent_at, now()) else sent_at end,
    expires_at = case when p_status = 'expired' then now() else expires_at end where id = p_invite;
  perform private.log('invite.' || p_status, 'claim_invite', p_invite, i.event_id, null, null, i.status, p_status);
end $$;

-- The invite page (no sign-in needed). Opening it once marks the invite "opened".
create or replace function public.get_claim_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites; e public.events; n int;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then return jsonb_build_object('state', 'invalid'); end if;
  if i.status in ('claimed', 'opted_out') then return jsonb_build_object('state', i.status); end if;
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

-- The organizer claims the market: it becomes their draft event, with the vendors who asked about stalls.
create or replace function public.claim_event(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org uuid; i public.event_claim_invites; e public.events; r record;
begin
  select id into org from public.organizer_profiles where owner_user_id = uid;
  if org is null then perform private.fail('SS403', 'Set up your organizer profile first, then claim the event'); end if;
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then perform private.fail('SS404', 'This invite link isn''t valid'); end if;
  if i.status in ('claimed', 'opted_out', 'expired') or i.expires_at < now() then perform private.fail('SS409', 'This invite link has expired or was already used'); end if;
  select * into e from public.events where id = i.event_id for update;
  if not e.listing_only then perform private.fail('SS409', 'This event has already been claimed'); end if;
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

-- "Don't contact me again", from the invite page or the link in the email. No sign-in needed.
create or replace function public.claim_invite_opt_out(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null or i.status = 'claimed' then return; end if;
  update public.event_claim_invites set status = 'opted_out' where id = i.id;
  if i.contact_email is not null then
    insert into public.outreach_opt_outs (email_hash) values (private.hash_text(i.contact_email)) on conflict do nothing;
    update public.event_claim_invites set contact_email = null where contact_email = i.contact_email;  -- forget the address everywhere
  end if;
  perform private.log('invite.opted_out', 'claim_invite', i.id, i.event_id, null, null, i.status, 'opted_out');
end $$;

-- Admin overview: one row per listed or claimed market with interest counts and the latest invite.
create or replace function public.admin_outreach_overview() returns table (
  event_id uuid, slug text, title text, city text, starts_at timestamptz, listing_only boolean, external_url text,
  interested bigint, invite_id uuid, invite_status text, contact_name text, contact_email text, channel text, invite_created_at timestamptz, invites bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select e.id, e.slug, e.title, e.city, e.starts_at, e.listing_only, e.external_url,
    (select count(*) from public.vendor_leads l where l.event_id = e.id and l.lead_type = 'interest' and l.status in ('new', 'contacted', 'follow_up_required')),
    li.id, li.status, li.contact_name, li.contact_email, li.channel, li.created_at,
    (select count(*) from public.event_claim_invites x where x.event_id = e.id)
  from public.events e
  left join lateral (select * from public.event_claim_invites x where x.event_id = e.id order by x.created_at desc limit 1) li on true
  where e.listing_only or e.id in (select x.event_id from public.event_claim_invites x where x.status = 'claimed')
  order by e.listing_only desc, e.starts_at nulls last;
end $$;

-- ---------- discovery: real (bookable) events first, then listed markets; returns listing_only ----------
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

-- ---------- grants ----------
revoke execute on function public.admin_upsert_listed_market(jsonb), public.admin_unlist_market(uuid), public.want_stall(uuid, text), public.withdraw_stall_interest(uuid),
  public.admin_create_claim_invite(uuid, text, text, text, text), public.admin_set_invite_status(uuid, text), public.claim_event(text),
  public.admin_outreach_overview() from public, anon;
grant execute on function public.admin_upsert_listed_market(jsonb), public.admin_unlist_market(uuid), public.want_stall(uuid, text), public.withdraw_stall_interest(uuid),
  public.admin_create_claim_invite(uuid, text, text, text, text), public.admin_set_invite_status(uuid, text), public.claim_event(text),
  public.admin_outreach_overview() to authenticated;
grant execute on function public.listing_status(uuid), public.get_claim_invite(text), public.claim_invite_opt_out(text),
  public.listing_contact_request(uuid, text, text, text) to anon, authenticated;
grant execute on function public.discover_events(text, text, text, timestamptz, timestamptz, text, boolean, int, int, boolean) to anon, authenticated;
revoke execute on function private.listing_org(), private.hash_text(text) from public, anon, authenticated;
