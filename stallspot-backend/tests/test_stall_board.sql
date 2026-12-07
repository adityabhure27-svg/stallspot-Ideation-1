-- Stall board: vendors and visitors see each stall's note and category name; drafts stay hidden.
\set ON_ERROR_STOP 1
select t.root();
select t.login(t.get('rohan'));
update public.event_stalls set description = 'Corner stall near the entrance', dimensions = '3 x 3 m'
  where event_id = t.get('mela') and code = 'B-12';
select t.ok((select count(*) from public.event_stalls where event_id = t.get('mela') and code = 'B-12' and description is not null) = 1, 'organizer can add a note to a stall');
select t.anon();
select t.ok((select description from public.get_stall_availability(t.get('mela')) where code = 'B-12') = 'Corner stall near the entrance', 'visitors see the stall note');
select t.ok((select dimensions from public.get_stall_availability(t.get('mela')) where code = 'B-12') = '3 x 3 m', 'visitors see the stall size');
select t.ok((select count(*) from public.get_stall_availability(t.get('mela')) where category_id is not null and category_name is null) = 0, 'every categorised stall carries its category name');
select t.throws($$select * from public.get_stall_availability(gen_random_uuid())$$, 'SS404', 'unknown or unpublished events stay hidden');
select t.login(t.get('mallory'));
do $$ begin begin update public.event_stalls set description = 'hacked' where event_id = t.get('mela'); exception when insufficient_privilege then null; end; end $$;
select t.root();
select t.ok((select description from public.event_stalls where event_id = t.get('mela') and code = 'B-12') = 'Corner stall near the entrance', 'vendors cannot edit stalls');
select t.root();
