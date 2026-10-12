-- Modo Work de May-O Desktop: una conversación puede ser de chat normal o de
-- trabajo (el agente actúa en el PC). La carpeta de trabajo es una ruta del
-- equipo de la persona (solo la usa la app de escritorio).
alter table public.chats
  add column mode text not null default 'chat' check (mode in ('chat', 'work')),
  add column workspace text check (char_length(workspace) <= 1000);
