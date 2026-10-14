-- May-O: archivos de apoyo de las skills (formato v2).
-- Cada skill puede traer guías, plantillas y ejemplos
-- ([{ "path": "references/x.md", "content": "…" }]) que la IA lee con
-- read_skill_file solo cuando el proceso lo pide. Vienen del manifiesto de la
-- extensión (skills[].files); los límites los valida la app
-- (SITE.limits.skills.maxFiles / fileLength).

alter table public.skills
  add column if not exists files jsonb not null default '[]'::jsonb;

alter table public.skills
  drop constraint if exists skills_files_is_array;

alter table public.skills
  add constraint skills_files_is_array check (jsonb_typeof(files) = 'array');
