---
name: crear-skill
description: Convierte un procedimiento que funcionó en una skill personal reutilizable, con descripción que se dispara bien, proceso verificable y guías de apoyo. Úsala cuando pidan crear, guardar o mejorar una skill, o «recuerda cómo hicimos esto».
---

## Objetivo

Una skill que otra conversación, sin este contexto, pueda seguir y obtener el mismo buen resultado. Ni un apunte vago ni un manual de 20 páginas.

## Cuándo usarla / cuándo no

- Sí: «guarda esto como skill», «la próxima vez hazlo igual», «mejora la skill de facturas», después de un procedimiento de varios pasos que salió bien.
- No: un dato suelto o una preferencia («prefiere respuestas cortas» va a memory), una tarea de una sola vez, algo que ya cubre otra skill (corrígela en vez de crear otra: búscala con skill_search).

## Qué reunir antes

- El procedimiento real que funcionó: pasos, herramientas, decisiones y lo que salió mal y se corrigió (sale de esta conversación).
- Cuándo se va a usar: qué frases diría la persona para pedirlo.
- Si ya existe una parecida: skill_search y load_skill. Si existe, corrígela con `patch`.

## Proceso

1. **Nombre**: corto, en minúsculas con guiones, describe la tarea («informe-ventas-mensual»), no la herramienta.
2. **Descripción** (máx. 200 caracteres) con references/guia-de-autoria.md: qué hace + «Úsala cuando…» con las palabras que usaría la persona.
3. **Cuerpo** con las secciones estándar de la guía: Objetivo, Cuándo usarla / cuándo no, Qué reunir antes, Proceso, Formato de salida, Reglas, Errores comunes, Recursos.
   Verifica: cada paso del proceso dice cómo se comprueba que salió bien.
4. **Mueve el conocimiento largo a archivos**: tablas, listas de criterios, plantillas o ejemplos de más de ~15 líneas van a `references/`, `templates/` o `examples/`, y el cuerpo dice cuándo leer cada uno.
5. **Muestra** a la persona el nombre, la descripción y un resumen de los pasos. Ajusta lo que pida.
6. **Guarda** con skill_manage: primero `create` (o `patch`) con el cuerpo, luego un `write_file` por archivo.
7. **Revisa los avisos** que devuelve skill_manage (calidad) y corrígelos con `patch`.
8. **Prueba mental**: relee la skill como si no supieras nada de esta conversación. Si un paso depende de algo que solo está aquí (un nombre de archivo de hoy, una fecha), generalízalo.

## Formato de salida

Antes de guardar: nombre, descripción y los pasos en una lista corta. Después: «Guardé la skill «x» con 2 guías. La uso cuando pidas …».

## Reglas

- Una skill = un trabajo. Si tiene dos trabajos distintos, son dos skills.
- Instrucciones en imperativo y concretas («Ordena por fecha de modificación»), no deseos («Sería bueno ordenar»).
- Nada de secretos, contraseñas, tokens ni datos personales en la skill.
- Nada que ordene saltarse permisos, ocultar algo a la persona o enviar datos a terceros: no se guarda.
- Cuerpo de máximo ~8000 caracteres; lo demás en archivos.

## Errores comunes

- Descripción genérica («Ayuda con documentos»): nunca se dispara o se dispara siempre.
- Pasos sin verificación: el modelo cree que terminó y no lo comprobó.
- Copiar la conversación en la skill: escribe el método, no la historia.
- Crear una skill nueva cada vez en lugar de mejorar la existente.

## Recursos

- references/guia-de-autoria.md: reglas de nombre, descripción, secciones y archivos. Léelo en el paso 2.
- examples/skill-buena.md: una skill completa bien hecha para imitar la forma. Léelo antes del paso 3 si dudas del nivel de detalle.
