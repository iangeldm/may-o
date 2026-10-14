-- Límites de gasto: cuánto puede gastar cada persona al mes con sus claves,
-- en total ('all') o con un proveedor ('openai', 'anthropic'…). Al 80% el
-- chat avisa; al 100% deja de responder con esos modelos hasta el mes
-- siguiente (los modelos gratis siguen funcionando).
create table public.spend_limits (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scope text not null check (scope ~ '^[a-z]{2,20}$'),
  -- En dólares.
  amount numeric(10, 2) not null check (amount > 0 and amount <= 100000),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);

alter table public.spend_limits enable row level security;

create policy "Ver mis límites" on public.spend_limits
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis límites" on public.spend_limits
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Cambiar mis límites" on public.spend_limits
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis límites" on public.spend_limits
  for delete to authenticated using (user_id = (select auth.uid()));

-- Lo gastado por modelo desde una fecha (el inicio del mes). Security invoker:
-- respeta el RLS de usage_events, cada persona solo suma lo suyo.
create or replace function public.spend_by_model(p_since timestamptz)
returns table (model text, cost numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.model, coalesce(sum(e.cost), 0) as cost
  from public.usage_events e
  where e.user_id = (select auth.uid()) and e.created_at >= p_since
  group by e.model;
$$;

revoke all on function public.spend_by_model(timestamptz) from public;
grant execute on function public.spend_by_model(timestamptz) to authenticated;

-- Sumar el mes de una persona sin recorrer todo su historial.
create index usage_events_user_created_idx
  on public.usage_events (user_id, created_at);
