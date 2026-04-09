alter table orders
  add column if not exists client_request_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'orders_client_request_id_unique'
  ) then
    alter table orders add constraint orders_client_request_id_unique unique (client_request_id);
  end if;
end $$;

create or replace function place_order_atomic(
  p_user_id uuid,
  p_subscription_id uuid,
  p_order_date date,
  p_slot meal_slot,
  p_meal_units integer,
  p_client_request_id text
)
returns table(processed boolean, order_id uuid, meals_left integer, reason text)
language plpgsql
as $$
declare
  v_subscription subscriptions%rowtype;
  v_order_id uuid;
begin
  if p_meal_units not in (1, 2) then
    return query select false, null::uuid, null::integer, 'INVALID_MEAL_UNITS';
    return;
  end if;

  if p_client_request_id is not null and length(trim(p_client_request_id)) = 0 then
    p_client_request_id := null;
  end if;

  if p_client_request_id is not null then
    select o.id
    into v_order_id
    from orders o
    where o.client_request_id = p_client_request_id
    limit 1;

    if found then
      return query
      select false, v_order_id, s.meals_left, 'DUPLICATE_REQUEST'
      from subscriptions s
      where s.id = p_subscription_id;
      return;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_subscription_id::text));

  select *
  into v_subscription
  from subscriptions
  where id = p_subscription_id
    and user_id = p_user_id
  for update;

  if not found then
    return query select false, null::uuid, null::integer, 'SUBSCRIPTION_NOT_FOUND';
    return;
  end if;

  if v_subscription.status <> 'active' then
    return query select false, null::uuid, v_subscription.meals_left, 'SUBSCRIPTION_INACTIVE';
    return;
  end if;

  if v_subscription.meals_left < p_meal_units then
    return query select false, null::uuid, v_subscription.meals_left, 'INSUFFICIENT_MEALS';
    return;
  end if;

  insert into orders (user_id, subscription_id, order_date, slot, meal_units, status, client_request_id)
  values (p_user_id, p_subscription_id, p_order_date, p_slot, p_meal_units, 'placed', p_client_request_id)
  returning id into v_order_id;

  update subscriptions
  set
    meals_used = meals_used + p_meal_units,
    meals_left = meals_left - p_meal_units
  where id = p_subscription_id
  returning subscriptions.meals_left into v_subscription.meals_left;

  return query select true, v_order_id, v_subscription.meals_left, null::text;
end;
$$;
