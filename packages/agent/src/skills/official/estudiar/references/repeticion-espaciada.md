# Repetición espaciada

Repasar justo antes de olvidar fija la memoria (curva del olvido de Ebbinghaus). Cada repaso exitoso alarga el siguiente intervalo.

## Calendario por defecto

| Repaso | Cuándo           | Qué hacer                                  |
| ------ | ---------------- | ------------------------------------------ |
| 1      | Al día siguiente | Quiz de 5 preguntas de lo que más costó    |
| 2      | A los 3 días     | Tarjetas completas                         |
| 3      | A los 7 días     | Quiz mixto con aplicación                  |
| 4      | A los 14 días    | Tarjetas que fallaron + 3 preguntas nuevas |
| 5      | Al mes           | Repaso general                             |

## Con fecha de examen

Reparte los repasos hacia atrás desde el examen:

- Faltan 7 días o menos: repasos a 1, 3 y el día anterior.
- Faltan 2 semanas: 1, 3, 7 y el día anterior.
- Faltan más: el calendario por defecto, y el último el día anterior.

## Cómo programarlo con job_manage

- Un trabajo por repaso (`once` con fecha y hora), en la conversación actual.
- Título: «Repaso {tema} ({n} de {total})».
- Prompt del trabajo: «Carga la skill estudiar y hazme un repaso de {tema} con el archivo {ruta}: {qué hacer según la tabla}.»
- Hora: la que la persona prefiera; si no dice, 7:00 p. m.
- Pregunta antes de crear los trabajos y di cuántos vas a programar.

## Ajustes

- Si falla mucho en un repaso, el siguiente va antes (la mitad del intervalo).
- Si acierta todo, puede saltarse uno.
