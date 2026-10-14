-- May-O: perfiles de usuario, chats guardados y adjuntos.
-- Cada tabla tiene RLS: una persona solo ve y cambia sus propias filas.

-- ---------------------------------------------------------------------------
-- Perfiles: datos y configuración de cada usuario (1 fila por usuario).
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  openrouter_key text,
  system_prompt text not null default '',
  default_model text not null default 'openrouter/free',
  default_effort text not null default 'medium'
    check (default_effort in ('low', 'medium', 'high')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Ver mi perfil" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "Editar mi perfil" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Al registrarse (correo o Google) se crea su perfil con el nombre.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Chats: una fila por conversación.
-- ---------------------------------------------------------------------------
create table public.chats (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default 'Nueva conversación',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index chats_user_id_updated_at_idx on public.chats (user_id, updated_at desc);

alter table public.chats enable row level security;

create policy "Ver mis chats" on public.chats
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis chats" on public.chats
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Editar mis chats" on public.chats
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis chats" on public.chats
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Mensajes: los mensajes de cada chat (formato UIMessage del AI SDK).
-- ---------------------------------------------------------------------------
create table public.messages (
  id text primary key,
  chat_id uuid not null references public.chats (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  parts jsonb not null default '[]',
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index messages_chat_id_created_at_idx on public.messages (chat_id, created_at);
create index messages_user_id_idx on public.messages (user_id);

alter table public.messages enable row level security;

create policy "Ver mis mensajes" on public.messages
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis mensajes" on public.messages
  for insert to authenticated with check (
    user_id = (select auth.uid())
    -- …y solo dentro de un chat propio.
    and exists (
      select 1 from public.chats
      where chats.id = chat_id and chats.user_id = (select auth.uid())
    )
  );

create policy "Borrar mis mensajes" on public.messages
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage: imágenes y PDF adjuntos, en la carpeta <user_id>/<chat_id>/…
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5242880, array['image/*', 'application/pdf']);

create policy "Ver mis adjuntos" on storage.objects
  for select to authenticated using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Subir mis adjuntos" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Borrar mis adjuntos" on storage.objects
  for delete to authenticated using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- El trigger se ejecuta solo; nadie debe poder llamarlo por la API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
