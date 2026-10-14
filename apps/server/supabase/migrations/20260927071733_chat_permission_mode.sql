-- Modo de permisos de cada conversación: "manual" (por defecto) sigue lo que
-- dice cada conexión; "auto" usa las herramientas sin preguntar.
alter table public.chats
  add column permission_mode text not null default 'manual'
  check (permission_mode in ('manual', 'auto'));
