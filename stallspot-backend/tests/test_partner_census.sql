-- Organizer/venue census and editable invites: admin-only, opt-out line kept, opt-outs blocked everywhere.
\set ON_ERROR_STOP 1
select t.root();
insert into public.partner_prospects (buzz_ref, kind, name, city, what, email, status, invite_subject, invite_body)
values ('event:wow-flea', 'organizer', 'WOW Flea', 'Pune', 'Runs WOW Flea at SoHo Lawns', 'hello@wowflea.in', 'new', 'Your markets on StallSpot', 'Hi WOW Flea team … Not interested? Reply ''no'' and we won''t write again.'),
       ('venue:soho', 'venue', 'SoHo Lawns', 'Pune', 'Hosts fleas', null, 'no_contact', null, 'Hi SoHo team … Not interested? Reply ''no'' and we won''t write again.');
select t.throws($$insert into public.partner_prospects (kind, name, city) values ('organizer', 'wow flea', 'PUNE')$$, '23505', 'one row per organizer and city');
select t.login(t.get('rohan'));
select t.ok((select count(*) from public.partner_prospects) = 0, 'organizers and vendors can''t see the list');
select t.throws($$select public.admin_partner_census()$$, 'SS403', 'only admins see the census');
select t.login(t.get('admin'));
select t.ok((public.admin_partner_census() ->> 'total')::int = 2 and (public.admin_partner_census() ->> 'invites_ready')::int = 2, 'admins see totals and invites ready');
select t.throws($$select public.admin_edit_invite('partner', (select id from public.partner_prospects where name = 'SoHo Lawns'), 'Hi', 'Hi SoHo team, join StallSpot to host pop-ups.')$$, 'SS422', 'an edit must keep the opt-out line');
select public.admin_edit_invite('partner', (select id from public.partner_prospects where name = 'SoHo Lawns'), 'Pop-ups at SoHo', 'Hi SoHo team, host pop-ups with StallSpot. Not interested? Reply ''no''.');
select t.root();
select t.ok((select invite_subject = 'Pop-ups at SoHo' and invite_edited_at is not null from public.partner_prospects where name = 'SoHo Lawns'), 'admins can edit an invite before it goes out');
select t.login(t.get('admin'));
select public.admin_set_partner_status((select id from public.partner_prospects where name = 'WOW Flea'), 'opted_out');
select t.root();
select t.ok((select email is null and status = 'opted_out' from public.partner_prospects where name = 'WOW Flea'), 'opting out clears the contact details');
select t.ok(exists (select 1 from public.outreach_opt_outs where email_hash = private.hash_text('Hello@WOWflea.in ')), 'the address is blocked for every future invite');
select t.login(t.get('admin'));
select t.throws($$select public.admin_edit_invite('partner', (select id from public.partner_prospects where name = 'WOW Flea'), null, 'Hi again … Not interested? Reply no.')$$, 'SS409', 'no edits after an opt-out');
-- brands: same opt-out rule and editing
select t.root();
insert into public.brand_prospects (name, city, email, status, invite_body) values ('Lamp Lab', 'Pune', 'hi@lamplab.in', 'drafted', 'Hi … Not interested? Reply ''no''.');
select t.login(t.get('admin'));
select public.admin_edit_invite('brand', (select id from public.brand_prospects where name = 'Lamp Lab'), 'Your brand on StallSpot', 'Hi Lamp Lab, your lamps … Not interested? Reply ''no'' and we won''t write again.');
select public.admin_set_brand_status((select id from public.brand_prospects where name = 'Lamp Lab'), 'opted_out');
select t.root();
select t.ok(exists (select 1 from public.outreach_opt_outs where email_hash = private.hash_text('hi@lamplab.in')), 'a brand opt-out also blocks the address');
