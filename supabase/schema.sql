-- Tapino v2 — Supabase schema with Row Level Security
-- Run this whole file once in Supabase Dashboard → SQL Editor.
--
-- Security model:
--   * Each manager signs up with email + password (Supabase Auth).
--   * A manager can read/write ONLY their own cafe, categories, menu items
--     (including private cost prices) and table requests.
--   * Customers need no account. With the public anon key they can read ONLY
--     published cafes/menus, and only public columns: the private `cost`
--     column of menu_items and `owner_id` of cafes are NOT granted to anon.
--   * Customers can INSERT a table request (waiter / bill / order) for a
--     published cafe, but can never read requests back.
--   * The anon key is safe to ship in the browser because of these policies.
--     NEVER put the service_role key in the frontend or in this repo.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------- cafes
create table if not exists public.cafes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  type text not null default 'کافه',
  city text not null default '',
  address text not null default '',
  phone text not null default '',
  instagram text not null default '',
  wifi_password text not null default '',
  open_time text not null default '08:00',
  close_time text not null default '23:30',
  service_rate numeric(5,4) not null default 0.10 check (service_rate >= 0 and service_rate <= 1),
  tax_rate numeric(5,4) not null default 0.10 check (tax_rate >= 0 and tax_rate <= 1),
  order_note text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -------------------------------------------------------------- categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (cafe_id, name)
);

-- -------------------------------------------------------------- menu items
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null check (char_length(trim(name)) > 0),
  description text not null default '',
  price bigint not null check (price > 0),
  -- Private: only the owning manager may read this column (see grants below).
  cost bigint not null default 0 check (cost >= 0),
  popularity int not null default 50 check (popularity between 0 and 100),
  is_available boolean not null default true,
  tags text[] not null default '{}',
  ingredients text[] not null default '{}',
  allergens text[] not null default '{}',
  prep_minutes int not null default 5 check (prep_minutes >= 0),
  kcal int not null default 0 check (kcal >= 0),
  hue int not null default 35 check (hue between 0 and 360),
  icon text not null default 'plate',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------- table requests
create table if not exists public.table_requests (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  table_number int not null check (table_number between 1 and 10000),
  type text not null check (type in ('waiter', 'bill', 'order')),
  total bigint not null default 0 check (total >= 0),
  items jsonb not null default '[]'::jsonb,
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists cafes_owner_idx on public.cafes (owner_id);
create index if not exists categories_cafe_idx on public.categories (cafe_id, sort_order);
create index if not exists menu_items_cafe_idx on public.menu_items (cafe_id, sort_order);
create index if not exists table_requests_cafe_idx on public.table_requests (cafe_id, created_at desc);

-- ------------------------------------------------------------- updated_at
create or replace function public.tapino_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.tapino_touch_updated_at();

drop trigger if exists cafes_touch on public.cafes;
create trigger cafes_touch before update on public.cafes
  for each row execute function public.tapino_touch_updated_at();

drop trigger if exists menu_items_touch on public.menu_items;
create trigger menu_items_touch before update on public.menu_items
  for each row execute function public.tapino_touch_updated_at();

-- ------------------------------------------- auto-create profile on signup
create or replace function public.tapino_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.tapino_handle_new_user();

-- ------------------------------------------------------- ownership helper
-- security definer so policies on child tables can check cafe ownership
-- without recursive RLS evaluation on public.cafes.
create or replace function public.tapino_owns_cafe(p_cafe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.cafes c
    where c.id = p_cafe_id and c.owner_id = auth.uid()
  );
$$;

create or replace function public.tapino_cafe_is_published(p_cafe_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.cafes c
    where c.id = p_cafe_id and c.is_published = true
  );
$$;

-- ------------------------------------------------------------ enable RLS
alter table public.profiles enable row level security;
alter table public.cafes enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.table_requests enable row level security;

-- ---------------------------------------------------------------- profiles
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ------------------------------------------------------------------- cafes
-- Public (anon) may read published cafes only. Column grants below also hide
-- owner_id from anon.
drop policy if exists "cafes: public read published" on public.cafes;
create policy "cafes: public read published" on public.cafes
  for select to anon using (is_published = true);

drop policy if exists "cafes: owner read" on public.cafes;
create policy "cafes: owner read" on public.cafes
  for select to authenticated using (owner_id = auth.uid());

drop policy if exists "cafes: owner insert" on public.cafes;
create policy "cafes: owner insert" on public.cafes
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "cafes: owner update" on public.cafes;
create policy "cafes: owner update" on public.cafes
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "cafes: owner delete" on public.cafes;
create policy "cafes: owner delete" on public.cafes
  for delete to authenticated using (owner_id = auth.uid());

-- -------------------------------------------------------------- categories
drop policy if exists "categories: public read published cafe" on public.categories;
create policy "categories: public read published cafe" on public.categories
  for select to anon using (public.tapino_cafe_is_published(cafe_id));

drop policy if exists "categories: owner read" on public.categories;
create policy "categories: owner read" on public.categories
  for select to authenticated using (public.tapino_owns_cafe(cafe_id));

drop policy if exists "categories: owner insert" on public.categories;
create policy "categories: owner insert" on public.categories
  for insert to authenticated with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "categories: owner update" on public.categories;
create policy "categories: owner update" on public.categories
  for update to authenticated
  using (public.tapino_owns_cafe(cafe_id))
  with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "categories: owner delete" on public.categories;
create policy "categories: owner delete" on public.categories
  for delete to authenticated using (public.tapino_owns_cafe(cafe_id));

-- -------------------------------------------------------------- menu items
-- Anon reads published menus only; the `cost` column is not granted to anon,
-- so a customer can never see ingredient costs even with a hand-made query.
drop policy if exists "menu_items: public read published cafe" on public.menu_items;
create policy "menu_items: public read published cafe" on public.menu_items
  for select to anon using (public.tapino_cafe_is_published(cafe_id));

drop policy if exists "menu_items: owner read" on public.menu_items;
create policy "menu_items: owner read" on public.menu_items
  for select to authenticated using (public.tapino_owns_cafe(cafe_id));

drop policy if exists "menu_items: owner insert" on public.menu_items;
create policy "menu_items: owner insert" on public.menu_items
  for insert to authenticated with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "menu_items: owner update" on public.menu_items;
create policy "menu_items: owner update" on public.menu_items
  for update to authenticated
  using (public.tapino_owns_cafe(cafe_id))
  with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "menu_items: owner delete" on public.menu_items;
create policy "menu_items: owner delete" on public.menu_items
  for delete to authenticated using (public.tapino_owns_cafe(cafe_id));

-- ----------------------------------------------------------- table requests
-- Customers (anon) may only create a request for a published cafe.
-- There is intentionally NO anon select/update/delete policy.
drop policy if exists "table_requests: public insert published cafe" on public.table_requests;
create policy "table_requests: public insert published cafe" on public.table_requests
  for insert to anon
  with check (public.tapino_cafe_is_published(cafe_id) and status = 'new');

drop policy if exists "table_requests: owner read" on public.table_requests;
create policy "table_requests: owner read" on public.table_requests
  for select to authenticated using (public.tapino_owns_cafe(cafe_id));

drop policy if exists "table_requests: owner insert" on public.table_requests;
create policy "table_requests: owner insert" on public.table_requests
  for insert to authenticated with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "table_requests: owner update" on public.table_requests;
create policy "table_requests: owner update" on public.table_requests
  for update to authenticated
  using (public.tapino_owns_cafe(cafe_id))
  with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "table_requests: owner delete" on public.table_requests;
create policy "table_requests: owner delete" on public.table_requests
  for delete to authenticated using (public.tapino_owns_cafe(cafe_id));

-- ------------------------------------------------------------------ grants
-- RLS decides which ROWS; grants decide which COLUMNS/operations exist at all.
revoke all on public.profiles, public.cafes, public.categories,
  public.menu_items, public.table_requests from anon, authenticated;

grant select, insert, update on public.profiles to authenticated;

-- anon: public cafe fields only (no owner_id).
grant select (id, name, slug, type, city, address, phone, instagram,
  wifi_password, open_time, close_time, service_rate, tax_rate, order_note,
  is_published, created_at, updated_at)
  on public.cafes to anon;
grant select, insert, update, delete on public.cafes to authenticated;

grant select (id, cafe_id, name, sort_order, created_at)
  on public.categories to anon;
grant select, insert, update, delete on public.categories to authenticated;

-- anon: public menu fields only (NO cost column).
grant select (id, cafe_id, category_id, name, description, price, popularity,
  is_available, tags, ingredients, allergens, prep_minutes, kcal, hue, icon,
  sort_order, created_at, updated_at)
  on public.menu_items to anon;
grant select, insert, update, delete on public.menu_items to authenticated;

-- anon: create requests only, cannot read them back.
grant insert (cafe_id, table_number, type, total, items, status)
  on public.table_requests to anon;
grant select, insert, update, delete on public.table_requests to authenticated;

-- Done. Next: put Project URL + anon public key into js/config.js
-- (see docs/supabase-setup.md). Never use the service_role key in the app.
