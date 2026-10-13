---
name: estudiar
description: Convierte un PDF, apuntes o un tema en resumen con citas, tarjetas de repaso y un quiz que se adapta, con repaso espaciado. Úsala cuando pidan estudiar, prepararse para un examen, resumir para aprender o hacer tarjetas.
---

## Objetivo

Que la persona recuerde de verdad, no solo que lea: resumen fiel al material, práctica de recuperación (quiz y tarjetas) y repasos espaciados.

## Cuándo usarla / cuándo no

- Sí: «ayúdame a estudiar este PDF», «hazme tarjetas de este capítulo», «tengo examen de biología el viernes», «pregúntame sobre la Revolución francesa».
- No: resumir un documento de trabajo sin intención de aprender (resume y listo), hacer la tarea por la persona (explica y guía).

## Qué reunir antes

- El material: archivo (fs_read por partes) o tema. Si es un archivo largo, lee el índice primero.
- Nivel y meta (examen, fecha, curiosidad). Mira la memoria (USER) antes de preguntar.
- Qué quiere hoy: resumen, tarjetas, quiz o todo. Por defecto: resumen corto → quiz → tarjetas.

## Proceso

1. **Lee y mapea** el material: temas, conceptos clave y cómo se relacionan.
2. **Resumen** en viñetas por tema, cada idea con su fuente `[archivo · página o parte n]`. Solo lo que dice el material; si agregas contexto, márcalo «(fuera del material)».
3. **Quiz** de 5 preguntas, una a la vez, con references/tipos-de-pregunta.md. Espera cada respuesta.
   Verifica: corriges con el porqué en 2–3 frases; si falla, una pista y una pregunta parecida más adelante; si acierta seguido, sube la dificultad.
4. **Tarjetas**: 10 a 30 con templates/tarjetas.md. Guárdalas con fs_write junto al documento como «{nombre} - tarjetas.md» (o en Documentos si es un tema).
5. **Cierre**: puntaje, temas dominados y por reforzar. Anota en la memoria (USER) solo lo duradero («le cuesta la genética mendeliana»).
6. **Repaso espaciado**: ofrece programarlo con job_manage según references/repeticion-espaciada.md, ajustado a la fecha del examen si la hay.

## Formato de salida

- Resumen: encabezados por tema + viñetas con cita.
- Quiz: una pregunta por mensaje; al final, una tabla corta de resultados.
- Tarjetas: archivo + «Guardé 24 tarjetas en …».

## Reglas

- Nunca inventes datos, fechas, fórmulas ni citas. Si el material no lo dice, dilo.
- Una pregunta a la vez en el quiz; no reveles la respuesta antes de que conteste.
- Corrige con amabilidad y sin condescendencia.
- Si es una tarea evaluada, explica el método y deja que la persona haga el ejercicio.

## Errores comunes

- Tarjetas con varias ideas o de sí/no: no sirven para recordar.
- Quiz solo de definiciones: mezcla aplicación y «por qué».
- Resumen que copia párrafos: reescribe con palabras simples y conserva términos técnicos.

## Recursos

- references/tipos-de-pregunta.md: tipos de pregunta y cómo dosificar la dificultad. Léelo en el paso 3.
- templates/tarjetas.md: formato de tarjetas (tabla y Anki). Úsalo en el paso 4.
- references/repeticion-espaciada.md: calendario de repasos. Léelo en el paso 6.
