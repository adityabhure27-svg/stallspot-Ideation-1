-- StallSpot family, phase 1: Gather (meetups, RSVP, capacity, waitlist), Originals, Community groups.
\set ON_ERROR_STOP 1

-- ---------- Gather ----------
select t.root();
insert into public.events (organizer_id, title, slug, venue_name, city, category, operating_mode, capacity, starts_at, ends_at, compliance_declared_at)
values (t.get('org_rohan'), 'Vendor meetup: pricing your stall', 'family-vendor-meetup', 'Cafe Courtyard', 'Pune', 'meetup', 'combined', 2,
        now() + interval '5 days', now() + interval '5 days 2 hours', now())
returning t.put('meet', id);
select t.ok((select operating_mode from public.events where id = t.get('meet')) = 'lead_generation', 'a meetup always runs in lead mode, whatever mode was sent');
insert into public.events (organizer_id, title, slug, venue_name, city, category, capacity) values (t.get('org_rohan'), 'Not a meetup', 'family-not-meetup', 'Hall', 'Pune', 'flea_market', 50)
returning t.put('notmeet', id);
select t.ok((select capacity from public.events where id = t.get('notmeet')) is null, 'only meetups keep a capacity');

-- publish without a plan credit, even when plans are required to publish
update public.platform_settings set value = 'true'::jsonb where key = 'require_active_subscription_to_publish';
create temp table _subs as select id from public.organizer_subscriptions where organizer_id = t.get('org_rohan') and status = 'active';
grant select on _subs to authenticated;
update public.organizer_subscriptions set status = 'expired' where id in (select id from _subs);
select t.login(t.get('rohan'));
select public.publish_event(t.get('meet'));
select t.ok((select status from public.events where id = t.get('meet')) = 'published', 'a meetup publishes without an active plan');
select t.root();
select t.ok(not exists (select 1 from public.notifications where entity_id = t.get('meet') and kind = 'event.stalls_open'), 'a new meetup is never announced as "Stalls open"');
select t.root();
update public.organizer_subscriptions set status = 'active' where id in (select id from _subs);
update public.platform_settings set value = 'false'::jsonb where key = 'require_active_subscription_to_publish';

-- RSVPs fill the capacity, then go to the waitlist
select t.login(t.get('meera'));
select t.put('rsvp_meera', public.rsvp_meetup(t.get('meet')));
select t.ok(public.rsvp_meetup(t.get('meet')) = t.get('rsvp_meera'), 'a second RSVP returns the same one, not a duplicate');
select t.ok((public.meetup_status(t.get('meet')) -> 'mine' ->> 'waitlisted')::boolean = false, 'the first RSVP is going');
select t.login(t.get('mallory'));
select t.put('rsvp_mallory', public.rsvp_meetup(t.get('meet')));
select t.login(t.get('neha'));
select t.put('rsvp_neha', public.rsvp_meetup(t.get('meet')));
select t.ok((public.meetup_status(t.get('meet')) -> 'mine' ->> 'waitlisted')::boolean, 'past the capacity, the RSVP joins the waitlist (organizers can RSVP too)');
select t.ok((public.meetup_status(t.get('meet')) ->> 'going')::int = 2, 'going counts only people with a spot');
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('neha') and kind = 'rsvp.waitlist'), 'waitlisted people are told');
select t.root();
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('rohan') and entity_id = t.get('rsvp_neha')), 'the host hears about every RSVP');

-- a going RSVP cancels: the waitlist moves up
select t.login(t.get('mallory'));
select public.cancel_rsvp(t.get('meet'));
select t.root();
select t.ok(not (select waitlisted from public.vendor_leads where id = t.get('rsvp_neha')), 'when a spot opens, the first person waiting moves up');
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('neha') and kind = 'rsvp.going'), 'and is told they are going');
select t.login(t.get('mallory'));
select t.ok((public.meetup_status(t.get('meet')) -> 'mine') = 'null'::jsonb, 'after cancelling, the attendee has no open RSVP');
select t.ok(public.rsvp_meetup(t.get('meet')) <> t.get('rsvp_mallory'), 'someone who cancelled can RSVP again');
select t.ok((public.meetup_status(t.get('meet')) -> 'mine' ->> 'waitlisted')::boolean, 'and goes to the back of the line when it''s full');

-- capacity rules and host actions
select t.login(t.get('rohan'));
select t.throws($$select public.set_event_capacity(t.get('meet'), 1)$$, 'SS422', 'capacity can''t go below the number already going');
select public.update_lead(t.get('rsvp_meera'), 'converted');
select t.ok((select status from public.vendor_leads where id = t.get('rsvp_meera')) = 'converted', 'the host (or staff) marks an RSVP as attended');
select t.login(t.get('mallory'));
select t.throws($$select public.submit_lead(t.get('notmeet'), 'enquiry', 'x')$$, 'SS404', 'a draft event takes nothing');
select t.throws($$select public.rsvp_meetup(t.get('mela'))$$, 'SS409', 'only meetups take RSVPs');
select t.throws($$select public.set_event_capacity(t.get('meet'), 10)$$, 'SS404', 'only the host changes the capacity');
select t.ok(not exists (select 1 from public.vendor_leads where id = t.get('rsvp_neha')), 'attendees can''t see each other''s RSVPs');

-- reminders and cancellation
select t.root();
update public.events set starts_at = now() + interval '20 hours', ends_at = now() + interval '22 hours' where id = t.get('meet');
select t.ok(public.send_meetup_reminders() >= 1, 'the day before, going RSVPs get a reminder');
select t.ok(public.send_meetup_reminders() >= 1 and (select count(*) from public.notifications where recipient_id = t.get('neha') and kind = 'rsvp.reminder') = 1, 'only once each');
select t.ok(not exists (select 1 from public.notifications where recipient_id = t.get('mallory') and kind = 'rsvp.reminder'), 'waitlisted people get no reminder');
select t.login(t.get('rohan'));
select public.set_event_status(t.get('meet'), 'cancelled', 'Host unwell');
select t.root();
select t.ok(exists (select 1 from public.notifications where recipient_id = t.get('neha') and kind = 'rsvp.cancelled'), 'cancelling a meetup tells everyone who RSVP''d');
select t.login(t.get('meera'));
select t.throws($$select public.rsvp_meetup(t.get('meet'))$$, 'SS404', 'a cancelled meetup takes no RSVPs');

-- ---------- Originals ----------
select t.login(t.get('rohan'));
select t.throws($$select public.admin_set_original(t.get('bazaar'), true)$$, 'SS403', 'organizers can''t mark their event Original');
select t.login(t.get('admin'));
select public.admin_set_original(t.get('bazaar'), true);
select t.ok((select is_original from public.events where id = t.get('bazaar')), 'an admin marks an event as a StallSpot Original');
select t.login(t.get('meera'));
select t.ok(exists (select 1 from public.discover_events(p_original => true) where id = t.get('bazaar'))
  and not exists (select 1 from public.discover_events(p_original => true) where not is_original), 'the Originals filter shows only Originals');
select t.ok((select count(*) from public.discover_events()) >= (select count(*) from public.discover_events(p_original => true)), 'without the filter, everything shows');
select t.root();
select t.ok(exists (select 1 from public.audit_logs where entity_id = t.get('bazaar') and action = 'event.original'), 'the change is in the audit log');

-- ---------- Community ----------
select t.login(t.get('meera'));
select t.throws($$select public.admin_save_community_group('{"name":"Pune vendors","link":"https://chat.whatsapp.com/AbCdEfGhIjKlMnOp","moderator":"Adhi"}')$$, 'SS403', 'only admins add groups');
select t.login(t.get('admin'));
select t.put('grp', public.admin_save_community_group('{"name":"Pune vendors","city":"Pune","audience":"vendors","link":"https://chat.whatsapp.com/AbCdEfGhIjKlMnOp","moderator":"Adhi"}'));
select t.throws($$select public.admin_save_community_group('{"name":"Spam","link":"https://bit.ly/abcdefghijk","moderator":"X Y"}')$$, '23514', 'only WhatsApp group or channel links are accepted');
select t.login(t.get('meera'));
select t.ok(exists (select 1 from public.community_groups where id = t.get('grp')), 'signed-in people see active groups');
select t.login(t.get('admin'));
select public.admin_save_community_group(jsonb_build_object('id', t.get('grp'), 'is_active', false));
select t.login(t.get('meera'));
select t.ok(not exists (select 1 from public.community_groups where id = t.get('grp')), 'retired groups disappear for members');
select t.root();
set role anon;
select t.throws($$select count(*) from public.community_groups$$, '42501', 'visitors who aren''t signed in can''t read group links');
reset role;
