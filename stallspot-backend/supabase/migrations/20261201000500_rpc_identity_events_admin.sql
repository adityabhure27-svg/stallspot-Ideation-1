-- StallSpot · 0500 · RPCs: identity, workspaces, organizer events, staff, admin
-- All RPCs: security definer, empty search_path, explicit authorization, audit + notifications.

create or replace function private.assert_state(current_state text, allowed text[], what text) returns void
language plpgsql set search_path = '' as $$
begin
  if not (current_state = any (allowed)) then
    perform private.fail('SS409', format('%s cannot change from "%s" here', what, current_state));
  end if;
end $$;

create or replace function private.notify_admins(p_kind text, p_entity_type text, p_entity_id uuid, p_title text, p_body text, p_link text, p_dedupe text)
returns void language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  for a in select user_id from public.user_role_memberships where role = 'admin' and status = 'active' loop
    perform private.notify(a.user_id, p_kind, p_entity_type, p_entity_id, null, p_title, p_body, p_link, p_dedupe);
  end loop;
end $$;

-- ============ identity & workspaces ============
create or replace function public.become_vendor(
  p_business_name text, p_category text default null, p_city text default null,
  p_contact_phone text default null, p_description text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth();
begin
  insert into public.vendor_profiles (user_id, business_name, category, city, contact_phone, description)
  values (uid, trim(p_business_name), p_category, p_city, p_contact_phone, p_description)
  on conflict (user_id) do update set business_name = excluded.business_name, category = excluded.category,
    city = excluded.city, contact_phone = excluded.contact_phone, description = excluded.description;
  insert into public.user_role_memberships (user_id, role, status) values (uid, 'vendor', 'active')
  on conflict (user_id, role) do nothing;
  if exists (select 1 from public.user_role_memberships where user_id = uid and role = 'vendor' and status in ('suspended', 'revoked')) then
    perform private.fail('SS403', 'Your vendor access is suspended');
  end if;
  perform private.log('vendor.activated', 'vendor_profile', uid, null, null, uid);
end $$;

create or replace function public.apply_as_organizer(
  p_display_name text, p_city text default null, p_legal_name text default null,
  p_contact_phone text default null, p_contact_email text default null, p_gst_number text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org uuid; needs_review boolean := private.setting_bool('organizer_approval_required');
begin
  if exists (select 1 from public.organizer_profiles where owner_user_id = uid) then
    perform private.fail('SS409', 'You already have an organizer profile');
  end if;
  insert into public.organizer_profiles (owner_user_id, display_name, city, status)
  values (uid, trim(p_display_name), p_city, case when needs_review then 'pending' else 'approved' end::public.organizer_status)
  returning id into org;
  insert into public.organizer_private_details (organizer_id, legal_name, contact_phone, contact_email, gst_number)
  values (org, p_legal_name, p_contact_phone, p_contact_email, p_gst_number);
  insert into public.user_role_memberships (user_id, role, organizer_id, status) values (uid, 'organizer', org, 'active');
  perform private.log('organizer.applied', 'organizer', org, null, org, null, null, case when needs_review then 'pending' else 'approved' end);
  if needs_review then
    perform private.notify_admins('organizer.review_needed', 'organizer', org, 'New organizer to review', trim(p_display_name), '/admin/organizers/' || org, 'org-review-' || org);
  end if;
  return org;
end $$;

-- What workspaces can this user open? (UI uses it for the Vendor ↔ Organizer switcher; it grants nothing.)
create or replace function public.my_workspaces() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'user_id', auth.uid(),
    'vendor', (select jsonb_build_object('status', m.status, 'business_name', v.business_name)
               from public.user_role_memberships m left join public.vendor_profiles v on v.user_id = m.user_id
               where m.user_id = auth.uid() and m.role = 'vendor'),
    'organizer', (select jsonb_build_object('organizer_id', o.id, 'display_name', o.display_name, 'status', o.status, 'membership_status', m.status)
                  from public.user_role_memberships m join public.organizer_profiles o on o.id = m.organizer_id
                  where m.user_id = auth.uid() and m.role = 'organizer'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('membership_id', s.id, 'organizer_id', s.organizer_id, 'organizer_name', o.display_name,
                                                          'event_id', s.event_id, 'permissions', s.permissions))
                       from public.organizer_staff_memberships s join public.organizer_profiles o on o.id = s.organizer_id
                       where s.user_id = auth.uid() and s.status = 'active' and o.status = 'approved'), '[]'::jsonb),
    'admin', private.is_admin()
  )
$$;

-- ============ events ============
create or replace function private.my_operable_org() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare org uuid;
begin
  select o.id into org from public.organizer_profiles o where o.owner_user_id = auth.uid();
  if org is null then perform private.fail('SS403', 'Organizer profile required'); end if;
  if not private.can_operate_organizer(org) then perform private.fail('SS403', 'Your organizer account is not active'); end if;
  return org;
end $$;

create or replace function public.create_event(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org uuid := private.my_operable_org(); ev uuid;
begin
  insert into public.events (organizer_id, title, slug, description, venue_name, venue_address, city, region, timezone,
    starts_at, ends_at, registration_opens_at, registration_closes_at, operating_mode, stall_presentation,
    booking_requires_approval, proposal_hold_hours, allow_enquiry, allow_callback, visibility, rules, pricing_display, cover_image_path, created_by)
  values (org, p ->> 'title', p ->> 'slug', p ->> 'description', p ->> 'venue_name', p ->> 'venue_address', p ->> 'city', p ->> 'region',
    coalesce(p ->> 'timezone', 'Asia/Kolkata'),
    (p ->> 'starts_at')::timestamptz, (p ->> 'ends_at')::timestamptz,
    (p ->> 'registration_opens_at')::timestamptz, (p ->> 'registration_closes_at')::timestamptz,
    coalesce((p ->> 'operating_mode')::public.event_mode, 'combined'),
    coalesce((p ->> 'stall_presentation')::public.stall_presentation, 'individual_records'),
    coalesce((p ->> 'booking_requires_approval')::boolean, true),
    (p ->> 'proposal_hold_hours')::int,
    coalesce((p ->> 'allow_enquiry')::boolean, true), coalesce((p ->> 'allow_callback')::boolean, true),
    coalesce(p ->> 'visibility', 'public'), p ->> 'rules', p ->> 'pricing_display', p ->> 'cover_image_path', uid)
  returning id into ev;
  perform private.log('event.created', 'event', ev, ev, org, null, null, 'draft');
  return ev;
end $$;

create or replace function public.update_event(p_event uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_operate_event(p_event) then perform private.fail('SS404', 'Event not found'); end if;
  if p ? 'slug' and e.status <> 'draft' then perform private.fail('SS422', 'Slug can only change while the event is a draft'); end if;
  update public.events set
    title = coalesce(p ->> 'title', title),
    slug = coalesce(p ->> 'slug', slug),
    description = case when p ? 'description' then p ->> 'description' else description end,
    venue_name = case when p ? 'venue_name' then p ->> 'venue_name' else venue_name end,
    venue_address = case when p ? 'venue_address' then p ->> 'venue_address' else venue_address end,
    city = case when p ? 'city' then p ->> 'city' else city end,
    region = case when p ? 'region' then p ->> 'region' else region end,
    timezone = coalesce(p ->> 'timezone', timezone),
    starts_at = case when p ? 'starts_at' then (p ->> 'starts_at')::timestamptz else starts_at end,
    ends_at = case when p ? 'ends_at' then (p ->> 'ends_at')::timestamptz else ends_at end,
    registration_opens_at = case when p ? 'registration_opens_at' then (p ->> 'registration_opens_at')::timestamptz else registration_opens_at end,
    registration_closes_at = case when p ? 'registration_closes_at' then (p ->> 'registration_closes_at')::timestamptz else registration_closes_at end,
    operating_mode = coalesce((p ->> 'operating_mode')::public.event_mode, operating_mode),
    stall_presentation = coalesce((p ->> 'stall_presentation')::public.stall_presentation, stall_presentation),
    booking_requires_approval = coalesce((p ->> 'booking_requires_approval')::boolean, booking_requires_approval),
    proposal_hold_hours = case when p ? 'proposal_hold_hours' then (p ->> 'proposal_hold_hours')::int else proposal_hold_hours end,
    allow_enquiry = coalesce((p ->> 'allow_enquiry')::boolean, allow_enquiry),
    allow_callback = coalesce((p ->> 'allow_callback')::boolean, allow_callback),
    visibility = coalesce(p ->> 'visibility', visibility),
    rules = case when p ? 'rules' then p ->> 'rules' else rules end,
    pricing_display = case when p ? 'pricing_display' then p ->> 'pricing_display' else pricing_display end,
    cover_image_path = case when p ? 'cover_image_path' then p ->> 'cover_image_path' else cover_image_path end
  where id = p_event;
  if p ? 'operating_mode' and (p ->> 'operating_mode') is distinct from e.operating_mode::text then
    perform private.log('event.mode_changed', 'event', p_event, p_event, e.organizer_id, null, e.operating_mode::text, p ->> 'operating_mode');
  else
    perform private.log('event.updated', 'event', p_event, p_event, e.organizer_id, null, null, null, null, jsonb_build_object('fields', (select jsonb_agg(k) from jsonb_object_keys(p) k)));
  end if;
end $$;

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
  if e.operating_mode in ('lead_generation', 'combined') and not (e.allow_enquiry or e.allow_callback) then
    perform private.fail('SS422', 'Lead generation needs enquiries or callbacks switched on');
  end if;
  if private.setting_bool('require_active_subscription_to_publish') then
    select * into sub from public.organizer_subscriptions
      where organizer_id = e.organizer_id and status = 'active' and (ends_at is null or ends_at > now());
    if sub.id is null then perform private.fail('SS403', 'An active subscription is needed to publish'); end if;
    select count(*) into used from public.events
      where organizer_id = e.organizer_id and published_at is not null and published_at >= coalesce(sub.starts_at, '-infinity');
    if used >= sub.event_quota then perform private.fail('SS403', 'Your plan''s event limit has been reached'); end if;
  end if;
  update public.events set status = 'published', published_at = now() where id = p_event;
  perform private.log('event.published', 'event', p_event, p_event, e.organizer_id, null, 'draft', 'published');
end $$;

create or replace function public.set_event_status(p_event uuid, p_status public.event_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; allowed text[]; b record;
begin
  perform private.require_auth();
  select * into e from public.events where id = p_event for update;
  if e.id is null or not (private.can_operate_event(p_event) or private.is_admin()) then perform private.fail('SS404', 'Event not found'); end if;
  allowed := case e.status
    when 'published' then array['registration_closed', 'ongoing', 'cancelled']
    when 'registration_closed' then array['published', 'ongoing', 'cancelled']
    when 'ongoing' then array['completed', 'cancelled']
    when 'completed' then array['archived']
    when 'cancelled' then array['archived']
    when 'draft' then array['archived']
    else array[]::text[] end;
  if not (p_status::text = any (allowed)) then perform private.fail('SS409', format('Event cannot move from %s to %s', e.status, p_status)); end if;
  if p_status = 'cancelled' and coalesce(trim(p_reason), '') = '' then perform private.fail('SS422', 'Give a reason for cancelling'); end if;
  update public.events set status = p_status where id = p_event;
  perform private.log('event.status_changed', 'event', p_event, p_event, e.organizer_id, null, e.status::text, p_status::text, p_reason);
  if p_status = 'cancelled' then
    -- Flag affected participants. No refund outcome is promised (no policy defined).
    for b in select distinct vendor_user_id from public.bookings where event_id = p_event and status in ('awaiting_payment', 'payment_submitted', 'confirmed') loop
      perform private.notify(b.vendor_user_id, 'event.cancelled', 'event', p_event, p_event, e.title || ' has been cancelled',
        'The organizer will contact you about next steps.', '/vendor/activity', 'event-cancelled-' || p_event);
    end loop;
  end if;
end $$;

-- Capacity view for organizer judgement. Warnings only; nothing is auto-rejected.
create or replace function public.get_category_balance(p_event uuid)
returns table (category_id uuid, name text, target_count int, max_count int, open_requests bigint, proposed bigint, confirmed bigint, warning text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.owns_event(p_event) or private.is_admin() or private.staff_has(p_event, 'allocate') or private.staff_has(p_event, 'bookings_view')) then
    perform private.fail('SS404', 'Event not found');
  end if;
  return query
  select c.id, c.name, c.target_count, c.max_count,
    (select count(*) from public.booking_requests r where r.category_id = c.id and r.status in ('requested', 'under_review', 'more_info_required')),
    (select count(*) from public.booking_requests r join public.allocation_proposals a on a.request_id = r.id and a.status = 'proposed' where r.category_id = c.id),
    (select count(*) from public.booking_requests r join public.bookings b on b.request_id = r.id and b.status = 'confirmed' where r.category_id = c.id),
    case
      when c.max_count is not null and (select count(*) from public.booking_requests r join public.bookings b on b.request_id = r.id and b.status in ('awaiting_payment', 'payment_submitted', 'confirmed') where r.category_id = c.id) >= c.max_count then 'At or over maximum'
      when c.target_count is not null and (select count(*) from public.booking_requests r join public.bookings b on b.request_id = r.id and b.status in ('awaiting_payment', 'payment_submitted', 'confirmed') where r.category_id = c.id) >= c.target_count then 'Target reached'
      else null end
  from public.event_categories c where c.event_id = p_event order by c.sort_order, c.name;
end $$;

-- Public availability: never reveals which vendor holds a stall.
create or replace function public.get_stall_availability(p_event uuid)
returns table (stall_id uuid, code text, zone text, category_id uuid, price_amount numeric, has_power boolean, dimensions text,
               marker_x numeric, marker_y numeric, availability text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_public_event(p_event) or private.owns_event(p_event) or private.is_admin()
          or private.staff_has(p_event, 'allocate') or private.staff_has(p_event, 'assistance')) then
    perform private.fail('SS404', 'Event not found');
  end if;
  return query
  select s.id, s.code, s.zone, s.category_id, s.price_amount, s.has_power, s.dimensions, m.x, m.y,
    case
      when s.base_status = 'unavailable' then 'unavailable'
      when exists (select 1 from public.bookings b where b.stall_id = s.id and b.status = 'confirmed') then 'booked'
      when exists (select 1 from public.allocation_proposals a where a.stall_id = s.id and a.status in ('proposed', 'accepted')) then 'held'
      else 'available' end
  from public.event_stalls s left join public.event_stall_markers m on m.stall_id = s.id
  where s.event_id = p_event order by s.sort_order, s.code;
end $$;

-- ============ staff ============
create or replace function public.invite_staff(p_email text, p_event uuid default null, p_permissions text[] default array['assistance'], p_label text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org uuid := private.my_operable_org(); target uuid; sid uuid;
begin
  if p_event is not null and private.event_org(p_event) is distinct from org then perform private.fail('SS404', 'Event not found'); end if;
  select id into target from auth.users where lower(email) = lower(trim(p_email));
  if target is null then perform private.fail('SS404', 'No StallSpot account with that email. Ask them to sign up first.'); end if;
  if target = uid then perform private.fail('SS422', 'You already manage this organizer'); end if;
  insert into public.organizer_staff_memberships (organizer_id, user_id, event_id, permissions, display_label, created_by)
  values (org, target, p_event, coalesce(p_permissions, array['assistance']), p_label, uid)
  on conflict (organizer_id, user_id, coalesce(event_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set permissions = excluded.permissions, display_label = excluded.display_label, status = 'active'
  returning id into sid;
  perform private.log('staff.granted', 'staff_membership', sid, p_event, org, null, null, 'active', null, jsonb_build_object('permissions', p_permissions));
  perform private.notify(target, 'staff.added', 'staff_membership', sid, p_event, 'You were added as event staff', null, '/staff', 'staff-added-' || sid);
  return sid;
end $$;

create or replace function public.revoke_staff(p_membership uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.organizer_staff_memberships;
begin
  perform private.require_auth();
  select * into s from public.organizer_staff_memberships where id = p_membership for update;
  if s.id is null or not private.can_operate_organizer(s.organizer_id) then perform private.fail('SS404', 'Staff member not found'); end if;
  update public.organizer_staff_memberships set status = 'revoked' where id = p_membership;
  -- Revoked staff lose access immediately: unassign their open requests back to the organizer.
  update public.assistance_requests set assigned_staff_id = null, status = 'acknowledged'
    where assigned_staff_id = p_membership and status in ('assigned', 'in_progress');
  perform private.log('staff.revoked', 'staff_membership', p_membership, s.event_id, s.organizer_id, null, s.status::text, 'revoked');
end $$;

-- ============ admin ============
create or replace function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_auth();
begin
  if not private.is_admin(uid) then perform private.fail('SS403', 'Admin only'); end if;
  return uid;
end $$;

create or replace function public.admin_set_organizer_status(p_organizer uuid, p_status public.organizer_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); o public.organizer_profiles;
begin
  select * into o from public.organizer_profiles where id = p_organizer for update;
  if o.id is null then perform private.fail('SS404', 'Organizer not found'); end if;
  if p_status in ('rejected', 'suspended') and coalesce(trim(p_reason), '') = '' then perform private.fail('SS422', 'A reason is required'); end if;
  perform set_config('stallspot.admin_rpc', 'on', true);
  update public.organizer_profiles set status = p_status, reviewed_at = now() where id = p_organizer;
  perform set_config('stallspot.admin_rpc', 'off', true);
  update public.organizer_private_details set status_reason = p_reason, reviewed_by = uid, updated_at = now() where organizer_id = p_organizer;
  perform private.log('admin.organizer_status', 'organizer', p_organizer, null, p_organizer, null, o.status::text, p_status::text, p_reason);
  perform private.notify(o.owner_user_id, 'organizer.status', 'organizer', p_organizer, null,
    'Your organizer account is now ' || p_status::text, p_reason, '/organizer', 'org-status-' || p_organizer || '-' || p_status::text || '-' || extract(epoch from now())::bigint);
end $$;

create or replace function public.admin_upsert_plan(p_id uuid, p_name text, p_description text, p_price numeric, p_duration_days int, p_event_quota int, p_is_active boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); pid uuid;
begin
  if p_id is null then
    insert into public.subscription_plans (name, description, price_amount, duration_days, event_quota, is_active, created_by)
    values (p_name, p_description, p_price, p_duration_days, p_event_quota, p_is_active, uid) returning id into pid;
  else
    update public.subscription_plans set name = p_name, description = p_description, price_amount = p_price,
      duration_days = p_duration_days, event_quota = p_event_quota, is_active = p_is_active where id = p_id returning id into pid;
    if pid is null then perform private.fail('SS404', 'Plan not found'); end if;
  end if;
  perform private.log('admin.plan_saved', 'subscription_plan', pid, null, null, null, null, null, null,
    jsonb_build_object('name', p_name, 'price', p_price, 'duration_days', p_duration_days, 'event_quota', p_event_quota));
  return pid;
end $$;

create or replace function public.admin_publish_plan(p_id uuid, p_publish boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare pl public.subscription_plans;
begin
  perform private.require_admin();
  select * into pl from public.subscription_plans where id = p_id for update;
  if pl.id is null then perform private.fail('SS404', 'Plan not found'); end if;
  if p_publish and pl.price_amount is null then perform private.fail('SS422', 'Set an approved price before publishing this plan'); end if;
  update public.subscription_plans set is_published = p_publish where id = p_id;
  perform private.log('admin.plan_published', 'subscription_plan', p_id, null, null, null, pl.is_published::text, p_publish::text);
end $$;

-- Manual activation (no payment gateway approved). The note records how payment was confirmed.
create or replace function public.admin_activate_subscription(p_organizer uuid, p_plan uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); pl public.subscription_plans; sid uuid; owner uuid;
begin
  if coalesce(trim(p_note), '') = '' then perform private.fail('SS422', 'Record how payment was confirmed'); end if;
  select * into pl from public.subscription_plans where id = p_plan and is_active;
  if pl.id is null then perform private.fail('SS404', 'Plan not found'); end if;
  select owner_user_id into owner from public.organizer_profiles where id = p_organizer;
  if owner is null then perform private.fail('SS404', 'Organizer not found'); end if;
  update public.organizer_subscriptions set status = 'expired', ends_at = least(coalesce(ends_at, now()), now())
    where organizer_id = p_organizer and status = 'active';
  insert into public.organizer_subscriptions (organizer_id, plan_id, plan_snapshot, status, starts_at, ends_at, event_quota, activation_note, activated_by)
  values (p_organizer, p_plan, to_jsonb(pl), 'active', now(), now() + make_interval(days => pl.duration_days), pl.event_quota, p_note, uid)
  returning id into sid;
  perform private.log('admin.subscription_activated', 'subscription', sid, null, p_organizer, null, null, 'active', p_note);
  perform private.notify(owner, 'subscription.active', 'subscription', sid, null, 'Your ' || pl.name || ' subscription is active', null, '/organizer/subscription', 'sub-active-' || sid);
  return sid;
end $$;

create or replace function public.admin_set_subscription_status(p_subscription uuid, p_status public.subscription_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.organizer_subscriptions;
begin
  perform private.require_admin();
  if coalesce(trim(p_reason), '') = '' then perform private.fail('SS422', 'A reason is required'); end if;
  select * into s from public.organizer_subscriptions where id = p_subscription for update;
  if s.id is null then perform private.fail('SS404', 'Subscription not found'); end if;
  update public.organizer_subscriptions set status = p_status where id = p_subscription;
  perform private.log('admin.subscription_status', 'subscription', p_subscription, null, s.organizer_id, null, s.status::text, p_status::text, p_reason);
end $$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); old jsonb;
begin
  select value into old from public.platform_settings where key = p_key for update;
  if not found then perform private.fail('SS404', 'Unknown setting'); end if;
  update public.platform_settings set value = p_value, updated_by = uid, updated_at = now() where key = p_key;
  perform private.log('admin.setting_changed', 'platform_setting', null, null, null, null, old::text, p_value::text, null, jsonb_build_object('key', p_key));
end $$;

-- Admin provisioning: only the service role / SQL editor may call this. Never exposed to signed-in users.
create or replace function public.provision_admin(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_role_memberships (user_id, role, status) values (p_user, 'admin', 'active')
  on conflict (user_id, role) do update set status = 'active';
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, to_state)
  values (null, 'service', 'admin.provisioned', 'user', p_user, 'active');
end $$;
revoke execute on function public.provision_admin(uuid) from public, anon, authenticated;

create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); n int;
begin
  update public.notifications set read_at = now()
   where recipient_id = uid and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;
