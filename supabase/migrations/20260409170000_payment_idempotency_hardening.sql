create table if not exists payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay',
  event_id text not null unique,
  event_type text not null,
  received_at timestamptz not null default now()
);

alter table payments
  add column if not exists captured_at timestamptz,
  add column if not exists webhook_event_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'payments_razorpay_payment_id_unique'
  ) then
    alter table payments
      add constraint payments_razorpay_payment_id_unique unique (razorpay_payment_id);
  end if;
end $$;

alter table subscriptions
  add column if not exists payment_id uuid references payments(id) on delete restrict;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_payment_id_unique'
  ) then
    alter table subscriptions
      add constraint subscriptions_payment_id_unique unique (payment_id);
  end if;
end $$;

create or replace function capture_payment_and_create_subscription(
  p_event_id text,
  p_event_type text,
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_captured_at timestamptz default now()
)
returns table(processed boolean, payment_id uuid, subscription_id uuid)
language plpgsql
as $$
declare
  v_payment payments%rowtype;
  v_subscription_id uuid;
  v_meal_count integer;
  v_duration_days integer;
  v_start_date date;
  v_end_date date;
begin
  insert into payment_webhook_events (event_id, event_type)
  values (p_event_id, p_event_type)
  on conflict (event_id) do nothing;

  if not found then
    return query
      select false, s.payment_id, s.id
      from subscriptions s
      join payments p on p.id = s.payment_id
      where p.razorpay_order_id = p_razorpay_order_id
      limit 1;
    if not found then
      return query select false, null::uuid, null::uuid;
    end if;
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_razorpay_order_id));

  select *
  into v_payment
  from payments
  where razorpay_order_id = p_razorpay_order_id
  for update;

  if not found then
    raise exception 'Payment not found for order id %', p_razorpay_order_id;
  end if;

  if v_payment.status = 'captured' then
    select id into v_subscription_id from subscriptions where payment_id = v_payment.id limit 1;
    return query select false, v_payment.id, v_subscription_id;
    return;
  end if;

  select meal_count, duration_days
  into v_meal_count, v_duration_days
  from plan_pricing
  where id = v_payment.plan_pricing_id;

  if v_meal_count is null or v_duration_days is null then
    raise exception 'Pricing not found for payment id %', v_payment.id;
  end if;

  v_start_date := (p_captured_at at time zone 'utc')::date;
  v_end_date := v_start_date + v_duration_days;

  update payments
  set
    status = 'captured',
    razorpay_payment_id = p_razorpay_payment_id,
    captured_at = p_captured_at,
    webhook_event_id = p_event_id
  where id = v_payment.id;

  insert into subscriptions (
    user_id,
    plan_pricing_id,
    payment_id,
    status,
    start_date,
    end_date,
    meals_allocated,
    meals_used,
    meals_left
  )
  values (
    v_payment.user_id,
    v_payment.plan_pricing_id,
    v_payment.id,
    'active',
    v_start_date,
    v_end_date,
    v_meal_count,
    0,
    v_meal_count
  )
  on conflict (payment_id) do update set payment_id = excluded.payment_id
  returning id into v_subscription_id;

  return query select true, v_payment.id, v_subscription_id;
end;
$$;
