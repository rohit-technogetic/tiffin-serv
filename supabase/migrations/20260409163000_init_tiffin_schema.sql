create extension if not exists "pgcrypto";

create type app_role as enum ('user', 'admin');
create type plan_type as enum ('starter', 'regular', 'family', 'one_time');
create type meal_slot as enum ('lunch', 'dinner', 'both');
create type subscription_status as enum ('active', 'expired', 'cancelled');
create type order_status as enum ('placed', 'delivered', 'cancelled');
create type payment_status as enum ('created', 'captured', 'failed');

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text not null unique,
  full_name text,
  role app_role not null default 'user',
  address_line text,
  city text,
  state text,
  pincode text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  plan_type plan_type not null unique,
  display_name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists plan_pricing (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans(id) on delete cascade,
  plan_type plan_type not null,
  price_inr integer not null check (price_inr > 0),
  meal_count integer not null check (meal_count > 0),
  duration_days integer not null check (duration_days > 0),
  is_active boolean not null default true,
  effective_from date not null default current_date,
  effective_to date,
  created_at timestamptz not null default now()
);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  plan_pricing_id uuid not null references plan_pricing(id) on delete restrict,
  status subscription_status not null,
  start_date date not null,
  end_date date not null,
  meals_allocated integer not null check (meals_allocated >= 0),
  meals_used integer not null default 0 check (meals_used >= 0),
  meals_left integer not null check (meals_left >= 0),
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  subscription_id uuid not null references subscriptions(id) on delete restrict,
  order_date date not null,
  slot meal_slot not null,
  meal_units integer not null check (meal_units in (1,2)),
  status order_status not null default 'placed',
  created_at timestamptz not null default now()
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  plan_pricing_id uuid not null references plan_pricing(id) on delete restrict,
  razorpay_order_id text not null unique,
  razorpay_payment_id text,
  amount_inr integer not null check (amount_inr > 0),
  status payment_status not null default 'created',
  created_at timestamptz not null default now()
);

create table if not exists admin_roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists admin_user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  admin_role_id uuid not null references admin_roles(id) on delete cascade,
  unique(user_id, admin_role_id)
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references profiles(id) on delete restrict,
  action text not null,
  meta jsonb,
  created_at timestamptz not null default now()
);

alter table profiles enable row level security;
alter table subscriptions enable row level security;
alter table orders enable row level security;
alter table payments enable row level security;

create policy "users_select_own_profile" on profiles for select using (auth.uid() = id);
create policy "users_update_own_profile" on profiles for update using (auth.uid() = id);
create policy "users_select_own_subscriptions" on subscriptions for select using (auth.uid() = user_id);
create policy "users_select_own_orders" on orders for select using (auth.uid() = user_id);
create policy "users_insert_own_orders" on orders for insert with check (auth.uid() = user_id);
create policy "users_select_own_payments" on payments for select using (auth.uid() = user_id);
