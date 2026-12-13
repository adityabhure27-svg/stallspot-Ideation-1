-- Listed markets belong to no organizer; the organizer's link can say yes (claim) or no (removed at once).
\set ON_ERROR_STOP 1
select t.login(t.get('admin'));
select t.put('nl', public.admin_upsert_listed_market(jsonb_build_object('title', 'Riverside Night Market', 'slug', 'riverside-night', 'city', 'Pune',
  'starts_at', now() + interval '9 days', 'external_url', 'https://riverside.example.in', 'listed_from', 'buzz:riverside')));
select t.root();
select t.ok((select organizer_id is null and listing_only from public.events where id = t.get('nl')), 'a listed market has no organizer');
select t.throws($$insert into public.events (title, slug, operating_mode) values ('Orphan', 'orphan-x', 'combined')$$, '23514', 'only listed markets may have no organizer');
select t.anon();
select t.ok(exists (select 1 from public.discover_events(p_limit => 48) where id = t.get('nl')), 'it shows on Explore without any organizer');
select t.login(t.get('meera'));
select t.ok(public.want_stall(t.get('nl'), null, false) is not null, 'vendors can say they''re interested');
select t.root();
select t.ok((select organizer_id is null from public.vendor_leads where event_id = t.get('nl') and vendor_user_id = t.get('meera')), 'interest belongs to no organizer either');
select t.login(t.get('admin'));
create temp table tok2 (k text, v text); grant select, insert on tok2 to authenticated, anon;
insert into tok2 values ('yes', public.admin_create_claim_invite(t.get('nl'), 'river@example.in', 'River', 'email'));
select t.put('nl2', public.admin_upsert_listed_market(jsonb_build_object('title', 'Lakeside Makers Fair', 'slug', 'lakeside-fair', 'city', 'Pune',
  'starts_at', now() + interval '12 days', 'external_url', 'https://lake.example.in', 'listed_from', 'buzz:lake')));
insert into tok2 values ('no', public.admin_create_claim_invite(t.get('nl2'), 'lake@example.in', 'Lake', 'email'));
select t.anon();
select public.claim_invite_decline((select v from tok2 where k = 'no'));
select t.ok(not exists (select 1 from public.discover_events(p_limit => 48) where id = t.get('nl2')), '"No" takes the market off StallSpot at once');
select t.ok((public.get_claim_invite((select v from tok2 where k = 'no')) ->> 'state') = 'declined', 'the link then says it was declined');
select t.root();
select t.ok(exists (select 1 from public.outreach_opt_outs where email_hash = private.hash_text('lake@example.in')), 'and we never write to that address again');
select t.login(t.get('rohan'));
select t.throws(format('select public.claim_event(%L)', (select v from tok2 where k = 'no')), 'SS409', 'a declined listing can''t be claimed later');
select t.ok(public.claim_event((select v from tok2 where k = 'yes')) = t.get('nl'), '"Yes" (claim) moves it to the organizer');
select t.root();
select t.ok((select organizer_id = t.get('org_rohan') and not listing_only from public.events where id = t.get('nl')), 'the claimed market now belongs to that organizer');
select t.ok((select organizer_id = t.get('org_rohan') from public.vendor_leads where event_id = t.get('nl') and vendor_user_id = t.get('meera')), 'with the vendors who were interested');

-- "Show me insights for 3 days first"
select t.login(t.get('admin'));
select t.put('nl3', public.admin_upsert_listed_market(jsonb_build_object('title', 'Hilltop Craft Bazaar', 'slug', 'hilltop-bazaar', 'city', 'Pune',
  'starts_at', now() + interval '15 days', 'external_url', 'https://hill.example.in', 'listed_from', 'buzz:hill')));
insert into tok2 values ('watch', public.admin_create_claim_invite(t.get('nl3'), 'hill@example.in', 'Hill', 'email'));
select t.anon();
select public.record_listing_view(t.get('nl3')), public.record_listing_view(t.get('nl3')), public.record_listing_view(t.get('nl3'));
select t.ok(public.claim_invite_watch((select v from tok2 where k = 'watch')) > now() + interval '71 hours', 'the organizer can watch insights for 3 days');
select t.ok((public.get_claim_invite((select v from tok2 where k = 'watch')) ->> 'state') = 'watching', 'the link shows it is in watch mode');
select t.ok((public.get_claim_invite((select v from tok2 where k = 'watch')) #>> '{insights,views_total}')::int = 3, 'views are counted per day');
select t.ok(jsonb_array_length(public.get_claim_invite((select v from tok2 where k = 'watch')) #> '{insights,views}') = 7, 'with the last 7 days');
select t.ok((select count(*) from public.listing_views) = 0, 'visitors can''t read view counts');
select t.root();
select t.ok((select count(*) from public.listing_views) = 1 and (select count(*) from information_schema.columns where table_name = 'listing_views') = 3, 'only a daily total is kept, nothing about visitors');
select t.anon();
select public.record_listing_view(t.get('nl'));
select t.root();
select t.ok(not exists (select 1 from public.listing_views where event_id = t.get('nl')), 'claimed (non-listed) events aren''t counted here');
select t.login(t.get('rohan'));
select t.ok(public.claim_event((select v from tok2 where k = 'watch')) = t.get('nl3'), 'after watching, they can still say yes');

-- city regions
select t.root();
select t.login(t.get('admin'));
select t.put('ncr1', public.admin_upsert_listed_market(jsonb_build_object('title', 'Cyber Hub Flea', 'slug', 'cyber-hub-flea', 'city', 'Gurugram', 'starts_at', now() + interval '8 days', 'external_url', 'https://ch.example.in', 'listed_from', 'buzz:ch')));
select t.put('ncr2', public.admin_upsert_listed_market(jsonb_build_object('title', 'Dilli Haat Bazaar', 'slug', 'dilli-haat-bazaar', 'city', 'New Delhi', 'starts_at', now() + interval '8 days', 'external_url', 'https://dh.example.in', 'listed_from', 'buzz:dh')));
select t.anon();
select t.ok((select count(*) from public.discover_events(p_cities => array['Delhi', 'New Delhi', 'Gurugram', 'Noida'], p_limit => 48) where id in (t.get('ncr1'), t.get('ncr2'))) = 2, 'a region shows events from all its cities');
select t.ok(not exists (select 1 from public.discover_events(p_cities => array['Pune'], p_limit => 48) where id in (t.get('ncr1'), t.get('ncr2'))), 'and only from those cities');
