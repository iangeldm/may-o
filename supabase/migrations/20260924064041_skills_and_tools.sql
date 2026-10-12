-- May-O: skills (instrucciones reutilizables, con comando "/" opcional),
-- skills por proyecto y conexiones a servidores MCP (herramientas).
-- Cada tabla tiene RLS: una persona solo ve y cambia sus propias filas.

-- ---------------------------------------------------------------------------
-- Skills: una fila por skill. `enabled` = disponible en todas las
-- conversaciones; `command` = atajo "/comando" (sin la barra).
-- `plugin_id` lo llena el marketplace (fase 3) al instalar un plugin.
-- ---------------------------------------------------------------------------
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  instructions text not null,
  command text check (command ~ '^[a-z0-9-]{2,24}$'),
  enabled boolean not null default true,
  plugin_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, command)
);

create index skills_user_id_idx on public.skills (user_id, name);

alter table public.skills enable row level security;

create policy "Ver mis skills" on public.skills
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis skills" on public.skills
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Editar mis skills" on public.skills
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis skills" on public.skills
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Skills de cada proyecto: siempre disponibles en sus conversaciones.
-- ---------------------------------------------------------------------------
create table public.project_skills (
  project_id uuid not null references public.projects (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (project_id, skill_id)
);

create index project_skills_skill_id_idx on public.project_skills (skill_id);
create index project_skills_user_id_idx on public.project_skills (user_id);

alter table public.project_skills enable row level security;

create policy "Ver mis skills de proyecto" on public.project_skills
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis skills de proyecto" on public.project_skills
  for insert to authenticated with check (
    user_id = (select auth.uid())
    -- …solo con un proyecto y una skill propios.
    and exists (
      select 1 from public.projects
      where projects.id = project_id and projects.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.skills
      where skills.id = skill_id and skills.user_id = (select auth.uid())
    )
  );

create policy "Borrar mis skills de proyecto" on public.project_skills
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Conexiones MCP: un servidor remoto (HTTP) por fila. `secret` es la clave
-- (como las de proveedores: solo el servidor la lee). `tools` guarda lo que
-- el servidor ofreció la última vez que se probó.
-- ---------------------------------------------------------------------------
create table public.mcp_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  url text not null,
  auth_type text not null default 'none'
    check (auth_type in ('none', 'bearer', 'header')),
  header_name text,
  secret text not null default '',
  enabled boolean not null default true,
  plugin_id uuid,
  tools jsonb not null default '[]',
  last_error text,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index mcp_connections_user_id_idx on public.mcp_connections (user_id, created_at);

alter table public.mcp_connections enable row level security;

create policy "Ver mis conexiones" on public.mcp_connections
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis conexiones" on public.mcp_connections
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Editar mis conexiones" on public.mcp_connections
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis conexiones" on public.mcp_connections
  for delete to authenticated using (user_id = (select auth.uid()));
