-- Brand census for vendor recruitment: admin-only, opt-out clears contacts.
\set ON_ERROR_STOP 1
select t.root();
insert into public.brand_prospects (name, city, category, instagram, email, seen_at, status, invite_subject, invite_body)
values ('Clay & Co', 'Pune', 'Pottery', 'clayandco', 'hello@clayco.in', 'WOW Flea Dec 2026', 'drafted', 'Your brand on StallSpot', 'Hi…'),
       ('Masala Box', 'Mumbai', 'Food', null, null, 'Sunday Soul Sante', 'no_contact', null, 'DM text') returning t.put('bp', id);
select t.throws($$insert into public.brand_prospects (name, city) values ('clay & co', 'PUNE')$$, '23505', 'one row per brand and city');
select t.login(t.get('meera'));
select t.ok((select count(*) from public.brand_prospects) = 0, 'vendors and organizers can''t see the brand list');
select t.throws($$select public.admin_brand_census()$$, 'SS403', 'only admins see the census');
select t.login(t.get('admin'));
select t.ok((public.admin_brand_census() ->> 'total')::int = 2 and (public.admin_brand_census() ->> 'invites_ready')::int = 2, 'admins see totals and invites ready');
select public.admin_set_brand_status((select id from public.brand_prospects where name = 'Clay & Co'), 'opted_out');
select t.root();
select t.ok((select email is null and status = 'opted_out' from public.brand_prospects where name = 'Clay & Co'), 'opting out clears the contact details');
