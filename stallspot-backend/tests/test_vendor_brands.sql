-- Vendor brand profiles, organizer invites (one or many), "Get me a stall" help, alerts for new listings.
\set ON_ERROR_STOP 1

select t.root();
select t.ok((select count(*) from public.vendor_profiles where handle is null) = 0, 'every vendor has a brand link');
insert into public.events (organizer_id, title, slug, venue_name, city, category, operating_mode, starts_at, ends_at, status, published_at)
values (t.get('org_rohan'), 'Invite Fair', 'invite-fair', 'Ground 2', 'Nagpur', 'flea_market', 'website_booking', now() + interval '12 days', now() + interval '12 days 8 hours', 'published', now())
returning t.put('fair', id);
insert into public.event_stalls (event_id, code, price_amount) values (t.get('fair'), 'F-1', 900) returning t.put('stall_f1', id);
insert into public.events (organizer_id, title, slug, city, category, operating_mode, starts_at, status, published_at)
values (t.get('org_rohan'), 'Enquiry-only Day', 'enquiry-only-day', 'Nagpur', 'flea_market', 'lead_generation', now() + interval '12 days', 'published', now())
returning t.put('leadonly', id);

-- brand profile
select t.login(t.get('meera'));
select t.ok(public.save_brand_profile(jsonb_build_object('handle', 'meera-clay', 'tagline', 'Hand-thrown pottery from Nagpur', 'price_range', '₹300–₹2,500',
  'gallery', jsonb_build_array(t.get('meera') || '/a.jpg', t.get('meera') || '/b.jpg'), 'logo_path', t.get('meera') || '/logo.png', 'needs_power', true)) = 'meera-clay', 'a vendor sets their brand link and page');
select t.throws($$select public.save_brand_profile(jsonb_build_object('gallery', jsonb_build_array(t.get('mallory') || '/x.jpg')))$$, 'SS422', 'photos must come from the vendor''s own folder');
select t.throws($$select public.save_brand_profile('{"handle":"No Spaces!"}')$$, 'SS422', 'brand links are simple');
select t.login(t.get('mallory'));
select t.throws($$select public.save_brand_profile('{"handle":"meera-clay"}')$$, 'SS409', 'brand links are unique');
select t.anon();
select t.ok((public.brand_profile('MEERA-CLAY') ->> 'business_name') is not null and public.brand_profile('meera-clay') ? 'stats'
  and not (public.brand_profile('meera-clay') ? 'contact_phone') and not (public.brand_profile('meera-clay')::text like '%1234567890%') and (public.brand_profile('meera-clay') ->> 'food_licensed') = 'true', 'anyone sees a public brand page with an FSSAI badge, never the phone or number');
select t.login(t.get('meera'));
select public.save_brand_profile('{"is_public": false}');
select t.anon();
select t.ok(public.brand_profile('meera-clay') is null, 'a vendor can hide their page from the public');
select t.login(t.get('rohan'));
select t.ok(public.brand_profile('meera-clay') is not null, 'approved organizers still see it, to invite them');

-- finding vendors
select t.login(t.get('meera'));
select t.throws($$select * from public.find_vendors()$$, 'SS403', 'only organizers browse vendors');
select t.login(t.get('rohan'));
select t.ok(exists (select 1 from public.find_vendors(t.get('fair')) where handle = 'meera-clay' and not invited), 'organizers find vendors for their event');
select t.ok(not exists (select 1 from public.find_vendors() where user_id = t.get('rohan')), 'organizers don''t see themselves');
select t.login(t.get('neha'));
select t.throws($$select * from public.find_vendors(t.get('fair'))$$, 'SS404', 'only for events they run');
select t.login(t.get('rohan'));

-- invites
select t.throws($$select public.invite_vendors(t.get('leadonly'), array[t.get('meera')])$$, 'SS409', 'invites need an event that takes stall requests');
select t.throws($$select public.invite_vendors(t.get('fair'), array[t.get('meera'), t.get('mallory')], null, t.get('stall_f1'))$$, 'SS422', 'a stall can be suggested to one vendor only');
select t.ok((public.invite_vendors(t.get('fair'), array[t.get('meera')], 'Your pottery would be lovely here', t.get('stall_f1')) ->> 'sent')::int = 1, 'one vendor invited, with a stall suggested');
select t.ok((public.invite_vendors(t.get('fair'), array[t.get('meera'), t.get('mallory'), t.get('mallory')]) ->> 'sent')::int = 1, 'bulk invite skips anyone already invited and duplicates');
select t.ok((select base_status = 'available' from public.event_stalls where id = t.get('stall_f1')), 'a suggested stall is not reserved');
select t.ok(exists (select 1 from public.find_vendors(t.get('fair')) where handle = 'meera-clay' and invited), 'the organizer sees who is already invited');
select t.root();
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('meera') and kind = 'invite.new'), 'the vendor is told about the invite');
select t.put('inv_meera', (select id from public.event_vendor_invites where vendor_user_id = t.get('meera') and event_id = t.get('fair')));
select t.put('inv_mallory', (select id from public.event_vendor_invites where vendor_user_id = t.get('mallory') and event_id = t.get('fair')));

-- answering
select t.login(t.get('mallory'));
select t.ok((select count(*) from public.event_vendor_invites) = 1, 'vendors see only their own invites');
select t.throws($$select public.respond_vendor_invite(t.get('inv_meera'), true)$$, 'SS404', 'nobody answers someone else''s invite');
select public.respond_vendor_invite(t.get('inv_mallory'), false);
select t.login(t.get('meera'));
select t.put('req_inv', public.respond_vendor_invite(t.get('inv_meera'), true));
select t.root();
select t.ok((select status = 'requested' and preferred_stall_id = t.get('stall_f1') and needs_power from public.booking_requests where id = t.get('req_inv')),
  'accepting sends a normal stall request with the suggested stall as a preference; nothing is booked');
select t.ok(not exists (select 1 from public.bookings where event_id = t.get('fair')), 'no booking until the usual offer, payment and verification');
select t.ok((select status from public.event_vendor_invites where id = t.get('inv_mallory')) = 'declined', 'declining is recorded');
select t.login(t.get('meera'));
select t.throws($$select public.respond_vendor_invite(t.get('inv_meera'), false)$$, 'SS409', 'an invite is answered once');
select t.login(t.get('rohan'));
select t.ok((public.invite_vendors(t.get('fair'), array[t.get('meera')]) ->> 'skipped')::int = 1, 'no invite to someone who already requested a stall');

-- mute, switch off, expiry, limits
select t.login(t.get('mallory'));
select public.mute_organizer(t.get('org_rohan'), true);
select t.login(t.get('rohan'));
select t.ok((public.invite_vendors(t.get('fair'), array[t.get('mallory')]) ->> 'sent')::int = 0, 'a vendor who muted an organizer gets no invites from them');
select t.ok(not exists (select 1 from public.find_vendors(t.get('fair')) where user_id = t.get('mallory')), 'and doesn''t appear in their search');
select t.login(t.get('mallory'));
select public.mute_organizer(t.get('org_rohan'), false);
select public.save_brand_profile('{"open_to_invites": false}');
select t.login(t.get('rohan'));
select t.ok((public.invite_vendors(t.get('fair'), array[t.get('mallory')]) ->> 'sent')::int = 0, 'vendors who switched invites off get none');
select t.login(t.get('mallory'));
select public.save_brand_profile('{"open_to_invites": true}');
select t.login(t.get('rohan'));
select public.invite_vendors(t.get('fair'), array[t.get('mallory')]);
select t.root();
update public.event_vendor_invites set expires_at = now() - interval '1 minute' where vendor_user_id = t.get('mallory') and status = 'sent';
select t.login(t.get('mallory'));
select t.throws($$select public.respond_vendor_invite((select id from public.event_vendor_invites where status = 'sent'), true)$$, 'SS409', 'invites expire after 7 days');
select t.login(t.get('rohan'));
select t.throws($$select public.invite_vendors(t.get('fair'), array_fill(gen_random_uuid(), array[51]))$$, 'SS422', 'up to 50 vendors per send');
select t.root();
insert into public.event_vendor_invites (event_id, organizer_id, vendor_user_id, status)
select t.get('fair'), t.get('org_rohan'), t.get('meera'), 'declined' from generate_series(1, 200);
select t.login(t.get('rohan'));
select t.throws($$select public.invite_vendors(t.get('fair'), array[t.get('mallory')])$$, 'SS429', 'up to 200 invites a day per organizer');
select t.root();
delete from public.event_vendor_invites where vendor_user_id = t.get('meera') and status = 'declined' and request_id is null and responded_at is null;
select t.anon();
select t.throws($$select public.invite_vendors(t.get('fair'), array[t.get('meera')])$$, '42501', 'signed-out visitors can''t invite');

-- listed markets: "Get me a stall" and alerts
select t.root();
update public.vendor_profiles set city = 'Pune' where user_id = t.get('mallory');
select t.login(t.get('mallory'));
select public.set_vendor_alerts(true);
select t.login(t.get('admin'));
select t.put('lm3', public.admin_upsert_listed_market(jsonb_build_object('title', 'Koregaon Night Flea', 'city', 'Pune', 'starts_at', now() + interval '5 days',
  'external_url', 'https://example.in/kp-flea', 'listed_from', 'buzz:kp-night-flea')));
select t.root();
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('mallory') and kind = 'event.listed' and entity_id = t.get('lm3')), 'vendors in that city hear about new listed markets');
select t.login(t.get('mallory'));
select public.want_stall(t.get('lm3'));
select t.login(t.get('admin'));
select t.ok((select wants_help and phone is not distinct from (select contact_phone from public.vendor_profiles where user_id = t.get('mallory'))
  from public.admin_listing_vendors(t.get('lm3'))), 'admins see who asked StallSpot for help, to contact the organizer for them');
select t.ok((select wants_help from public.admin_outreach_overview() where event_id = t.get('lm3')) = 1, 'the outreach list counts them');
select t.root();
select t.ok(exists (select 1 from public.notifications where kind = 'listing.help' and entity_id = t.get('lm3')), 'admins are told');

-- Gather meetups stay out of event cards (owner, 12 Dec)
select t.root();
insert into public.events (organizer_id, title, slug, city, category, operating_mode, starts_at, status, published_at)
values (t.get('org_rohan'), 'Vendor Chai Meetup', 'vendor-chai-meetup', 'Nagpur', 'meetup', 'lead_generation', now() + interval '4 days', 'published', now());
select t.ok(not exists (select 1 from public.discover_events(p_limit => 48) where category = 'meetup'), 'search and home rails show no meetups');
select t.ok(exists (select 1 from public.discover_events(p_category => 'meetup', p_limit => 48)), 'the Gather page still lists meetups');
