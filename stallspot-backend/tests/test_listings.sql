-- Organizer & event supply: listed markets, "I want a stall here", claim invites, opt-outs, removal requests.
\set ON_ERROR_STOP 1

select t.root();
insert into public.organizer_profiles (owner_user_id, display_name, city, status) values (t.get('admin'), 'Listed by StallSpot', 'Pune', 'approved')
returning t.put('listing_org', id);
insert into public.platform_settings (key, value) values ('listing_organizer_id', to_jsonb(t.get('listing_org')::text))
on conflict (key) do update set value = excluded.value;

-- admins add listed markets; a re-import updates the same row
select t.login(t.get('meera'));
select t.throws($$select public.admin_upsert_listed_market('{"title":"X","external_url":"https://x.in"}')$$, 'SS403', 'only admins add listed markets');
select t.login(t.get('admin'));
select t.put('lm', public.admin_upsert_listed_market(jsonb_build_object('title', 'Sunday Flea at the Park', 'slug', 'listed-sunday-flea', 'city', 'Pune',
  'venue_name', 'Empress Garden', 'starts_at', now() + interval '6 days', 'ends_at', now() + interval '6 days 8 hours',
  'external_url', 'https://example.in/sunday-flea', 'listed_from', 'buzz:sunday-flea-pune')));
select t.ok(public.admin_upsert_listed_market(jsonb_build_object('title', 'Sunday Flea at the Park (Winter)', 'city', 'Pune', 'starts_at', now() + interval '6 days',
  'ends_at', now() + interval '6 days 8 hours', 'external_url', 'https://example.in/sunday-flea', 'listed_from', 'buzz:sunday-flea-pune')) = t.get('lm'), 're-importing the same source updates the listing instead of duplicating it');
select t.throws($$select public.admin_upsert_listed_market('{"title":"No link"}')$$, 'SS422', 'a listing needs the organizer''s https link');
select t.root();
select t.ok((select listing_only and operating_mode = 'lead_generation' and status = 'published' and title like '%(Winter)' from public.events where id = t.get('lm')), 'a listed market is a published, lead-mode listing');

-- discovery shows real events first and hides the holding organizer's name
select t.login(t.get('meera'));
select t.ok(exists (select 1 from public.discover_events(p_limit => 48) where id = t.get('lm') and listing_only and organizer_name is null), 'listed markets appear in discovery, without the holding organizer''s name');
select t.ok(not exists (select 1 from (select listing_only, lag(listing_only) over () prev from public.discover_events(p_limit => 48)) x where prev and not listing_only), 'bookable events come before listed markets');

-- "I want a stall here"
select t.root(); set role anon;
select t.ok((public.listing_status(t.get('lm')) ->> 'interested')::int = 0, 'visitors see the interest count without signing in');
reset role;
select t.login(t.get('meera'));
select t.put('int_meera', public.want_stall(t.get('lm'), 'Handmade candles'));
select t.ok(public.want_stall(t.get('lm')) = t.get('int_meera'), 'tapping again doesn''t count twice');
select t.ok((public.listing_status(t.get('lm')) ->> 'mine')::boolean, 'the vendor sees their own interest');
select t.throws($$select public.want_stall(t.get('mela'))$$, 'SS404', 'interest is only for listed markets');
select t.login(t.get('mallory'));
select public.want_stall(t.get('lm'));
select t.ok((public.listing_status(t.get('lm')) ->> 'interested')::int = 2, 'interest counts every vendor once');

-- invites
select t.throws($$select public.admin_create_claim_invite(t.get('lm'), 'org@example.in')$$, 'SS403', 'only admins create invites');
select t.root();
create temp table tok (k text, v text); grant select, insert on tok to authenticated, anon;
select t.login(t.get('admin'));
insert into tok values ('a', public.admin_create_claim_invite(t.get('lm'), 'Org@Example.in ', 'Asha', 'email'));
select t.root();
select t.ok((select token_hash <> (select v from tok where k = 'a') and contact_email = 'org@example.in' and status = 'draft' from public.event_claim_invites where event_id = t.get('lm')), 'only a hash of the token is stored; the email is normalised');
set role anon;
select t.ok((public.get_claim_invite('nope') ->> 'state') = 'invalid', 'a wrong link shows nothing');
select t.ok((public.get_claim_invite((select v from tok where k = 'a')) ->> 'state') = 'open'
  and (public.get_claim_invite((select v from tok where k = 'a')) ->> 'interested')::int = 2, 'the invite page shows the market and how many vendors asked');
reset role;
select t.ok((select status = 'opened' and opened_at is not null from public.event_claim_invites where event_id = t.get('lm')), 'opening the link marks the invite opened');

-- claiming
select t.login(t.get('meera'));
select t.throws($$select public.claim_event((select v from tok where k = 'a'))$$, 'SS403', 'claiming needs an organizer profile');
select t.login(t.get('rohan'));
select t.ok(public.claim_event((select v from tok where k = 'a')) = t.get('lm'), 'the organizer claims the market');
select t.root();
select t.ok((select organizer_id = t.get('org_rohan') and not listing_only and status = 'draft' and published_at is null and compliance_declared_at is null from public.events where id = t.get('lm')),
  'it becomes their draft: they add layout, prices, refund terms and the permissions declaration before publishing');
select t.ok((select count(*) from public.vendor_leads where event_id = t.get('lm') and organizer_id = t.get('org_rohan')) = 2, 'the vendors who asked come with it');
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('meera') and kind = 'listing.claimed'), 'those vendors are told the organizer joined');
select t.login(t.get('neha'));
select t.throws($$select public.claim_event((select v from tok where k = 'a'))$$, 'SS409', 'an invite works only once');
select t.login(t.get('rohan'));
select t.ok(exists (select 1 from public.vendor_leads where event_id = t.get('lm') and lead_type = 'interest'), 'the organizer sees the interested vendors in Leads');

-- opt-out
select t.login(t.get('admin'));
select t.put('lm2', public.admin_upsert_listed_market(jsonb_build_object('title', 'Lane Pop-up', 'city', 'Pune', 'starts_at', now() + interval '9 days',
  'ends_at', now() + interval '9 days 6 hours', 'external_url', 'https://example.in/lane', 'listed_from', 'buzz:lane-popup')));
insert into tok values ('b', public.admin_create_claim_invite(t.get('lm2'), 'no@thanks.in'));
select t.root(); set role anon;
select public.claim_invite_opt_out((select v from tok where k = 'b'));
select t.ok((public.get_claim_invite((select v from tok where k = 'b')) ->> 'state') = 'opted_out', 'opting out works without signing in');
reset role;
select t.ok(not exists (select 1 from public.event_claim_invites where contact_email = 'no@thanks.in') and exists (select 1 from public.outreach_opt_outs), 'the address is forgotten; only its hash is kept to block future invites');
select t.login(t.get('admin'));
select t.throws($$select public.admin_create_claim_invite(t.get('lm2'), ' NO@thanks.in')$$, 'SS409', 'nobody who opted out is invited again');
select t.ok((select count(*) from public.admin_outreach_overview() where event_id in (t.get('lm'), t.get('lm2'))) = 2, 'the admin overview lists listed and claimed markets');

-- removal requests
select t.root(); set role anon;
select t.throws($$select public.listing_contact_request(t.get('lm2'), 'remove', '')$$, 'SS422', 'a removal request needs a contact');
select public.listing_contact_request(t.get('lm2'), 'remove', 'owner@lane.in', 'Please take it down');
select public.listing_contact_request(t.get('lm2'), 'claim', 'owner@lane.in');
reset role;
select t.ok(exists (select 1 from public.notifications n join public.user_role_memberships m on m.user_id = n.recipient_id and m.role = 'admin' where n.kind = 'listing.remove') and exists (select 1 from public.notifications where kind = 'listing.claim'), 'admins are told about claim and removal requests');
select t.login(t.get('admin'));
select public.admin_unlist_market(t.get('lm2'));
select t.ok(not exists (select 1 from public.discover_events(p_limit => 48) where id = t.get('lm2')), 'a removed listing leaves discovery');
select t.throws($$select public.admin_unlist_market(t.get('lm'))$$, 'SS404', 'a claimed event can''t be unlisted by StallSpot');
