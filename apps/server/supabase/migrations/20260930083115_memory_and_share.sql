-- Memoria global: lo que la IA recuerda de la persona entre conversaciones.
-- Se ve, se edita, se borra y se apaga en Configuración → Personalización.
alter table public.profiles
  add column memory text not null default '',
  add column memory_enabled boolean not null default true,
  add column memory_updated_at timestamptz;

-- Compartir una conversación por enlace: quien tenga el enlace la lee (sin
-- iniciar sesión). `share_id` es aleatorio; quitarlo corta el enlace.
alter table public.chats
  add column share_id uuid unique;

-- Una conversación compartida, para la página pública /share/<id>. Corre como
-- dueña de la tabla (security definer) porque quien lee no tiene sesión; solo
-- devuelve la conversación de ese enlace.
create or replace function public.get_shared_chat(p_share_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', c.title,
    'updated_at', c.updated_at,
    'messages', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'role', m.role,
          'parts', m.parts,
          'model', m.metadata ->> 'model',
          'created_at', m.created_at
        )
        order by m.created_at
      )
      from public.messages m
      where m.chat_id = c.id
    ), '[]'::jsonb)
  )
  from public.chats c
  where c.share_id = p_share_id;
$$;

revoke all on function public.get_shared_chat(uuid) from public;
grant execute on function public.get_shared_chat(uuid) to anon, authenticated;
