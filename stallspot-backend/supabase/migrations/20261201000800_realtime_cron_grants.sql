-- StallSpot · 0700b · realtime, scheduled expiry, least-privilege grants

-- ---------- realtime (persisted rows are the source of truth; realtime only pushes updates) ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.assistance_requests, public.assistance_messages,
      public.booking_requests, public.allocation_proposals, public.bookings, public.vendor_leads;
  end if;
end $$;

-- ---------- scheduled proposal expiry (only matters for events with a configured hold) ----------
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('stallspot-expire-allocations', '*/10 * * * *', 'select public.expire_allocations()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled (%). Enable pg_cron in the dashboard and re-run the schedule.', sqlerrm;
end $$;

-- ---------- table grants: anonymous visitors only need public discovery tables ----------
-- RLS already returns no rows; revoking privileges is a second, independent layer.
revoke all on public.organizer_private_details, public.user_role_memberships, public.organizer_staff_memberships,
  public.platform_settings, public.audit_logs, public.event_payment_settings, public.subscription_plans,
  public.organizer_subscriptions, public.vendor_leads, public.lead_internal_notes, public.booking_requests,
  public.allocation_proposals, public.bookings, public.payment_evidence, public.assistance_requests,
  public.assistance_messages, public.assistance_internal_notes, public.notifications, public.profiles, public.vendor_profiles
from anon;
-- Signed-in clients never write workflow tables directly; RPCs do. Remove write privileges as defence in depth.
revoke insert, update, delete on public.user_role_memberships, public.organizer_staff_memberships, public.platform_settings,
  public.audit_logs, public.subscription_plans, public.organizer_subscriptions, public.vendor_leads, public.lead_internal_notes,
  public.booking_requests, public.allocation_proposals, public.bookings, public.payment_evidence, public.assistance_requests,
  public.assistance_messages, public.assistance_internal_notes, public.notifications, public.events
from authenticated;
-- Write access for anonymous visitors on the public discovery tables is never needed.
revoke insert, update, delete on public.events, public.event_categories, public.event_layouts, public.event_stalls,
  public.event_stall_markers, public.organizer_profiles from anon;

-- ---------- function grants: least privilege ----------
-- Private helpers: only those used inside RLS / storage policies are executable by client roles.
revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;
grant execute on function
  private.is_admin(uuid), private.is_vendor(uuid), private.owns_organizer(uuid, uuid), private.can_operate_organizer(uuid, uuid),
  private.event_org(uuid), private.owns_event(uuid, uuid), private.can_operate_event(uuid, uuid), private.staff_has(uuid, text, uuid),
  private.is_public_event(uuid), private.vendor_visible_to_event_team(uuid, uuid), private.is_assigned_staff(uuid, uuid),
  private.has_active_booking_at(uuid, uuid), private.try_uuid(text),
  private.is_org_staff(uuid, uuid, uuid), private.is_my_staff_member(uuid, uuid)
to anon, authenticated;

-- Public RPCs: signed-in users only (each also checks auth.uid() itself). Anonymous visitors get read-only discovery.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.provision_admin(uuid), public.expire_allocations() from authenticated;
grant execute on function public.get_stall_availability(uuid) to anon;
alter default privileges in schema public revoke execute on functions from public, anon;
