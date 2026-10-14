# Skills y comandos con `/`

Una **skill** es una forma de trabajar que May-O recuerda: un procedimiento probado que la IA sigue paso a paso, con sus reglas y, si hace falta, guías de apoyo (criterios, plantillas, ejemplos). Por ejemplo, "revisa contratos con este checklist", "arma el informe mensual con esta plantilla" o "corrige sin cambiar mi tono".

Las skills viven dentro de **[extensiones](./extensiones.md)**. Para tener las tuyas, crea una extensión (puede tener una sola skill) en **Extensiones → Crear extensión**. Queda privada y funciona al instante en tu cuenta.

## Cómo la usa la IA (tres niveles)

1. **Índice**: en cada conversación la IA ve solo el nombre y la descripción de tus skills. Con eso decide si alguna sirve.
2. **Instrucciones**: si sirve, la carga (`load_skill`) y recibe las instrucciones completas y la lista de sus archivos de apoyo.
3. **Archivos de apoyo**: los lee de a uno (`read_skill_file`) solo cuando las instrucciones lo piden.

Así una skill puede saber mucho sin gastar contexto en cada conversación: lo largo va en archivos y solo se lee cuando hace falta.

## Cómo se escribe una skill

En el editor de la extensión, cada skill tiene:

| Campo                        | Para qué sirve                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Nombre**                   | Cómo se llama, por ejemplo "Revisar contrato".                                                          |
| **Comando**                  | Opcional. El atajo que escribes con `/`, por ejemplo `revisar-contrato`. Minúsculas, números o guiones. |
| **Qué hace y cuándo usarla** | Hasta 200 caracteres. Lo único que la IA lee para decidir: qué entrega + «Úsala cuando…».               |
| **Instrucciones**            | El procedimiento, en Markdown (hasta 8000 caracteres), con las secciones de abajo.                      |
| **Archivos de apoyo**        | Hasta 8 archivos de hasta 12 000 caracteres: `references/`, `templates/` o `examples/`.                 |

### La descripción

Fórmula: **[qué hace y qué entrega]. Úsala cuando [lo que diría la persona].**

- Bien: «Revisa un contrato cláusula por cláusula: riesgos, faltantes y qué negociar. Úsala cuando compartan un contrato o pidan revisarlo antes de firmar.»
- Mal: «Contratos.» (no dice qué ni cuándo) · «Úsala siempre.» (se dispara de más).

### Las instrucciones (formato v2)

| Sección                        | Qué lleva                                                                |
| ------------------------------ | ------------------------------------------------------------------------ |
| `## Objetivo`                  | El resultado bueno, en 1–2 frases.                                       |
| `## Cuándo usarla / cuándo no` | Ejemplos de pedidos, y qué usar si no es esta.                           |
| `## Qué reunir antes`          | Datos que hacen falta y qué preguntar (solo lo que cambia el resultado). |
| `## Proceso`                   | Pasos numerados, concretos, con **Verifica:** donde importa comprobar.   |
| `## Formato de salida`         | Cómo se entrega (plantilla, largo, tablas).                              |
| `## Reglas`                    | Lo que nunca se hace, límites, seguridad, cuándo detenerse y preguntar.  |
| `## Errores comunes`           | Lo que suele salir mal y cómo evitarlo.                                  |
| `## Recursos`                  | Cada archivo de apoyo con su ruta exacta y **en qué paso** leerlo.       |

`Proceso`, `Formato de salida` y `Reglas` son las imprescindibles. El editor muestra sugerencias («Para que la IA la siga mejor») si falta alguna, si la descripción no dice cuándo usarla o si un archivo no está citado en las instrucciones.

### Los archivos de apoyo

| Carpeta       | Para                                                  | Ejemplo                             |
| ------------- | ----------------------------------------------------- | ----------------------------------- |
| `references/` | Conocimiento: criterios, checklists, tablas, fórmulas | `references/checklist-seguridad.md` |
| `templates/`  | La forma exacta de la respuesta                       | `templates/informe.md`              |
| `examples/`   | Un caso resuelto, de la entrada a la salida           | `examples/revision.md`              |

Nombres en minúsculas, con guiones, y extensión `.md`, `.txt`, `.csv`, `.json` o `.yaml`. En el YAML de la extensión (pestaña **Código**) se escriben así:

```yaml
skills:
  - name: Revisar código
    command: revisar-codigo
    description: "Revisa código como un senior: bugs, seguridad y tests. Úsala cuando pidan revisar código o un PR."
    instructions: |
      ## Proceso
      1. Revisa la seguridad con references/checklist-seguridad.md.
      …
    files:
      - path: references/checklist-seguridad.md
        content: |
          # Checklist de seguridad
          - Inyección SQL: …
```

### Consejos

- **Una skill, un trabajo.** Si hace dos cosas distintas, son dos skills.
- **Imperativo y concreto**: «Ordena por fecha de modificación», no «sería bueno ordenar».
- **Cada paso importante con su verificación**: así la IA no da por hecho lo que no comprobó.
- **Lo largo, a archivos**: tablas, listas de criterios, plantillas y ejemplos de más de ~15 líneas.
- **Más libertad para lo creativo, pasos exactos para lo delicado** (enviar, borrar, pagar).
- Las extensiones oficiales (Ingeniería, Legal, Finanzas…) siguen este formato: ábrelas como modelo.

## Dos formas de usarla

### 1. Con su comando

En el cuadro de texto del chat escribe `/`. Aparece un menú con los comandos de tus extensiones:

- Sigue escribiendo para filtrar (`/res` muestra `/resumen`).
- Muévete con las **flechas** y elige con **Enter** o **Tab**. **Escape** cierra el menú.
- Escribe tu mensaje después del comando: `/resumen` y pega el texto.

Bajo el cuadro verás "Usará la skill …". Ese mensaje sigue la skill completa, sin importar el modelo que uses (los archivos de apoyo solo se leen con modelos que usan herramientas).

### 2. Sin comando: la IA decide

Las skills de tus extensiones están disponibles en todas tus conversaciones. May-O ve la lista (nombre y descripción) y, si una sirve para lo que pides, la carga sola. En la respuesta verás **"Cargó la skill …"** y, si lee una guía, **"Leyó references/…"**.

Esto solo pasa con los modelos que **usan herramientas** (el selector de modelos lo indica). Con los demás, usa el comando.

## Skills en un proyecto

En la página de un proyecto, la tarjeta **Skills** te deja marcar las que siempre deben estar disponibles en sus conversaciones. Útil para skills muy específicas ("normas APA" solo en tu tesis).

## Skills locales del escritorio (Work)

En May-O Desktop, el agente de Work también tiene skills locales con el mismo formato (una carpeta con `SKILL.md` y `references/`, `templates/`, `examples/`):

- **Oficiales**: vienen con la app (ordenar carpetas, fotos y documentos, correo y agenda, investigar, estudiar, dictar, qué estaba haciendo, mantenimiento del PC y crear skill).
- **Personales**: las crea el agente cuando un procedimiento funcionó (te pide permiso) o las escribes tú, en la carpeta de datos de Work (`skills/<nombre>/SKILL.md`). Las que creó el agente y nadie usa en 30 días se archivan solas (nunca se borran).
- **Del proyecto**: `<carpeta>/.mayo/skills/<nombre>/SKILL.md`, para compartirlas con el repositorio. Se revisan contra instrucciones peligrosas antes de usarse.

Si dos skills se llaman igual, gana la más cercana: proyecto, luego personal, luego la de tu cuenta y por último la oficial.

## Preguntas frecuentes

**¿Puedo repetir un comando?** No dentro de una misma extensión. Si instalas una extensión con un comando que ya usabas, su skill se instala sin comando.

**Escribí `/` y no sale nada.** Solo aparecen las skills que tienen comando, de extensiones instaladas o tuyas (privadas o publicadas). Si desactivaste la extensión, actívala en su página.

**¿Los archivos de apoyo se envían siempre?** No. Solo se leen cuando la IA los necesita, uno a la vez.
