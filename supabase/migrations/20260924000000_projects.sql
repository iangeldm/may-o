-- May-O: proyectos. Agrupan chats y comparten instrucciones, documentos
-- (con búsqueda de texto completo y, si hay clave, por significado) y una
-- memoria que conecta lo que se habla dentro.
-- Cada tabla tiene RLS: una persona solo ve y cambia sus propias filas.

create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------------------
-- Proyectos: una fila por proyecto.
-- `memory` la escribe May-O al conversar (y la persona puede editarla).
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  instructions text not null default '',
  memory text not null default '',
  memory_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_user_id_updated_at_idx on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

create policy "Ver mis proyectos" on public.projects
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis proyectos" on public.projects
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Editar mis proyectos" on public.projects
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis proyectos" on public.projects
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Chats: pueden pertenecer a un proyecto. Al borrar el proyecto, sus chats
-- quedan sueltos (no se pierden).
-- ---------------------------------------------------------------------------
alter table public.chats
  add column project_id uuid references public.projects (id) on delete set null;

create index chats_project_id_idx on public.chats (project_id);

-- ---------------------------------------------------------------------------
-- Documentos del proyecto: el archivo vive en Storage; aquí su estado.
-- ---------------------------------------------------------------------------
create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  mime text not null,
  size integer not null,
  storage_path text not null,
  status text not null default 'processing'
    check (status in ('processing', 'ready', 'error')),
  error text,
  chunk_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index project_files_project_id_idx on public.project_files (project_id, created_at);

alter table public.project_files enable row level security;

create policy "Ver mis documentos" on public.project_files
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis documentos" on public.project_files
  for insert to authenticated with check (
    user_id = (select auth.uid())
    -- …y solo dentro de un proyecto propio.
    and exists (
      select 1 from public.projects
      where projects.id = project_id and projects.user_id = (select auth.uid())
    )
  );

create policy "Editar mis documentos" on public.project_files
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis documentos" on public.project_files
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Trozos de cada documento: texto completo (siempre) y embedding (solo si la
-- persona tiene una clave con embeddings; 768 dimensiones).
-- ---------------------------------------------------------------------------
create table public.project_chunks (
  id bigint generated always as identity primary key,
  file_id uuid not null references public.project_files (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position integer not null,
  content text not null,
  fts tsvector generated always as (to_tsvector('spanish', content)) stored,
  embedding extensions.vector(768),
  embedding_model text
);

create index project_chunks_project_id_idx on public.project_chunks (project_id);
create index project_chunks_file_id_idx on public.project_chunks (file_id);
create index project_chunks_fts_idx on public.project_chunks using gin (fts);
create index project_chunks_embedding_idx on public.project_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

alter table public.project_chunks enable row level security;

create policy "Ver mis trozos" on public.project_chunks
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis trozos" on public.project_chunks
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.projects
      where projects.id = project_id and projects.user_id = (select auth.uid())
    )
  );

create policy "Borrar mis trozos" on public.project_chunks
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Búsqueda híbrida: texto completo + similitud (si llega un embedding),
-- unidas con Reciprocal Rank Fusion. `security invoker`: respeta RLS.
-- ---------------------------------------------------------------------------
create function public.match_project_chunks(
  p_project_id uuid,
  p_query text,
  p_embedding extensions.vector(768) default null,
  p_embedding_model text default null,
  p_count integer default 6
)
returns table (
  id bigint,
  file_id uuid,
  file_name text,
  "position" integer,
  content text,
  score double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  with by_text as (
    select c.id,
      row_number() over (
        order by ts_rank_cd(c.fts, websearch_to_tsquery('spanish', p_query)) desc
      ) as rank
    from public.project_chunks c
    where c.project_id = p_project_id
      and c.fts @@ websearch_to_tsquery('spanish', p_query)
    order by rank
    limit 30
  ),
  by_meaning as (
    select c.id,
      row_number() over (
        order by c.embedding operator(extensions.<=>) p_embedding
      ) as rank
    from public.project_chunks c
    where p_embedding is not null
      and c.project_id = p_project_id
      -- Solo se comparan embeddings del mismo modelo.
      and c.embedding_model = p_embedding_model
    order by c.embedding operator(extensions.<=>) p_embedding
    limit 30
  ),
  fused as (
    select coalesce(t.id, m.id) as id,
      coalesce(1.0 / (60 + t.rank), 0) + coalesce(1.0 / (60 + m.rank), 0) as score
    from by_text t
    full outer join by_meaning m on m.id = t.id
  )
  select c.id, c.file_id, f.name, c.position, c.content, fused.score
  from fused
  join public.project_chunks c on c.id = fused.id
  join public.project_files f on f.id = c.file_id
  order by fused.score desc
  limit p_count;
$$;

-- ---------------------------------------------------------------------------
-- Storage: documentos de proyectos, en <user_id>/<project_id>/…
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-files',
  'project-files',
  false,
  10485760,
  array[
    'application/pdf',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json'
  ]
);

create policy "Ver mis documentos de proyecto" on storage.objects
  for select to authenticated using (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Subir mis documentos de proyecto" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Borrar mis documentos de proyecto" on storage.objects
  for delete to authenticated using (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
