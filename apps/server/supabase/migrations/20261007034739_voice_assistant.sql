-- El asistente de voz de May-O Desktop.
--
-- voice_turns: un renglón por turno hablado (despertar → respuesta). De aquí
-- salen las métricas de Pulso: reflejo (latencias), tiempo devuelto, autonomía,
-- oído fino (falsos despertares) y ritmo. Solo las primeras palabras de lo que
-- se pidió: la conversación completa ya está en messages.
create table public.voice_turns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chat_id uuid references public.chats (id) on delete set null,
  source text not null check (source in ('wake', 'hotkey', 'followup', 'briefing', 'routine')),
  outcome text not null check (outcome in ('answered', 'no_speech', 'cancelled', 'error')),
  phrase text not null default '' check (char_length(phrase) <= 120),
  understand_ms integer check (understand_ms >= 0),
  think_ms integer check (think_ms >= 0),
  voice_ms integer check (voice_ms >= 0),
  reflex_ms integer check (reflex_ms >= 0),
  tools text[] not null default '{}' check (cardinality(tools) <= 30),
  actions_ok smallint not null default 0 check (actions_ok >= 0),
  actions_failed smallint not null default 0 check (actions_failed >= 0),
  answer_chars integer not null default 0 check (answer_chars >= 0),
  routine_id uuid,
  created_at timestamptz not null default now()
);

alter table public.voice_turns enable row level security;

create policy "Ver mis turnos de voz" on public.voice_turns
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Guardar mis turnos de voz" on public.voice_turns
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Borrar mis turnos de voz" on public.voice_turns
  for delete to authenticated using (user_id = (select auth.uid()));

create index voice_turns_user_created_idx
  on public.voice_turns (user_id, created_at);

-- voice_routines: una frase que dispara varios pasos ("modo trabajo" → abre
-- Slack, pon música, dime mis reuniones). Los pasos son JSON validado en la app.
create table public.voice_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  phrases text[] not null check (cardinality(phrases) between 1 and 10),
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.voice_routines enable row level security;

create policy "Ver mis rutinas" on public.voice_routines
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Crear mis rutinas" on public.voice_routines
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Cambiar mis rutinas" on public.voice_routines
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Borrar mis rutinas" on public.voice_routines
  for delete to authenticated using (user_id = (select auth.uid()));

alter table public.voice_turns
  add constraint voice_turns_routine_fk
  foreign key (routine_id) references public.voice_routines (id) on delete set null;
