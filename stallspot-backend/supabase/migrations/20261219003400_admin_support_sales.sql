-- StallSpot · 3400 · Admin support & sales workspace.
--   1. Prepared events: the team builds an event (details, stalls, layout, UPI, refund terms) for an organizer
--      and hands it over with a claim link. Admins can edit only events they prepared that nobody has claimed yet.
--   2. Support inbox: tickets for calls, WhatsApp, email and in-app requests, with notes and replies.
--   3. Sales pipeline: prospective organizers, vendors and venues, with stages, owners and follow-ups.
--   4. Customer lookup: find any account and see everything about it; fix profile details (with a reason);
--      log account help (password links, confirmation emails, accounts created for someone) done by the
--      admin-account edge function.
-- Everything an admin does here is written to the audit log.

-- ---------- 1. prepared events ----------
alter table public.events add column staff_prepared boolean not null default false;
-- An event has an organizer, or is a listed market, or is being prepared by the team (and then claimed).
alter table public.events drop constraint events_owner_or_listing;
alter table public.events add constraint events_owner_or_listing check (organizer_id is not null or listing_only or staff_prepared);
comment on column public.events.staff_prepared is 'Built by the StallSpot team for an organizer; editable by admins until claimed.';

-- The one permission check behind every event write (stalls, layout, markers, categories, payment settings,
-- uploads, update_event, refund terms). Admins also pass it for prepared events that nobody has claimed.
create or replace function private.can_operate_event(ev uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_operate_organizer(private.event_org(ev), uid)
      or (private.is_admin(uid) and exists (select 1 from public.events e where e.id = ev and e.staff_prepared and e.organizer_id is null))
$$;

create or replace function public.admin_prepare_event(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); ev uuid;
begin
  if char_length(trim(coalesce(p ->> 'title', ''))) < 3 then perform private.fail('SS422', 'Give the event a name'); end if;
  insert into public.events (organizer_id, listing_only, staff_prepared, status, title, slug, description, venue_name, venue_address, city, region,
    timezone, starts_at, ends_at, operating_mode, stall_presentation, booking_requires_approval, allow_enquiry, allow_callback, visibility,
    pricing_display, created_by, category)
  values (null, false, true, 'draft', trim(p ->> 'title'),
    coalesce(nullif(p ->> 'slug', ''), trim(both '-' from regexp_replace(lower(trim(p ->> 'title')), '[^a-z0-9]+', '-', 'g')) || '-' || substr(md5(gen_random_uuid()::text), 1, 5)), p ->> 'description', p ->> 'venue_name', p ->> 'venue_address', p ->> 'city', p ->> 'region',
    coalesce(p ->> 'timezone', 'Asia/Kolkata'), (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz,
    coalesce((p ->> 'operating_mode')::public.event_mode, 'combined'), 'individual_records', true, true, true, 'public',
    p ->> 'pricing_display', uid, coalesce(p ->> 'category', 'other'))
  returning id into ev;
  perform private.log('event.prepared', 'event', ev, ev, null, null, null, 'draft', nullif(trim(p ->> 'for_whom'), ''));
  return ev;
end $$;

-- Prepared events the team is working on or has handed over, with their latest claim link.
create or replace function public.admin_prepared_events() returns table (
  event_id uuid, slug text, title text, city text, category text, starts_at timestamptz, status text, claimed boolean,
  organizer_name text, stalls bigint, invite_status text, contact_name text, invite_created_at timestamptz, updated_at timestamptz
) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select e.id, e.slug, e.title, e.city, e.category, e.starts_at, e.status::text, e.organizer_id is not null, o.display_name,
    (select count(*) from public.event_stalls s where s.event_id = e.id), li.status, li.contact_name, li.created_at, e.updated_at
  from public.events e
  left join public.organizer_profiles o on o.id = e.organizer_id
  left join lateral (select * from public.event_claim_invites x where x.event_id = e.id order by x.created_at desc limit 1) li on true
  where e.staff_prepared or exists (select 1 from public.audit_logs a where a.entity_id = e.id and a.action = 'event.prepared')
  order by (e.organizer_id is null) desc, e.updated_at desc;
end $$;

-- Claim links work for prepared events as for listed markets. A prepared event keeps what the team set up
-- (stalls, layout, UPI, refund terms) and arrives as the organizer's draft: they review it, tick the
-- permissions declaration and publish. Listed markets still start clean.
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
  if not (e.listing_only or (e.staff_prepared and e.organizer_id is null)) then perform private.fail('SS409', 'This event has already been claimed'); end if;
  if e.status = 'archived' then perform private.fail('SS409', 'This listing was taken down'); end if;
  update public.events set organizer_id = org, listing_only = false, staff_prepared = false, status = 'draft', published_at = null,
    compliance_declared_at = null, compliance_declared_by = null,
    cancellation_policy = case when e.staff_prepared then e.cancellation_policy else null end,
    allow_enquiry = true, created_by = uid
  where id = e.id;
  update public.vendor_leads set organizer_id = org where event_id = e.id;
  update public.event_claim_invites set status = 'claimed', claimed_at = now(), claimed_by_org = org where id = i.id;
  update public.event_claim_invites set status = 'expired', expires_at = now() where event_id = e.id and id <> i.id and status not in ('claimed', 'opted_out');
  perform private.log('invite.claimed', 'event', e.id, e.id, org, null, case when e.staff_prepared then 'prepared' else 'listed' end, 'draft');
  for r in select id, vendor_user_id from public.vendor_leads where event_id = e.id and lead_type = 'interest' and status in ('new', 'contacted', 'follow_up_required') loop
    perform private.notify(r.vendor_user_id, 'listing.claimed', 'lead', r.id, e.id, 'The organizer joined StallSpot', e.title || ': stall booking will open here soon.', '/e/' || e.slug, 'listing-claimed-' || r.id);
  end loop;
  return e.id;
end $$;

-- Claim links can be made for prepared events too.
create or replace function public.admin_create_claim_invite(p_event uuid, p_contact_email text default null, p_contact_name text default null,
                                                           p_channel text default 'email', p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); tok text; iid uuid;
begin
  if not exists (select 1 from public.events where id = p_event and (listing_only or (staff_prepared and organizer_id is null))) then perform private.fail('SS404', 'Listed or prepared event not found'); end if;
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


-- The claim page also says what the team set up (stalls, layout) for a prepared event.
create or replace function public.get_claim_invite(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.event_claim_invites; e public.events; v jsonb; total int;
begin
  select * into i from public.event_claim_invites where token_hash = private.hash_text(p_token) for update;
  if i.id is null then return jsonb_build_object('state', 'invalid'); end if;
  if i.status in ('claimed', 'opted_out', 'declined') then return jsonb_build_object('state', i.status); end if;
  select * into e from public.events where id = i.event_id;
  if i.expires_at < now() or not (e.listing_only or (e.staff_prepared and e.organizer_id is null)) or e.status = 'archived' or coalesce(e.ends_at, e.starts_at, now()) < now() - interval '1 day' then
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
                                'starts_at', e.starts_at, 'ends_at', e.ends_at, 'timezone', e.timezone, 'external_url', e.external_url,
                                'prepared', e.staff_prepared, 'stalls', (select count(*) from public.event_stalls s where s.event_id = e.id),
                                'has_layout', exists (select 1 from public.event_layouts l where l.event_id = e.id)));
end $$;

-- ---------- 2. support inbox ----------
create table public.support_tickets (
  id            uuid primary key default gen_random_uuid(),
  ref           text not null unique default 'T-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  subject       text not null check (char_length(subject) between 2 and 140),
  topic         text not null default 'other' check (topic in ('account', 'event_setup', 'stalls_bookings', 'payments', 'plans', 'technical', 'sales', 'other')),
  channel       text not null default 'whatsapp' check (channel in ('whatsapp', 'phone', 'email', 'in_app', 'instagram', 'in_person', 'other')),
  status        text not null default 'open' check (status in ('open', 'waiting', 'resolved')),
  priority      text not null default 'normal' check (priority in ('normal', 'urgent')),
  user_id       uuid references public.profiles(id) on delete set null,
  contact_name  text check (char_length(contact_name) <= 120),
  contact_phone text check (char_length(contact_phone) <= 20),
  contact_email text check (char_length(contact_email) <= 160),
  event_id      uuid references public.events(id) on delete set null,
  assigned_to   uuid references public.profiles(id) on delete set null,
  follow_up_at  timestamptz,
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  resolved_at   timestamptz
);
create index support_tickets_status_idx on public.support_tickets (status, follow_up_at);
create index support_tickets_user_idx on public.support_tickets (user_id);
create index support_tickets_event_idx on public.support_tickets (event_id);
create index support_tickets_assigned_idx on public.support_tickets (assigned_to);
create index support_tickets_created_by_idx on public.support_tickets (created_by);
create trigger support_tickets_touch before update on public.support_tickets for each row execute function private.touch_updated_at();

create table public.support_ticket_notes (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.support_tickets(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  body       text not null check (char_length(body) between 1 and 4000),
  is_reply   boolean not null default false,   -- true: the customer sees it (a reply, or their own message)
  created_at timestamptz not null default now()
);
create index support_ticket_notes_ticket_idx on public.support_ticket_notes (ticket_id, created_at);
create index support_ticket_notes_author_idx on public.support_ticket_notes (author_id);

alter table public.support_tickets enable row level security;
alter table public.support_ticket_notes enable row level security;
create policy support_tickets_read on public.support_tickets for select to authenticated
  using (private.is_admin() or user_id = (select auth.uid()));
create policy support_notes_read on public.support_ticket_notes for select to authenticated
  using (private.is_admin() or (is_reply and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid()))));
revoke all on public.support_tickets, public.support_ticket_notes from anon, authenticated;
grant select on public.support_tickets, public.support_ticket_notes to authenticated;

-- Team: log or update a ticket. p: subject, topic, channel, status, priority, user_id, contact_name, contact_phone,
-- contact_email, event_id, assigned_to, follow_up_at, note (first note, on create).
create or replace function public.admin_save_ticket(p jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); t public.support_tickets; tid uuid;
begin
  if p_id is null then
    insert into public.support_tickets (subject, topic, channel, status, priority, user_id, contact_name, contact_phone, contact_email, event_id, assigned_to, follow_up_at, created_by)
    values (trim(p ->> 'subject'), coalesce(p ->> 'topic', 'other'), coalesce(p ->> 'channel', 'whatsapp'), coalesce(p ->> 'status', 'open'),
      coalesce(p ->> 'priority', 'normal'), (p ->> 'user_id')::uuid, nullif(trim(p ->> 'contact_name'), ''), nullif(trim(p ->> 'contact_phone'), ''),
      nullif(lower(trim(p ->> 'contact_email')), ''), (p ->> 'event_id')::uuid, coalesce((p ->> 'assigned_to')::uuid, uid), (p ->> 'follow_up_at')::timestamptz, uid)
    returning id into tid;
    if nullif(trim(p ->> 'note'), '') is not null then
      insert into public.support_ticket_notes (ticket_id, author_id, body) values (tid, uid, trim(p ->> 'note'));
    end if;
    perform private.log('ticket.created', 'support_ticket', tid, (p ->> 'event_id')::uuid, null, (p ->> 'user_id')::uuid, null, 'open');
    return tid;
  end if;
  select * into t from public.support_tickets where id = p_id for update;
  if t.id is null then perform private.fail('SS404', 'Ticket not found'); end if;
  update public.support_tickets set
    subject = coalesce(nullif(trim(p ->> 'subject'), ''), subject),
    topic = coalesce(p ->> 'topic', topic), channel = coalesce(p ->> 'channel', channel), priority = coalesce(p ->> 'priority', priority),
    status = coalesce(p ->> 'status', status),
    resolved_at = case when coalesce(p ->> 'status', status) = 'resolved' then coalesce(resolved_at, now()) else null end,
    user_id = case when p ? 'user_id' then (p ->> 'user_id')::uuid else user_id end,
    contact_name = case when p ? 'contact_name' then nullif(trim(p ->> 'contact_name'), '') else contact_name end,
    contact_phone = case when p ? 'contact_phone' then nullif(trim(p ->> 'contact_phone'), '') else contact_phone end,
    contact_email = case when p ? 'contact_email' then nullif(lower(trim(p ->> 'contact_email')), '') else contact_email end,
    event_id = case when p ? 'event_id' then (p ->> 'event_id')::uuid else event_id end,
    assigned_to = case when p ? 'assigned_to' then (p ->> 'assigned_to')::uuid else assigned_to end,
    follow_up_at = case when p ? 'follow_up_at' then (p ->> 'follow_up_at')::timestamptz else follow_up_at end
  where id = p_id;
  if p ? 'status' and p ->> 'status' <> t.status then
    perform private.log('ticket.' || (p ->> 'status'), 'support_ticket', p_id, t.event_id, null, t.user_id, t.status, p ->> 'status');
  end if;
  return p_id;
end $$;

-- Team: an internal note, or a reply the customer sees (and is notified about) when the ticket has their account.
create or replace function public.admin_add_ticket_note(p_ticket uuid, p_body text, p_reply boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); t public.support_tickets;
begin
  select * into t from public.support_tickets where id = p_ticket;
  if t.id is null then perform private.fail('SS404', 'Ticket not found'); end if;
  if p_reply and t.user_id is null then perform private.fail('SS422', 'Link the ticket to their account to reply in the app; otherwise reply on WhatsApp or email and add a note'); end if;
  insert into public.support_ticket_notes (ticket_id, author_id, body, is_reply) values (p_ticket, uid, trim(p_body), p_reply);
  if p_reply then
    update public.support_tickets set status = 'waiting' where id = p_ticket and status = 'open';
    perform private.notify(t.user_id, 'support.reply', 'support_ticket', t.id, t.event_id, 'StallSpot support replied', t.subject, '/help#my-requests', 'support-reply-' || gen_random_uuid());
  end if;
end $$;

-- Customers: ask StallSpot for help from the app. At most 5 open requests at a time.
create or replace function public.create_support_ticket(p_subject text, p_message text, p_topic text default 'other', p_event uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); tid uuid; v_ref text;
begin
  if char_length(trim(coalesce(p_message, ''))) < 10 then perform private.fail('SS422', 'Tell us a little more (at least 10 characters)'); end if;
  if (select count(*) from public.support_tickets where user_id = uid and status <> 'resolved') >= 5 then
    perform private.fail('SS429', 'You have 5 open requests. We''ll reply to those first');
  end if;
  insert into public.support_tickets (subject, topic, channel, user_id, event_id, created_by, contact_name, contact_phone, contact_email)
  select left(trim(case when char_length(trim(coalesce(p_subject, ''))) >= 2 then p_subject else p_message end), 140), case when p_topic in ('account', 'event_setup', 'stalls_bookings', 'payments', 'plans', 'technical', 'sales', 'other') then p_topic else 'other' end,
    'in_app', uid, p_event, uid, pr.full_name, pr.phone, u.email
  from public.profiles pr join auth.users u on u.id = pr.id where pr.id = uid
  returning id, support_tickets.ref into tid, v_ref;
  insert into public.support_ticket_notes (ticket_id, author_id, body, is_reply) values (tid, uid, trim(p_message), true);
  perform private.notify_admins('support.new', 'support_ticket', tid, 'New support request ' || v_ref, left(trim(p_message), 140), '/admin/support/' || tid, 'support-' || tid);
  return tid;
end $$;

-- Customers: add to their own request; it reopens if it was waiting or resolved.
create or replace function public.reply_support_ticket(p_ticket uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); t public.support_tickets;
begin
  select * into t from public.support_tickets where id = p_ticket and user_id = uid;
  if t.id is null then perform private.fail('SS404', 'Request not found'); end if;
  insert into public.support_ticket_notes (ticket_id, author_id, body, is_reply) values (p_ticket, uid, trim(p_body), true);
  update public.support_tickets set status = 'open', resolved_at = null where id = p_ticket;
  perform private.notify_admins('support.reply', 'support_ticket', t.id, 'Customer replied on ' || t.ref, left(trim(p_body), 140), '/admin/support/' || t.id, 'support-cust-' || gen_random_uuid());
end $$;

-- ---------- 3. sales pipeline ----------
create table public.sales_leads (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null default 'organizer' check (kind in ('organizer', 'vendor', 'venue', 'partner', 'other')),
  name             text not null check (char_length(name) between 2 and 120),
  business         text check (char_length(business) <= 120),
  phone            text check (char_length(phone) <= 20),
  email            text check (char_length(email) <= 160),
  city             text check (char_length(city) <= 80),
  category         text check (char_length(category) <= 60),
  instagram        text check (char_length(instagram) <= 120),
  source           text not null default 'other' check (source in ('referral', 'instagram', 'whatsapp', 'walk_in', 'website', 'event', 'cold_call', 'listed_market', 'other')),
  stage            text not null default 'new' check (stage in ('new', 'contacted', 'interested', 'demo', 'signed_up', 'active', 'lost')),
  owner_id         uuid references public.profiles(id) on delete set null,
  next_step        text check (char_length(next_step) <= 200),
  follow_up_at     timestamptz,
  lost_reason      text check (char_length(lost_reason) <= 200),
  linked_user_id   uuid references public.profiles(id) on delete set null,
  event_id         uuid references public.events(id) on delete set null,
  created_by       uuid references public.profiles(id) on delete set null,
  stage_changed_at timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index sales_leads_stage_idx on public.sales_leads (stage, follow_up_at);
create index sales_leads_owner_idx on public.sales_leads (owner_id);
create index sales_leads_linked_idx on public.sales_leads (linked_user_id);
create index sales_leads_event_idx on public.sales_leads (event_id);
create index sales_leads_created_by_idx on public.sales_leads (created_by);
create trigger sales_leads_touch before update on public.sales_leads for each row execute function private.touch_updated_at();

create table public.sales_lead_notes (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references public.sales_leads(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null,
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index sales_lead_notes_lead_idx on public.sales_lead_notes (lead_id, created_at);
create index sales_lead_notes_author_idx on public.sales_lead_notes (author_id);

alter table public.sales_leads enable row level security;
alter table public.sales_lead_notes enable row level security;
create policy sales_leads_admin_read on public.sales_leads for select to authenticated using (private.is_admin());
create policy sales_notes_admin_read on public.sales_lead_notes for select to authenticated using (private.is_admin());
revoke all on public.sales_leads, public.sales_lead_notes from anon, authenticated;
grant select on public.sales_leads, public.sales_lead_notes to authenticated;

create or replace function public.admin_save_sales_lead(p jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); l public.sales_leads; lid uuid;
begin
  if p_id is null then
    insert into public.sales_leads (kind, name, business, phone, email, city, category, instagram, source, stage, owner_id, next_step, follow_up_at, linked_user_id, event_id, created_by)
    values (coalesce(p ->> 'kind', 'organizer'), trim(p ->> 'name'), nullif(trim(p ->> 'business'), ''), nullif(trim(p ->> 'phone'), ''), nullif(lower(trim(p ->> 'email')), ''),
      nullif(trim(p ->> 'city'), ''), nullif(trim(p ->> 'category'), ''), nullif(trim(p ->> 'instagram'), ''), coalesce(p ->> 'source', 'other'), coalesce(p ->> 'stage', 'new'),
      coalesce((p ->> 'owner_id')::uuid, uid), nullif(trim(p ->> 'next_step'), ''), (p ->> 'follow_up_at')::timestamptz, (p ->> 'linked_user_id')::uuid, (p ->> 'event_id')::uuid, uid)
    returning id into lid;
    if nullif(trim(p ->> 'note'), '') is not null then insert into public.sales_lead_notes (lead_id, author_id, body) values (lid, uid, trim(p ->> 'note')); end if;
    perform private.log('sales.lead_added', 'sales_lead', lid, null, null, null, null, coalesce(p ->> 'stage', 'new'));
    return lid;
  end if;
  select * into l from public.sales_leads where id = p_id for update;
  if l.id is null then perform private.fail('SS404', 'Lead not found'); end if;
  if p ->> 'stage' = 'lost' and nullif(trim(coalesce(p ->> 'lost_reason', l.lost_reason)), '') is null then perform private.fail('SS422', 'Say briefly why it was lost'); end if;
  update public.sales_leads set
    kind = coalesce(p ->> 'kind', kind), name = coalesce(nullif(trim(p ->> 'name'), ''), name),
    business = case when p ? 'business' then nullif(trim(p ->> 'business'), '') else business end,
    phone = case when p ? 'phone' then nullif(trim(p ->> 'phone'), '') else phone end,
    email = case when p ? 'email' then nullif(lower(trim(p ->> 'email')), '') else email end,
    city = case when p ? 'city' then nullif(trim(p ->> 'city'), '') else city end,
    category = case when p ? 'category' then nullif(trim(p ->> 'category'), '') else category end,
    instagram = case when p ? 'instagram' then nullif(trim(p ->> 'instagram'), '') else instagram end,
    source = coalesce(p ->> 'source', source),
    stage = coalesce(p ->> 'stage', stage),
    stage_changed_at = case when coalesce(p ->> 'stage', stage) <> stage then now() else stage_changed_at end,
    owner_id = case when p ? 'owner_id' then (p ->> 'owner_id')::uuid else owner_id end,
    next_step = case when p ? 'next_step' then nullif(trim(p ->> 'next_step'), '') else next_step end,
    follow_up_at = case when p ? 'follow_up_at' then (p ->> 'follow_up_at')::timestamptz else follow_up_at end,
    lost_reason = case when p ? 'lost_reason' then nullif(trim(p ->> 'lost_reason'), '') else lost_reason end,
    linked_user_id = case when p ? 'linked_user_id' then (p ->> 'linked_user_id')::uuid else linked_user_id end,
    event_id = case when p ? 'event_id' then (p ->> 'event_id')::uuid else event_id end
  where id = p_id;
  if p ? 'stage' and p ->> 'stage' <> l.stage then
    perform private.log('sales.stage', 'sales_lead', p_id, null, null, null, l.stage, p ->> 'stage', nullif(trim(p ->> 'lost_reason'), ''));
  end if;
  return p_id;
end $$;

create or replace function public.admin_add_sales_note(p_lead uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin();
begin
  if not exists (select 1 from public.sales_leads where id = p_lead) then perform private.fail('SS404', 'Lead not found'); end if;
  insert into public.sales_lead_notes (lead_id, author_id, body) values (p_lead, uid, trim(p_body));
  update public.sales_leads set updated_at = now() where id = p_lead;
end $$;

-- ---------- 4. customer lookup and account help ----------
-- Search accounts by name, email, phone, business or organizer name. At least 2 characters.
create or replace function public.admin_find_customers(p_q text) returns table (
  user_id uuid, full_name text, email text, phone text, roles text[], organizer_name text, vendor_business text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed boolean
) language plpgsql stable security definer set search_path = '' as $$
declare q text := '%' || lower(trim(coalesce(p_q, ''))) || '%'; digits text := regexp_replace(coalesce(p_q, ''), '\D', '', 'g');
begin
  perform private.require_admin();
  if char_length(trim(coalesce(p_q, ''))) < 2 then return; end if;
  return query
  select u.id, pr.full_name, u.email::text, coalesce(pr.phone, vp.contact_phone, opd.contact_phone),
    coalesce((select array_agg(distinct m.role::text) from public.user_role_memberships m where m.user_id = u.id and m.status = 'active'), '{}'),
    op.display_name, vp.business_name, u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null
  from auth.users u
  join public.profiles pr on pr.id = u.id
  left join public.vendor_profiles vp on vp.user_id = u.id
  left join public.organizer_profiles op on op.owner_user_id = u.id
  left join public.organizer_private_details opd on opd.organizer_id = op.id
  where lower(u.email) like q or lower(coalesce(pr.full_name, '')) like q or lower(coalesce(vp.business_name, '')) like q
     or lower(coalesce(op.display_name, '')) like q or lower(coalesce(opd.legal_name, '')) like q or lower(coalesce(vp.handle, '')) like q
     or (char_length(digits) >= 5 and (regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g') like '%' || digits || '%'
         or regexp_replace(coalesce(vp.contact_phone, ''), '\D', '', 'g') like '%' || digits || '%'
         or regexp_replace(coalesce(opd.contact_phone, ''), '\D', '', 'g') like '%' || digits || '%'))
  order by u.last_sign_in_at desc nulls last
  limit 25;
end $$;

-- Everything about one account, for support and sales.
create or replace function public.admin_customer(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare org uuid;
begin
  perform private.require_admin();
  if not exists (select 1 from auth.users where id = p_user) then perform private.fail('SS404', 'Account not found'); end if;
  select id into org from public.organizer_profiles where owner_user_id = p_user;
  return jsonb_build_object(
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'email_confirmed_at', u.email_confirmed_at, 'created_at', u.created_at,
                 'last_sign_in_at', u.last_sign_in_at, 'full_name', pr.full_name, 'phone', pr.phone)
                from auth.users u join public.profiles pr on pr.id = u.id where u.id = p_user),
    'roles', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'status', m.status, 'since', m.created_at)) from public.user_role_memberships m where m.user_id = p_user), '[]'),
    'legal', (select jsonb_build_object('version', l.version, 'accepted_at', l.accepted_at) from public.legal_acceptances l where l.user_id = p_user order by l.accepted_at desc limit 1),
    'team', (select jsonb_build_object('employee_code', t.employee_code, 'status', t.status) from public.team_members t where t.user_id = p_user limit 1),
    'organizer', case when org is null then null else jsonb_build_object(
      'profile', (select to_jsonb(o) from public.organizer_profiles o where o.id = org),
      'private', (select jsonb_build_object('legal_name', d.legal_name, 'contact_phone', d.contact_phone, 'contact_email', d.contact_email, 'gst_number', d.gst_number) from public.organizer_private_details d where d.organizer_id = org),
      'plan', (select jsonb_build_object('name', s.plan_snapshot ->> 'name', 'status', s.status, 'ends_at', s.ends_at, 'event_quota', s.event_quota)
               from public.organizer_subscriptions s where s.organizer_id = org order by s.created_at desc limit 1),
      'events', coalesce((select jsonb_agg(x order by x ->> 'starts_at' desc) from (
        select jsonb_build_object('id', e.id, 'slug', e.slug, 'title', e.title, 'status', e.status, 'starts_at', e.starts_at, 'city', e.city,
          'stalls', (select count(*) from public.event_stalls s where s.event_id = e.id),
          'open_requests', (select count(*) from public.booking_requests r where r.event_id = e.id and r.status in ('requested', 'under_review')),
          'confirmed', (select count(*) from public.bookings b where b.event_id = e.id and b.status = 'confirmed')) x
        from public.events e where e.organizer_id = org order by e.starts_at desc nulls last limit 20) q), '[]')) end,
    'vendor', (select jsonb_build_object('business_name', v.business_name, 'category', v.category, 'city', v.city, 'contact_phone', v.contact_phone, 'handle', v.handle, 'is_public', v.is_public,
                 'requests', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'event', e.title, 'slug', e.slug, 'status', r.status, 'created_at', r.created_at) order by r.created_at desc)
                                       from (select * from public.booking_requests r0 where r0.vendor_user_id = p_user order by r0.created_at desc limit 10) r join public.events e on e.id = r.event_id), '[]'),
                 'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'event', e.title, 'slug', e.slug, 'status', b.status, 'amount_due', b.amount_due, 'stall', s.code,
                                         'payment', (select pe.status from public.payment_evidence pe where pe.booking_id = b.id order by pe.created_at desc limit 1)) order by b.created_at desc)
                                       from (select * from public.bookings b0 where b0.vendor_user_id = p_user order by b0.created_at desc limit 10) b
                                       join public.events e on e.id = b.event_id left join public.event_stalls s on s.id = b.stall_id), '[]'))
               from public.vendor_profiles v where v.user_id = p_user),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'ref', t.ref, 'subject', t.subject, 'status', t.status, 'created_at', t.created_at) order by t.created_at desc)
                         from public.support_tickets t where t.user_id = p_user), '[]'),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'stage', l.stage, 'kind', l.kind)) from public.sales_leads l where l.linked_user_id = p_user), '[]'),
    'activity', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'at', a.created_at, 'from', a.from_state, 'to', a.to_state, 'reason', a.reason, 'by_admin', a.actor_role = 'admin') order by a.created_at desc)
                          from (select * from public.audit_logs a0 where a0.actor_id = p_user or a0.vendor_user_id = p_user or (org is not null and a0.organizer_id = org)
                                order by a0.created_at desc limit 25) a), '[]')
  );
end $$;

-- Fix a customer's details. A reason is required and both old and new values go to the audit log.
-- p keys: full_name, phone (account); business_name, category, city, contact_phone (vendor);
-- display_name, city (organizer, as org_city); legal_name, contact_phone, contact_email (organizer, private).
create or replace function public.admin_update_customer(p_user uuid, p jsonb, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); org uuid; before jsonb; after jsonb;
begin
  if char_length(trim(coalesce(p_reason, ''))) < 5 then perform private.fail('SS422', 'Say briefly why you are changing their details'); end if;
  if not exists (select 1 from public.profiles where id = p_user) then perform private.fail('SS404', 'Account not found'); end if;
  select id into org from public.organizer_profiles where owner_user_id = p_user;
  before := public.admin_customer(p_user);
  if p ? 'full_name' or p ? 'phone' then
    update public.profiles set full_name = case when p ? 'full_name' then nullif(trim(p ->> 'full_name'), '') else full_name end,
      phone = case when p ? 'phone' then nullif(trim(p ->> 'phone'), '') else phone end where id = p_user;
  end if;
  if p ? 'vendor' then
    update public.vendor_profiles set
      business_name = coalesce(nullif(trim(p -> 'vendor' ->> 'business_name'), ''), business_name),
      category = case when p -> 'vendor' ? 'category' then nullif(trim(p -> 'vendor' ->> 'category'), '') else category end,
      city = case when p -> 'vendor' ? 'city' then nullif(trim(p -> 'vendor' ->> 'city'), '') else city end,
      contact_phone = case when p -> 'vendor' ? 'contact_phone' then nullif(trim(p -> 'vendor' ->> 'contact_phone'), '') else contact_phone end
    where user_id = p_user;
  end if;
  if p ? 'organizer' and org is not null then
    update public.organizer_profiles set
      display_name = coalesce(nullif(trim(p -> 'organizer' ->> 'display_name'), ''), display_name),
      city = case when p -> 'organizer' ? 'city' then nullif(trim(p -> 'organizer' ->> 'city'), '') else city end
    where id = org;
    update public.organizer_private_details set
      legal_name = case when p -> 'organizer' ? 'legal_name' then nullif(trim(p -> 'organizer' ->> 'legal_name'), '') else legal_name end,
      contact_phone = case when p -> 'organizer' ? 'contact_phone' then nullif(trim(p -> 'organizer' ->> 'contact_phone'), '') else contact_phone end,
      contact_email = case when p -> 'organizer' ? 'contact_email' then nullif(lower(trim(p -> 'organizer' ->> 'contact_email')), '') else contact_email end
    where organizer_id = org;
  end if;
  after := public.admin_customer(p_user);
  perform private.log('customer.updated', 'profile', p_user, null, org, p_user, null, null, trim(p_reason),
    jsonb_build_object('changed', p, 'before', jsonb_build_object('account', before -> 'account', 'vendor', (before -> 'vendor') - 'requests' - 'bookings', 'organizer', before -> 'organizer' -> 'profile'),
                       'after', jsonb_build_object('account', after -> 'account', 'vendor', (after -> 'vendor') - 'requests' - 'bookings', 'organizer', after -> 'organizer' -> 'profile')));
end $$;

-- The admin-account edge function checks the caller with this before acting, and records what it did.
create or replace function public.admin_record_account_action(p_action text, p_email text, p_user uuid default null, p_detail text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); target uuid := p_user;
begin
  if p_action not in ('check', 'password_email', 'password_link', 'confirmation_email', 'account_invited', 'invite_link') then
    perform private.fail('SS422', 'Unknown account action');
  end if;
  if p_action = 'check' then return; end if;
  if target is null then select id into target from auth.users where lower(email) = lower(trim(p_email)); end if;
  perform private.log('account.' || p_action, 'profile', target, null, null, target, null, null, p_detail, jsonb_build_object('email', lower(trim(p_email))));
end $$;

-- Overview counts for the admin home.
create or replace function public.admin_desk_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_admin();
begin
  return jsonb_build_object(
    'tickets_open', (select count(*) from public.support_tickets where status = 'open'),
    'tickets_mine', (select count(*) from public.support_tickets where status <> 'resolved' and assigned_to = uid),
    'tickets_due', (select count(*) from public.support_tickets where status <> 'resolved' and follow_up_at <= now()),
    'leads_due', (select count(*) from public.sales_leads where stage not in ('active', 'lost') and follow_up_at <= now()),
    'leads_open', (select count(*) from public.sales_leads where stage not in ('active', 'lost')),
    'prepared_unclaimed', (select count(*) from public.events where staff_prepared and organizer_id is null));
end $$;

revoke execute on function public.admin_prepare_event(jsonb), public.admin_prepared_events(), public.admin_save_ticket(jsonb, uuid),
  public.admin_add_ticket_note(uuid, text, boolean), public.create_support_ticket(text, text, text, uuid), public.reply_support_ticket(uuid, text),
  public.admin_save_sales_lead(jsonb, uuid), public.admin_add_sales_note(uuid, text), public.admin_find_customers(text), public.admin_customer(uuid),
  public.admin_update_customer(uuid, jsonb, text), public.admin_record_account_action(text, text, uuid, text), public.admin_desk_counts() from public, anon;
grant execute on function public.admin_prepare_event(jsonb), public.admin_prepared_events(), public.admin_save_ticket(jsonb, uuid),
  public.admin_add_ticket_note(uuid, text, boolean), public.create_support_ticket(text, text, text, uuid), public.reply_support_ticket(uuid, text),
  public.admin_save_sales_lead(jsonb, uuid), public.admin_add_sales_note(uuid, text), public.admin_find_customers(text), public.admin_customer(uuid),
  public.admin_update_customer(uuid, jsonb, text), public.admin_record_account_action(text, text, uuid, text), public.admin_desk_counts() to authenticated;
