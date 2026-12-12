-- StallSpot · 2700 · brand census for vendor recruitment (owner, 13 Dec 2026: "how many small brands sell at flea markets;
-- have invites ready for all of them; show it on the admin portal and the Buzz tracker").
-- Filled daily by the vendor-recruitment run (it also writes the same rows to the Buzz tracker, Smashers
-- public.stallspot_prospects). Only public business details from pages actually read; admins only; nothing is sent
-- automatically (invites are drafted for a founder to send). An opt-out clears the contact details. Additive.

create table public.brand_prospects (
  id             uuid primary key default gen_random_uuid(),
  buzz_id        uuid unique,                                   -- Smashers stallspot_prospects.id
  name           text not null check (char_length(name) between 1 and 160),
  city           text check (char_length(city) <= 80),
  category       text check (char_length(category) <= 80),
  instagram      text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),
  website        text check (website is null or website ~ '^https?://'),
  email          text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone          text check (char_length(phone) <= 30),
  seen_at        text check (char_length(seen_at) <= 500),     -- markets where the brand sold, as pages state
  contact_source text check (contact_source is null or contact_source ~ '^https://'),
  status         text not null default 'new' check (status in ('new', 'no_contact', 'drafted', 'sent', 'replied', 'joined', 'opted_out', 'skip')),
  invite_subject text check (char_length(invite_subject) <= 200),
  invite_body    text check (char_length(invite_body) <= 2000),
  joined_user    uuid references public.vendor_profiles(user_id) on delete set null,
  first_seen     date not null default current_date,
  last_checked   date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index brand_prospects_name_city on public.brand_prospects (lower(name), lower(coalesce(city, '')));
create index brand_prospects_status_idx on public.brand_prospects (status);
create index brand_prospects_joined_idx on public.brand_prospects (joined_user);
create trigger brand_prospects_touch before update on public.brand_prospects for each row execute function private.touch_updated_at();
alter table public.brand_prospects enable row level security;
create policy brand_prospects_admin_read on public.brand_prospects for select to authenticated using (private.is_admin());
revoke all on public.brand_prospects from anon, authenticated;
grant select on public.brand_prospects to authenticated;

-- Admins mark what happened (sent from their own email/DM, replied, joined, opted out, skip).
create or replace function public.admin_set_brand_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin();
begin
  if p_status not in ('new', 'no_contact', 'drafted', 'sent', 'replied', 'joined', 'opted_out', 'skip') then perform private.fail('SS422', 'Unknown status'); end if;
  update public.brand_prospects set status = p_status,
    email = case when p_status = 'opted_out' then null else email end,
    phone = case when p_status = 'opted_out' then null else phone end
  where id = p_id;
  if not found then perform private.fail('SS404', 'Brand not found'); end if;
end $$;

-- The census: totals, this week, by status, city and category.
create or replace function public.admin_brand_census() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.brand_prospects),
    'this_week', (select count(*) from public.brand_prospects where first_seen > current_date - 7),
    'today', (select count(*) from public.brand_prospects where first_seen = current_date),
    'invites_ready', (select count(*) from public.brand_prospects where status in ('drafted', 'no_contact') and invite_body is not null),
    'joined', (select count(*) from public.brand_prospects where status = 'joined'),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.brand_prospects group by 1) s),
    'by_city', (select coalesce(jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc), '[]') from (select coalesce(city, 'Unknown') city, count(*) n from public.brand_prospects group by 1) c),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('category', category, 'n', n) order by n desc), '[]') from (select coalesce(category, 'Other') category, count(*) n from public.brand_prospects group by 1 order by 2 desc limit 12) k));
end $$;

revoke execute on function public.admin_set_brand_status(uuid, text), public.admin_brand_census() from public, anon;
grant execute on function public.admin_set_brand_status(uuid, text), public.admin_brand_census() to authenticated;
