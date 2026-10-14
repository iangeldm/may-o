-- May-O: las claves de IA de la persona pasan a Supabase Vault (cifradas en
-- reposo). La tabla `provider_keys` guarda solo el id del secreto y los
-- últimos 4 caracteres para mostrarlos; la clave se lee con
-- `provider_key_secrets()` (solo las propias) y se guarda con
-- `save_provider_key()`.
--
-- Orden: aplicar esta migración y desplegar May-O Server enseguida. El server
-- anterior lee `api_key` (ahora vacía) y no podría usar las claves.

create extension if not exists supabase_vault with schema vault;

alter table public.provider_keys
  add column secret_id uuid,
  add column key_hint text not null default '';

-- ---------------------------------------------------------------------------
-- Las claves que ya existen entran al Vault.
-- ---------------------------------------------------------------------------
do $$
declare
  item record;
  new_id uuid;
begin
  for item in
    select user_id, provider, api_key
    from public.provider_keys
    where api_key <> ''
  loop
    new_id := vault.create_secret(
      item.api_key,
      'provider_key:' || item.user_id || ':' || item.provider,
      'Clave de IA de May-O'
    );
    update public.provider_keys
    set secret_id = new_id,
        key_hint = right(item.api_key, 4),
        api_key = ''
    where user_id = item.user_id and provider = item.provider;
  end loop;
end
$$;

-- Nunca más una clave en claro en la tabla (la columna se quita más adelante).
alter table public.provider_keys
  add constraint provider_keys_no_plaintext check (api_key = '');

-- ---------------------------------------------------------------------------
-- Guardar (crear o reemplazar) la clave de un proveedor.
-- Un proveedor local (Ollama, LM Studio…) puede no tener clave: solo base_url.
-- ---------------------------------------------------------------------------
create or replace function public.save_provider_key(
  p_provider text,
  p_api_key text,
  p_base_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  existing uuid;
  key text := coalesce(p_api_key, '');
begin
  if uid is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  if length(p_provider) = 0 or length(p_provider) > 40 then
    raise exception 'Proveedor no válido' using errcode = '22023';
  end if;

  select secret_id into existing
  from public.provider_keys
  where user_id = uid and provider = p_provider;

  if key <> '' then
    if existing is not null then
      perform vault.update_secret(existing, key);
    else
      existing := vault.create_secret(
        key,
        'provider_key:' || uid || ':' || p_provider,
        'Clave de IA de May-O'
      );
    end if;
  elsif existing is not null then
    delete from vault.secrets where id = existing;
    existing := null;
  end if;

  insert into public.provider_keys (
    user_id, provider, api_key, base_url, secret_id, key_hint, updated_at
  )
  values (uid, p_provider, '', p_base_url, existing, right(key, 4), now())
  on conflict (user_id, provider) do update
  set base_url = excluded.base_url,
      secret_id = excluded.secret_id,
      key_hint = excluded.key_hint,
      updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- Las claves de la persona, descifradas (solo las suyas; solo el server llama).
-- ---------------------------------------------------------------------------
create or replace function public.provider_key_secrets()
returns table (provider text, api_key text, base_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select k.provider, coalesce(s.decrypted_secret, ''), k.base_url
  from public.provider_keys k
  -- El nombre amarra el secreto a su dueño: un secret_id ajeno no se descifra.
  left join vault.decrypted_secrets s
    on s.id = k.secret_id
    and s.name = 'provider_key:' || k.user_id || ':' || k.provider
  where k.user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Al borrar una clave (o la cuenta, por cascade), su secreto también se va.
-- ---------------------------------------------------------------------------
create or replace function public.delete_provider_key_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.secret_id is not null then
    delete from vault.secrets where id = old.secret_id;
  end if;
  return old;
end;
$$;

create trigger provider_keys_delete_secret
  after delete on public.provider_keys
  for each row execute function public.delete_provider_key_secret();

revoke all on function public.save_provider_key(text, text, text) from public, anon;
revoke all on function public.provider_key_secrets() from public, anon;
revoke all on function public.delete_provider_key_secret() from public, anon, authenticated;
grant execute on function public.save_provider_key(text, text, text) to authenticated;
grant execute on function public.provider_key_secrets() to authenticated;

-- Crear y cambiar claves solo con save_provider_key (nadie elige su secret_id).
-- Leer (sin la clave) y borrar siguen con las políticas de siempre.
drop policy "Crear mis claves" on public.provider_keys;
drop policy "Editar mis claves" on public.provider_keys;
revoke insert, update on public.provider_keys from anon, authenticated;
