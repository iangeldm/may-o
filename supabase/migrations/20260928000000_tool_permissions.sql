-- May-O: permisos de herramientas. Cada conexión MCP decide cuándo pedir
-- permiso y la persona puede dejar herramientas permitidas "siempre".

-- Cuándo pide permiso una conexión antes de usar sus herramientas:
-- 'always' = siempre (aunque solo lean), 'writes' = solo las que pueden
-- cambiar algo (por defecto), 'never' = nunca (servidor de confianza).
alter table public.mcp_connections
  add column approval text not null default 'writes'
    check (approval in ('always', 'writes', 'never'));

-- Herramientas que la persona permitió "siempre" desde el chat (por su
-- nombre: "remember" o "<conexión>__<herramienta>").
create table public.tool_permissions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tool text not null check (char_length(tool) between 1 and 128),
  created_at timestamptz not null default now(),
  primary key (user_id, tool)
);

alter table public.tool_permissions enable row level security;

create policy "Ver mis permisos" on public.tool_permissions
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis permisos" on public.tool_permissions
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Borrar mis permisos" on public.tool_permissions
  for delete to authenticated using (user_id = (select auth.uid()));
