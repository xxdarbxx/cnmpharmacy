-- CNM Pharmacy — Supabase schema
-- Run this once in the Supabase SQL editor (Project → SQL Editor → New query).

-- ============================================================
-- PROFILES (extends auth.users with a role: owner | employee)
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('owner', 'employee')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Helper: is the current user an owner?
create or replace function public.is_owner()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner'
  );
$$;

create policy "profiles: read own row" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles: owner reads all" on public.profiles
  for select using (public.is_owner());

create policy "profiles: owner manages all" on public.profiles
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================
-- PRODUCTS
-- ============================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  barcode text unique,
  category text,
  price numeric(10, 2) not null default 0,
  cost numeric(10, 2) not null default 0,
  stock integer not null default 0,
  low_stock_threshold integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;

create policy "products: any staff can read" on public.products
  for select using (auth.uid() is not null);

create policy "products: owner writes" on public.products
  for insert with check (public.is_owner());

create policy "products: owner updates" on public.products
  for update using (public.is_owner()) with check (public.is_owner());

create policy "products: owner deletes" on public.products
  for delete using (public.is_owner());

-- Employees are allowed to adjust stock counts only (via the POS checkout flow,
-- handled through a SECURITY DEFINER function below) so they don't need a
-- broad UPDATE policy on products.

-- ============================================================
-- ORDERS + ORDER ITEMS
-- ============================================================
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity,
  cashier_id uuid references public.profiles (id),
  subtotal numeric(10, 2) not null default 0,
  discount_type text not null default 'none' check (discount_type in ('none', 'senior', 'custom')),
  discount_amount numeric(10, 2) not null default 0,
  total numeric(10, 2) not null default 0,
  payment_method text not null default 'cash',
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id),
  product_name text not null,
  quantity integer not null,
  unit_price numeric(10, 2) not null,
  subtotal numeric(10, 2) not null
);

alter table public.order_items enable row level security;

create policy "orders: any staff can read" on public.orders
  for select using (auth.uid() is not null);

create policy "orders: any staff can create" on public.orders
  for insert with check (auth.uid() is not null and cashier_id = auth.uid());

create policy "order_items: any staff can read" on public.order_items
  for select using (auth.uid() is not null);

create policy "order_items: any staff can create" on public.order_items
  for insert with check (auth.uid() is not null);

-- Decrement stock automatically whenever an order item is inserted.
create or replace function public.decrement_stock()
returns trigger
language plpgsql
security definer
as $$
begin
  if new.product_id is not null then
    update public.products
    set stock = greatest(stock - new.quantity, 0), updated_at = now()
    where id = new.product_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_decrement_stock on public.order_items;
create trigger trg_decrement_stock
  after insert on public.order_items
  for each row execute function public.decrement_stock();

-- ============================================================
-- SETUP NOTES
-- ============================================================
-- Staff accounts are created in Supabase Dashboard → Authentication → Users
-- ("Add user"). After creating the auth user, add a matching row here:
--
--   insert into public.profiles (id, full_name, role)
--   values ('<paste-user-uuid-here>', 'Juan Dela Cruz', 'owner');
--
-- Use role 'owner' for the pharmacy owner (full dashboard + POS access) and
-- 'employee' for staff (POS + today's orders only).
