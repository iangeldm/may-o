-- May-O: la revisión de extensiones no se puede saltar. Un autor que cambia
-- el contenido de su plugin (aunque sea directo por la API, sin el editor)
-- lo devuelve a borrador, y no puede tocar lo que solo decide May-O
-- (instalaciones, fecha de publicación, oficial). Las funciones de la base
-- (el contador de instalaciones) y los admins no pasan por esta regla.

create function public.guard_plugin_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Solo aplica a las peticiones de usuarios, no a los admins ni a las
  -- funciones `security definer` (que corren como su dueño).
  if current_user <> 'authenticated' or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.installs := 0;
    new.published_at := null;
    new.review_note := null;
    return new;
  end if;

  new.installs := old.installs;
  new.published_at := old.published_at;
  new.official := old.official;
  -- Cada cambio del autor tiene su marca: el admin aprueba solo lo que vio.
  new.updated_at := now();

  if (new.manifest, new.name, new.description, new.category, new.icon,
      new.version, new.slug)
     is distinct from
     (old.manifest, old.name, old.description, old.category, old.icon,
      old.version, old.slug)
  then
    new.status := 'draft';
    new.review_note := null;
  end if;

  return new;
end;
$$;

revoke execute on function public.guard_plugin_changes() from public, anon, authenticated;

create trigger guard_plugin_changes
  before insert or update on public.plugins
  for each row execute function public.guard_plugin_changes();
