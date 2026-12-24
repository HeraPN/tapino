-- Tapino — Supabase schema with Row Level Security (open-source threat model)
-- Assume the attacker reads ALL of this code and has the public anon key.
-- Security therefore rests ONLY on Supabase Auth + RLS + column grants +
-- database constraints below — never on hiding code or keys in the frontend.
-- There is no such thing as absolute/unhackable security; see SECURITY.md.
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
  email text not null check (char_length(email) between 3 and 254),
  display_name text check (display_name is null or char_length(display_name) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------- cafes
create table if not exists public.cafes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60),
  type text not null default 'کافه' check (char_length(type) <= 40),
  city text not null default '' check (char_length(city) <= 60),
  address text not null default '' check (char_length(address) <= 200),
  phone text not null default '' check (char_length(phone) <= 32),
  instagram text not null default '' check (char_length(instagram) <= 64),
  wifi_password text not null default '' check (char_length(wifi_password) <= 64),
  open_time text not null default '08:00' check (open_time ~ '^[0-9]{2}:[0-9]{2}$'),
  close_time text not null default '23:30' check (close_time ~ '^[0-9]{2}:[0-9]{2}$'),
  service_rate numeric(5,4) not null default 0.10 check (service_rate >= 0 and service_rate <= 1),
  tax_rate numeric(5,4) not null default 0.10 check (tax_rate >= 0 and tax_rate <= 1),
  tax_on_service boolean not null default true,
  order_note text not null default '' check (char_length(order_note) <= 300),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -------------------------------------------------------------- categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (cafe_id, name),
  unique (id, cafe_id)
);

-- -------------------------------------------------------------- menu items
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  category_id uuid, -- composite FK below: category must belong to same cafe
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  price bigint not null check (price > 0 and price <= 100000000),
  -- Private: only the owning manager may read this column (see grants below).
  cost bigint not null default 0 check (cost >= 0 and cost <= 100000000),
  popularity int not null default 50 check (popularity between 0 and 100),
  is_available boolean not null default true,
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  ingredients text[] not null default '{}' check (cardinality(ingredients) <= 30),
  allergens text[] not null default '{}' check (cardinality(allergens) <= 20),
  prep_minutes int not null default 5 check (prep_minutes between 0 and 240),
  kcal int not null default 0 check (kcal between 0 and 10000),
  hue int not null default 35 check (hue between 0 and 360),
  icon text not null default 'plate' check (icon in ('cup','tea','glass','plate','burger','cake')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An item can only sit in a category of its OWN cafe.
  foreign key (category_id, cafe_id)
    references public.categories (id, cafe_id) on delete set null (category_id)
);

-- ------------------------------------------------------------------ addons
-- Addons belong to a cafe and optionally to one of its categories
-- (category_id null = offered with every item of the cafe).
create table if not exists public.addons (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 80),
  price bigint not null default 0 check (price >= 0 and price <= 100000000),
  is_available boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, cafe_id)
    references public.categories (id, cafe_id) on delete set null (category_id)
);

-- ----------------------------------------------------------- table requests
create table if not exists public.table_requests (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  table_number int not null check (table_number between 1 and 999),
  type text not null check (type in ('waiter', 'bill', 'order')),
  total bigint not null default 0 check (total >= 0 and total <= 100000000),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50 and pg_column_size(items) <= 8192),
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists cafes_owner_idx on public.cafes (owner_id);
create index if not exists categories_cafe_idx on public.categories (cafe_id, sort_order);
create index if not exists menu_items_cafe_idx on public.menu_items (cafe_id, sort_order);
create index if not exists table_requests_cafe_idx on public.table_requests (cafe_id, created_at desc);
create index if not exists table_requests_rate_idx on public.table_requests (cafe_id, table_number, created_at desc);
create index if not exists addons_cafe_idx on public.addons (cafe_id, sort_order);

-- v0.5 migrations for existing databases (idempotent).
alter table public.cafes add column if not exists tax_on_service boolean not null default true;
alter table public.table_requests add column if not exists table_code text
  check (table_code is null or char_length(table_code) between 1 and 64);
create index if not exists table_requests_rate_code_idx
  on public.table_requests (cafe_id, table_code, created_at desc);

-- menu_addons: cafe-scoped addons optionally limited to categories.
create table if not exists public.menu_addons (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  price bigint not null default 0 check (price >= 0 and price <= 100000000),
  available boolean not null default true,
  category_ids uuid[] not null default '{}' check (cardinality(category_ids) <= 50),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists menu_addons_cafe_idx on public.menu_addons (cafe_id, sort_order);
alter table public.menu_addons enable row level security;
alter table public.menu_addons force row level security;


-- Migration for databases created by an older schema.sql: add the composite
-- (category_id, cafe_id) foreign key if it is not there yet.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'menu_items_category_cafe_fk'
      and conrelid = 'public.menu_items'::regclass
  ) then
    alter table public.menu_items
      add constraint menu_items_category_cafe_fk
      foreign key (category_id, cafe_id)
      references public.categories (id, cafe_id) on delete set null (category_id);
  end if;
end $$;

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

drop trigger if exists addons_touch on public.addons;
create trigger addons_touch before update on public.addons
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
alter table public.addons enable row level security;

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

-- ------------------------------------------------------------------ addons
drop policy if exists "addons: public read published cafe" on public.addons;
create policy "addons: public read published cafe" on public.addons
  for select to anon using (public.tapino_cafe_is_published(cafe_id) and is_available = true);

drop policy if exists "addons: owner read" on public.addons;
create policy "addons: owner read" on public.addons
  for select to authenticated using (public.tapino_owns_cafe(cafe_id));

drop policy if exists "addons: owner insert" on public.addons;
create policy "addons: owner insert" on public.addons
  for insert to authenticated with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "addons: owner update" on public.addons;
create policy "addons: owner update" on public.addons
  for update to authenticated
  using (public.tapino_owns_cafe(cafe_id))
  with check (public.tapino_owns_cafe(cafe_id));

drop policy if exists "addons: owner delete" on public.addons;
create policy "addons: owner delete" on public.addons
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

-- FORCE RLS so even the table owner path cannot bypass policies.
alter table public.profiles force row level security;
alter table public.cafes force row level security;
alter table public.categories force row level security;
alter table public.menu_items force row level security;
alter table public.table_requests force row level security;
alter table public.addons force row level security;

-- ------------------------------------------------------- immutability guard
-- Ownership and the public slug can never be reassigned through the API,
-- not even by the owner (prevents cafe hijack / link swapping on NFC cards).
-- Child rows can never be moved to another cafe.
create or replace function public.tapino_guard_cafe_identity()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id or new.owner_id <> old.owner_id or new.slug <> old.slug then
    raise exception 'cafe id, owner_id and slug are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists cafes_guard_identity on public.cafes;
create trigger cafes_guard_identity before update on public.cafes
  for each row execute function public.tapino_guard_cafe_identity();

create or replace function public.tapino_guard_cafe_id()
returns trigger
language plpgsql
as $$
begin
  if new.cafe_id <> old.cafe_id then
    raise exception 'cafe_id is immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists categories_guard_cafe on public.categories;
create trigger categories_guard_cafe before update on public.categories
  for each row execute function public.tapino_guard_cafe_id();

drop trigger if exists menu_items_guard_cafe on public.menu_items;
create trigger menu_items_guard_cafe before update on public.menu_items
  for each row execute function public.tapino_guard_cafe_id();

drop trigger if exists addons_guard_cafe on public.addons;
create trigger addons_guard_cafe before update on public.addons
  for each row execute function public.tapino_guard_cafe_id();

drop trigger if exists table_requests_guard_cafe on public.table_requests;
create trigger table_requests_guard_cafe before update on public.table_requests
  for each row execute function public.tapino_guard_cafe_id();

-- Helper functions: no public execute; only the roles whose policies call them.
revoke execute on function public.tapino_owns_cafe(uuid) from public;
revoke execute on function public.tapino_cafe_is_published(uuid) from public;
grant execute on function public.tapino_owns_cafe(uuid) to authenticated;
grant execute on function public.tapino_cafe_is_published(uuid) to anon, authenticated;

-- ------------------------------------------------------------------ grants
-- RLS decides which ROWS; grants decide which COLUMNS/operations exist at all.
revoke all on public.profiles, public.cafes, public.categories,
  public.menu_items, public.table_requests, public.addons from anon, authenticated;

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

grant select (id, cafe_id, category_id, name, price, is_available, sort_order,
  created_at, updated_at)
  on public.addons to anon;
grant select, insert, update, delete on public.addons to authenticated;

-- anon: create requests only, cannot read them back. `total` is NOT granted:
-- the BEFORE INSERT trigger below computes it from real prices.
grant insert (cafe_id, table_number, table_code, type, items, status)
  on public.table_requests to anon;
grant select, insert, update, delete on public.table_requests to authenticated;

-- ------------------------------------- table request total + rate limiting
-- The client NEVER sets the amount: this trigger validates the items JSON
-- shape and recomputes total from the real menu_items/addons prices of the
-- same cafe. It also rate-limits anon spam per (cafe_id, table_number):
-- at most 5 requests per table per minute (advisory lock serializes bursts).
create or replace function public.tapino_prepare_table_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  line jsonb;
  addon jsonb;
  item_price bigint;
  addon_price bigint;
  computed bigint := 0;
  recent int;
  cafe_row public.cafes%rowtype;
begin
  select * into cafe_row from public.cafes where id = new.cafe_id;
  if cafe_row.id is null or cafe_row.is_published is not true then
    raise exception 'cafe not published' using errcode = 'P0001';
  end if;
  new.table_code := coalesce(nullif(trim(new.table_code), ''), 'table-' || new.table_number::text);
  perform pg_advisory_xact_lock(hashtext(new.cafe_id::text || ':' || new.table_code));

  -- Rate limit: same table within 30s, or more than 5 in 5 minutes.
  select count(*) into recent
  from public.table_requests
  where cafe_id = new.cafe_id and table_code = new.table_code
    and created_at > now() - interval '30 seconds';
  if recent >= 1 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  select count(*) into recent
  from public.table_requests
  where cafe_id = new.cafe_id and table_code = new.table_code
    and created_at > now() - interval '5 minutes';
  if recent >= 5 then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;

  if jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) > 50 then
    raise exception 'items must be an array of at most 50 lines';
  end if;

  for line in select * from jsonb_array_elements(new.items)
  loop
    if jsonb_typeof(line) <> 'object'
       or not (line ? 'id') or not (line ? 'qty')
       or (line ->> 'id') !~ '^[0-9a-fA-F-]{36}$'
       or jsonb_typeof(line -> 'qty') <> 'number'
       or (line ->> 'qty')::numeric <> floor((line ->> 'qty')::numeric)
       or (line ->> 'qty')::int not between 1 and 50 then
      raise exception 'invalid order line';
    end if;
    if line ? 'addons' and (jsonb_typeof(line -> 'addons') <> 'array'
       or jsonb_array_length(line -> 'addons') > 10) then
      raise exception 'invalid addons';
    end if;

    select price into item_price
    from public.menu_items
    where id = (line ->> 'id')::uuid and cafe_id = new.cafe_id and is_available = true;
    if item_price is null then
      raise exception 'item not available in this cafe';
    end if;
    computed := computed + item_price * (line ->> 'qty')::int;

    for addon in select * from jsonb_array_elements(coalesce(line -> 'addons', '[]'::jsonb))
    loop
      if jsonb_typeof(addon) <> 'object' or not (addon ? 'id')
         or (addon ->> 'id') !~ '^[0-9a-fA-F-]{36}$' then
        raise exception 'invalid addon';
      end if;
      select price into addon_price from (
        select price from public.addons
        where id = (addon ->> 'id')::uuid and cafe_id = new.cafe_id and is_available = true
        union all
        select price from public.menu_addons
        where id = (addon ->> 'id')::uuid and cafe_id = new.cafe_id and available = true
      ) a limit 1;
      if addon_price is null then
        raise exception 'addon not available in this cafe';
      end if;
      computed := computed + addon_price * (line ->> 'qty')::int;
    end loop;
  end loop;

  -- Server-side total: items + addons + cafe service/tax rates.
  computed := computed
    + round(computed * cafe_row.service_rate)
    + round((case when cafe_row.tax_on_service
                  then computed + round(computed * cafe_row.service_rate)
                  else computed end) * cafe_row.tax_rate);
  if computed > 100000000 then
    raise exception 'order total too large';
  end if;
  new.total := computed;
  new.status := 'new';
  return new;
end;
$$;

revoke execute on function public.tapino_prepare_table_request() from public;

drop trigger if exists table_requests_prepare on public.table_requests;
create trigger table_requests_prepare
  before insert on public.table_requests
  for each row execute function public.tapino_prepare_table_request();

drop policy if exists "menu_addons: public read published cafe" on public.menu_addons;
create policy "menu_addons: public read published cafe" on public.menu_addons
  for select to anon, authenticated
  using (available = true and public.tapino_cafe_is_published(cafe_id));
drop policy if exists "menu_addons: owner all" on public.menu_addons;
create policy "menu_addons: owner all" on public.menu_addons
  for all to authenticated
  using (public.tapino_owns_cafe(cafe_id))
  with check (public.tapino_owns_cafe(cafe_id));
revoke all on public.menu_addons from anon, authenticated;
grant select (id, cafe_id, name, price, available, category_ids, sort_order, created_at, updated_at)
  on public.menu_addons to anon;
grant select, insert, update, delete on public.menu_addons to authenticated;

-- Done. Next: put Project URL + anon public key into js/config.js
-- (see docs/supabase-setup.md). Never use the service_role key in the app.
