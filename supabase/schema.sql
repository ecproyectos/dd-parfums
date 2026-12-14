-- D&D Parfums · esquema de la base (Supabase / Postgres)
-- Comparte el proyecto Supabase de Alfonsos, con tablas propias con prefijo ddp_.
-- Todos los datos viven en public.ddp_records: una fila por registro (col = colección, id, data jsonb).
-- Colecciones: products, sales, entries, expenses, invest, config.

create table if not exists public.ddp_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','seller')),
  created_at timestamptz not null default now()
);

create table if not exists public.ddp_records (
  col text not null,
  id text not null,
  data jsonb not null,
  srv timestamptz not null default clock_timestamp(),
  primary key (col, id)
);
create index if not exists ddp_records_srv_idx on public.ddp_records (srv);

create or replace function public.ddp_touch_srv() returns trigger language plpgsql set search_path = '' as
$$ begin new.srv := clock_timestamp(); return new; end $$;
drop trigger if exists ddp_records_touch on public.ddp_records;
create trigger ddp_records_touch before insert or update on public.ddp_records for each row execute function public.ddp_touch_srv();

create or replace function public.ddp_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.ddp_profiles where id = (select auth.uid()) $$;

-- Guarda un registro solo si es más reciente (campo u) que el que ya hay.
create or replace function public.ddp_put_record(p_col text, p_id text, p_data jsonb) returns void language sql set search_path = '' as
$$
  insert into public.ddp_records(col, id, data) values (p_col, p_id, p_data)
  on conflict (col, id) do update set data = excluded.data
  where coalesce((public.ddp_records.data->>'u')::bigint, 0) < coalesce((excluded.data->>'u')::bigint, 0)
$$;

alter table public.ddp_profiles enable row level security;
alter table public.ddp_records enable row level security;

drop policy if exists ddp_profiles_select on public.ddp_profiles;
create policy ddp_profiles_select on public.ddp_profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.ddp_role()) = 'admin');

-- Administrador: todo. Vendedor: lee todo menos inversión; escribe solo ventas y gastos.
drop policy if exists ddp_records_select on public.ddp_records;
create policy ddp_records_select on public.ddp_records for select to authenticated
  using ((select public.ddp_role()) = 'admin' or ((select public.ddp_role()) = 'seller' and col <> 'invest'));
drop policy if exists ddp_records_insert on public.ddp_records;
create policy ddp_records_insert on public.ddp_records for insert to authenticated
  with check ((select public.ddp_role()) = 'admin' or ((select public.ddp_role()) = 'seller' and col in ('sales','expenses')));
drop policy if exists ddp_records_update on public.ddp_records;
create policy ddp_records_update on public.ddp_records for update to authenticated
  using ((select public.ddp_role()) = 'admin' or ((select public.ddp_role()) = 'seller' and col in ('sales','expenses')))
  with check ((select public.ddp_role()) = 'admin' or ((select public.ddp_role()) = 'seller' and col in ('sales','expenses')));

revoke all on function public.ddp_put_record(text, text, jsonb) from anon;
revoke all on function public.ddp_role() from anon;

-- Tabla privada (sin acceso desde la app) con el código de configuración inicial.
create table if not exists public.ddp_private (k text primary key, v text not null);
alter table public.ddp_private enable row level security;
revoke all on table public.ddp_private from anon, authenticated;
-- insert into public.ddp_private (k, v) values ('setup_code', 'TU-CODIGO');
