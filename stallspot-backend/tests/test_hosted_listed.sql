-- Hosted vs listed events in discovery (migration 3500).
\set ON_ERROR_STOP 1
select t.anon();
select t.ok((select count(*) from public.discover_events(p_hosted => true, p_limit => 48) where listing_only) = 0, 'the hosted filter shows only events bookable on StallSpot');
select t.ok((select count(*) from public.discover_events(p_hosted => false, p_limit => 48) where not listing_only) = 0, 'the listed filter shows only listed markets');
select t.ok((select count(*) from public.discover_events(p_hosted => true, p_limit => 48)) + (select count(*) from public.discover_events(p_hosted => false, p_limit => 48))
            = (select count(*) from public.discover_events(p_limit => 48)), 'hosted + listed = everything');
select t.ok((select bool_and(stalls_left is null) from public.discover_events(p_hosted => false, p_limit => 48)) is not false, 'listed markets have no stall count');
select t.ok(coalesce((select bool_and(stalls_left >= 0) from public.discover_events(p_hosted => true, p_limit => 48) where operating_mode <> 'lead_generation'), true), 'hosted booking events show stalls left');
select t.root();
