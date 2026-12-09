-- Performance tuning from the Supabase advisors (8 Dec 2026). Behaviour is unchanged.
-- 1. An index on every foreign key that had none (45): faster joins, and faster deletes (e.g. removing demo data).
-- 2. RLS policies call auth.uid() once per query instead of once per row: (select auth.uid()).
--    Each policy keeps exactly the same rule; only the call is wrapped. Generated from the repo schema.
-- Additive and reversible; no data changes.

create index if not exists allocation_proposals_event_id_fk on public.allocation_proposals (event_id);
create index if not exists allocation_proposals_proposed_by_fk on public.allocation_proposals (proposed_by);
create index if not exists allocation_proposals_stall_id_event_id_fk on public.allocation_proposals (stall_id, event_id);
create index if not exists allocation_proposals_vendor_user_id_fk on public.allocation_proposals (vendor_user_id);
create index if not exists assistance_internal_notes_author_id_fk on public.assistance_internal_notes (author_id);
create index if not exists assistance_messages_author_id_fk on public.assistance_messages (author_id);
create index if not exists assistance_requests_booking_id_fk on public.assistance_requests (booking_id);
create index if not exists assistance_requests_event_id_fk on public.assistance_requests (event_id);
create index if not exists assistance_requests_stall_id_fk on public.assistance_requests (stall_id);
create index if not exists audit_logs_actor_id_fk on public.audit_logs (actor_id);
create index if not exists booking_requests_category_id_fk on public.booking_requests (category_id);
create index if not exists booking_requests_preferred_stall_id_fk on public.booking_requests (preferred_stall_id);
create index if not exists bookings_confirmed_by_fk on public.bookings (confirmed_by);
create index if not exists bookings_event_id_fk on public.bookings (event_id);
create index if not exists bookings_request_id_fk on public.bookings (request_id);
create index if not exists bookings_stall_id_event_id_fk on public.bookings (stall_id, event_id);
create index if not exists coupons_created_by_fk on public.coupons (created_by);
create index if not exists event_stall_markers_layout_id_fk on public.event_stall_markers (layout_id);
create index if not exists event_stalls_category_id_fk on public.event_stalls (category_id);
create index if not exists events_compliance_declared_by_fk on public.events (compliance_declared_by);
create index if not exists events_created_by_fk on public.events (created_by);
create index if not exists lead_internal_notes_author_id_fk on public.lead_internal_notes (author_id);
create index if not exists notifications_event_id_fk on public.notifications (event_id);
create index if not exists organizer_private_details_reviewed_by_fk on public.organizer_private_details (reviewed_by);
create index if not exists organizer_profiles_geo_city_id_fk on public.organizer_profiles (geo_city_id);
create index if not exists organizer_staff_memberships_created_by_fk on public.organizer_staff_memberships (created_by);
create index if not exists organizer_staff_memberships_event_id_fk on public.organizer_staff_memberships (event_id);
create index if not exists organizer_staff_memberships_user_id_fk on public.organizer_staff_memberships (user_id);
create index if not exists organizer_subscriptions_activated_by_fk on public.organizer_subscriptions (activated_by);
create index if not exists organizer_subscriptions_plan_id_fk on public.organizer_subscriptions (plan_id);
create index if not exists payment_evidence_reviewed_by_fk on public.payment_evidence (reviewed_by);
create index if not exists payment_evidence_vendor_user_id_fk on public.payment_evidence (vendor_user_id);
create index if not exists plan_orders_coupon_id_fk on public.plan_orders (coupon_id);
create index if not exists plan_orders_plan_id_fk on public.plan_orders (plan_id);
create index if not exists plan_orders_reviewed_by_fk on public.plan_orders (reviewed_by);
create index if not exists plan_orders_subscription_id_fk on public.plan_orders (subscription_id);
create index if not exists platform_settings_updated_by_fk on public.platform_settings (updated_by);
create index if not exists reports_event_id_fk on public.reports (event_id);
create index if not exists reports_handled_by_fk on public.reports (handled_by);
create index if not exists reports_reporter_id_fk on public.reports (reporter_id);
create index if not exists subscription_plans_created_by_fk on public.subscription_plans (created_by);
create index if not exists user_role_memberships_granted_by_fk on public.user_role_memberships (granted_by);
create index if not exists user_role_memberships_organizer_id_fk on public.user_role_memberships (organizer_id);
create index if not exists vendor_leads_event_id_fk on public.vendor_leads (event_id);
create index if not exists vendor_profiles_geo_city_id_fk on public.vendor_profiles (geo_city_id);

alter policy allocations_read on public.allocation_proposals using (((vendor_user_id = (select auth.uid())) OR private.owns_event(event_id) OR private.is_admin() OR private.staff_has(event_id, 'bookings_view'::text) OR private.staff_has(event_id, 'allocate'::text)));
alter policy assistance_messages_read on public.assistance_messages using ((EXISTS ( SELECT 1
   FROM public.assistance_requests ar
  WHERE ((ar.id = assistance_messages.request_id) AND ((ar.vendor_user_id = (select auth.uid())) OR private.owns_event(ar.event_id) OR private.is_admin() OR private.is_assigned_staff(ar.id))))));
alter policy assistance_read on public.assistance_requests using (((vendor_user_id = (select auth.uid())) OR private.owns_event(event_id) OR private.is_admin() OR private.is_assigned_staff(id)));
alter policy audit_read on public.audit_logs using ((private.is_admin() OR ((organizer_id IS NOT NULL) AND private.owns_organizer(organizer_id)) OR ((vendor_user_id = (select auth.uid())) AND (action !~~ 'internal.%'::text))));
alter policy requests_read on public.booking_requests using (((vendor_user_id = (select auth.uid())) OR private.owns_event(event_id) OR private.is_admin() OR private.staff_has(event_id, 'bookings_view'::text) OR private.staff_has(event_id, 'allocate'::text)));
alter policy bookings_read on public.bookings using (((vendor_user_id = (select auth.uid())) OR private.owns_event(event_id) OR private.is_admin() OR private.staff_has(event_id, 'bookings_view'::text) OR private.staff_has(event_id, 'allocate'::text) OR private.staff_has(event_id, 'verify_payment'::text)));
alter policy legal_acceptances_read on public.legal_acceptances using (((user_id = (select auth.uid())) OR private.is_admin()));
alter policy notifications_read on public.notifications using ((recipient_id = (select auth.uid())));
alter policy organizer_public_read on public.organizer_profiles using (((status = 'approved'::public.organizer_status) OR (owner_user_id = (select auth.uid())) OR private.is_admin() OR private.is_org_staff(id)));
alter policy staff_read on public.organizer_staff_memberships using (((user_id = (select auth.uid())) OR private.owns_organizer(organizer_id) OR private.is_admin()));
alter policy evidence_read on public.payment_evidence using (((vendor_user_id = (select auth.uid())) OR private.is_admin() OR (EXISTS ( SELECT 1
   FROM public.bookings b
  WHERE ((b.id = payment_evidence.booking_id) AND (private.owns_event(b.event_id) OR private.staff_has(b.event_id, 'verify_payment'::text)))))));
alter policy plan_orders_read on public.plan_orders using ((private.is_admin() OR (EXISTS ( SELECT 1
   FROM public.organizer_profiles o
  WHERE ((o.id = plan_orders.organizer_id) AND (o.owner_user_id = (select auth.uid())))))));
alter policy profiles_read on public.profiles using (((id = (select auth.uid())) OR private.is_admin() OR private.vendor_visible_to_event_team(id) OR private.is_my_staff_member(id)));
alter policy profiles_update_own on public.profiles using ((id = (select auth.uid()))) with check ((id = (select auth.uid())));
alter policy reports_read on public.reports using ((private.is_admin() OR (reporter_id = (select auth.uid()))));
alter policy saved_delete on public.saved_events using ((user_id = (select auth.uid())));
alter policy saved_insert on public.saved_events with check (((user_id = (select auth.uid())) AND private.is_public_event(event_id)));
alter policy saved_read on public.saved_events using ((user_id = (select auth.uid())));
alter policy memberships_read on public.user_role_memberships using (((user_id = (select auth.uid())) OR private.is_admin()));
alter policy vendor_alerts_own on public.vendor_alerts using ((user_id = (select auth.uid())));
alter policy leads_read on public.vendor_leads using (((vendor_user_id = (select auth.uid())) OR private.owns_event(event_id) OR private.staff_has(event_id, 'leads'::text) OR private.is_admin()));
alter policy vendor_profiles_read on public.vendor_profiles using (((user_id = (select auth.uid())) OR private.is_admin() OR private.vendor_visible_to_event_team(user_id)));
alter policy vendor_profiles_update_own on public.vendor_profiles using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
