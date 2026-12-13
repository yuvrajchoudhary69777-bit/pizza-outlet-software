create extension if not exists pgcrypto;

-- One row per outlet (franchise location). The POS at each outlet registers itself here.
create table if not exists public.outlets (
  code text primary key,
  name text not null,
  address text,
  phone text,
  gstin text,
  updated_at timestamptz not null default now()
);

create table if not exists public.orders_mirror (
  id text primary key,
  outlet_code text,
  bill_no text,
  items jsonb not null default '[]'::jsonb,
  order_number integer not null,
  source text not null,
  order_type text not null,
  customer_name text,
  customer_phone text,
  phone_skipped boolean not null default false,
  customer_address text,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  grand_total numeric(12,2) not null default 0,
  payment_mode text not null,
  status text not null,
  staff_name text,
  cloud_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.website_orders (
  id uuid primary key default gen_random_uuid(),
  outlet_code text not null,  -- which outlet must make this order (website sets it from the chosen outlet)
  customer_name text,
  customer_phone text,
  order_type text not null default 'delivery',
  payment_mode text not null default 'online_paid',
  customer_address text,
  discount numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  counter_status text not null default 'ready_for_counter'
    check (counter_status in ('ready_for_counter','received_at_counter','accepted','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.website_order_items (
  id uuid primary key default gen_random_uuid(),
  website_order_id uuid not null references public.website_orders(id) on delete cascade,
  local_menu_item_id text not null,
  item_name text,
  size text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2),
  created_at timestamptz not null default now()
);

-- What is running low at each outlet (replaced as a whole snapshot on every change).
create table if not exists public.outlet_low_stock (
  outlet_code text not null,
  material text not null,
  unit text,
  current_stock numeric(12,2) not null default 0,
  min_alert_level numeric(12,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (outlet_code, material)
);

create table if not exists public.menu_items (
  id text primary key,
  name text,
  size text,
  price numeric(12,2),
  is_available boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.stock_summary_daily (
  outlet_code text not null,
  day date not null,
  revenue numeric(12,2) not null default 0,
  cash numeric(12,2) not null default 0,
  upi numeric(12,2) not null default 0,
  card numeric(12,2) not null default 0,
  other_paid numeric(12,2) not null default 0,
  orders_count integer not null default 0,
  bills_cancelled integer not null default 0,
  zomato numeric(12,2) not null default 0,
  swiggy numeric(12,2) not null default 0,
  opening_cash numeric(12,2),
  closing_cash numeric(12,2),
  cash_difference numeric(12,2),
  closed_by text,
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (outlet_code, day)
);

create index if not exists idx_orders_mirror_outlet_day on public.orders_mirror(outlet_code, created_at);

create index if not exists idx_website_orders_counter_status
  on public.website_orders(outlet_code, counter_status, created_at);

create index if not exists idx_website_order_items_order
  on public.website_order_items(website_order_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_orders_mirror_updated_at on public.orders_mirror;
create trigger trg_orders_mirror_updated_at
before update on public.orders_mirror
for each row execute function public.set_updated_at();

drop trigger if exists trg_website_orders_updated_at on public.website_orders;
create trigger trg_website_orders_updated_at
before update on public.website_orders
for each row execute function public.set_updated_at();

drop trigger if exists trg_menu_items_updated_at on public.menu_items;
create trigger trg_menu_items_updated_at
before update on public.menu_items
for each row execute function public.set_updated_at();

drop trigger if exists trg_stock_summary_updated_at on public.stock_summary_daily;
create trigger trg_stock_summary_updated_at
before update on public.stock_summary_daily
for each row execute function public.set_updated_at();

alter table public.outlets enable row level security;
alter table public.outlet_low_stock enable row level security;
alter table public.orders_mirror enable row level security;
alter table public.website_orders enable row level security;
alter table public.website_order_items enable row level security;
alter table public.menu_items enable row level security;
alter table public.stock_summary_daily enable row level security;

-- The counter bridge uses the service-role key from server/.env.
-- Never expose SUPABASE_SERVICE_KEY in a browser client.

-- ---------------------------------------------------------------------------------------
-- UPGRADE for a project that already ran the older single-outlet version of this file.
-- Safe to run more than once. Skip it on a brand-new project.
-- ---------------------------------------------------------------------------------------
alter table public.orders_mirror add column if not exists outlet_code text;
alter table public.orders_mirror add column if not exists bill_no text;
alter table public.orders_mirror add column if not exists phone_skipped boolean not null default false;
alter table public.orders_mirror add column if not exists customer_address text;
alter table public.orders_mirror add column if not exists items jsonb not null default '[]'::jsonb;
alter table public.website_orders add column if not exists outlet_code text;
alter table public.website_orders add column if not exists customer_address text;
alter table public.stock_summary_daily add column if not exists outlet_code text;
-- Newer fields (v17): who made the bill, and card / other-paid / cancelled totals per day
alter table public.orders_mirror add column if not exists staff_name text;
alter table public.stock_summary_daily add column if not exists card numeric(12,2) not null default 0;
alter table public.stock_summary_daily add column if not exists other_paid numeric(12,2) not null default 0;
alter table public.stock_summary_daily add column if not exists bills_cancelled integer not null default 0;
-- v18: Zomato / Swiggy totals and the day close (cash counted morning and night)
alter table public.stock_summary_daily add column if not exists zomato numeric(12,2) not null default 0;
alter table public.stock_summary_daily add column if not exists swiggy numeric(12,2) not null default 0;
alter table public.stock_summary_daily add column if not exists opening_cash numeric(12,2);
alter table public.stock_summary_daily add column if not exists closing_cash numeric(12,2);
alter table public.stock_summary_daily add column if not exists cash_difference numeric(12,2);
alter table public.stock_summary_daily add column if not exists closed_by text;
alter table public.stock_summary_daily add column if not exists closed_at timestamptz;

do $$
begin
  -- old tables had day as the only key, so two outlets would overwrite each other
  if exists (
    select 1 from information_schema.table_constraints
    where table_schema='public' and table_name='stock_summary_daily'
      and constraint_type='PRIMARY KEY' and constraint_name='stock_summary_daily_pkey'
  ) and not exists (
    select 1 from information_schema.key_column_usage
    where table_schema='public' and table_name='stock_summary_daily' and column_name='outlet_code'
      and constraint_name='stock_summary_daily_pkey'
  ) then
    update public.stock_summary_daily set outlet_code = coalesce(outlet_code, 'OLD');
    alter table public.stock_summary_daily alter column outlet_code set not null;
    alter table public.stock_summary_daily drop constraint stock_summary_daily_pkey;
    alter table public.stock_summary_daily add primary key (outlet_code, day);
  end if;
end $$;
