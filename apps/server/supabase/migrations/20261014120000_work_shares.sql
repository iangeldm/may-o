-- Compartir una conversación de Work (May-O Desktop) como página de solo
-- lectura. Work vive en el equipo de la persona, no aquí: al compartir, el
-- escritorio sube una copia ya limpia (texto, razonamiento, artefactos y los
-- pasos del agente como frases, sin lo que devolvieron) y esta tabla guarda
-- esa copia. Volver a compartir la reemplaza; borrarla corta el enlace.
-- `id` es el enlace público (/share/<id>), igual que `chats.share_id`.
create table public.work_shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  thread_id text not null check (thread_id ~ '^[A-Za-z0-9-]{1,64}$'),
  title text not null check (char_length(title) between 1 and 200),
  messages jsonb not null check (jsonb_typeof(messages) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, thread_id)
);

alter table public.work_shares enable row level security;

create policy "Ver mis copias de Work" on public.work_shares
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis copias de Work" on public.work_shares
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Cambiar mis copias de Work" on public.work_shares
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis copias de Work" on public.work_shares
  for delete to authenticated using (user_id = (select auth.uid()));

-- La copia de un enlace, para la página pública /share/<id>. Como
-- get_shared_chat: corre como dueña de la tabla (quien lee no tiene sesión) y
-- solo devuelve la de ese enlace.
create or replace function public.get_shared_work(p_share_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', w.title,
    'updated_at', w.updated_at,
    'messages', w.messages
  )
  from public.work_shares w
  where w.id = p_share_id;
$$;

revoke all on function public.get_shared_work(uuid) from public;
grant execute on function public.get_shared_work(uuid) to anon, authenticated;
