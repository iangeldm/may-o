-- May-O: claves de varios proveedores de IA y modelos de pago opcionales.

-- ---------------------------------------------------------------------------
-- Claves de proveedores: una fila por usuario y proveedor.
-- `base_url` solo se usa en los modelos locales (Ollama, LM Studio…).
-- ---------------------------------------------------------------------------
create table public.provider_keys (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null,
  api_key text not null default '',
  base_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.provider_keys enable row level security;

create policy "Ver mis claves" on public.provider_keys
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis claves" on public.provider_keys
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Editar mis claves" on public.provider_keys
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis claves" on public.provider_keys
  for delete to authenticated using (user_id = (select auth.uid()));

-- La clave de OpenRouter pasa del perfil a la tabla nueva.
insert into public.provider_keys (user_id, provider, api_key)
select id, 'openrouter', openrouter_key
from public.profiles
where openrouter_key is not null;

alter table public.profiles drop column openrouter_key;

-- ---------------------------------------------------------------------------
-- Perfil: ¿mostrar también los modelos de pago de OpenRouter?
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column show_paid_models boolean not null default false;

-- Los modelos ahora se guardan como "<proveedor>:<modelo>".
update public.profiles
set default_model = 'openrouter:' || default_model
where split_part(default_model, ':', 1) not in (
  'openrouter', 'openai', 'anthropic', 'google', 'groq', 'deepseek',
  'mistral', 'xai', 'ollama', 'lmstudio', 'llamacpp', 'vllm', 'localai'
);

alter table public.profiles
  alter column default_model set default 'openrouter:openrouter/free';
