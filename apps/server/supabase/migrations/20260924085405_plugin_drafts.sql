-- May-O: los plugins se crean en el marketplace como borrador privado
-- ("draft"): funcionan al instante en la cuenta de su autor y publicarlos
-- (enviarlos a revisión) es opcional. Reemplaza la página de skills sueltas.

alter table public.plugins drop constraint plugins_status_check;
alter table public.plugins
  add constraint plugins_status_check
  check (status in ('draft', 'pending', 'published', 'rejected'));

alter table public.plugins alter column status set default 'draft';

-- El autor crea sus plugins como borrador o ya en revisión.
drop policy "Publicar mis plugins" on public.plugins;
create policy "Crear mis plugins" on public.plugins
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and status in ('draft', 'pending')
    and not official
  );

-- El autor edita los suyos (quedan en borrador o en revisión); el admin decide.
drop policy "Editar mis plugins o revisar" on public.plugins;
create policy "Editar mis plugins o revisar" on public.plugins
  for update to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()))
  with check (
    (select public.is_admin())
    or (
      author_id = (select auth.uid())
      and status in ('draft', 'pending')
      and not official
    )
  );

-- Se instalan los publicados y, además, los propios (aunque sean borrador).
drop policy "Instalar plugins publicados" on public.plugin_installs;
create policy "Instalar plugins publicados o propios" on public.plugin_installs
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.plugins
      where plugins.id = plugin_id
        and (plugins.status = 'published' or plugins.author_id = (select auth.uid()))
    )
  );
