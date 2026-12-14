-- D&D Parfums · esquema de la base (Supabase / Postgres)
-- Todos los datos viven en public.records: una fila por registro (col = colección, id, data jsonb).
-- Colecciones: products, sales, entries, expenses, invest, config.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','seller')),
  created_at timestamptz not null default now()
);

create table if not exists public.records (
  col text not null,
  id text not null,
  data jsonb not null,
  srv timestamptz not null default clock_timestamp(),
  primary key (col, id)
);
create index if not exists records_srv_idx on public.records (srv);

create or replace function public.touch_srv() returns trigger language plpgsql set search_path = '' as
$$ begin new.srv := clock_timestamp(); return new; end $$;
drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records for each row execute function public.touch_srv();

create or replace function public.app_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = (select auth.uid()) $$;

-- Guarda un registro solo si es más reciente (campo u) que el que ya hay.
create or replace function public.put_record(p_col text, p_id text, p_data jsonb) returns void language sql set search_path = '' as
$$
  insert into public.records(col, id, data) values (p_col, p_id, p_data)
  on conflict (col, id) do update set data = excluded.data
  where coalesce((public.records.data->>'u')::bigint, 0) < coalesce((excluded.data->>'u')::bigint, 0)
$$;

alter table public.profiles enable row level security;
alter table public.records enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.app_role()) = 'admin');

-- Administrador: todo. Vendedor: lee todo menos inversión; escribe solo ventas y gastos.
drop policy if exists records_select on public.records;
create policy records_select on public.records for select to authenticated
  using ((select public.app_role()) = 'admin' or ((select public.app_role()) = 'seller' and col <> 'invest'));
drop policy if exists records_insert on public.records;
create policy records_insert on public.records for insert to authenticated
  with check ((select public.app_role()) = 'admin' or ((select public.app_role()) = 'seller' and col in ('sales','expenses')));
drop policy if exists records_update on public.records;
create policy records_update on public.records for update to authenticated
  using ((select public.app_role()) = 'admin' or ((select public.app_role()) = 'seller' and col in ('sales','expenses')))
  with check ((select public.app_role()) = 'admin' or ((select public.app_role()) = 'seller' and col in ('sales','expenses')));

revoke all on function public.put_record(text, text, jsonb) from anon;
revoke all on function public.app_role() from anon;
