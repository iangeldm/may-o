-- May-O: Skills Hub en la nube. Una skill bajada de GitHub (o de una URL a un
-- SKILL.md) se guarda en `skills` como cualquier otra, con su procedencia en
-- `hub`: de dónde salió, el commit, la licencia, qué dijo la revisión, cuándo
-- se instaló y el sha256 de cada archivo. `null` = no vino del hub.

alter table public.skills
  add column if not exists hub jsonb;

alter table public.skills
  drop constraint if exists skills_hub_is_object;

alter table public.skills
  add constraint skills_hub_is_object
  check (hub is null or jsonb_typeof(hub) = 'object');
