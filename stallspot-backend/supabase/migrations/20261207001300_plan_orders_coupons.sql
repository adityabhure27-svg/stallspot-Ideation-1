-- Organizer plans you can buy: pick a plan, apply a coupon, pay StallSpot by UPI, an admin verifies, the plan activates.
--
-- No payment gateway (out of scope): the organizer pays StallSpot's UPI ID and sends the reference (+ optional
-- screenshot); an admin verifies it, exactly like vendors' payments to organizers. A free order (100% coupon)
-- activates at once. Buying again while a plan is active adds the new events to the unused ones and keeps the later
-- end date. Coupons: percent or flat off, optional plan list, date window, total uses, first-purchase-only,
-- one use per organizer. Vendors never pay StallSpot; nothing here changes vendor or booking flows.

create type public.plan_order_status as enum ('awaiting_payment', 'payment_submitted', 'active', 'rejected', 'cancelled');

create table public.coupons (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{2,23}$'),
  description         text check (char_length(description) <= 200),
  percent_off         int check (percent_off between 1 and 100),
  amount_off          numeric(12, 2) check (amount_off > 0),
  plan_ids            uuid[],                                   -- null = every plan
  first_purchase_only boolean not null default false,
  max_redemptions     int check (max_redemptions > 0),          -- null = unlimited
  starts_at           timestamptz,
  ends_at             timestamptz,
  is_active           boolean not null default true,
  created_by          uuid references public.profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check ((percent_off is null) <> (amount_off is null)),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create trigger coupons_touch before update on public.coupons for each row execute function private.touch_updated_at();

create table public.plan_orders (
  id                uuid primary key default gen_random_uuid(),
  organizer_id      uuid not null references public.organizer_profiles(id) on delete cascade,
  plan_id           uuid not null references public.subscription_plans(id),
  coupon_id         uuid references public.coupons(id),
  plan_snapshot     jsonb not null,
  list_price        numeric(12, 2) not null check (list_price >= 0),
  discount          numeric(12, 2) not null default 0 check (discount >= 0),
  amount_due        numeric(12, 2) not null check (amount_due >= 0),
  status            public.plan_order_status not null default 'awaiting_payment',
  payment_reference text check (char_length(payment_reference) between 6 and 80),
  proof_path        text check (char_length(proof_path) <= 400),
  submitted_at      timestamptz,
  reviewed_by       uuid references public.profiles(id),
  reviewed_at       timestamptz,
  review_note       text check (char_length(review_note) <= 500),
  subscription_id   uuid references public.organizer_subscriptions(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (discount <= list_price and amount_due = list_price - discount)
);
create trigger plan_orders_touch before update on public.plan_orders for each row execute function private.touch_updated_at();
create unique index one_open_plan_order on public.plan_orders (organizer_id) where status in ('awaiting_payment', 'payment_submitted');
create unique index plan_order_reference_once on public.plan_orders (lower(payment_reference)) where payment_reference is not null and status in ('payment_submitted', 'active');
create index plan_orders_status_idx on public.plan_orders (status, submitted_at);

alter table public.coupons enable row level security;
alter table public.plan_orders enable row level security;
create policy coupons_admin_read on public.coupons for select to authenticated using (private.is_admin());
create policy plan_orders_read on public.plan_orders for select to authenticated
  using (private.is_admin() or exists (select 1 from public.organizer_profiles o where o.id = organizer_id and o.owner_user_id = auth.uid()));
revoke all on public.coupons, public.plan_orders from anon, authenticated;
grant select on public.coupons, public.plan_orders to authenticated;

insert into public.platform_settings (key, value, description) values
  ('platform_payment', '{"upi_id": null, "payee_name": "StallSpot", "instructions": "Pay the exact amount by UPI, then enter the UPI reference (UTR) here. Your plan starts once we verify it, usually within a few hours."}',
   'Where organizers pay StallSpot for plans: UPI ID, payee name and instructions.')
on conflict (key) do nothing;

-- ---------- helpers ----------
create or replace function private.my_org_owned() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.organizer_profiles where owner_user_id = auth.uid()
$$;

-- Price for one plan with an optional coupon, for one organizer. coupon_error explains a refused code in plain words.
create or replace function private.quote(p_plan uuid, p_code text, p_org uuid,
  out plan public.subscription_plans, out coupon_id uuid, out discount numeric, out amount_due numeric, out coupon_error text)
language plpgsql stable security definer set search_path = '' as $$
declare c public.coupons; v_code text := upper(nullif(trim(p_code), '')); used int;
begin
  select * into plan from public.subscription_plans where id = p_plan and is_active and is_published and price_amount is not null;
  if plan.id is null then perform private.fail('SS404', 'Plan not found'); end if;
  discount := 0; amount_due := plan.price_amount;
  if v_code is null then return; end if;
  select * into c from public.coupons where coupons.code = v_code;
  if c.id is null or not c.is_active then coupon_error := 'This coupon code isn’t valid'; return; end if;
  if c.starts_at is not null and now() < c.starts_at then coupon_error := 'This coupon isn’t active yet'; return; end if;
  if c.ends_at is not null and now() >= c.ends_at then coupon_error := 'This coupon has expired'; return; end if;
  if c.plan_ids is not null and not (plan.id = any (c.plan_ids)) then coupon_error := 'This coupon doesn’t apply to this plan'; return; end if;
  if c.max_redemptions is not null then
    select count(*) into used from public.plan_orders where plan_orders.coupon_id = c.id and status not in ('cancelled', 'rejected');
    if used >= c.max_redemptions then coupon_error := 'This coupon has been fully used'; return; end if;
  end if;
  if p_org is not null and exists (select 1 from public.plan_orders o where o.organizer_id = p_org and o.coupon_id = c.id and o.status not in ('cancelled', 'rejected')) then
    coupon_error := 'You’ve already used this coupon'; return;
  end if;
  if c.first_purchase_only and p_org is not null and exists (select 1 from public.plan_orders o where o.organizer_id = p_org and o.status = 'active') then
    coupon_error := 'This coupon is for your first plan only'; return;
  end if;
  coupon_id := c.id;
  discount := least(plan.price_amount, coalesce(c.amount_off, round(plan.price_amount * c.percent_off / 100.0)));
  amount_due := plan.price_amount - discount;
end $$;

-- Start the plan: unused events from a still-valid plan carry over; the later end date wins.
create or replace function private.activate_plan_order(p_order uuid, p_actor uuid, p_note text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.plan_orders; old public.organizer_subscriptions; carry int := 0; ends timestamptz; sid uuid; owner uuid; used int;
begin
  select * into o from public.plan_orders where id = p_order for update;
  select * into old from public.organizer_subscriptions
    where organizer_id = o.organizer_id and status = 'active' and (ends_at is null or ends_at > now()) for update;
  ends := now() + make_interval(days => (o.plan_snapshot ->> 'duration_days')::int);
  if old.id is not null then
    select count(*) into used from public.events
      where organizer_id = o.organizer_id and published_at is not null and published_at >= coalesce(old.starts_at, '-infinity');
    carry := greatest(0, old.event_quota - used);
    ends := greatest(ends, coalesce(old.ends_at, ends));
  end if;
  update public.organizer_subscriptions set status = 'expired', ends_at = least(coalesce(ends_at, now()), now())
    where organizer_id = o.organizer_id and status = 'active';
  insert into public.organizer_subscriptions (organizer_id, plan_id, plan_snapshot, status, starts_at, ends_at, event_quota, activation_note, activated_by)
  values (o.organizer_id, o.plan_id, o.plan_snapshot, 'active', now(), ends, (o.plan_snapshot ->> 'event_quota')::int + carry, p_note, p_actor)
  returning id into sid;
  update public.plan_orders set status = 'active', subscription_id = sid, reviewed_by = coalesce(p_actor, reviewed_by), reviewed_at = now() where id = p_order;
  perform private.log('plan.activated', 'plan_order', p_order, null, o.organizer_id, null, o.status::text, 'active', p_note,
    jsonb_build_object('subscription_id', sid, 'carried_over_events', carry, 'amount_due', o.amount_due));
  select owner_user_id into owner from public.organizer_profiles where id = o.organizer_id;
  perform private.notify(owner, 'plan.active', 'plan_order', p_order, null,
    'Your ' || (o.plan_snapshot ->> 'name') || ' plan is active',
    'You can publish ' || ((o.plan_snapshot ->> 'event_quota')::int + carry) || ' event(s) until ' || to_char(ends at time zone 'Asia/Kolkata', 'DD Mon YYYY') || '.',
    '/organizer/plans', 'plan-active-' || p_order);
  return sid;
end $$;

-- ---------- public + organizer RPCs ----------
create or replace function public.public_plans()
returns table (id uuid, name text, description text, price_amount numeric, duration_days int, event_quota int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.description, p.price_amount, p.duration_days, p.event_quota from public.subscription_plans p
  where p.is_active and p.is_published and p.price_amount is not null order by p.price_amount, p.event_quota
$$;

create or replace function public.quote_plan(p_plan uuid, p_coupon text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare q record;
begin
  perform private.require_auth();
  select * into q from private.quote(p_plan, p_coupon, private.my_org_owned());
  return jsonb_build_object('list_price', (q.plan).price_amount, 'discount', q.discount, 'amount_due', q.amount_due,
    'coupon_applied', q.coupon_id is not null, 'coupon_error', q.coupon_error);
end $$;

create or replace function public.get_platform_payment() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.my_org_owned() is not null or private.is_admin() then (select value from public.platform_settings where key = 'platform_payment') end
$$;

create or replace function public.order_plan(p_plan uuid, p_coupon text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_auth(); org public.organizer_profiles; q record; oid uuid;
begin
  select * into org from public.organizer_profiles where owner_user_id = uid for update;
  if org.id is null then perform private.fail('SS403', 'Only the organizer account owner can buy a plan'); end if;
  if private.setting_bool('organizer_approval_required') and org.status <> 'approved' then
    perform private.fail('SS403', 'Your organizer account needs approval before you can buy a plan');
  end if;
  if exists (select 1 from public.plan_orders where organizer_id = org.id and status in ('awaiting_payment', 'payment_submitted')) then
    perform private.fail('SS409', 'You already have a plan order in progress. Finish or cancel it first.');
  end if;
  select * into q from private.quote(p_plan, p_coupon, org.id);
  if q.coupon_error is not null then perform private.fail('SS422', q.coupon_error); end if;
  insert into public.plan_orders (organizer_id, plan_id, coupon_id, plan_snapshot, list_price, discount, amount_due)
  values (org.id, p_plan, q.coupon_id, to_jsonb(q.plan), (q.plan).price_amount, q.discount, q.amount_due) returning id into oid;
  perform private.log('plan.ordered', 'plan_order', oid, null, org.id, null, null, 'awaiting_payment', null,
    jsonb_build_object('plan', (q.plan).name, 'coupon', upper(nullif(trim(p_coupon), '')), 'amount_due', q.amount_due));
  if q.amount_due = 0 then perform private.activate_plan_order(oid, null, 'Free with coupon ' || upper(trim(p_coupon))); end if;
  return oid;
end $$;

create or replace function public.submit_plan_payment(p_order uuid, p_reference text, p_proof_path text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.plan_orders; ref text := upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g')); a record;
begin
  perform private.require_auth();
  select * into o from public.plan_orders where id = p_order and organizer_id = private.my_org_owned() for update;
  if o.id is null then perform private.fail('SS404', 'Order not found'); end if;
  perform private.assert_state(o.status::text, array['awaiting_payment', 'rejected'], 'Order');
  if char_length(ref) not between 6 and 80 then perform private.fail('SS422', 'Enter the UPI reference (UTR) from your payment'); end if;
  if p_proof_path is not null and split_part(p_proof_path, '/', 1) <> o.organizer_id::text then perform private.fail('SS422', 'Upload the screenshot again'); end if;
  if exists (select 1 from public.plan_orders where lower(payment_reference) = lower(ref) and status in ('payment_submitted', 'active') and id <> o.id) then
    perform private.fail('SS409', 'This payment reference was already used');
  end if;
  update public.plan_orders set status = 'payment_submitted', payment_reference = ref, proof_path = p_proof_path, submitted_at = now(), review_note = null
    where id = o.id;
  perform private.log('plan.payment_submitted', 'plan_order', o.id, null, o.organizer_id, null, o.status::text, 'payment_submitted', null, jsonb_build_object('reference', ref));
  for a in select m.user_id from public.user_role_memberships m where m.role = 'admin' and m.status = 'active' loop
    perform private.notify(a.user_id, 'plan.payment_submitted', 'plan_order', o.id, null, 'Plan payment to verify: ₹' || o.amount_due,
      (o.plan_snapshot ->> 'name') || ' · reference ' || ref, '/admin/payments', 'plan-pay-' || o.id || '-' || extract(epoch from now())::bigint);
  end loop;
end $$;

create or replace function public.cancel_plan_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.plan_orders;
begin
  perform private.require_auth();
  select * into o from public.plan_orders where id = p_order and organizer_id = private.my_org_owned() for update;
  if o.id is null then perform private.fail('SS404', 'Order not found'); end if;
  perform private.assert_state(o.status::text, array['awaiting_payment', 'rejected'], 'Order');
  update public.plan_orders set status = 'cancelled' where id = o.id;
  perform private.log('plan.cancelled', 'plan_order', o.id, null, o.organizer_id, null, o.status::text, 'cancelled');
end $$;

-- ---------- admin RPCs ----------
create or replace function public.admin_review_plan_payment(p_order uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); o public.plan_orders; owner uuid;
begin
  select * into o from public.plan_orders where id = p_order for update;
  if o.id is null then perform private.fail('SS404', 'Order not found'); end if;
  perform private.assert_state(o.status::text, array['payment_submitted'], 'Order');
  if p_approve then
    perform private.activate_plan_order(o.id, uid, coalesce(nullif(trim(p_note), ''), 'UPI ' || o.payment_reference || ' verified'));
  else
    if coalesce(trim(p_note), '') = '' then perform private.fail('SS422', 'Tell the organizer why the payment wasn’t accepted'); end if;
    update public.plan_orders set status = 'rejected', reviewed_by = uid, reviewed_at = now(), review_note = trim(p_note) where id = o.id;
    perform private.log('plan.payment_rejected', 'plan_order', o.id, null, o.organizer_id, null, 'payment_submitted', 'rejected', trim(p_note));
    select owner_user_id into owner from public.organizer_profiles where id = o.organizer_id;
    perform private.notify(owner, 'plan.payment_rejected', 'plan_order', o.id, null, 'We couldn’t verify your plan payment', trim(p_note),
      '/organizer/plans', 'plan-rej-' || o.id || '-' || extract(epoch from now())::bigint);
  end if;
end $$;

create or replace function public.admin_upsert_coupon(p_id uuid, p_code text, p_description text, p_percent_off int, p_amount_off numeric,
  p_plan_ids uuid[], p_first_purchase_only boolean, p_max_redemptions int, p_starts_at timestamptz, p_ends_at timestamptz, p_is_active boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_admin(); cid uuid; c text := upper(trim(p_code));
begin
  if p_id is null then
    insert into public.coupons (code, description, percent_off, amount_off, plan_ids, first_purchase_only, max_redemptions, starts_at, ends_at, is_active, created_by)
    values (c, p_description, p_percent_off, p_amount_off, p_plan_ids, coalesce(p_first_purchase_only, false), p_max_redemptions, p_starts_at, p_ends_at, coalesce(p_is_active, true), uid)
    returning id into cid;
  else
    update public.coupons set code = c, description = p_description, percent_off = p_percent_off, amount_off = p_amount_off, plan_ids = p_plan_ids,
      first_purchase_only = coalesce(p_first_purchase_only, false), max_redemptions = p_max_redemptions, starts_at = p_starts_at, ends_at = p_ends_at,
      is_active = coalesce(p_is_active, true) where id = p_id returning id into cid;
    if cid is null then perform private.fail('SS404', 'Coupon not found'); end if;
  end if;
  perform private.log('admin.coupon_saved', 'coupon', cid, null, null, null, null, null, null,
    jsonb_build_object('code', c, 'percent_off', p_percent_off, 'amount_off', p_amount_off, 'active', coalesce(p_is_active, true)));
  return cid;
end $$;

revoke execute on function public.public_plans() from public;
grant execute on function public.public_plans() to anon, authenticated;
revoke execute on function public.quote_plan(uuid, text), public.get_platform_payment(), public.order_plan(uuid, text),
  public.submit_plan_payment(uuid, text, text), public.cancel_plan_order(uuid), public.admin_review_plan_payment(uuid, boolean, text),
  public.admin_upsert_coupon(uuid, text, text, int, numeric, uuid[], boolean, int, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.quote_plan(uuid, text), public.get_platform_payment(), public.order_plan(uuid, text),
  public.submit_plan_payment(uuid, text, text), public.cancel_plan_order(uuid), public.admin_review_plan_payment(uuid, boolean, text),
  public.admin_upsert_coupon(uuid, text, text, int, numeric, uuid[], boolean, int, timestamptz, timestamptz, boolean) to authenticated;

-- ---------- payment screenshots: plan-payments/{organizer_id}/… ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('plan-payments', 'plan-payments', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy "plan payments: organizer owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'plan-payments' and private.try_uuid((storage.foldername(name))[1]) = private.my_org_owned());
create policy "plan payments: owner and admin read" on storage.objects for select to authenticated
  using (bucket_id = 'plan-payments' and (private.try_uuid((storage.foldername(name))[1]) = private.my_org_owned() or private.is_admin()));

-- ---------- launch catalogue (prices in INR, inclusive; editable by admins) ----------
insert into public.subscription_plans (name, description, price_amount, duration_days, event_quota, is_published, is_active) values
  ('Single Event', 'One event, listed for 60 days. Ideal for your first market.', 199, 60, 1, true, true),
  ('Starter 3', 'Three events over 3 months. ₹166 per event.', 499, 90, 3, true, true),
  ('Growth 6', 'Six events over 6 months. ₹150 per event.', 899, 180, 6, true, true),
  ('Pro 15', 'Fifteen events over a year, for regular organizers. ₹133 per event.', 1999, 365, 15, true, true)
on conflict (name) do nothing;
insert into public.coupons (code, description, percent_off, plan_ids, first_purchase_only, max_redemptions, ends_at) values
  ('FIRSTEVENT', 'Your first event free: 100% off the Single Event plan, first plan only.', 100,
     array[(select id from public.subscription_plans where name = 'Single Event')], true, 500, '2027-03-31T23:59:59+05:30'),
  ('LAUNCH50', 'Launch offer: 50% off any plan, once per organizer.', 50, null, false, null, '2027-01-31T23:59:59+05:30')
on conflict (code) do nothing;
