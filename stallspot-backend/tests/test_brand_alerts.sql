-- Hosts (offices, cafeterias, venues) and brand alerts when stalls open.
\set ON_ERROR_STOP 1
select t.login(t.get('rohan'));
update public.organizer_profiles set host_type = 'company' where id = t.get('org_rohan');
select t.ok((select host_type from public.organizer_profiles where id = t.get('org_rohan')) = 'company', 'an organizer can say they host as a company or office');
select t.throws($$update public.organizer_profiles set host_type = 'mall' where id = t.get('org_rohan')$$, '23514', 'only known host types are accepted');
select t.root();
create or replace function t.new_event(slug text, city text, cat text) returns uuid language sql as $$
  insert into public.events (organizer_id, title, slug, venue_name, city, category, starts_at, ends_at)
  values (t.get('org_rohan'), 'Cafeteria brand day ' || slug, slug, 'Tower B cafeteria', city, cat, now() + interval '9 days', now() + interval '9 days 6 hours') returning id $$;
create or replace function t.publish(ev uuid) returns void language sql as $$ update public.events set status = 'published', published_at = now() where id = ev $$;
create or replace function t.alerted(u uuid, ev uuid) returns int language sql as $$ select count(*)::int from public.notifications where recipient_id = u and kind = 'event.stalls_open' and entity_id = ev $$;
select t.put('ev_a', t.new_event('alerts-nagpur-office-day', 'Nagpur', 'corporate'));
select t.publish(t.get('ev_a'));
select t.ok(t.alerted(t.get('meera'), t.get('ev_a')) = 1 and t.alerted(t.get('mallory'), t.get('ev_a')) = 1, 'vendors in the same city are told stalls are open (on by default)');
select t.ok(t.alerted(t.get('rohan'), t.get('ev_a')) = 0, 'the host is not alerted about their own event');
select t.ok((select body from public.notifications where recipient_id = t.get('meera') and entity_id = t.get('ev_a')) like 'Office · Tower B cafeteria · Nagpur%', 'alert says it is an office brand day, where and when');
update public.events set published_at = now() where id = t.get('ev_a');
select t.ok(t.alerted(t.get('meera'), t.get('ev_a')) = 1, 'no repeat alert for the same event');
select t.login(t.get('mallory'));
select public.set_vendor_alerts(false);
select t.login(t.get('meera'));
select public.set_vendor_alerts(true, array[' mumbai ', 'Pune', 'pune'], array['corporate']);
select t.ok((select cities from public.vendor_alerts where user_id = t.get('meera')) @> array['Mumbai', 'Pune'] and cardinality((select cities from public.vendor_alerts where user_id = t.get('meera'))) = 2, 'cities are tidied and de-duplicated');
select t.throws($$select public.set_vendor_alerts(true, null, array['weddings'])$$, '23514', 'only known event types can be chosen');
select t.root();
select t.put('ev_b', t.new_event('alerts-mumbai-office-day', 'Mumbai', 'corporate'));
select t.put('ev_c', t.new_event('alerts-mumbai-flea', 'Mumbai', 'flea_market'));
select t.put('ev_d', t.new_event('alerts-nagpur-office-day-2', 'Nagpur', 'corporate'));
select t.publish(t.get('ev_b')), t.publish(t.get('ev_c')), t.publish(t.get('ev_d'));
select t.ok(t.alerted(t.get('meera'), t.get('ev_b')) = 1, 'alert for a chosen city and type');
select t.ok(t.alerted(t.get('meera'), t.get('ev_c')) = 0, 'no alert for a type the vendor did not choose');
select t.ok(t.alerted(t.get('meera'), t.get('ev_d')) = 0, 'chosen cities replace the profile city');
select t.ok(t.alerted(t.get('mallory'), t.get('ev_d')) = 0, 'a vendor who switched alerts off gets none');
select t.put('ev_e', t.new_event('alerts-unlisted', 'Nagpur', 'corporate'));
update public.events set visibility = 'unlisted' where id = t.get('ev_e');
select t.publish(t.get('ev_e'));
select t.ok((select count(*) from public.notifications where entity_id = t.get('ev_e')) = 0, 'unlisted (private) events send no alerts');
select t.login(t.get('neha'));
select t.throws($$select public.set_vendor_alerts(true)$$, 'SS403', 'only vendors have brand alerts');
select t.ok((select count(*) from public.vendor_alerts) = 0, 'vendors'' alert choices are private');
select t.anon();
select t.throws($$select public.set_vendor_alerts(true)$$, '42501', 'signed-out visitors cannot set alerts');
