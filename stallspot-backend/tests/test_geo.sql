-- Locations: admin-only loading, public read-only access, automatic linking of events and profiles (runs last).
\set ON_ERROR_STOP 1
select t.root();
select t.login(t.get('mallory'));
select t.throws($$select public.admin_load_geo('countries', '[{"code":"IN","name":"India"}]')$$, 'SS403', 'vendor cannot load locations');
select t.throws($$select public.admin_unlisted_places()$$, 'SS403', 'vendor cannot see unlisted places');
select t.login(t.get('admin'));
select t.ok(public.admin_load_geo('countries', '[{"code":"in","name":"India","phone_code":"91","currency":"INR","timezone":"Asia/Kolkata"}]') = 1, 'admin loads a country (code upper-cased)');
select t.ok(public.admin_load_geo('states', '[{"id":4008,"country_code":"IN","code":"MH","name":"Maharashtra","kind":"state","timezone":"Asia/Kolkata"},
  {"id":4037,"country_code":"IN","code":"BR","name":"Bihar","kind":"state","timezone":"Asia/Kolkata"}]') = 2, 'admin loads states');
select t.ok(public.admin_load_geo('cities', '[{"id":1,"state_id":4008,"country_code":"IN","name":"Pune","lat":18.52,"lng":73.85,"population":3124458},
  {"id":2,"state_id":4008,"country_code":"IN","name":"Nagpur","population":2405665},
  {"id":3,"state_id":4008,"country_code":"IN","name":"Aurangabad","population":1175116},
  {"id":4,"state_id":4037,"country_code":"IN","name":"Aurangabad","population":102244}]') = 4, 'admin loads cities');
select public.admin_load_geo('cities', '[{"id":1,"state_id":4008,"country_code":"IN","name":"Pune","population":3200000}]');
select t.ok((select population from public.geo_cities where id = 1) = 3200000, 'loading again updates in place');
select t.throws($$select public.admin_load_geo('planets', '[]')$$, 'SS422', 'unknown kind is refused');
select t.ok(exists (select 1 from public.audit_logs where action = 'geo.loaded'), 'loads are audited');
-- re-link existing records after a load (events and profiles created earlier in the test run)
select t.ok(public.admin_relink_geo() >= 1, 'existing records are re-linked after a load');
select t.ok((select geo_city_id from public.events where slug = 'sunday-craft-bazaar') = 1, 'existing Pune event linked to Pune');
select t.ok((select geo_city_id from public.organizer_profiles where id = t.get('org_rohan')) = 2, 'organizer profile city (Nagpur) linked');
-- triggers keep links current as text changes
select t.login(t.get('rohan'));
select public.update_event(t.get('mela'), jsonb_build_object('city', 'aurangabad', 'region', 'Bihar'));
select t.ok((select geo_city_id from public.events where id = t.get('mela')) = 4, 'named state picks the right Aurangabad');
select public.update_event(t.get('mela'), jsonb_build_object('city', 'Aurangabad', 'region', null));
select t.ok((select geo_city_id from public.events where id = t.get('mela')) = 3, 'no state given: the larger Aurangabad');
select public.update_event(t.get('mela'), jsonb_build_object('city', 'Shirdi', 'region', 'Maharashtra'));
select t.ok((select geo_city_id is null and geo_state_id = 4008 from public.events where id = t.get('mela')), 'unlisted town kept as typed, state still linked');
select t.login(t.get('admin'));
select t.ok(exists (select 1 from public.admin_unlisted_places() where city = 'Shirdi' and source = 'event'), 'admin sees the unlisted town');
select t.login(t.get('rohan'));
select public.update_event(t.get('mela'), jsonb_build_object('city', 'Nagpur', 'region', 'Maharashtra'));
select t.ok((select geo_city_id from public.events where id = t.get('mela')) = 2, 'event back on a listed city');
-- read-only for everyone else
select t.anon();
select t.ok((select count(*) from public.geo_cities) = 4, 'visitors can read the location list');
select t.throws($$insert into public.geo_cities (id, state_id, country_code, name) values (9, 4008, 'IN', 'Fake')$$, '42501', 'visitors cannot write locations');
select t.login(t.get('mallory'));
select t.throws($$update public.geo_cities set name = 'X' where id = 1$$, '42501', 'signed-in users cannot edit locations');
select t.root();
