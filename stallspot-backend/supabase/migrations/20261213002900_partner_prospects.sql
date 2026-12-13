-- StallSpot · 2900 · census of market organizers, venues and brands that host stall events, plus editable invites
-- (owner, 13 Dec 2026: "do the same for event organizers, big venue partners and brands hosting events with stalls";
-- "drafts for each and every invite, all of them in the admin portal for edits before going to people; no compliance
-- issues"). Filled twice a day by the census run from public business pages it actually read (it also keeps the Buzz
-- tracker rows). Admins only. Nothing is sent automatically: a founder reviews, edits and sends each invite.
-- Compliance: an edited invite must keep its opt-out line; an opt-out (brand or partner) clears the contact details
-- and adds the email's hash to outreach_opt_outs, so no run or claim link can contact that address again. Additive.

create table public.partner_prospects (
  id             uuid primary key default gen_random_uuid(),
  buzz_ref       text unique check (char_length(buzz_ref) <= 120),  -- 'event:<buzz_events.id>' or 'venue:<stallspot_prospects.id>'
  kind           text not null check (kind in ('organizer', 'venue', 'brand_host')),
  name           text not null check (char_length(name) between 1 and 160),
  city           text check (char_length(city) <= 80),
  what           text check (char_length(what) <= 500),            -- the markets they run or host, as public pages state
  instagram      text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  website        text check (website is null or website ~ '^https?://'),
  email          text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone          text check (char_length(phone) <= 40),
  contact_source text check (contact_source is null or contact_source ~ '^https://'),
  status         text not null default 'new' check (status in ('new', 'no_contact', 'drafted', 'sent', 'replied', 'joined', 'opted_out', 'skip')),
  invite_subject text check (char_length(invite_subject) <= 200),
  invite_body    text check (char_length(invite_body) <= 2000),
  invite_edited_at timestamptz,
  joined_org     uuid references public.organizer_profiles(id) on delete set null,
  first_seen     date not null default current_date,
  last_checked   date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index partner_prospects_kind_name_city on public.partner_prospects (kind, lower(name), lower(coalesce(city, '')));
create index partner_prospects_status_idx on public.partner_prospects (status);
create trigger partner_prospects_touch before update on public.partner_prospects for each row execute function private.touch_updated_at();
alter table public.partner_prospects enable row level security;
create policy partner_prospects_admin_read on public.partner_prospects for select to authenticated using (private.is_admin());
revoke all on public.partner_prospects from anon, authenticated;
grant select on public.partner_prospects to authenticated;

alter table public.brand_prospects add column invite_edited_at timestamptz;

-- Opting out forgets the contact and blocks the address everywhere (claim invites check outreach_opt_outs too).
create or replace function private.forget_outreach_contact(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(trim(p_email), '') is not null then
    insert into public.outreach_opt_outs (email_hash) values (private.hash_text(p_email)) on conflict do nothing;
  end if;
end $$;

create or replace function public.admin_set_brand_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); e text;
begin
  if p_status not in ('new', 'no_contact', 'drafted', 'sent', 'replied', 'joined', 'opted_out', 'skip') then perform private.fail('SS422', 'Unknown status'); end if;
  select email into e from public.brand_prospects where id = p_id;
  if not found then perform private.fail('SS404', 'Brand not found'); end if;
  if p_status = 'opted_out' then perform private.forget_outreach_contact(e); end if;
  update public.brand_prospects set status = p_status,
    email = case when p_status = 'opted_out' then null else email end,
    phone = case when p_status = 'opted_out' then null else phone end
  where id = p_id;
end $$;

create or replace function public.admin_set_partner_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); e text;
begin
  if p_status not in ('new', 'no_contact', 'drafted', 'sent', 'replied', 'joined', 'opted_out', 'skip') then perform private.fail('SS422', 'Unknown status'); end if;
  select email into e from public.partner_prospects where id = p_id;
  if not found then perform private.fail('SS404', 'Organizer or venue not found'); end if;
  if p_status = 'opted_out' then perform private.forget_outreach_contact(e); end if;
  update public.partner_prospects set status = p_status,
    email = case when p_status = 'opted_out' then null else email end,
    phone = case when p_status = 'opted_out' then null else phone end
  where id = p_id;
end $$;

-- Edit an invite before it goes out (brands or partners). It must keep an opt-out line, and can't be edited after an opt-out.
create or replace function public.admin_edit_invite(p_kind text, p_id uuid, p_subject text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); s text := nullif(trim(p_subject), ''); b text := trim(coalesce(p_body, ''));
begin
  if p_kind not in ('brand', 'partner') then perform private.fail('SS422', 'Unknown list'); end if;
  if char_length(b) < 20 or char_length(b) > 2000 then perform private.fail('SS422', 'The message must be 20 to 2000 characters'); end if;
  if char_length(coalesce(s, '')) > 200 then perform private.fail('SS422', 'The subject must be under 200 characters'); end if;
  if b !~* '(not interested|reply .?no|unsubscribe|don.?t (contact|write)|won.?t write)' then
    perform private.fail('SS422', 'Keep the opt-out line (e.g. "Not interested? Reply ''no'' and we won''t write again.")');
  end if;
  if p_kind = 'brand' then
    if exists (select 1 from public.brand_prospects where id = p_id and status = 'opted_out') then perform private.fail('SS409', 'This brand asked not to be contacted'); end if;
    update public.brand_prospects set invite_subject = s, invite_body = b, invite_edited_at = now() where id = p_id;
  else
    if exists (select 1 from public.partner_prospects where id = p_id and status = 'opted_out') then perform private.fail('SS409', 'This contact asked not to be contacted'); end if;
    update public.partner_prospects set invite_subject = s, invite_body = b, invite_edited_at = now() where id = p_id;
  end if;
  if not found then perform private.fail('SS404', 'Not found'); end if;
end $$;

create or replace function public.admin_partner_census() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.partner_prospects),
    'organizer', (select count(*) from public.partner_prospects where kind = 'organizer'),
    'venue', (select count(*) from public.partner_prospects where kind = 'venue'),
    'brand_host', (select count(*) from public.partner_prospects where kind = 'brand_host'),
    'this_week', (select count(*) from public.partner_prospects where first_seen > current_date - 7),
    'invites_ready', (select count(*) from public.partner_prospects where status in ('new', 'drafted', 'no_contact') and invite_body is not null),
    'with_email', (select count(*) from public.partner_prospects where email is not null),
    'joined', (select count(*) from public.partner_prospects where status = 'joined'),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.partner_prospects group by 1) s),
    'by_city', (select coalesce(jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc), '[]') from (select coalesce(city, 'Unknown') city, count(*) n from public.partner_prospects group by 1) c));
end $$;

revoke execute on function public.admin_set_partner_status(uuid, text), public.admin_edit_invite(text, uuid, text, text), public.admin_partner_census(), public.admin_set_brand_status(uuid, text) from public, anon;
grant execute on function public.admin_set_partner_status(uuid, text), public.admin_edit_invite(text, uuid, text, text), public.admin_partner_census(), public.admin_set_brand_status(uuid, text) to authenticated;
revoke execute on function private.forget_outreach_contact(text) from public, anon, authenticated;
