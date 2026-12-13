-- StallSpot founders (owner, 13 Dec 2026). IDs are permanent: numbered in the order the owner chose.
-- Run once, after migration 20261213003100_team_ids.sql. Safe to re-run (skips existing IDs).
insert into public.team_members (employee_code, role_code, full_name, title, phone, joined_on, user_id) values
  ('SS-FND-001', 'FND', 'Avisha',                 'Founder, Product', '+91 97300 08752', current_date, null),
  ('SS-FND-002', 'FND', 'Shubham',                'Founder, Product', '+91 99710 15243', current_date, null),
  ('SS-FND-003', 'FND', 'Aryan',                  'Founder, Product', '+91 75066 84718', current_date, null),
  ('SS-FND-004', 'FND', 'Aditya Venkatesh Bhure', 'Founder, Product', '+91 70750 79683', current_date,
     (select id from auth.users where lower(email) = 'adityabhure27@gmail.com'))
on conflict (employee_code) do nothing;
