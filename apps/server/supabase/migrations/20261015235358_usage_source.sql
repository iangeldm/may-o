-- May-O: de dónde viene cada fila de uso. `chat` = lo que responde May-O
-- Server (chat, batalla, títulos); `work` = lo que el escritorio manda por
-- POST /api/usage (Work, la voz y sus tareas). Las filas de antes quedan como
-- `chat`: no hay forma de saber cuáles eran de Work.

alter table public.usage_events
  add column if not exists source text not null default 'chat';

alter table public.usage_events
  drop constraint if exists usage_events_source_check;

alter table public.usage_events
  add constraint usage_events_source_check check (source in ('chat', 'work'));

-- Resumen por origen (Configuración → Uso → May-O Work). `security_invoker`:
-- cada persona solo suma lo suyo.
create or replace view public.usage_by_source
with (security_invoker = true) as
select
  user_id,
  source,
  count(*)::integer as answers,
  sum(input_tokens)::bigint as input_tokens,
  sum(output_tokens)::bigint as output_tokens,
  sum(reasoning_tokens)::bigint as reasoning_tokens,
  sum(cost) as cost,
  max(created_at) as last_used_at
from public.usage_events
group by user_id, source;
