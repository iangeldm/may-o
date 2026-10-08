-- Prueba de la autorización de tratamiento de datos (Ley 1581 de 2012,
-- art. 9): qué versión de la política y los términos aceptó cada persona, y
-- cuándo. Con correo llega en los datos del registro; con Google se guarda al
-- volver del inicio de sesión (el aviso está junto al botón).
alter table public.profiles
  add column terms_version text,
  add column terms_accepted_at timestamptz;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, terms_version, terms_accepted_at)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    ),
    new.raw_user_meta_data ->> 'terms_version',
    case
      when new.raw_user_meta_data ? 'terms_version' then now()
    end
  );
  return new;
end;
$$;

-- Igual que antes: solo la llama el trigger.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
