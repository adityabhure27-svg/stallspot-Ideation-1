-- Employee IDs: StallSpot team codes per role, event-staff codes, public ID check.
\set ON_ERROR_STOP 1
select t.login(t.get('meera'));
select t.throws($$select public.admin_save_team_member('{"full_name":"Avisha","role_code":"FND"}')$$, 'SS403', 'only admins add team members');
select t.ok((select count(*) from public.team_members) = 0, 'non-admins can''t read the team list');
select t.login(t.get('admin'));
select t.ok((public.admin_save_team_member('{"full_name":"Aditya Bhure","role_code":"FND","title":"Founder, Product"}')).employee_code = 'SS-FND-001', 'first founder is SS-FND-001');
select t.ok((public.admin_save_team_member('{"full_name":"Avisha","role_code":"FND","title":"Founder, Product"}')).employee_code = 'SS-FND-002', 'numbers run on per role');
select t.ok((public.admin_save_team_member('{"full_name":"Riya","role_code":"INT","title":"Marketing intern"}')).employee_code = 'SS-INT-001', 'interns get their own series');
select t.throws($$select public.admin_save_team_member('{"full_name":"X Y","role_code":"CEO"}')$$, 'SS400', 'unknown role codes are refused');
select public.admin_save_team_member(jsonb_build_object('id', (select id from public.team_members where employee_code = 'SS-INT-001'), 'status', 'left', 'role_code', 'FND'));
select t.ok((select role_code = 'INT' and status = 'left' from public.team_members where employee_code = 'SS-INT-001'), 'the ID and role never change on edit');
select t.ok((public.admin_save_team_member('{"full_name":"Kabir","role_code":"INT"}')).employee_code = 'SS-INT-002', 'codes of people who left are never reused');
select t.ok((public.verify_id('ss-int-001') ->> 'valid')::boolean = false, 'a leaver''s card shows as not valid');
select public.admin_link_team_login((select id from public.team_members where employee_code = 'SS-FND-002'), 'meera@test.in');
select t.login(t.get('meera'));
select t.ok((select count(*) from public.team_members) = 1, 'a linked member reads only their own row');
select t.login(t.get('admin'));
select public.admin_link_team_login((select id from public.team_members where employee_code = 'SS-FND-002'), 'meera@test.in', true);
select t.ok((select is_admin from public.admin_team() where employee_code = 'SS-FND-002'), 'linking with admin access makes the account an admin');
select t.login(t.get('admin'));
select public.admin_revoke_team_admin((select id from public.team_members where employee_code = 'SS-FND-002'));
select t.ok(not (select is_admin from public.admin_team() where employee_code = 'SS-FND-002'), 'admin access can be removed; the ID stays');
select t.throws($$select public.admin_link_team_login((select id from public.team_members where employee_code = 'SS-FND-001'), 'nobody@nowhere.in')$$, 'SS404', 'linking needs an existing account');
select t.anon();
select t.ok((public.verify_id('SS-FND-001') ->> 'name') = 'Aditya Bhure' and (public.verify_id('SS-FND-001') ->> 'valid')::boolean, 'anyone can check a card by its ID');
select t.ok(public.verify_id('SS-FND-001')::text not like '%@%', 'the check never shows emails or phones');
select t.ok((public.verify_id('SS-FND-999') ->> 'found')::boolean = false and (public.verify_id('hello') ->> 'found')::boolean = false, 'unknown codes are not found');
select t.root();
select t.ok((select bool_and(staff_code ~ '^ES-[0-9]{5}$') from public.organizer_staff_memberships), 'every event staff member has an ES code');
select t.anon();
select t.ok((public.verify_id('ES-00001') ->> 'kind') = 'staff', 'event staff cards can be checked too');

-- admin sign-in with a mobile number: server-only lookup, admins only, rate-limited
select t.root();
update public.team_members set phone = '+91 98765 43210' where employee_code = 'SS-FND-002';
select t.login(t.get('meera'));
select t.throws($$select public.admin_phone_login_lookup('9876543210')$$, '42501', 'the browser can''t look up sign-in emails');
select t.root();
select t.ok((public.admin_phone_login_lookup('09876543210') ->> 'ok')::boolean = false, 'a team member without admin access doesn''t match');
update public.user_role_memberships set status = 'active' where user_id = t.get('meera') and role = 'admin';
select t.ok((public.admin_phone_login_lookup('98765 43210') ->> 'email') = 'meera@test.in', 'an admin''s number (any format) finds their login');
select public.admin_phone_login_lookup('9876543210'), public.admin_phone_login_lookup('9876543210'), public.admin_phone_login_lookup('9876543210');
select t.ok((public.admin_phone_login_lookup('9876543210') ->> 'rate')::boolean, 'more than 5 tries in 15 minutes are blocked');
