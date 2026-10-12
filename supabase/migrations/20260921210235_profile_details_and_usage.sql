-- May-O: más datos del perfil, nombre de usuario y registro de uso.

-- ---------------------------------------------------------------------------
-- Perfil: cómo llamar a la persona, a qué se dedica, más sobre ella y su
-- nombre de usuario (se guarda sin "@", en minúsculas; único).
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column nickname text not null default '',
  add column occupation text not null default '',
  add column about text not null default '',
  add column username text unique
    check (username ~ '^[a-z0-9_]{3,20}$');

-- ---------------------------------------------------------------------------
-- Uso: una fila por respuesta de la IA, con sus tokens y su costo.
-- Es aparte de los mensajes: si se borra un chat, el uso se conserva.
-- ---------------------------------------------------------------------------
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  reasoning_tokens integer not null default 0,
  -- En dólares. `null` = el proveedor no informó el precio.
  cost numeric(12, 6),
  created_at timestamptz not null default now()
);

create index usage_events_user_id_idx on public.usage_events (user_id);

alter table public.usage_events enable row level security;

create policy "Ver mi uso" on public.usage_events
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Registrar mi uso" on public.usage_events
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Borrar mi uso" on public.usage_events
  for delete to authenticated using (user_id = (select auth.uid()));

-- Resumen por modelo. `security_invoker`: la vista respeta el RLS de
-- quien consulta (cada persona solo suma lo suyo).
create view public.usage_by_model
with (security_invoker = true) as
select
  user_id,
  model,
  count(*)::integer as answers,
  sum(input_tokens)::bigint as input_tokens,
  sum(output_tokens)::bigint as output_tokens,
  sum(reasoning_tokens)::bigint as reasoning_tokens,
  sum(cost) as cost,
  max(created_at) as last_used_at
from public.usage_events
group by user_id, model;
