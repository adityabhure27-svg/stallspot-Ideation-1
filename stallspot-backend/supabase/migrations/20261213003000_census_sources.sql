-- StallSpot · 3000 · pages the census runs have already read (owner, 13 Dec 2026: "don't re-read sources you already
-- checked; next day only check what's new, to save effort"). Each run skips URLs logged here and records what it read.
-- Admins only; no personal data (URLs of public pages and counts). Additive.

create table public.census_sources (
  url        text primary key check (url ~ '^https://' and char_length(url) <= 600),
  topic      text not null check (topic in ('brands', 'organizers', 'venues', 'events')),
  city       text check (char_length(city) <= 80),
  found      int not null default 0 check (found >= 0),   -- rows added from this page
  first_read date not null default current_date,
  last_read  date not null default current_date
);
create index census_sources_read_idx on public.census_sources (topic, last_read);
alter table public.census_sources enable row level security;
create policy census_sources_admin_read on public.census_sources for select to authenticated using (private.is_admin());
revoke all on public.census_sources from anon, authenticated;
grant select on public.census_sources to authenticated;
