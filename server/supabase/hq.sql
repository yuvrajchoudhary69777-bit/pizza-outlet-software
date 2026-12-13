-- HQ DASHBOARD ACCESS  (run AFTER mirror.sql, once)
-- Only the people listed in hq_admins can read the outlet data from the dashboard.
-- The outlet POS machines do not use this: they write with the service-role key.

create table if not exists public.hq_admins (
  email text primary key
);
alter table public.hq_admins enable row level security;

-- >>> CHANGE THIS to the owner's login email (the one you create in Supabase > Authentication > Users)
insert into public.hq_admins(email) values ('owner@example.com') on conflict do nothing;

create or replace function public.is_hq_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hq_admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

drop policy if exists hq_read_outlets on public.outlets;
create policy hq_read_outlets on public.outlets for select to authenticated using (public.is_hq_admin());

drop policy if exists hq_read_orders on public.orders_mirror;
create policy hq_read_orders on public.orders_mirror for select to authenticated using (public.is_hq_admin());

drop policy if exists hq_read_summary on public.stock_summary_daily;
create policy hq_read_summary on public.stock_summary_daily for select to authenticated using (public.is_hq_admin());

drop policy if exists hq_read_low_stock on public.outlet_low_stock;
create policy hq_read_low_stock on public.outlet_low_stock for select to authenticated using (public.is_hq_admin());
