-- ============================================================
-- TORQ ERP — Esquema PostgreSQL para Supabase
-- Ejecutá este script en Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Categorías
create table if not exists public.categories (
  id text primary key,
  name text not null,
  slug text not null,
  icon text not null default '📦',
  favorite boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Productos (Inventario)
create table if not exists public.products (
  id text primary key,
  code text not null,
  name text not null,
  brand text not null default 'S/M',
  category_id text references public.categories(id) on delete set null,
  cost_price numeric not null default 0,
  retail_price numeric not null default 0,
  wholesale_price numeric not null default 0,
  stock integer not null default 0,
  min_stock integer not null default 5,
  image_url text,
  images jsonb not null default '[]'::jsonb,
  description text,
  created_at timestamptz not null default now()
);

alter table public.products add column if not exists description text;
alter table public.products add column if not exists images jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists category_ids jsonb not null default '[]'::jsonb;

create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_code on public.products(code);

-- 3. Pedidos
create table if not exists public.orders (
  id text primary key,
  date timestamptz not null default now(),
  customer_name text not null default 'Cliente Mostrador',
  customer_phone text not null default '',
  origin text not null default 'POS',
  price_tier text not null default 'Minorista',
  payment_method text not null default 'Efectivo',
  discount_type text not null default 'fixed',
  discount_value numeric not null default 0,
  subtotal numeric not null default 0,
  total numeric not null default 0,
  total_cost numeric not null default 0,
  status text not null default 'Entregado'
);

create index if not exists idx_orders_date on public.orders(date desc);

-- 4. Ítems de Pedido
create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null,
  product_code text not null,
  product_name text not null,
  brand text not null default 'S/M',
  quantity integer not null,
  unit_price numeric not null,
  cost_price numeric not null,
  subtotal numeric not null
);

create index if not exists idx_order_items_order on public.order_items(order_id);

-- 5. Historial de Stock
create table if not exists public.stock_movements (
  id text primary key,
  date timestamptz not null default now(),
  product_id text not null,
  product_code text not null,
  product_name text not null,
  type text not null check (type in ('ENTRADA', 'SALIDA', 'AJUSTE')),
  quantity integer not null,
  resulting_stock integer not null,
  reference text not null default ''
);

create index if not exists idx_stock_movements_date on public.stock_movements(date desc);
create index if not exists idx_stock_movements_product on public.stock_movements(product_id);

-- 6. Finanzas & Caja
create table if not exists public.finance_transactions (
  id text primary key,
  date timestamptz not null default now(),
  type text not null check (type in ('INGRESO', 'EGRESO')),
  description text not null,
  category text not null,
  amount numeric not null,
  notes text not null default '-',
  order_id text references public.orders(id) on delete cascade
);

create index if not exists idx_finance_date on public.finance_transactions(date desc);
create index if not exists idx_finance_order on public.finance_transactions(order_id);

-- ============================================================
-- Row Level Security (RLS)
-- Para sistema interno sin login, habilitamos políticas abiertas
-- (podés restringirlas a `authenticated` si activás Supabase Auth).
-- ============================================================
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.finance_transactions enable row level security;

create policy "torq_all_categories" on public.categories for all using (true) with check (true);
create policy "torq_all_products" on public.products for all using (true) with check (true);
create policy "torq_all_orders" on public.orders for all using (true) with check (true);
create policy "torq_all_order_items" on public.order_items for all using (true) with check (true);
create policy "torq_all_stock_movements" on public.stock_movements for all using (true) with check (true);
create policy "torq_all_finance_transactions" on public.finance_transactions for all using (true) with check (true);
