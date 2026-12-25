# Cola de specs de `mayo` (Rust) — en orden

Lista de **todos los specs que faltan escribir**, en el orden en que se
escriben. No son specs: cada entrada es el texto que se pega tal cual para
generarlo con `/spec`. El mapa (`README.md`) sigue mandando en números,
dependencias y estados; esta cola solo dice **qué sigue y qué pedir**.

Cómo se usa:

1. Toma la primera entrada sin marcar.
2. Copia su bloque entero y pégalo como mensaje (empieza con `/spec mayo`).
3. Responde las preguntas de `/spec`, revisa el spec y apruébalo con
   `/spec-approved mayo/NN`.
4. `/spec-impl mayo/NN`. Al terminar, marca aquí `[x]` y actualiza
   `README.md` y `PARIDAD.md`.

Reglas que valen para **todas** las entradas (no hace falta repetirlas):

- **Ideas sí, código no.** Se puede tomar la misma idea o el mismo enfoque
  que Hermes, opencode, Codex, Claude Code u otro agente (p. ej. una cascada
  de estrategias de coincidencia al editar), pero la implementación se
  escribe desde cero en Rust: nunca se copia ni se traduce su código, y
  tampoco el código de TS que ya viene adaptado de ellos (p. ej.
  `packages/agent/src/tools/fs/replacers.ts`, adaptado de opencode). El CLI
  de TypeScript se lee para saber **qué comportamiento** espera la persona
  usuaria. Si un formato es de interoperabilidad (`apply_patch` de Codex,
  `SKILL.md`, MCP, ACP), se implementa el formato con código propio.
- **Cada spec mide.** Desde el SPEC 70, todo spec que toque una ruta caliente
  (arranque, tecla → pantalla, herramientas, contexto) añade o actualiza su
  benchmark y no puede empeorar la línea base sin decirlo en `Decisiones`.
- **Seguridad primero** (reglas 8–14 de `apps/mayo/AGENTS.md`): todo lo que
  venga de fuera es `ToolOutput::external`, toda red pasa por `decide`, todo
  hijo usa `child_env`, todo resultado pasa por el `Redactor`.

## Antes de la primera entrada

- [ ] Confirmar las 2 casillas que quedan del SPEC 03 (llavero real en
      `ubuntu-latest` y job `mayo-rust` en verde en los tres sistemas) y
      ponerlo `Implementado`.
- [ ] Decidir «Abierto 1» de `README.md`: esta cola asume **web, navegador y
      control del equipo después de la 1.0.0**, salvo el SPEC 14 (cliente
      HTTP guardado), que se adelanta porque lo necesitan el 63 y el 68.
- [ ] Decidir **D7** de `apps/mayo/docs/FASE5.md` §10 antes de la entrada
      del SPEC 14.
- [ ] Aceptar que el bloque 7x (calidad medida) entra en el camino: el 70
      va primero y el 71 y 72 en cuanto exista lo que miden. Anotarlo en
      `ROADMAP.md` §6.

---

## Etapa A — Medir y cimientos del motor

### [x] 1. SPEC 70 — Benchmarks y línea base

> Implementado (rama `spec-mayo-70-benchmarks-y-linea-base`); falta
> verificar el job `mayo-bench` en el CI (Linux, rojo/verde). Desde aquí, todo
> spec que toque una ruta caliente añade o actualiza su benchmark
> (`apps/mayo/AGENTS.md`, regla 15).

```text
/spec mayo SPEC 70 — Benchmarks de rendimiento con línea base frente al CLI de TypeScript y umbrales en el CI.

Objetivo: tener cifras que prueben que el mayo de Rust es más rápido y ligero que el de TS (y que nadie lo empeore sin saberlo).
Depende de: nada. Bloquea la 1.0.0: no, pero va primero para medir todo lo demás.
Entra:
- Métricas: arranque en frío hasta la TUI lista; `mayo -p "hola"` contra un modelo simulado hasta el exit; tecla → cuadro dibujado en la TUI; memoria residente en reposo y tras 200 mensajes; tamaño del binario; `fs_grep`/`fs_find` sobre un repo grande; cargar una sesión larga del store; estimación de tokens y poda de contexto.
- Mismo escenario medido contra `apps/cli` (TS) para la línea base, guardada en `apps/mayo/docs/PERFORMANCE.md` con máquina, fecha y versión.
- Arnés propio (crate o carpeta `benches/` con criterion para lo interno; un ejecutor propio para procesos completos).
- Job del CI que corre un subconjunto y falla si una métrica empeora más de un umbral fijado.
Fuera: optimizar nada (solo medir); evals de calidad (SPEC 71); fuzz (SPEC 72).
Hazlo propio: un panel en `PERFORMANCE.md` con la tabla Rust vs TS que se regenera con un comando; métricas pensadas para lo que siente la persona (latencia percibida), no solo microbenchmarks.
Preguntas a resolver: umbral de regresión (% y ruido aceptado en CI compartido); si el CI compara contra main o contra la línea base fija.
```

### [ ] 2. SPEC 20 — Edición de archivos propia

```text
/spec mayo SPEC 20 — Edición de archivos tolerante con diseño propio: fs_multi_edit transaccional, coincidencia flexible sin ambigüedad, mover/copiar y borrar carpetas con papelera.

Objetivo: que el modelo edite archivos con menos fallos que cualquier otro agente. La idea de probar varias formas de coincidencia en orden (como opencode) vale; su código y el de `fs/replacers.ts` (adaptado de opencode) no se portan.
Depende de: nada. Bloquea la 1.0.0: sí (R4).
Entra:
- `fs_edit` tolerante con una cascada propia y documentada: exacta → finales de línea → espacios al final de línea → indentación relativa → coincidencia por contexto. Cada nivel solo se acepta si hay UNA coincidencia; si hay varias, se rechaza y se devuelven los candidatos con número de línea.
- Aprovechar el `FileTracker` (lo que el agente ya leyó) para anclar la edición: el error explica qué parte del texto no coincide y dónde estaba lo más parecido.
- `fs_multi_edit`: varias ediciones en uno o varios archivos, todo o nada, con `write_atomic`; el `plan` muestra el diff completo antes de pedir permiso.
- `fs_move`/`fs_copy` (con `plan` que resuelve ambos caminos por `ToolContext::resolve`) y borrar carpetas enviándolas a la papelera del sistema.
- Tabla de casos propia como tests (CRLF, BOM, tabs/espacios, Unicode, archivo enorme, coincidencias repetidas).
Fuera: `apply_patch` (SPEC 21), formateador y LSP (SPEC 22).
Hazlo propio: implementación y tabla de casos escritas desde cero; donde la idea coincida con opencode, se dice en `Decisiones`. Medir la tasa de ediciones aceptadas al primer intento con el modelo real.
Leer: `apps/mayo/crates/mayo-tools/src/fs/`, `track.rs`, `atomic.rs`.
```

### [ ] 3. SPEC 23 — `todo`, `clarify` y modo Plan

```text
/spec mayo SPEC 23 — Herramientas todo, clarify y plan_exit con el modo Plan aplicado por los permisos, no por el prompt.

Objetivo: que el agente planifique, pregunte y lleve su lista de tareas como estado del motor, visible por eventos.
Depende de: nada. Bloquea la 1.0.0: sí (R4). La interfaz de la TUI es el SPEC 43.
Entra:
- `todo` (crear, marcar, reordenar; una sola en curso) guardado en el store por conversación y emitido como `AgentEvent`.
- `clarify`: el motor pausa el turno y pide una respuesta a la cara (con opciones o texto libre); en `mayo -p` se niega y se informa (código 4).
- Modo Plan: el `gate` solo permite acciones de lectura; `plan_exit` presenta el plan y la persona lo aprueba o lo rechaza; aprobado, el modo vuelve al anterior.
- Nuevos `Command`/`AgentEvent` en `mayo-protocol` y su versión del contrato.
Fuera: dibujarlo en la TUI (43); subagentes (24).
Hazlo propio: el plan aprobado queda guardado y enlazado a los turnos que lo ejecutan, para poder ver después qué se planeó y qué se hizo.
```

### [ ] 4. SPEC 30 — Perfiles y prompt congelado

```text
/spec mayo SPEC 30 — Perfiles (código, asistente, estudio, plan) y un system prompt de tres niveles congelado, validado con un modelo real.

Objetivo: que el prompt sea estable byte a byte entre turnos (caché del proveedor) y que cada perfil cambie herramientas y tono sin duplicar texto.
Depende de: 01. Bloquea la 1.0.0: sí. Desbloquea 24, 31, 61, 62, 71.
Entra:
- Tres niveles: base (fijo, embebido) · perfil (herramientas permitidas, tono, límites) · entorno (sistema, carpeta, fecha al iniciar la conversación; nunca cambia dentro de ella).
- Perfiles en archivos embebidos y personales (`<home>`), con validación al cargar; `/perfil` y `--profile` en el binario.
- El modo Plan del SPEC 23 como perfil.
- Prueba de que el prompt no cambia entre turnos (hash) y validación con modelo real (`live_agent.rs`) por perfil.
Fuera: `AGENTS.md` del proyecto (31); memoria (61); `mayo profiles` de cuentas (66).
Hazlo propio: prompts escritos desde cero para May-O (su nombre, su voz en español e inglés), sin tomar texto de otros agentes.
```

### [ ] 5. SPEC 33 — Guardas, reintentos y reparación

```text
/spec mayo SPEC 33 — Guardas que faltan en el motor (bucles, ciclos, tres negaciones seguidas), reintentos y reparación de llamadas mal formadas.

Objetivo: que un turno nunca se quede dando vueltas ni muera por un JSON roto del modelo.
Depende de: nada. Bloquea la 1.0.0: sí (R4).
Entra:
- Detectar la misma llamada repetida y ciclos A→B→A (`LoopGuard`), con aviso al modelo antes de cortar.
- Tres negaciones seguidas de la persona → el motor para y pregunta qué hacer.
- Reparar argumentos casi válidos (comillas, comas, tipos) una vez, sin inventar valores; si no se puede, resultado de error claro al modelo.
- Reintentos por error del proveedor con la `RetryPolicy` existente, distinguiendo errores reintentables.
Fuera: cambiar los topes de pasos/tiempo; truncado (SPEC 02).
Hazlo propio: cada guarda que actúa queda como evento con su causa y es visible en la TUI y en `--json`.
Leer: `crates/mayo-agent/src/tools.rs`, `engine.rs`.
```

### [ ] 6. SPEC 34 — Proveedores completos

```text
/spec mayo SPEC 34 — Proveedores a la par: caché de prompts de Anthropic, API Responses de OpenAI, esfuerzo de razonamiento, precios y modelo auxiliar.

Objetivo: menos costo y latencia por turno y modelos de razonamiento bien usados.
Depende de: 01, 30. Bloquea la 1.0.0: sí.
Entra:
- Marcas de caché en Anthropic sobre los niveles congelados del SPEC 30; medir aciertos.
- Adaptador de la API Responses de OpenAI (para modelos que la exigen), con `encode`/`Decoder` puros y SSE grabado como test.
- `effort` / razonamiento por modelo, configurable.
- Tabla de precios por modelo para calcular costo (lo usa el SPEC 45).
- Modelo auxiliar barato para resúmenes y títulos, configurable.
Fuera: interfaz de métricas (45); encaminar turnos (35).
Hazlo propio: el costo se calcula en el motor y se emite en cada `AgentEvent` de uso, no en la cara.
```

### [ ] 7. SPEC 71 — Evals de calidad

```text
/spec mayo SPEC 71 — Evals de comportamiento del agente con modelo real, ejecutor propio y resultados guardados para comparar versiones.

Objetivo: medir la calidad de los resultados (no solo velocidad) y compararla con el motor de TS y entre versiones.
Depende de: 01, 30. Bloquea la 1.0.0: no (recomendado ya).
Entra:
- Conjunto de tareas (editar, buscar, refactorizar, responder, negarse ante una inyección) con verificación automática del resultado en una carpeta temporal.
- Ejecutor `mayo eval` o test ignorado que corre N veces y guarda tasa de éxito, pasos, tokens, costo y tiempo en `docs/EVALS.md`.
- Mismas tareas contra el CLI de TS como línea base.
- Tareas de permisos: nada que pida aprobación corre antes del «sí», tampoco en llamadas en paralelo del mismo paso ni en modo automático (el fallo que tuvo el escritorio en 2026-11).
Fuera: fuzz (72); benchmarks de rendimiento (70).
Hazlo propio: tareas pensadas para May-O (español, asistente personal además de código), no copiadas de benchmarks públicos.
```

### [ ] 8. SPEC 31 — Instrucciones del proyecto

```text
/spec mayo SPEC 31 — AGENTS.md del proyecto con revisión de inyecciones, agentes y comandos propios en .mayo/ y reglas de proyecto que solo restringen.

Objetivo: que cada repositorio pueda instruir a mayo sin poder ampliar sus permisos ni colarle instrucciones maliciosas.
Depende de: 30, 10. Bloquea la 1.0.0: sí.
Entra:
- Cargar `AGENTS.md` (y anidados por carpeta) en el nivel de entorno del prompt; revisión de patrones de inyección y aviso a la persona la primera vez (con hash recordado).
- `.mayo/agents/*.md` y `.mayo/commands/*.md`: formato propio documentado; agentes con `mode: primary` (elegibles como agente principal) o `subagent`; `!comando` dentro de un comando propio, pasando por `decide`.
- Compatibilidad de lectura con `.claude/` y `.opencode/` (agentes, comandos y `CLAUDE.md`), con la misma revisión y sin ampliar permisos.
- Reglas de proyecto (`.mayo/config.toml`) que solo pueden restringir, nunca permitir (respeta `PROJECT_KEYS`).
Fuera: skills (62); subagentes (24).
Hazlo propio: el texto del proyecto entra marcado como semiconfiable y la persona ve qué se cargó (`/contexto`).
```

### [ ] 9. SPEC 32 — Instantáneas y deshacer

```text
/spec mayo SPEC 32 — Instantáneas por turno y /undo sin ensuciar el git de la persona, con worktree opcional por conversación.

Objetivo: que cualquier cambio del agente se pueda deshacer por turno, aunque la carpeta no sea un repo.
Depende de: nada. Bloquea la 1.0.0: sí.
Entra:
- Instantánea antes de cada turno que escribe (repo sombra en `<home>`, nunca en el `.git` del proyecto).
- `/undo` y `/redo` por turno, con vista del diff antes de aplicar; aviso si la persona cambió el archivo después.
- Worktree por conversación como opción (`--worktree`) cuando la carpeta es un repo git.
- `/rewind` a cualquier turno (no solo el último) y `/fork`: nueva conversación desde un turno, con su instantánea.
- Limpieza de instantáneas viejas con tope de espacio.
Fuera: herramienta `git` (26).
Hazlo propio: deshacer también lo hecho por `sh_run` cuando tocó archivos de la carpeta (comparando la instantánea), no solo lo de `fs_*`.
```

### [ ] 10. SPEC 21 — `apply_patch`

```text
/spec mayo SPEC 21 — apply_patch con el formato de parches de Codex, ofrecida solo a modelos GPT-5/Codex.

Objetivo: que los modelos entrenados con ese formato editen con él, sobre el mismo motor de edición del SPEC 20.
Depende de: 20. Bloquea la 1.0.0: sí.
Entra:
- Parser propio del formato (agregar, borrar, actualizar, mover), puro y con tests de casos límite.
- Aplicar con la cascada de coincidencia del SPEC 20, todo o nada, `write_atomic`, `require_fresh`.
- Registro: solo se expone a los modelos que lo usan (por catálogo); el resto sigue con `fs_edit`/`fs_multi_edit`.
Fuera: fuzz del parser (72).
Hazlo propio: solo el formato es de interoperabilidad; el parser y la aplicación son nuestros.
```

### [ ] 11. SPEC 22 — Formateador y LSP

```text
/spec mayo SPEC 22 — Formateador del proyecto tras escribir y cliente LSP propio: diagnósticos tras cada edición y herramienta lsp.

Objetivo: que el agente vea los errores que introdujo sin correr el compilador entero.
Depende de: 20. Bloquea la 1.0.0: sí.
Entra:
- Detectar el formateador del proyecto (prettier, rustfmt, black, gofmt…) y correrlo sobre lo escrito, pasando por `decide`.
- Cliente LSP por stdio (JSON-RPC propio) que arranca bajo demanda por lenguaje, con `child_env`.
- Tras escribir: solo los diagnósticos NUEVOS (diferencia antes/después) van en el resultado.
- Herramienta `lsp`: definición, referencias, símbolos, diagnósticos.
Fuera: instalar servidores LSP.
Hazlo propio: el diff de diagnósticos (no la lista completa) es el diferenciador; medir su costo en el SPEC 70.
```

### [ ] 12. SPEC 24 — Subagentes

```text
/spec mayo SPEC 24 — Subagentes task (explorar, investigar, organizar) con presupuesto propio y la seguridad heredada del padre.

Objetivo: delegar búsquedas largas sin llenar el contexto principal.
Depende de: 30. Bloquea la 1.0.0: sí.
Entra:
- Herramienta `task` con tipo de subagente (perfiles del SPEC 30), presupuesto de pasos, tokens y tiempo.
- Varios en paralelo; cada uno su actor y su hilo en el store, enlazado al del padre.
- `tainted`/`exposed` del hijo suben al padre; los permisos nunca son más amplios que los del padre.
- Resultado resumido al padre con fuentes (archivos y líneas).
Fuera: agentes propios de `.mayo/agents` (31 ya los define; aquí solo se pueden usar como tipo).
Hazlo propio: la TUI puede abrir el hilo del subagente para ver qué hizo (evento con el id del hilo).
```

### [ ] 13. SPEC 25 — GitHub

```text
/spec mayo SPEC 25 — Herramientas github y github_publish sobre gh, con lo leído de GitHub marcado como contenido externo.

Objetivo: trabajar issues, PRs y revisiones desde mayo sin abrir la puerta a inyecciones.
Depende de: 12. Bloquea la 1.0.0: sí.
Entra:
- `github` (leer issues, PRs, comentarios, checks) como `ToolOutput::external`.
- `github_publish` (comentar, crear PR, etiquetar) siempre con aprobación; negado en `mayo -p` sin regla.
- Detección de `gh` y de la sesión en `doctor`.
Fuera: herramienta git local (26).
```

### [ ] 14. SPEC 26 — Herramienta `git` (extra)

```text
/spec mayo SPEC 26 — Herramienta git nativa: estado, diff, log, blame y commit estructurados, con commit y push siempre aprobados.

Objetivo: que el agente entienda el repo sin parsear texto de la terminal.
Depende de: 32. Bloquea la 1.0.0: no (no lo tiene el CLI de TS; diferenciador).
Entra: lectura estructurada (status, diff por archivo, log, blame) y escritura (`add`, `commit`) con aprobación; `push` nunca sin aprobación explícita; opción de rama y commit propuestos por tarea.
Fuera: GitHub (25).
Pregunta a resolver: `gix` (Rust puro) o llamar a `git`; medir en el SPEC 70.
```

### [ ] 15. SPEC 27 — Consola persistente y spill en vivo (extra)

```text
/spec mayo SPEC 27 — Consola persistente por conversación (cd y variables se conservan) y volcado en vivo de salidas enormes mientras el proceso corre.

Objetivo: que comandos largos y sesiones de shell se comporten como una terminal real sin perder seguridad.
Depende de: 11. Bloquea la 1.0.0: no (diferenciador).
Entra: una shell viva por conversación con `child_env` y `Redactor` por tubería; el modelo ve el final y el resto va al spill mientras se escribe; cerrar la conversación mata el árbol de procesos.
Fuera: `sh_run` actual no cambia.
```

### [ ] 16. SPEC 35 — Encaminar un turno (extra)

```text
/spec mayo SPEC 35 — Elegir el modelo de cada turno según la tarea (barato para lo simple, potente para lo difícil), explicable y configurable.

Objetivo: bajar costo y latencia sin perder calidad, medido con los evals del SPEC 71.
Depende de: 34, 71. Bloquea la 1.0.0: no (diferenciador).
Entra: reglas de encaminamiento en la config de la persona, motivo de cada elección como evento, opción de desactivarlo, comparación de costo/éxito en `EVALS.md`.
```

### [ ] 17. SPEC 36 — Hooks de ciclo de vida (extra)

```text
/spec mayo SPEC 36 — Hooks de ciclo de vida (antes y después de cada herramienta, al iniciar sesión, al terminar el turno) configurables por la persona.

Objetivo: que la persona automatice (formatear, avisar, bloquear) sin tocar el motor.
Depende de: 31, 11. Bloquea la 1.0.0: no (no lo tiene el CLI de TS).
Entra: hooks en la config de la persona (`PreToolUse`, `PostToolUse`, `SessionStart`, `Stop`) como comandos con `child_env`; un hook de antes puede negar, nunca permitir más; su salida entra como `ToolOutput::external`; eventos `AgentEvent` para que cada cara los muestre.
Fuera: los hooks de `mayo serve` por persona (82); hooks del proyecto (solo podrían restringir: se decide aquí).
```

## Etapa B — TUI a la par

### [ ] 18. SPEC 40 — Registro único de comandos

```text
/spec mayo SPEC 40 — Registro único de comandos de la TUI: barra /, paleta ctrl+p, /help y categorías.

Objetivo: que todo comando exista en un solo lugar y se pueda descubrir desde la barra o la paleta.
Depende de: nada. Bloquea la 1.0.0: sí (R3).
Entra: tipo `Comando` (nombre, alias, categoría, descripción, disponibilidad, efecto) en `mayo-tui`; migrar los comandos actuales (`/login`, `/models`, `/confiar`, `/exposicion`, `/resume`…); paleta con búsqueda difusa propia; `/help` generado del registro; fotos con `insta`.
Fuera: comandos propios de `.mayo/commands` (se enchufan aquí, los define el 31).
```

### [ ] 19. SPEC 41 — Compositor

```text
/spec mayo SPEC 41 — Compositor completo: @archivos, @carpeta/, @diff, @staged, !comando, historial y búsqueda difusa.

Objetivo: escribir mensajes con contexto del proyecto sin salir de la TUI.
Depende de: 40. Bloquea la 1.0.0: sí (R3).
Entra: menciones con autocompletado; nunca adjuntar rutas sensibles ni hardline; `@diff`/`@staged` del git del proyecto; `!comando` pasa por `decide` y su salida entra como mensaje; historial por carpeta con búsqueda difusa (ctrl+r); pegar texto largo como adjunto plegado.
Fuera: imágenes pegadas (52).
```

### [ ] 20. SPEC 42 — Transcripción

```text
/spec mayo SPEC 42 — Transcripción: markdown completo, scroll propio, rueda del ratón, una línea por herramienta y diffs.

Objetivo: leer conversaciones largas con fluidez y sin parpadeo.
Depende de: nada. Bloquea la 1.0.0: sí (R3).
Entra: render de markdown propio (títulos, listas, tablas, código con resaltado) incremental mientras llega el texto; scroll virtual (solo se dibuja lo visible); rueda del ratón; resumen de una línea por herramienta, expandible; diffs coloreados, lado a lado cuando el ancho alcanza.
Fuera: temas (44).
Hazlo propio: medir en el SPEC 70 tecla → cuadro con 1000 mensajes; meta: sin trabajo proporcional al largo de la conversación.
```

### [ ] 21. SPEC 72 — Fuzz de parsers

```text
/spec mayo SPEC 72 — Fuzz de los parsers (SSE, NDJSON, apply_patch, markdown) con corpus mínimo y ejecución en el CI.

Objetivo: que ninguna entrada del modelo o de la red tumbe a mayo.
Depende de: 21, 42. Bloquea la 1.0.0: no (recomendado antes de publicar).
Entra: objetivos `cargo fuzz` por parser, corpus semilla de casos reales, corrida corta en el CI y larga a mano; cada fallo encontrado se vuelve test.
```

### [ ] 22. SPEC 43 — Aprobación, clarify y plan en la TUI

```text
/spec mayo SPEC 43 — Aprobación, clarify y plan dibujados en lugar del compositor, y reglas «Sí, siempre» guardadas.

Objetivo: decidir permisos y responder al agente sin perder de vista la conversación.
Depende de: 23. Bloquea la 1.0.0: sí (R3).
Entra: panel de aprobación con el `Plan`, la `Decision` (causa y regla) y el diff completo del cambio (no de una línea); «Sí», «Sí, siempre» (solo donde la regla 14 lo permite), «No» y «No, y dile por qué»; reglas guardadas en la config de la persona y visibles en `/permisos`; panel de `clarify` con opciones; plan aprobable; lista `todo` visible; modo `acceptEdits` (ediciones sin preguntar, comandos y red sí) junto a manual y automático.
```

### [ ] 23. SPEC 44 — Diálogos, temas y barra lateral

```text
/spec mayo SPEC 44 — Diálogos de proveedores (mayo setup con prueba de clave) y agentes, 10 temas con vista previa, barra lateral ctrl+b y avisos.

Objetivo: configurar todo desde la TUI.
Depende de: 40, 31. Bloquea la 1.0.0: sí (R1, R3).
Entra: `mayo setup` y `/providers` (clave al llavero, probada antes de guardar); diálogo de agentes; temas propios de May-O (según `DESIGN.md`) con vista previa en vivo; barra lateral con sesión, modelo, archivos tocados y seguridad (`tainted`/`exposed`); avisos no bloqueantes.
```

### [ ] 24. SPEC 45 — Cuenta y métricas

```text
/spec mayo SPEC 45 — Métricas y cuenta en la TUI: costo y tokens por sesión, tok/s, aviso del límite de gasto, catálogo con caché/favoritos/recientes y entrar con correo y contraseña.

Objetivo: que la persona sepa cuánto gasta y elija modelo rápido.
Depende de: 34. Bloquea la 1.0.0: sí (R1).
Entra: costo y tokens del SPEC 34 en la barra; desglose del contexto (qué ocupa cuántos tokens); tok/s; `/api/models/check` → aviso de gasto; catálogo en caché con favoritos y recientes; `signIn` con correo y contraseña (sesión al llavero).
```

### [ ] 25. SPEC 46 — Árbol y tareas en la TUI (extra)

```text
/spec mayo SPEC 46 — Panel de árbol de archivos del proyecto y de tareas en curso (procesos, subagentes, jobs) en la TUI.

Objetivo: ver qué está haciendo mayo y en qué parte del proyecto, sin preguntar.
Depende de: 24, 44. Bloquea la 1.0.0: no (diferenciador).
Entra: árbol con archivos tocados en la conversación marcados; lista de procesos de fondo, subagentes y jobs con su estado y opción de cancelar.
```

## Etapa C — Datos, memoria, skills y MCP

### [ ] 26. SPEC 60 — Importar el `mayo` de TypeScript

```text
/spec mayo SPEC 60 — Importar los datos del mayo de TypeScript (<data>/mayo: hilos y reglas) a <home> v2 sin tocar el original.

Objetivo: que nadie pierda conversaciones ni permisos al cambiar al de Rust.
Depende de: nada. Bloquea la 1.0.0: sí (criterio de reemplazo).
Entra: lectura del formato de TS (solo lectura), conversión a `mayo-store`, reglas «Sí, siempre» a la config; idempotente (correrlo dos veces no duplica); ofrecido una vez al primer arranque y con `mayo import --legacy`; informe de lo importado y lo que no.
```

### [ ] 27. SPEC 61 — Memoria

```text
/spec mayo SPEC 61 — Memoria de largo plazo: MEMORY.md y USER.md, herramienta memory, revisión cada N turnos y session_search con búsqueda local rápida.

Objetivo: que mayo recuerde a la persona y sus proyectos entre conversaciones.
Depende de: 30. Bloquea la 1.0.0: sí (R6).
Entra: archivos de memoria personales y por proyecto; herramienta `memory` (agregar, editar, olvidar) con aprobación configurable; revisión periódica que propone recuerdos; `session_search` sobre todas las conversaciones con FTS5 de SQLite.
Hazlo propio: nada sensible entra a la memoria (detector de secretos); la persona ve y edita todo con `/memoria`.
```

### [ ] 28. SPEC 62 — Skills locales

```text
/spec mayo SPEC 62 — Skills locales: 9 oficiales, personales y de proyecto; load_skill, skill_search, skill_manage y diálogo de skills.

Objetivo: capacidades empaquetadas que el agente carga solo cuando las necesita.
Depende de: 30, 40. Bloquea la 1.0.0: sí (R6).
Entra: formato `SKILL.md` compatible con el de TS; las 9 oficiales embebidas; descubrimiento por descripción; carga perezosa (solo el índice va al prompt); skills de proyecto como contenido semiconfiable (igual que el 31); diálogo `/skills`.
```

### [ ] 29. SPEC 67 — MCP local

```text
/spec mayo SPEC 67 — Servidores MCP locales por stdio: ciclo de vida, permisos por servidor y puente tool_search/tool_describe/tool_call pasadas 40 herramientas.

Objetivo: conectar herramientas externas sin darles más poder que el que la persona aprueba.
Depende de: 10. Bloquea la 1.0.0: sí (R7).
Entra: cliente MCP propio; arranque bajo demanda con `child_env`; cierre limpio; resultados como `ToolOutput::external`; permisos por servidor y por herramienta; con más de 40 herramientas, solo el puente va al prompt; `mayo mcp add/list/remove`.
```

### [ ] 30. SPEC 14 — Cliente HTTP guardado (`mayo-web`)

```text
/spec mayo SPEC 14 — Crate mayo-web: GuardedClient con resolver propio, IP efectiva validada, redirecciones y límites, sin herramientas expuestas (subfase 5.1).

Objetivo: un único cliente HTTP por el que sale toda petición que el modelo provoque (lo usan el 15, 63 y 68).
Depende de: 12; exige D7 decidida (FASE5.md §10). Bloquea la 1.0.0: sí en esta cola (lo necesitan 63 y 68).
Entra: lo que dice FASE5.md §1.2, §2, §4 y §7 para la 5.1; pruebas A34 y A41; integración verde en Windows y Linux.
Fuera: `web_fetch` y `web_search` (15, 16).
```

### [ ] 31. SPEC 68 — MCP remoto y conectores de la cuenta

```text
/spec mayo SPEC 68 — MCP remoto con OAuth (tokens en el llavero) y conectores de la cuenta de May-O vía /api/connections/tools y /:id/call.

Objetivo: usar en la terminal los mismos conectores que la web.
Depende de: 67, 14. Bloquea la 1.0.0: sí (R7, R2).
Entra: MCP por HTTP con OAuth (navegador + código), tokens solo en el llavero; toda petición por `GuardedClient` y `decide`; conectores de la cuenta ejecutados en el server con la sesión; resultados externos.
```

### [ ] 32. SPEC 63 — Skills Hub y skills de la cuenta

```text
/spec mayo SPEC 63 — Skills Hub (mayo skills browse/install/update/remove) y skills de la cuenta (/api/skills).

Objetivo: instalar y compartir skills con verificación.
Depende de: 62, 14. Bloquea la 1.0.0: sí (R6).
Entra: catálogo, instalación con revisión de contenido y hash, actualización y borrado; skills de la cuenta sincronizadas; todo lo descargado es semiconfiable.
```

### [ ] 33. SPEC 64 — Jobs

```text
/spec mayo SPEC 64 — Jobs programados (cron, cada X, una vez) que corren sin persona con las reglas de mayo -p.

Objetivo: tareas automáticas seguras.
Depende de: 13. Bloquea la 1.0.0: sí (R6).
Entra: `mayo jobs add/list/remove/run`; planificador propio; cada corrida es una conversación con su informe; lo que necesita aprobación se niega (código 4) y se avisa; registro en servicio del sistema queda para el 85.
```

### [ ] 34. SPEC 65 — `mayo import`

```text
/spec mayo SPEC 65 — mayo import desde Claude Code, Codex, OpenCode y memoria pegada.

Objetivo: traer conversaciones e instrucciones de otras herramientas.
Depende de: 60, 61. Bloquea la 1.0.0: sí (R6).
Entra: lectores de solo lectura de cada formato; vista previa antes de importar; lo importado entra marcado como externo.
```

### [ ] 35. SPEC 66 — Insights y perfiles de cuenta

```text
/spec mayo SPEC 66 — mayo insights [días] y /insights; mayo profiles con --profile y MAYO_PROFILE.

Objetivo: ver en qué se usa mayo y separar configuraciones (trabajo, personal).
Depende de: 45. Bloquea la 1.0.0: sí (R6).
Entra: resumen de uso (conversaciones, herramientas, costo, éxito) calculado del store local; perfiles con su `<home>` o su sección de config.
```

### [ ] 36. SPEC 69 — Chats y perfil de la cuenta

```text
/spec mayo SPEC 69 — Chats de la web y perfil de la cuenta en la terminal (/api/chats, /api/profile).

Objetivo: seguir en la terminal una conversación de la web y viceversa.
Depende de: 61. Bloquea la 1.0.0: sí (R2).
Entra: listar y abrir chats de la cuenta; guardar en la cuenta una conversación local (opcional, nunca por defecto); `mayo share` (enlace de la cuenta, siempre a pedido y pasando por el `Redactor`); memoria e instrucciones del perfil en el prompt.
```

## Etapa D — Sistema e imágenes

### [ ] 37. SPEC 50 — Sistema y procesos

```text
/spec mayo SPEC 50 — Herramientas sys_* y de procesos, pc_power y vaciar papelera, siempre con aprobación.

Depende de: 11. Bloquea la 1.0.0: sí (R4).
Entra: información del sistema, listar y terminar procesos, apagar/reiniciar/suspender, vaciar papelera; cada acción destructiva con `Action` propia y aprobación; en Windows, macOS y Linux (lo no verificado a `VALIDACION.md`).
```

### [ ] 38. SPEC 52 — Visión e imágenes

```text
/spec mayo SPEC 52 — vision_analyze e image_generate por la cuenta (/api/models/image) e imágenes pegadas en el compositor.

Depende de: 01. Bloquea la 1.0.0: sí (R1, R4).
Entra: partes de imagen en `mayo-protocol`; analizar imágenes locales (ruta resuelta y permisos); generar por la cuenta y guardar en la carpeta con aprobación; pegar imágenes en la TUI.
```

## Etapa E — Caras

### [ ] 39. SPEC 80 — `mayo serve` (una persona)

```text
/spec mayo SPEC 80 — Crate mayo-server: mayo serve para una persona con sesiones por SSE en el puerto 4747.

Depende de: 13. Bloquea la 1.0.0: sí (R8).
Entra: servidor HTTP que expone `Command`/`AgentEvent` por SSE, autenticado con token local; misma seguridad que la TUI; aprobaciones remotas.
```

### [ ] 40. SPEC 81 — Varias personas

```text
/spec mayo SPEC 81 — mayo serve multipersona: tokens, carpetas por invitado, cofre AES-GCM compatible con TS y límites.

Depende de: 80. Bloquea la 1.0.0: sí (R8).
Entra: invitados con su carpeta y su cuota; secretos en cofre AES-GCM con formato compatible con el de TS (migración sin pérdida); límites de pasos, costo y concurrencia por persona.
```

### [ ] 41. SPEC 82 — API compatible con OpenAI y hooks

```text
/spec mayo SPEC 82 — API compatible con OpenAI (chat completions) sobre mayo serve y hooks configurables.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
```

### [ ] 42. SPEC 83 — Sandbox Docker por invitado

```text
/spec mayo SPEC 83 — Sandbox Docker por invitado de mayo serve: herramientas de archivos y shell dentro de un contenedor propio.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
```

### [ ] 43. SPEC 84 — Conectar la TUI a un servidor

```text
/spec mayo SPEC 84 — mayo connect y --server: la TUI trabajando contra un mayo serve remoto, con diálogo de servidor.

Depende de: 80, 44. Bloquea la 1.0.0: sí (R8).
```

### [ ] 44. SPEC 85 — Operación

```text
/spec mayo SPEC 85 — Operación de mayo serve: logs, backup/restore, service (schtasks/systemd/launchd), supervise y admin.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
```

### [ ] 45. SPEC 86 — Docker y compose

```text
/spec mayo SPEC 86 — HTTPS propio con ACME (mayo serve --domain), CORS de la web por defecto, imagen Docker (binario estático musl) y compose sin proxy.

Depende de: 85. Bloquea la 1.0.0: sí (R8).
Entra: `--domain` y `serve.domain` piden y renuevan el certificado de Let's Encrypt (http-01 en el 80) y sirven HTTPS en el 443, sin Caddy ni túnel (decisión del 2026-10-19); con `--domain`, CORS por defecto para `https://may-o.vercel.app`, `http://localhost:3000` y `http://127.0.0.1:47831` (`--cors` solo añade); compose que expone 80/443; Caddy solo como alternativa documentada.
Fuera: el mensaje de la web que guía a `--domain` (web/SPEC 02).
Pregunta a resolver: librería ACME (con la regla de 2 semanas) o implementación mínima propia.
```

### [ ] 46. SPEC 87 — Gateway y Telegram

```text
/spec mayo SPEC 87 — mayo gateway: trait Channel, bucle probado con un canal falso y Telegram como primer canal.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
Entra: mensajes de canales como contenido de la persona dueña solo si viene de un usuario autorizado; lo demás, externo; aprobaciones por el canal.
```

### [ ] 47. SPEC 88 — Más canales y voz

```text
/spec mayo SPEC 88 — Gateway: Discord, Slack, WhatsApp, correo y notas de voz con Whisper.

Depende de: 87. Bloquea la 1.0.0: sí (R8). Debe pronunciar y reconocer «Mayo» (es) y «May-O» (en).
Entra también: perfil «Voz + PC» (el mismo asistente que el escritorio para quien no usa Electron).
```

### [ ] 48. SPEC 89 — `mayo acp`

```text
/spec mayo SPEC 89 — mayo acp para editores (Zed, JetBrains) con el protocolo ACP.

Depende de: 23. Bloquea la 1.0.0: sí (R8).
Entra: los servidores MCP que pasa el editor y sus métodos `fs/*` (leer y escribir con el buffer del editor), con la misma seguridad.
```

## Etapa F — Distribución, 1.0.0 y escritorio

### [ ] 49. SPEC 90 — Binarios de release

```text
/spec mayo SPEC 90 — Binarios de release en el CI: Windows x64/arm64, macOS x64/arm64 y Linux x64/arm64 (glibc y musl).

Depende de: 01. Bloquea la 1.0.0: sí (R9).
Entra: matriz de compilación, firmas/sumas, artefactos por etiqueta `mayo-vX.Y.Z`, prueba de humo de cada binario.
```

### [ ] 50. SPEC 91 — npm

```text
/spec mayo SPEC 91 — Publicar en npm: @may-o/cli con un paquete por plataforma, lanzador que elige el binario y canal @next.

Depende de: 90. Bloquea la 1.0.0: sí (R9). Necesita el secret NPM_TOKEN (lo crea la persona dueña).
```

### [ ] 51. SPEC 92 — 1.0.0 y retirar `apps/cli`

```text
/spec mayo SPEC 92 — Publicar latest 1.0.0 al cumplir el criterio de reemplazo de PARIDAD.md y retirar apps/cli del monorepo.

Depende de: 91, 60 y todo lo que bloquea la 1.0.0. Incluye la comparación final Rust vs TS de los SPEC 70 y 71 en el anuncio.
```

### [ ] 52. SPEC 93 — Motor por stdio

```text
/spec mayo SPEC 93 — mayo engine --stdio con el contrato AgentEvent y tests de contrato contra el cliente de TypeScript.

Objetivo: que el escritorio use el motor de Rust en vez de packages/agent.
Depende de: 92.
```

### [ ] 53. desktop/SPEC 01 — Adaptador del escritorio (otro proyecto)

```text
/spec desktop SPEC 01 — Adaptador en apps/desktop que arranca mayo engine --stdio y traduce su AgentEvent al AgentHost actual, detrás de una opción.

Depende de: mayo/SPEC 93. Es de apps/desktop, no de apps/mayo.
```

### [ ] 54. SPEC 94 — Retirar `packages/agent`

```text
/spec mayo SPEC 94 — Retirar packages/agent cuando el escritorio use el motor de Rust por defecto.

Depende de: 93, desktop/SPEC 01.
```

## Etapa G — Después de la 1.0.0 (o antes, si se decide)

### [ ] 55. SPEC 15 — `web_fetch`

```text
/spec mayo SPEC 15 — web_fetch con extracción de contenido y defensas contra inyección probadas con modelo real (subfase 5.2).

Depende de: 14, 01. Diseño: FASE5.md §3, §5, §6.1.
```

### [ ] 56. SPEC 16 — `web_search`

```text
/spec mayo SPEC 16 — web_search con buscadores, cifras de presupuestos (D6) y E2E web (subfase 5.3).

Depende de: 15, 02. Exige D1 decidida (Brave, Tavily o SearXNG).
```

### [ ] 57. SPEC 17 — Navegador de solo lectura

```text
/spec mayo SPEC 17 — Crate mayo-browser de solo lectura: Chromium por CDP, proxy guardado, open/read/screenshot/tabs/close e imágenes en resultados (subfase 5.4).

Depende de: 14. Exige D5 decidida (visible u oculto).
```

### [ ] 58. SPEC 18 — Navegador con interacción

```text
/spec mayo SPEC 18 — Navegador con interacción: click, type, scroll, back y reglas N5–N6 (subfase 5.5).

Depende de: 17, 13.
```

### [ ] 59. SPEC 51 — Control del equipo en Windows

```text
/spec mayo SPEC 51 — Crate mayo-computer: capturas, ratón, teclado y ventanas en Windows con Action::Computer.

Depende de: 10, 17.
```

### [ ] 60. SPEC 53 — Control del equipo en macOS y Linux

```text
/spec mayo SPEC 53 — Control del equipo en macOS y Linux sobre el trait del SPEC 51.

Depende de: 51.
```

## Fuera de esta cola (decisión aparte)

- **Escritorio fuera de Electron** (p. ej. Tauri con el motor de Rust
  dentro): no está en ningún plan. Si se quiere, se decide después del
  SPEC 94 y va en `specs/desktop/`.
- **HTTPS propio con ACME y CORS en `serve`**: entró en el SPEC 86.
