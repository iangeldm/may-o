-- May-O: conexiones MCP con inicio de sesión (OAuth 2.1 del estándar MCP).
-- Notion, Canva, Linear, Google… se conectan pulsando "Conectar" e
-- iniciando sesión en el servicio, sin copiar claves.

-- Nuevo tipo de autenticación: 'oauth'.
alter table public.mcp_connections drop constraint mcp_connections_auth_type_check;
alter table public.mcp_connections
  add constraint mcp_connections_auth_type_check
  check (auth_type in ('none', 'bearer', 'header', 'oauth'));

-- De qué conector del catálogo viene (null si la agregó a mano).
alter table public.mcp_connections add column catalog_id text;

-- El estado de OAuth de cada conexión: el cliente registrado en el servicio,
-- los tokens, y el verificador y el `state` mientras la persona inicia sesión.
-- Solo el servidor de May-O lo lee (nunca se manda al navegador).
create table public.mcp_oauth (
  connection_id uuid primary key references public.mcp_connections (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_information jsonb,
  tokens jsonb,
  code_verifier text,
  state text unique,
  updated_at timestamptz not null default now()
);

create index mcp_oauth_user_id_idx on public.mcp_oauth (user_id);

alter table public.mcp_oauth enable row level security;

create policy "Ver mi OAuth" on public.mcp_oauth
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mi OAuth" on public.mcp_oauth
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.mcp_connections
      where mcp_connections.id = connection_id
        and mcp_connections.user_id = (select auth.uid())
    )
  );

create policy "Actualizar mi OAuth" on public.mcp_oauth
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mi OAuth" on public.mcp_oauth
  for delete to authenticated using (user_id = (select auth.uid()));
