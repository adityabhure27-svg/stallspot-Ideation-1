-- Discovery, categories and saved events (runs after test_flows_and_security.sql on the same data).
\set ON_ERROR_STOP 1
select t.root();
select t.login(t.get('rohan'));
select public.update_event(t.get('bazaar'), '{"category": "flea_market"}');
select public.update_event(t.get('mela'), '{"category": "art_craft"}');
select t.throws($$select public.update_event(t.get('mela'), '{"category": "casino"}')$$, '23514', 'unknown category is refused by the database');
select t.anon();
select t.ok((select count(*) from public.discover_events()) = 2, 'anon discovery lists only the 2 public events');
select t.ok((select count(*) from public.discover_events(p_category => 'flea_market')) = 1, 'category filter works');
select t.ok((select count(*) from public.discover_events(p_city => 'pune')) = 1, 'city filter is case-insensitive');
select t.ok((select count(*) from public.discover_events(p_q => 'makers')) = 1, 'search matches titles');
select t.ok((select total_count from public.discover_events(p_limit => 1) limit 1) = 2, 'pagination reports the full total');
select t.ok((select min_price from public.discover_events(p_q => 'makers')) = 4500, 'feed shows the lowest available stall price');
select t.ok((select count(*) from public.public_event_cities()) = 2, 'cities come from real public events');
select t.throws($$insert into public.saved_events (user_id, event_id) values (t.get('meera'), t.get('mela'))$$, '42501', 'anon cannot save events');
select t.login(t.get('meera'));
insert into public.saved_events (user_id, event_id) values (auth.uid(), t.get('mela'));
select t.ok((select is_saved from public.discover_events(p_q => 'makers')), 'saved flag shows for the saver');
select t.ok((select count(*) from public.discover_events(p_saved_only => true)) = 1, 'saved-only view');
select t.throws($$insert into public.saved_events (user_id, event_id) values (t.get('mallory'), t.get('mela'))$$, '42501', 'cannot save on someone else''s behalf');
select t.throws($$insert into public.saved_events (user_id, event_id) values (auth.uid(), t.get('draft_ev'))$$, '42501', 'cannot save a draft event');
select t.login(t.get('mallory'));
select t.ok((select count(*) from public.saved_events) = 0 and not (select is_saved from public.discover_events(p_q => 'makers')), 'saves are private to each user');
select t.root();
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from t.results;
