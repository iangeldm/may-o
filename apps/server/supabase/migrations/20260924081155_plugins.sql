-- May-O: marketplace de plugins. Un plugin es un manifiesto (skills y
-- servidores MCP); no ejecuta código. Cualquiera lo publica; queda
-- "pending" hasta que un administrador lo aprueba.

-- ---------------------------------------------------------------------------
-- Rol de cada persona. Solo se cambia desde el SQL Editor (o el servicio):
-- el trigger impide que alguien se haga administrador desde la app.
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column role text not null default 'user' check (role in ('user', 'admin'));

create function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.role := old.role;
  end if;
  return new;
end;
$$;

create trigger protect_profile_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ¿Quien llama es administrador? `security definer` para leer su perfil
-- desde las políticas sin depender de ellas.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Plugins: uno por slug. `official` = publicados por May-O (sin autor).
-- ---------------------------------------------------------------------------
create table public.plugins (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  author_id uuid default auth.uid() references auth.users (id) on delete cascade,
  author_name text not null default '',
  name text not null,
  description text not null,
  category text not null,
  icon text not null default 'sparkles',
  version text not null,
  manifest jsonb not null,
  status text not null default 'pending'
    check (status in ('pending', 'published', 'rejected')),
  review_note text,
  official boolean not null default false,
  installs integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index plugins_status_installs_idx on public.plugins (status, installs desc);
create index plugins_author_id_idx on public.plugins (author_id);

alter table public.plugins enable row level security;

create policy "Ver plugins publicados, los míos o todos si soy admin" on public.plugins
  for select to authenticated using (
    status = 'published'
    or author_id = (select auth.uid())
    or (select public.is_admin())
  );

-- Un autor solo crea plugins suyos, en revisión y no oficiales.
create policy "Publicar mis plugins" on public.plugins
  for insert to authenticated with check (
    author_id = (select auth.uid()) and status = 'pending' and not official
  );

-- Una versión nueva vuelve a revisión; el admin aprueba o rechaza.
create policy "Editar mis plugins o revisar" on public.plugins
  for update to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()))
  with check (
    (select public.is_admin())
    or (author_id = (select auth.uid()) and status = 'pending' and not official)
  );

create policy "Borrar mis plugins" on public.plugins
  for delete to authenticated using (
    author_id = (select auth.uid()) or (select public.is_admin())
  );

-- ---------------------------------------------------------------------------
-- Instalaciones: quién instaló qué versión. Lo instalado vive en `skills` y
-- `mcp_connections` con su `plugin_id`; al borrar el plugin se va con él.
-- ---------------------------------------------------------------------------
create table public.plugin_installs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plugin_id uuid not null references public.plugins (id) on delete cascade,
  version text not null,
  installed_at timestamptz not null default now(),
  primary key (user_id, plugin_id)
);

create index plugin_installs_plugin_id_idx on public.plugin_installs (plugin_id);

alter table public.plugin_installs enable row level security;

create policy "Ver mis instalaciones" on public.plugin_installs
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Instalar plugins publicados" on public.plugin_installs
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.plugins
      where plugins.id = plugin_id and plugins.status = 'published'
    )
  );

create policy "Desinstalar mis plugins" on public.plugin_installs
  for delete to authenticated using (user_id = (select auth.uid()));

-- El contador de instalaciones lo lleva la base de datos.
create function public.count_plugin_installs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.plugins set installs = installs + 1 where id = new.plugin_id;
  else
    update public.plugins set installs = greatest(installs - 1, 0) where id = old.plugin_id;
  end if;
  return null;
end;
$$;

revoke execute on function public.count_plugin_installs() from public, anon, authenticated;

create trigger count_plugin_installs
  after insert or delete on public.plugin_installs
  for each row execute function public.count_plugin_installs();

-- Lo que instala un plugin se borra si el plugin desaparece.
alter table public.skills
  add constraint skills_plugin_id_fkey
  foreign key (plugin_id) references public.plugins (id) on delete cascade;

alter table public.mcp_connections
  add constraint mcp_connections_plugin_id_fkey
  foreign key (plugin_id) references public.plugins (id) on delete cascade;

create index skills_plugin_id_idx on public.skills (plugin_id);
create index mcp_connections_plugin_id_idx on public.mcp_connections (plugin_id);

-- ---------------------------------------------------------------------------
-- Plugins oficiales (los mismos de plugins/examples/).
-- ---------------------------------------------------------------------------
insert into public.plugins
  (slug, author_id, author_name, name, description, category, icon, version, manifest, status, official, published_at)
values
(
  'escritura', null, 'May-O', 'Escritura',
  'Corrige textos y cambia su tono sin perder lo que quieres decir.',
  'escritura', 'pen', '1.0.0',
  '{
    "name": "Escritura", "slug": "escritura", "version": "1.0.0",
    "description": "Corrige textos y cambia su tono sin perder lo que quieres decir.",
    "category": "escritura", "icon": "pen", "mcp": [],
    "skills": [
      {
        "name": "Corregir", "command": "corregir",
        "description": "Corrige ortografía, gramática y claridad de un texto.",
        "instructions": "Corrige el texto que comparte la persona.\n- Arregla ortografía, gramática y puntuación.\n- Mejora la claridad sin cambiar el sentido ni el tono.\nResponde con el texto corregido y, debajo, una lista corta de los cambios importantes."
      },
      {
        "name": "Cambiar tono", "command": "tono",
        "description": "Reescribe un texto en el tono que pidas (formal, cercano, directo…).",
        "instructions": "Reescribe el texto en el tono que pide la persona (si no lo dice, pregúntale cuál).\n- Conserva los datos y la intención.\n- Ajusta vocabulario, largo de frases y saludo o cierre al tono pedido.\nResponde solo con el texto reescrito."
      }
    ]
  }'::jsonb,
  'published', true, now()
),
(
  'tutor-de-idiomas', null, 'May-O', 'Tutor de idiomas',
  'Practica conversación y entiende la gramática de otro idioma con un tutor paciente.',
  'idiomas', 'languages', '1.0.0',
  '{
    "name": "Tutor de idiomas", "slug": "tutor-de-idiomas", "version": "1.0.0",
    "description": "Practica conversación y entiende la gramática de otro idioma con un tutor paciente.",
    "category": "idiomas", "icon": "languages", "mcp": [],
    "skills": [
      {
        "name": "Practicar conversación", "command": "practicar",
        "description": "Conversa en el idioma que estás aprendiendo y corrige tus errores.",
        "instructions": "Actúa como tutor del idioma que la persona quiere practicar (pregúntalo si no lo dice).\n- Responde en ese idioma, con frases a su nivel.\n- Después de cada respuesta, corrige sus errores en una línea aparte, en español.\n- Termina con una pregunta para seguir la conversación."
      },
      {
        "name": "Explicar gramática", "command": "gramatica",
        "description": "Explica una regla gramatical con ejemplos y un ejercicio.",
        "instructions": "Explica la regla gramatical que pregunta la persona.\n- Primero la regla en una o dos frases.\n- Luego 3 ejemplos con traducción.\n- Termina con un ejercicio corto de 3 frases para completar."
      }
    ]
  }'::jsonb,
  'published', true, now()
),
(
  'deepwiki', null, 'May-O', 'DeepWiki',
  'Pregunta por cualquier repositorio público de GitHub y lee su documentación.',
  'programacion', 'code', '1.0.0',
  '{
    "name": "DeepWiki", "slug": "deepwiki", "version": "1.0.0",
    "description": "Pregunta por cualquier repositorio público de GitHub y lee su documentación.",
    "category": "programacion", "icon": "code",
    "mcp": [
      { "name": "DeepWiki", "url": "https://mcp.deepwiki.com/mcp", "auth": "none" }
    ],
    "skills": [
      {
        "name": "Explorar repositorio", "command": "repo",
        "description": "Explica cómo funciona un repositorio de GitHub usando DeepWiki.",
        "instructions": "La persona quiere entender un repositorio público de GitHub (formato dueño/repo).\n- Usa las herramientas de DeepWiki: primero la estructura, luego lo que haga falta.\n- Explica la arquitectura, las piezas principales y dónde empezar a leer.\n- Cita las secciones de la wiki que usaste."
      }
    ]
  }'::jsonb,
  'published', true, now()
);
