-- StallSpot · 0400 · Row Level Security
-- Principle: clients READ through RLS; consequential WRITES go through security-definer RPCs (0500).
-- Direct writes are allowed only for low-risk organizer inventory setup (categories, stalls, markers, layouts, payment settings)
-- and a user's own profile fields.

alter table public.profiles                    enable row level security;
alter table public.vendor_profiles             enable row level security;
alter table public.organizer_profiles          enable row level security;
alter table public.organizer_private_details   enable row level security;
alter table public.user_role_memberships       enable row level security;
alter table public.organizer_staff_memberships enable row level security;
alter table public.platform_settings           enable row level security;
alter table public.audit_logs                  enable row level security;
alter table public.events                      enable row level security;
alter table public.event_categories            enable row level security;
alter table public.event_layouts               enable row level security;
alter table public.event_stalls                enable row level security;
alter table public.event_stall_markers         enable row level security;
alter table public.event_payment_settings      enable row level security;
alter table public.subscription_plans          enable row level security;
alter table public.organizer_subscriptions     enable row level security;
alter table public.vendor_leads                enable row level security;
alter table public.lead_internal_notes         enable row level security;
alter table public.booking_requests            enable row level security;
alter table public.allocation_proposals        enable row level security;
alter table public.bookings                    enable row level security;
alter table public.payment_evidence            enable row level security;
alter table public.assistance_requests         enable row level security;
alter table public.assistance_messages         enable row level security;
alter table public.assistance_internal_notes   enable row level security;
alter table public.notifications               enable row level security;

-- Is this vendor connected to an event the caller operates or staffs? (for showing vendor contact in inboxes)
create or replace function private.vendor_visible_to_event_team(vendor uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from (
      select event_id from public.vendor_leads where vendor_user_id = vendor
      union select event_id from public.booking_requests where vendor_user_id = vendor
      union select event_id from public.assistance_requests where vendor_user_id = vendor
    ) t
    where private.owns_event(t.event_id, uid)
       or private.staff_has(t.event_id, 'leads', uid)
       or private.staff_has(t.event_id, 'bookings_view', uid)
       or private.staff_has(t.event_id, 'allocate', uid)
       or private.staff_has(t.event_id, 'verify_payment', uid)
       or exists (select 1 from public.assistance_requests ar
                  join public.organizer_staff_memberships s on s.id = ar.assigned_staff_id
                  where ar.vendor_user_id = vendor and ar.event_id = t.event_id and s.user_id = uid and s.status = 'active'))
$$;

create or replace function private.is_assigned_staff(req uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assistance_requests ar
                 join public.organizer_staff_memberships s on s.id = ar.assigned_staff_id
                 join public.organizer_profiles o on o.id = s.organizer_id and o.status = 'approved'
                 where ar.id = req and s.user_id = uid and s.status = 'active'
                   and (s.event_id is null or s.event_id = ar.event_id))
$$;

create or replace function private.is_org_staff(org uuid, ev uuid default null, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select uid is not null and exists (select 1 from public.organizer_staff_memberships s
                 where s.user_id = uid and s.status = 'active' and s.organizer_id = org
                   and (ev is null or s.event_id is null or s.event_id = ev))
$$;

create or replace function private.is_my_staff_member(member uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizer_staff_memberships s
                 join public.organizer_profiles o on o.id = s.organizer_id
                 where s.user_id = member and o.owner_user_id = uid)
$$;

create or replace function private.has_active_booking_at(ev uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bookings b where b.event_id = ev and b.vendor_user_id = uid
                 and b.status in ('awaiting_payment', 'payment_submitted', 'confirmed'))
$$;

-- ---------- identity ----------
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_admin() or private.vendor_visible_to_event_team(id) or private.is_my_staff_member(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy vendor_profiles_read on public.vendor_profiles for select to authenticated
  using (user_id = auth.uid() or private.is_admin() or private.vendor_visible_to_event_team(user_id));
create policy vendor_profiles_update_own on public.vendor_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy organizer_public_read on public.organizer_profiles for select to anon, authenticated
  using (status = 'approved' or owner_user_id = auth.uid() or private.is_admin() or private.is_org_staff(id));
create policy organizer_update_own on public.organizer_profiles for update to authenticated
  using (private.can_operate_organizer(id)) with check (private.can_operate_organizer(id));
-- status changes on organizer_profiles are blocked by trigger below unless done by admin RPC.

create policy organizer_private_read on public.organizer_private_details for select to authenticated
  using (private.owns_organizer(organizer_id) or private.is_admin());
create policy organizer_private_update on public.organizer_private_details for update to authenticated
  using (private.can_operate_organizer(organizer_id)) with check (private.can_operate_organizer(organizer_id));

create or replace function private.guard_organizer_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and current_setting('stallspot.admin_rpc', true) is distinct from 'on' then
    raise exception 'SS403: Organizer status can only be changed by an admin' using errcode = 'P0001', hint = 'SS403';
  end if;
  if new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'SS403: Owner cannot be changed' using errcode = 'P0001', hint = 'SS403';
  end if;
  return new;
end $$;
create trigger organizer_status_guard before update on public.organizer_profiles for each row execute function private.guard_organizer_status();

create policy memberships_read on public.user_role_memberships for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

create policy staff_read on public.organizer_staff_memberships for select to authenticated
  using (user_id = auth.uid() or private.owns_organizer(organizer_id) or private.is_admin());

create policy settings_read on public.platform_settings for select to authenticated using (true);

create policy audit_read on public.audit_logs for select to authenticated
  using (private.is_admin()
         or (organizer_id is not null and private.owns_organizer(organizer_id))
         or (vendor_user_id = auth.uid() and action not like 'internal.%'));

-- ---------- events & inventory ----------
create policy events_read on public.events for select to anon, authenticated
  using (private.is_public_event(id) or private.owns_organizer(organizer_id) or private.is_admin()
         or private.is_org_staff(organizer_id, id));

create policy categories_read on public.event_categories for select to anon, authenticated
  using (private.is_public_event(event_id) or private.owns_event(event_id) or private.is_admin()
         or private.staff_has(event_id, 'bookings_view') or private.staff_has(event_id, 'allocate'));
create policy categories_write on public.event_categories for all to authenticated
  using (private.can_operate_event(event_id)) with check (private.can_operate_event(event_id));

create policy layouts_read on public.event_layouts for select to anon, authenticated
  using (private.is_public_event(event_id) or private.owns_event(event_id) or private.is_admin()
         or private.staff_has(event_id, 'allocate') or private.staff_has(event_id, 'assistance'));
create policy layouts_write on public.event_layouts for all to authenticated
  using (private.can_operate_event(event_id)) with check (private.can_operate_event(event_id));

create policy stalls_read on public.event_stalls for select to anon, authenticated
  using (private.is_public_event(event_id) or private.owns_event(event_id) or private.is_admin()
         or private.staff_has(event_id, 'allocate') or private.staff_has(event_id, 'assistance') or private.staff_has(event_id, 'bookings_view'));
create policy stalls_write on public.event_stalls for all to authenticated
  using (private.can_operate_event(event_id)) with check (private.can_operate_event(event_id));

create policy markers_read on public.event_stall_markers for select to anon, authenticated
  using (exists (select 1 from public.event_stalls s where s.id = stall_id
                 and (private.is_public_event(s.event_id) or private.owns_event(s.event_id) or private.is_admin()
                      or private.staff_has(s.event_id, 'allocate') or private.staff_has(s.event_id, 'assistance'))));
create policy markers_write on public.event_stall_markers for all to authenticated
  using (exists (select 1 from public.event_stalls s join public.event_layouts l on l.id = layout_id and l.event_id = s.event_id
                 where s.id = stall_id and private.can_operate_event(s.event_id)))
  with check (exists (select 1 from public.event_stalls s join public.event_layouts l on l.id = layout_id and l.event_id = s.event_id
                 where s.id = stall_id and private.can_operate_event(s.event_id)));

create policy payment_settings_read on public.event_payment_settings for select to authenticated
  using (private.owns_event(event_id) or private.is_admin() or private.staff_has(event_id, 'verify_payment')
         or private.has_active_booking_at(event_id));
create policy payment_settings_write on public.event_payment_settings for all to authenticated
  using (private.can_operate_event(event_id)) with check (private.can_operate_event(event_id));

-- ---------- subscriptions ----------
create policy plans_read on public.subscription_plans for select to authenticated
  using ((is_published and is_active) or private.is_admin());
create policy subs_read on public.organizer_subscriptions for select to authenticated
  using (private.owns_organizer(organizer_id) or private.is_admin());

-- ---------- leads ----------
create policy leads_read on public.vendor_leads for select to authenticated
  using (vendor_user_id = auth.uid() or private.owns_event(event_id) or private.staff_has(event_id, 'leads') or private.is_admin());
create policy lead_notes_read on public.lead_internal_notes for select to authenticated
  using (exists (select 1 from public.vendor_leads l where l.id = lead_id
                 and (private.owns_event(l.event_id) or private.staff_has(l.event_id, 'leads') or private.is_admin())));

-- ---------- booking pipeline ----------
create policy requests_read on public.booking_requests for select to authenticated
  using (vendor_user_id = auth.uid() or private.owns_event(event_id) or private.is_admin()
         or private.staff_has(event_id, 'bookings_view') or private.staff_has(event_id, 'allocate'));
create policy allocations_read on public.allocation_proposals for select to authenticated
  using (vendor_user_id = auth.uid() or private.owns_event(event_id) or private.is_admin()
         or private.staff_has(event_id, 'bookings_view') or private.staff_has(event_id, 'allocate'));
create policy bookings_read on public.bookings for select to authenticated
  using (vendor_user_id = auth.uid() or private.owns_event(event_id) or private.is_admin()
         or private.staff_has(event_id, 'bookings_view') or private.staff_has(event_id, 'allocate') or private.staff_has(event_id, 'verify_payment'));
create policy evidence_read on public.payment_evidence for select to authenticated
  using (vendor_user_id = auth.uid() or private.is_admin()
         or exists (select 1 from public.bookings b where b.id = booking_id
                    and (private.owns_event(b.event_id) or private.staff_has(b.event_id, 'verify_payment'))));

-- ---------- assistance ----------
create policy assistance_read on public.assistance_requests for select to authenticated
  using (vendor_user_id = auth.uid() or private.owns_event(event_id) or private.is_admin() or private.is_assigned_staff(id));
create policy assistance_messages_read on public.assistance_messages for select to authenticated
  using (exists (select 1 from public.assistance_requests ar where ar.id = request_id
                 and (ar.vendor_user_id = auth.uid() or private.owns_event(ar.event_id) or private.is_admin() or private.is_assigned_staff(ar.id))));
-- NOTE: deliberately no vendor clause.
create policy assistance_notes_read on public.assistance_internal_notes for select to authenticated
  using (exists (select 1 from public.assistance_requests ar where ar.id = request_id
                 and (private.owns_event(ar.event_id) or private.is_admin() or private.is_assigned_staff(ar.id))));

-- ---------- notifications ----------
create policy notifications_read on public.notifications for select to authenticated
  using (recipient_id = auth.uid());
