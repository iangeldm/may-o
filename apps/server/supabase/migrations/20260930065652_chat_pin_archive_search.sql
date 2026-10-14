-- Fijar y archivar conversaciones. Fijada: arriba del sidebar. Archivada: fuera
-- del sidebar (se ve en Configuración → Control de datos y en el buscador).
alter table public.chats
  add column pinned_at timestamptz,
  add column archived_at timestamptz;

-- Buscar conversaciones por título o por el texto de sus mensajes. Corre con
-- los permisos de quien busca (RLS): solo ve sus propios chats.
create or replace function public.search_chats(p_query text, p_count int default 20)
returns table (
  id uuid,
  title text,
  project_id uuid,
  project_name text,
  snippet text,
  archived boolean,
  updated_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with pattern as (
    -- % y _ se buscan tal cual, no como comodines.
    select '%' || replace(replace(replace(p_query, '\', '\\'), '%', '\%'), '_', '\_') || '%' as value
  ),
  matches as (
    select distinct on (m.chat_id) m.chat_id, part ->> 'text' as snippet
    from public.messages m
    cross join lateral jsonb_array_elements(m.parts) part
    cross join pattern
    where m.user_id = auth.uid()
      and part ->> 'type' = 'text'
      and part ->> 'text' ilike pattern.value
    order by m.chat_id, m.created_at
  )
  select c.id, c.title, p.id, p.name, matches.snippet,
    c.archived_at is not null, c.updated_at
  from public.chats c
  cross join pattern
  left join matches on matches.chat_id = c.id
  left join public.projects p on p.id = c.project_id
  where c.user_id = auth.uid()
    and (c.title ilike pattern.value or matches.chat_id is not null)
  order by c.updated_at desc
  limit least(p_count, 50);
$$;
