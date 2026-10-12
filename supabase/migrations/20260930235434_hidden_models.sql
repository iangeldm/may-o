-- Modelos visibles: cada persona oculta los modelos que no usa (Configuración
-- → Modelos). Se guardan solo los ocultos, así los modelos nuevos aparecen
-- solos. `hide_models_in_battle`: el filtro vale también en la batalla (por
-- defecto, solo en el chat y los proyectos). Es una preferencia de la
-- interfaz: el servidor no bloquea un modelo oculto.
alter table public.profiles
  add column hidden_models text[] not null default '{}',
  add column hide_models_in_battle boolean not null default false;
