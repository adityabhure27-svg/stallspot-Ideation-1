-- Admin support & sales workspace: prepared events + claim, support inbox, sales pipeline, customer lookup.
\set ON_ERROR_STOP 1
-- Prepared events
select t.login(t.get('mallory'));
select t.throws($$select public.admin_prepare_event('{"title":"Spring Bazaar"}')$$, 'SS403', 'only admins prepare events');
select t.login(t.get('admin'));
select t.put('prep', public.admin_prepare_event('{"title":"Pune Spring Bazaar","city":"Pune","category":"flea_market","operating_mode":"website_booking","starts_at":"2027-03-06T05:30:00Z","ends_at":"2027-03-07T14:30:00Z","for_whom":"Rangmanch Fairs"}'));
select t.ok((select staff_prepared and organizer_id is null and status = 'draft' and slug like 'pune-spring-bazaar-%' from public.events where id = t.get('prep')), 'a prepared event is an unowned draft with a slug');
insert into public.event_stalls (event_id, code, zone, price_amount) select t.get('prep'), 'A-' || lpad(g::text, 2, '0'), 'Row A', 2500 from generate_series(1, 20) g;
select t.ok((select count(*) from public.event_stalls where event_id = t.get('prep')) = 20, 'admins can add stalls to a prepared event');
select public.update_event(t.get('prep'), '{"venue_name":"Bal Gandharva Grounds"}');
select public.set_event_cancellation_policy(t.get('prep'), 'Full refund if we cancel; 50% up to 7 days before.');
select t.ok((select venue_name from public.events where id = t.get('prep')) = 'Bal Gandharva Grounds', 'admins can edit a prepared event');
select t.throws($$insert into public.event_stalls (event_id, code) values (t.get('mela'), 'ADM-1')$$, '42501', 'admins still can''t edit an organizer''s own event');
select t.ok((select count(*) from public.admin_prepared_events() where event_id = t.get('prep') and not claimed and stalls = 20) = 1, 'the team sees its prepared events');
select t.anon();
select t.ok((select count(*) from public.events where id = t.get('prep')) = 0, 'a prepared event is invisible to the public');
select t.login(t.get('admin'));

select public.admin_create_claim_invite(t.get('prep'), 'rohan@test.in', 'Rohan') as tok \gset
select t.anon();
select t.ok((public.get_claim_invite(:'tok') -> 'event' ->> 'prepared')::boolean and (public.get_claim_invite(:'tok') -> 'event' ->> 'stalls')::int = 20, 'the claim page says what was set up');
select t.login(t.get('rohan'));
select public.claim_event(:'tok');
select t.ok((select organizer_id = t.get('org_rohan') and not staff_prepared and not listing_only and status = 'draft' and cancellation_policy like 'Full refund%' from public.events where id = t.get('prep')),
  'claiming makes it the organizer''s draft and keeps the refund terms the team entered');
select t.ok((select count(*) from public.event_stalls where event_id = t.get('prep')) = 20, 'the stalls come along');
select t.login(t.get('admin'));
select t.throws($$insert into public.event_stalls (event_id, code) values (t.get('prep'), 'B-1')$$, '42501', 'once claimed, the team can no longer edit it');

-- Support inbox
select t.login(t.get('mallory'));
select t.put('tk', public.create_support_ticket('Can''t upload payment proof', 'The upload button does nothing on my phone', 'payments'));
select t.login(t.get('admin'));
select t.ok((select channel = 'in_app' and user_id = t.get('mallory') and contact_email = 'mallory@test.in' from public.support_tickets where id = t.get('tk')), 'in-app requests arrive with the account and contact');
select t.ok((select count(*) from public.notifications where recipient_id = t.get('admin') and kind = 'support.new') >= 1, 'admins are notified of new requests');
select public.admin_add_ticket_note(t.get('tk'), 'Checked: old app version', false);
select public.admin_add_ticket_note(t.get('tk'), 'Please update the app and try again.', true);
select t.ok((select status from public.support_tickets where id = t.get('tk')) = 'waiting', 'a reply moves the ticket to waiting on the customer');
select t.put('tk2', public.admin_save_ticket('{"subject":"Wants help listing a Diwali mela","channel":"phone","contact_name":"Sunil","contact_phone":"+919800000000","note":"Call back Monday"}'));
select t.throws($$select public.admin_add_ticket_note(t.get('tk2'), 'hi', true)$$, 'SS422', 'no in-app reply without a linked account');
select t.login(t.get('mallory'));
select t.ok((select count(*) from public.support_ticket_notes where ticket_id = t.get('tk')) = 2, 'customers see their message and the reply, not internal notes');
select t.ok((select count(*) from public.support_tickets) = 1, 'customers see only their own requests');
select public.reply_support_ticket(t.get('tk'), 'Updated, works now. Thanks!');
select t.login(t.get('admin'));
select t.ok((select status from public.support_tickets where id = t.get('tk')) = 'open', 'a customer reply reopens the ticket');
select public.admin_save_ticket('{"status":"resolved"}', t.get('tk'));
select t.ok((select resolved_at is not null from public.support_tickets where id = t.get('tk')), 'resolving stamps the time');
select t.login(t.get('priya'));
select t.ok((select count(*) from public.support_tickets) = 0 and (select count(*) from public.support_ticket_notes) = 0, 'others see nothing');
select public.create_support_ticket('x', 'one two three four') from generate_series(1, 5);
select t.throws($$select public.create_support_ticket('x', 'one two three four')$$, 'SS429', 'at most 5 open requests per person');

-- Sales pipeline
select t.login(t.get('mallory'));
select t.throws($$select public.admin_save_sales_lead('{"name":"Kala Ghoda Fest"}')$$, 'SS403', 'only admins add leads');
select t.ok((select count(*) from public.sales_leads) = 0, 'non-admins can''t read the pipeline');
select t.login(t.get('admin'));
select t.put('lead1', public.admin_save_sales_lead('{"name":"Kala Ghoda Fest","kind":"organizer","city":"Mumbai","source":"instagram","note":"Runs 3 markets a year"}'));
select public.admin_save_sales_lead('{"stage":"demo","follow_up_at":"2026-01-01T00:00:00Z"}', t.get('lead1'));
select t.ok((select stage = 'demo' from public.sales_leads where id = t.get('lead1')), 'stages move');
select t.ok((public.admin_desk_counts() ->> 'leads_due')::int = 1, 'overdue follow-ups are counted');
select t.throws($$select public.admin_save_sales_lead('{"stage":"lost"}', t.get('lead1'))$$, 'SS422', 'a lost lead needs a reason');
select public.admin_add_sales_note(t.get('lead1'), 'Demo booked for Friday');
select t.ok((select count(*) from public.sales_lead_notes where lead_id = t.get('lead1')) = 2, 'notes pile up on the lead');

-- Customer lookup and fixes
select t.ok((select count(*) from public.admin_find_customers('meera@test')) = 1, 'find by email');
select t.ok((select count(*) from public.admin_find_customers('utsav')) = 1, 'find by organizer name');
select t.ok((public.admin_customer(t.get('rohan')) -> 'organizer' -> 'profile' ->> 'display_name') = 'Utsav Events', 'the customer view shows their organizer side');
select t.throws($$select public.admin_update_customer(t.get('meera'), '{"full_name":"Meera K"}', '')$$, 'SS422', 'a fix needs a reason');
select public.admin_update_customer(t.get('meera'), '{"full_name":"Meera Kulkarni","vendor":{"city":"Pune"}}', 'Asked on WhatsApp to fix spelling');
select t.ok((select full_name from public.profiles where id = t.get('meera')) = 'Meera Kulkarni', 'details are fixed');
select t.ok((select count(*) from public.audit_logs where action = 'customer.updated' and reason like 'Asked on WhatsApp%') = 1, 'the fix and its reason are in the audit log');
select public.admin_record_account_action('password_email', 'meera@test.in');
select t.ok((select vendor_user_id = t.get('meera') from public.audit_logs where action = 'account.password_email'), 'account help is logged against the account');
select t.login(t.get('mallory'));
select t.throws($$select public.admin_record_account_action('check', 'x@y.in')$$, 'SS403', 'only admins pass the account-help check');
select t.throws($$select * from public.admin_find_customers('mall')$$, 'SS403', 'only admins search customers');
select t.root();
