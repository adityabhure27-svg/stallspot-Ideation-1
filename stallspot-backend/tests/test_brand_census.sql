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

-- brand pool for organizers: counts only
select t.root();
update public.brand_prospects set stage = 'emerging' where name = 'Masala Box';
select t.login(t.get('meera'));
select t.throws($$select public.brand_pool('Pune')$$, 'SS403', 'vendors don''t see the brand pool');
select t.login(t.get('rohan'));
select t.ok((public.brand_pool('Mumbai') ->> 'emerging')::int = 1 and (public.brand_pool() ->> 'total')::int = 1, 'organizers see counts by city (opted-out brands excluded)');
select t.ok(public.brand_pool()::text not like '%Masala%', 'organizers never see brand names or contacts');
select t.login(t.get('admin'));
select t.ok((public.admin_brand_census() ->> 'emerging')::int = 1, 'admins see the market/emerging split');
