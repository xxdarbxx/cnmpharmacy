-- Adds discount tracking to orders (Senior Citizen / PWD 20%, or custom %).
-- Run this once in the Supabase SQL editor for existing projects that were
-- set up before this migration (schema.sql already includes these columns
-- for brand-new installs).

alter table public.orders
  add column if not exists subtotal numeric(10, 2) not null default 0,
  add column if not exists discount_type text not null default 'none',
  add column if not exists discount_amount numeric(10, 2) not null default 0;

alter table public.orders
  drop constraint if exists orders_discount_type_check;

alter table public.orders
  add constraint orders_discount_type_check check (discount_type in ('none', 'senior', 'custom'));

-- Backfill subtotal for any existing rows (assumes no discounts were applied
-- to historical orders, since the feature didn't exist yet).
update public.orders set subtotal = total where subtotal = 0;
