-- StallSpot · 3100 · Employee IDs
-- 1. StallSpot team (founders, employees, interns, freelancers): team_members with permanent IDs SS-<ROLE>-NNN
--    (FND founder, PRD product, TEC tech, DES design, OPS operations, MKT marketing, SAL sales, INT intern, FRL freelancer).
--    Numbers run per role and are never reused, even after someone leaves. Only admins read or change the list;
--    a member reads their own row. HR basics only: no salary, bank, PAN or Aadhaar.
-- 2. Organizers' event staff: organizer_staff_memberships.staff_code ES-00001 (one sequence for all organizers).
-- 3. verify_id(code): public check behind the QR on ID cards; returns name, role, who they work for, and whether active.

create table public.team_members (
  id                uuid primary key default gen_random_uuid(),
  employee_code     text not null unique check (employee_code ~ '^SS-(FND|PRD|TEC|DES|OPS|MKT|SAL|INT|FRL)-[0-9]{3,}$'),
  role_code         text not null check (role_code in ('FND', 'PRD', 'TEC', 'DES', 'OPS', 'MKT', 'SAL', 'INT', 'FRL')),
  full_name         text not null check (char_length(trim(full_name)) between 2 and 120),
  title             text check (char_length(title) <= 80),
  work_email        text check (work_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(work_email) <= 160),
  phone             text check (char_length(phone) <= 20),
  emergency_contact text check (char_length(emergency_contact) <= 160),
  joined_on         date not null default current_date,
  ends_on           date check (ends_on is null or ends_on >= joined_on),
  status            text not null default 'active' check (status in ('active', 'on_leave', 'left')),
  user_id           uuid unique references public.profiles(id) on delete set null,
  photo_path        text check (char_length(photo_path) <= 300),
  notes             text check (char_length(notes) <= 500),
  created_by        uuid references public.profiles(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger team_members_touch before update on public.team_members for each row execute function private.touch_updated_at();
alter table public.team_members enable row level security;
create policy "team: admins read all, members read own" on public.team_members for select to authenticated
  using (private.is_admin() or user_id = (select auth.uid()));
revoke insert, update, delete on public.team_members from anon, authenticated;

-- ID card photos: public bucket (the card and the verify page show the photo), admins write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('team-media', 'team-media', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "team media: admins write" on storage.objects;
create policy "team media: admins write" on storage.objects for insert to authenticated with check (bucket_id = 'team-media' and private.is_admin());
drop policy if exists "team media: admins replace" on storage.objects;
create policy "team media: admins replace" on storage.objects for update to authenticated using (bucket_id = 'team-media' and private.is_admin());
drop policy if exists "team media: admins delete" on storage.objects;
create policy "team media: admins delete" on storage.objects for delete to authenticated using (bucket_id = 'team-media' and private.is_admin());

-- Add or edit a team member. New rows get the next number for their role; the ID never changes afterwards.
create or replace function public.admin_save_team_member(p jsonb) returns public.team_members
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); r public.team_members; v_role text := upper(coalesce(p->>'role_code', '')); n int;
begin
  if p ? 'id' and p->>'id' is not null then
    update public.team_members t set
      full_name = coalesce(nullif(trim(p->>'full_name'), ''), t.full_name),
      title = case when p ? 'title' then nullif(trim(p->>'title'), '') else t.title end,
      work_email = case when p ? 'work_email' then nullif(lower(trim(p->>'work_email')), '') else t.work_email end,
      phone = case when p ? 'phone' then nullif(trim(p->>'phone'), '') else t.phone end,
      emergency_contact = case when p ? 'emergency_contact' then nullif(trim(p->>'emergency_contact'), '') else t.emergency_contact end,
      joined_on = coalesce((p->>'joined_on')::date, t.joined_on),
      ends_on = case when p ? 'ends_on' then (nullif(p->>'ends_on', ''))::date else t.ends_on end,
      status = coalesce(nullif(p->>'status', ''), t.status),
      photo_path = case when p ? 'photo_path' then nullif(p->>'photo_path', '') else t.photo_path end,
      notes = case when p ? 'notes' then nullif(trim(p->>'notes'), '') else t.notes end
    where t.id = (p->>'id')::uuid returning * into r;
    if r.id is null then perform private.fail('SS404', 'Team member not found'); end if;
    perform private.log('team.updated', 'team_member', r.id, null, null, null, null, r.status, r.employee_code);
    return r;
  end if;
  if v_role not in ('FND', 'PRD', 'TEC', 'DES', 'OPS', 'MKT', 'SAL', 'INT', 'FRL') then perform private.fail('SS400', 'Choose a role'); end if;
  perform pg_advisory_xact_lock(hashtext('team_members:' || v_role));
  select coalesce(max(substring(employee_code from '[0-9]+$')::int), 0) + 1 into n from public.team_members where role_code = v_role;
  insert into public.team_members (employee_code, role_code, full_name, title, work_email, phone, emergency_contact, joined_on, photo_path, notes, created_by)
  values ('SS-' || v_role || '-' || lpad(n::text, 3, '0'), v_role, trim(p->>'full_name'), nullif(trim(p->>'title'), ''),
          nullif(lower(trim(p->>'work_email')), ''), nullif(trim(p->>'phone'), ''), nullif(trim(p->>'emergency_contact'), ''),
          coalesce((p->>'joined_on')::date, current_date), nullif(p->>'photo_path', ''), nullif(trim(p->>'notes'), ''), uid)
  returning * into r;
  perform private.log('team.added', 'team_member', r.id, null, null, null, null, r.status, r.employee_code);
  return r;
end $$;

-- Link a team member to their StallSpot account (by sign-up email); optionally give that account admin access.
create or replace function public.admin_link_team_login(p_id uuid, p_email text, p_admin boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); v_user uuid; v_code text;
begin
  select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_user is null then perform private.fail('SS404', 'No StallSpot account with that email. Ask them to sign up first.'); end if;
  if exists (select 1 from public.team_members where user_id = v_user and id <> p_id) then perform private.fail('SS409', 'That account is already linked to another team member'); end if;
  update public.team_members set user_id = v_user where id = p_id returning employee_code into v_code;
  if v_code is null then perform private.fail('SS404', 'Team member not found'); end if;
  if p_admin then
    insert into public.user_role_memberships (user_id, role, status) values (v_user, 'admin', 'active')
    on conflict (user_id, role) do update set status = 'active';
  end if;
  perform private.log(case when p_admin then 'team.admin_granted' else 'team.login_linked' end, 'team_member', p_id, null, null, null, null, null, v_code);
end $$;

-- Remove admin access from a team member's account (the team record and ID stay).
create or replace function public.admin_revoke_team_admin(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); v_user uuid; v_code text;
begin
  select user_id, employee_code into v_user, v_code from public.team_members where id = p_id;
  if v_user is null then perform private.fail('SS404', 'No account linked'); end if;
  if v_user = uid then perform private.fail('SS400', 'You can’t remove your own admin access'); end if;
  update public.user_role_memberships set status = 'revoked' where user_id = v_user and role = 'admin';
  perform private.log('team.admin_revoked', 'team_member', p_id, null, null, null, null, null, v_code);
end $$;

-- Team list with who has admin access (admins only).
create or replace function public.admin_team() returns table (
  id uuid, employee_code text, role_code text, full_name text, title text, work_email text, phone text, emergency_contact text,
  joined_on date, ends_on date, status text, user_id uuid, photo_path text, notes text, login_email text, is_admin boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query select t.id, t.employee_code, t.role_code, t.full_name, t.title, t.work_email, t.phone, t.emergency_contact,
    t.joined_on, t.ends_on, t.status, t.user_id, t.photo_path, t.notes, u.email::text, coalesce(private.is_admin(t.user_id), false)
  from public.team_members t left join auth.users u on u.id = t.user_id
  order by t.status = 'left', t.role_code = 'FND' desc, t.employee_code;
end $$;

-- ---------- event staff IDs ----------
create sequence public.staff_code_seq;
alter table public.organizer_staff_memberships add column staff_code text unique check (staff_code ~ '^ES-[0-9]{5,}$');
update public.organizer_staff_memberships set staff_code = 'ES-' || lpad(nextval('public.staff_code_seq')::text, 5, '0')
 where staff_code is null and id in (select id from public.organizer_staff_memberships order by created_at);
create or replace function private.set_staff_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.staff_code is null then new.staff_code := 'ES-' || lpad(nextval('public.staff_code_seq')::text, 5, '0'); end if;
  return new;
end $$;
create trigger staff_code_set before insert on public.organizer_staff_memberships for each row execute function private.set_staff_code();
alter table public.organizer_staff_memberships alter column staff_code set not null;

-- ---------- public ID check (QR on the card) ----------
-- Shows only what the card already shows: name, role, who they work for, and whether the ID is valid today.
create or replace function public.verify_id(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c text := upper(trim(coalesce(p_code, ''))); t public.team_members; s record;
begin
  if c ~ '^SS-[A-Z]{3}-[0-9]{3,}$' then
    select * into t from public.team_members where employee_code = c;
    if t.id is null then return jsonb_build_object('found', false); end if;
    return jsonb_build_object('found', true, 'kind', 'team', 'code', t.employee_code, 'name', t.full_name, 'title', t.title,
      'role_code', t.role_code, 'org', 'StallSpot', 'photo_path', t.photo_path,
      'valid', t.status = 'active' and (t.ends_on is null or t.ends_on >= current_date), 'status', t.status, 'since', to_char(t.joined_on, 'Mon YYYY'));
  elsif c ~ '^ES-[0-9]{5,}$' then
    select m.staff_code, m.display_label, m.status, m.event_id, coalesce(p.full_name, 'Event staff') as name, o.display_name as org, e.title as event
      into s from public.organizer_staff_memberships m
      join public.organizer_profiles o on o.id = m.organizer_id
      left join public.profiles p on p.id = m.user_id
      left join public.events e on e.id = m.event_id
     where m.staff_code = c;
    if s.staff_code is null then return jsonb_build_object('found', false); end if;
    return jsonb_build_object('found', true, 'kind', 'staff', 'code', s.staff_code, 'name', s.name, 'title', coalesce(s.display_label, 'Event staff'),
      'org', s.org, 'event', s.event, 'valid', s.status = 'active', 'status', s.status);
  end if;
  return jsonb_build_object('found', false);
end $$;

revoke execute on function public.admin_save_team_member(jsonb), public.admin_link_team_login(uuid, text, boolean),
  public.admin_revoke_team_admin(uuid), public.admin_team(), public.verify_id(text) from public;
grant execute on function public.admin_save_team_member(jsonb), public.admin_link_team_login(uuid, text, boolean),
  public.admin_revoke_team_admin(uuid), public.admin_team() to authenticated;
grant execute on function public.verify_id(text) to anon, authenticated;

-- ---------- admin sign-in with a mobile number ----------
-- The admin-phone-login edge function (service role) turns a team member's mobile number into their sign-in email
-- server-side, then signs in with the password they typed. The browser never sees the email. Only active team
-- members with a linked login and admin access match. Max 5 tries per number per 15 minutes.
create table private.phone_login_attempts (phone_hash text not null, at timestamptz not null default now());
create index phone_login_attempts_idx on private.phone_login_attempts (phone_hash, at);

create or replace function private.phone_digits(p text) returns text
language sql immutable set search_path = '' as $$
  select case when length(d) = 10 then '91' || d when length(d) = 11 and d like '0%' then '91' || substr(d, 2) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;

create or replace function public.admin_phone_login_lookup(p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d text := private.phone_digits(p_phone); h text; n int; v_email text;
begin
  if length(d) < 10 then return jsonb_build_object('ok', false); end if;
  h := encode(sha256(convert_to(d, 'UTF8')), 'hex');
  delete from private.phone_login_attempts where at < now() - interval '1 day';
  select count(*) into n from private.phone_login_attempts where phone_hash = h and at > now() - interval '15 minutes';
  if n >= 5 then return jsonb_build_object('ok', false, 'rate', true); end if;
  insert into private.phone_login_attempts (phone_hash) values (h);
  select u.email into v_email from public.team_members t join auth.users u on u.id = t.user_id
   where private.phone_digits(t.phone) = d and t.status = 'active' and private.is_admin(t.user_id)
   limit 1;
  return jsonb_build_object('ok', v_email is not null, 'email', v_email);
end $$;
revoke execute on function public.admin_phone_login_lookup(text) from public, anon, authenticated;
grant execute on function public.admin_phone_login_lookup(text) to service_role;
