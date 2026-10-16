-- Entrar a `mayo` (la terminal) con el navegador, con un código de
-- dispositivo (como `gh auth login`): sirve también por SSH o en un VPS.
--
--   1. La terminal pide un código (create_cli_login): guarda el hash de su
--      `device_code` secreto y muestra el `user_code` (ABCD-EFGH).
--   2. En la web, la persona abre /cli?code=…, ve qué equipo lo pide y entra
--      otra vez (Google o contraseña). Esa sesión NUEVA es solo de la terminal:
--      la de la web no se toca. approve_cli_login la guarda en el Vault.
--   3. La terminal pregunta con su `device_code` (take_cli_login) y recibe la
--      sesión una sola vez; la fila y el secreto se borran en ese momento.
--
-- Nadie lee la tabla directo (RLS sin políticas): todo pasa por estas
-- funciones. Los pedidos duran 10 minutos.
create table public.cli_logins (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null unique check (device_hash ~ '^[0-9a-f]{64}$'),
  user_code text not null unique check (user_code ~ '^[A-Z2-9]{4}-[A-Z2-9]{4}$'),
  label text not null default '' check (char_length(label) <= 80),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'denied')),
  user_id uuid references auth.users (id) on delete cascade,
  secret_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);

alter table public.cli_logins enable row level security;

-- ---------------------------------------------------------------------------
-- Borra los vencidos (y su secreto). Lo llaman las demás funciones.
-- ---------------------------------------------------------------------------
create or replace function public.prune_cli_logins()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets
  where id in (
    select secret_id from public.cli_logins
    where expires_at < now() and secret_id is not null
  );
  delete from public.cli_logins where expires_at < now();
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. La terminal pide un código (sin sesión).
-- ---------------------------------------------------------------------------
create or replace function public.create_cli_login(
  p_device_hash text,
  p_user_code text,
  p_label text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.prune_cli_logins();
  insert into public.cli_logins (device_hash, user_code, label)
  values (p_device_hash, p_user_code, left(coalesce(p_label, ''), 80));
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que la web muestra antes de autorizar: qué equipo y cuándo.
-- ---------------------------------------------------------------------------
create or replace function public.peek_cli_login(p_user_code text)
returns table (label text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.label, c.created_at
  from public.cli_logins c
  where c.user_code = p_user_code
    and c.status = 'pending'
    and c.expires_at > now();
$$;

-- ---------------------------------------------------------------------------
-- 2. Autorizar con la sesión nueva (quien llama es la dueña de esa sesión).
-- Devuelve false si el código no existe, venció o ya se usó.
-- ---------------------------------------------------------------------------
create or replace function public.approve_cli_login(
  p_user_code text,
  p_session text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  row_id uuid;
begin
  if uid is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  if length(p_session) > 8000 then
    raise exception 'Sesión no válida' using errcode = '22023';
  end if;

  select id into row_id
  from public.cli_logins
  where user_code = p_user_code
    and status = 'pending'
    and expires_at > now()
  for update;
  if row_id is null then
    return false;
  end if;

  update public.cli_logins
  set status = 'approved',
      user_id = uid,
      secret_id = vault.create_secret(
        p_session,
        'cli_login:' || row_id,
        'Sesión de mayo (terminal) por entregar'
      )
  where id = row_id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- La persona dijo que no (o no fue ella quien lo pidió).
-- ---------------------------------------------------------------------------
create or replace function public.deny_cli_login(p_user_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  update public.cli_logins
  set status = 'denied'
  where user_code = p_user_code and status = 'pending' and expires_at > now();
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. La terminal pregunta. status: pending | denied | expired | approved
-- (con la sesión, que se entrega una sola vez).
-- ---------------------------------------------------------------------------
create or replace function public.take_cli_login(p_device_hash text)
returns table (status text, session text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.cli_logins%rowtype;
  secret text;
begin
  select * into item
  from public.cli_logins
  where device_hash = p_device_hash
  for update;

  if item.id is null or item.expires_at < now() then
    perform public.prune_cli_logins();
    return query select 'expired'::text, null::text;
    return;
  end if;
  if item.status = 'pending' then
    return query select 'pending'::text, null::text;
    return;
  end if;
  if item.status = 'denied' then
    delete from public.cli_logins where id = item.id;
    return query select 'denied'::text, null::text;
    return;
  end if;

  select s.decrypted_secret into secret
  from vault.decrypted_secrets s
  where s.id = item.secret_id and s.name = 'cli_login:' || item.id;
  delete from vault.secrets where id = item.secret_id;
  delete from public.cli_logins where id = item.id;
  return query select 'approved'::text, secret;
end;
$$;

revoke all on function public.prune_cli_logins() from public, anon, authenticated;
revoke all on function public.create_cli_login(text, text, text) from public;
revoke all on function public.peek_cli_login(text) from public;
revoke all on function public.approve_cli_login(text, text) from public, anon;
revoke all on function public.deny_cli_login(text) from public, anon;
revoke all on function public.take_cli_login(text) from public;
grant execute on function public.create_cli_login(text, text, text) to anon, authenticated;
grant execute on function public.peek_cli_login(text) to anon, authenticated;
grant execute on function public.approve_cli_login(text, text) to authenticated;
grant execute on function public.deny_cli_login(text) to authenticated;
grant execute on function public.take_cli_login(text) to anon, authenticated;
