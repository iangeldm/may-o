-- Work y la voz de May-O Desktop se guardan en el equipo de la persona
-- (<userData>/work), no aquí: las conversaciones de Work tienen su propio
-- espacio con proyectos locales y los turnos de voz (Pulso) también son
-- locales. Se quita lo que agregaron 20261008 (voice_turns) y 20261009
-- (chats.mode y chats.workspace). voice_routines se queda: son ajustes de la
-- cuenta.
drop table if exists public.voice_turns;

alter table public.chats
  drop column if exists mode,
  drop column if exists workspace;
