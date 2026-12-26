# Specs

Un spec es una función grande definida antes de programarse: qué entra, qué
no, los pasos y los criterios de aceptación que se verifican al terminar.
Todos viven en esta carpeta, `specs/NN-slug.md`, con una sola numeración para
el monorepo. El formato está en la sección «Specs» del `AGENTS.md` de la raíz.

Lo que falta escribir, con su orden, su prompt y su estado, está en
[`docs/SPEC-PLAN.md`](../docs/SPEC-PLAN.md).

## Escritos

| SPEC                                    | Proyecto    | Qué                                                                  |
| --------------------------------------- | ----------- | -------------------------------------------------------------------- |
| [01](01-cerrar-fase-4.md)               | `apps/mayo` | Cerrar la fase 4 con un modelo real                                  |
| [02](02-respuestas-truncadas.md)        | `apps/mayo` | Respuestas truncadas por el tope de salida                           |
| [03](03-cerrar-fase-4-de-verdad.md)     | `apps/mayo` | Cerrar la fase 4 de verdad                                           |
| [10](10-estado-de-seguridad.md)         | `apps/mayo` | Estado de seguridad y contenido externo (5.0, parte 1)               |
| [11](11-secretos-y-entorno-de-hijos.md) | `apps/mayo` | Secretos y entorno de los procesos hijos (5.0, parte 2)              |
| [12](12-reglas-de-red.md)               | `apps/mayo` | Reglas de red N0–N6 y decisión estructurada (5.0, parte 3)           |
| [13](13-modo-sin-persona.md)            | `apps/mayo` | Modo sin persona: negaciones y código 4 (5.0, parte 4)               |
| [70](70-benchmarks-y-linea-base.md)     | `apps/mayo` | Benchmarks de rendimiento con línea base frente al CLI de TypeScript |

El diseño que implementan está en
[`apps/mayo/docs/SEGURIDAD.md`](../apps/mayo/docs/SEGURIDAD.md) y
[`apps/mayo/docs/TRUNCADO.md`](../apps/mayo/docs/TRUNCADO.md); lo verificado,
en [`apps/mayo/docs/VALIDACION.md`](../apps/mayo/docs/VALIDACION.md).

## Números

- **01–94:** `apps/mayo`, por bloques (abajo).
- **95–113:** el resto de proyectos. Hasta el 2026-12-26 cada uno tenía su
  propia numeración; estas son las equivalencias:

| Antes                       | Ahora     |
| --------------------------- | --------- |
| `desktop/01`                | 95        |
| `server/01`, `server/02`    | 96, 97    |
| `web/01` a `web/04`         | 98 a 101  |
| `desktop/02` a `desktop/10` | 102 a 110 |
| `mobile/01` a `mobile/03`   | 111 a 113 |

- Un spec nuevo, de cualquier proyecto, toma el siguiente al más alto entre
  esta carpeta y el plan.

## Reglas

1. **Un spec = una rama = una entrega revisable** (3 a 7 pasos). Si un spec
   necesita más de 7 pasos o toca más de una fila grande de `PARIDAD.md`, se
   parte.
2. **Solo existe el archivo de un spec cuando está escrito de verdad** (con
   `/spec`, preguntas incluidas). Lo demás vive en el plan. Así ningún
   borrador vago se queda viejo.
3. **Se escribe el bloque siguiente, no todos.** El diseño de entonces será
   mejor que el de hoy.
4. **Los diseños largos no se copian.** `FASE5.md` y `TRUNCADO.md` son el
   diseño; el spec los ordena en pasos, nombra archivos y fija criterios
   citando sus secciones y sus pruebas (`A1`…, `T1`…).
5. Al cerrar un spec de `apps/mayo`: la fila de `PARIDAD.md` a **hecho** y lo
   no verificado a `VALIDACION.md`.

## Mapa de `apps/mayo` (Rust)

El **orden de fases** lo manda `apps/mayo/docs/ROADMAP.md`; **qué falta para
reemplazar al CLI de TypeScript**, `apps/mayo/docs/PARIDAD.md`. Este mapa dice
en qué spec cae cada cosa y de qué depende; el estado está en el plan. La
decena del número dice el área; dentro del bloque, el orden es el de
dependencias.

### Bloques

| Bloque | Área                                            | Fase (`ROADMAP`) | Paridad           | ¿Bloquea la 1.0.0?     |
| ------ | ----------------------------------------------- | ---------------- | ----------------- | ---------------------- |
| 0x     | Base validada                                   | 4                | R1                | sí                     |
| 1x     | Seguridad de contenido externo, web y navegador | 5.0–5.5          | R4 (una fila), R5 | 10–13 sí; 14–18 no     |
| 2x     | Herramientas a la par                           | pendientes de 4  | R4                | sí                     |
| 3x     | Motor a la par                                  | pendientes de 4  | R4                | sí                     |
| 4x     | TUI a la par                                    | pendientes de 4  | R3, resto de R1   | sí                     |
| 5x     | Sistema y control del equipo                    | 6                | R4 (dos filas)    | 50 y 52 sí; 51 y 53 no |
| 6x     | Memoria, skills, jobs, conectores y cuenta      | 7                | R6, R7, R2        | sí                     |
| 7x     | Calidad medida                                  | 8                | —                 | no                     |
| 8x     | Caras: `serve`, `gateway`, `acp`                | 9                | R8                | sí                     |
| 9x     | Distribución y retiro                           | 10               | R9                | es la 1.0.0            |

### Ruta recomendada

```text
01 ─┐
02 ─┼─► 10 ► 11 ► 12 ► 13 ─┬─► 2x ∥ 3x ─► 4x ─► 60 ► 6x ─► 8x ─► 90 ► 91 ► 92 ─► 93 ► 94
    │                      │                        (50, 52 con 6x)
    │                      └─► 14 ► 15 ► 16      (web: cuando se quiera; 15 exige 01)
    │                          14 ► 17 ► 18      (navegador)
    └─ 01 no bloquea 02 ni 10–14: ninguno usa un modelo real
```

- **Fase 4 cerrada** con el SPEC 03 (agente real 3 de 3 con un modelo
  `:free` fijo por la cuenta). 01–03 y 10–13 están implementados. Lo que el 03 deja para otro spec: los proveedores con clave
  propia (siguen sin verificar) y dos pruebas de `mayo-tools` que fallan con
  carga en Windows por el mismo `taskkill` lento
  (`un_proceso_que_no_existe_se_explica_y_cerrar_mata_todo`, porque
  `shutdown` espera 3 s fijos, y `el_tiempo_limite_mata_el_proceso`).
- **Camino a la 1.0.0:** 01, 02, 10–13, 2x, 3x, 4x, 50, 52, 6x, 8x, 90–92.
- **Fuera del camino** (no los tiene el CLI de TypeScript): 14–18, 51, 53,
  7x. Se intercalan cuando convenga; `ROADMAP.md` los pone antes (fases 5 y
  6), `PARIDAD.md` después de R4. **Decisión pendiente de la persona dueña**
  (ver «Abierto»).

### 0x — Base validada

| SPEC                                | Qué                                                                                                                                              | Depende de |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| [01](01-cerrar-fase-4.md)           | Cerrar la fase 4: proveedor real, agente real 3 de 3, CI en tres sistemas, llavero en Linux                                                      | —          |
| [02](02-respuestas-truncadas.md)    | Respuestas cortadas por el tope de salida: continuación, reanudar, código 2 en `-p` (`TRUNCADO.md`)                                              | —          |
| [03](03-cerrar-fase-4-de-verdad.md) | Lo que el 01 no probó: agente real 3 de 3 con un modelo `:free` fijo, llavero de Linux en el CI, `sh_kill` estable en Windows, documentos al día | 01         |

### 1x — Seguridad de contenido externo, web y navegador

10–13 son la subfase 5.0 partida en cuatro entregas; juntas cumplen
`FASE5.md` §8.1.

| SPEC                                    | Qué                                                                                                                                           | Depende de |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| [10](10-estado-de-seguridad.md)         | Contenido externo marcado y delimitado; `tainted`/`exposed` reales y persistentes; `/confiar`, `/exposicion`                                  | —          |
| [11](11-secretos-y-entorno-de-hijos.md) | Detector de secretos, `Redactor`, entorno de procesos hijos por lista permitida (`pass_env`)                                                  | 10         |
| [12](12-reglas-de-red.md)               | `Action::Network` con destino, N0–N6, presupuestos, PSL, `Decision` estructurada                                                              | 10, 11     |
| [13](13-modo-sin-persona.md)            | `mayo -p`: negaciones a stderr, código 4, evento `exit`; cierre de 5.0                                                                        | 12         |
| 14                                      | `mayo-web`: `GuardedClient` (resolver, IP efectiva, redirecciones, límites), sin herramientas (5.1). Exige **D7** decidida                    | 12         |
| 15                                      | `web_fetch` + extracción; inyección probada con modelo real (5.2)                                                                             | 14, 01     |
| 16                                      | `web_search` + buscadores; cifras de presupuestos (D6); E2E web (5.3). Exige **D1**                                                           | 15, 02     |
| 17                                      | `mayo-browser` de solo lectura: lanzar Chromium, CDP, proxy guardado, `open`/`read`/`screenshot`/`tabs`/`close`, imágenes en resultados (5.4) | 14         |
| 18                                      | Navegador con interacción: `click`/`type`/`scroll`/`back`, N5–N6 (5.5)                                                                        | 17, 13     |

### 2x — Herramientas a la par (R4)

| SPEC | Qué (filas de `PARIDAD.md`)                                                                                                                                                                                        | Depende de |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 20   | `fs_multi_edit` transaccional, `fs_edit` tolerante con cascada de coincidencia (misma idea que opencode, código propio: no se porta `fs/replacers.ts`; sin ambigüedad), mover/copiar, borrar carpetas con papelera | —          |
| 21   | `apply_patch` (formato Codex), solo para modelos GPT-5/Codex                                                                                                                                                       | 20         |
| 22   | Formateador del proyecto tras escribir; LSP (diagnósticos tras escribir, herramienta `lsp`)                                                                                                                        | 20         |
| 23   | `todo`, `clarify`, `plan_exit` y modo Plan (herramientas, eventos y estado; la interfaz es el 43)                                                                                                                  | —          |
| 24   | Subagentes `task` (explorar/investigar/organizar) con presupuesto propio                                                                                                                                           | 30         |
| 25   | `github` / `github_publish` con `gh`                                                                                                                                                                               | 12         |

### 3x — Motor a la par (R4)

| SPEC | Qué                                                                                                                                                 | Depende de |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 30   | Perfiles (código, asistente, estudio, plan) y prompt de tres niveles congelado; validado con modelo real                                            | 01         |
| 31   | `AGENTS.md` del proyecto con revisión de inyecciones; agentes y comandos propios (`.mayo/agents\|commands`); reglas de proyecto que solo restringen | 30, 10     |
| 32   | Worktree por conversación, instantáneas, `/undo`, `/rewind` y `/fork`                                                                               | —          |
| 33   | Guardas que faltan (bucle, ciclos, 3 negaciones), reintentos y reparación de llamadas                                                               | —          |
| 34   | Proveedores: caché de prompts de Anthropic, API Responses de OpenAI, `effort`, precios, modelo auxiliar                                             | 01, 30     |
| 36   | Hooks de ciclo de vida (`PreToolUse`, `PostToolUse`, `SessionStart`, `Stop`), extra                                                                 | 31, 11     |

### 4x — TUI a la par (R3 y resto de R1)

| SPEC | Qué                                                                                                                                                    | Depende de |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 40   | Registro único de comandos: `/`, `ctrl+p`, `/help`, categorías                                                                                         | —          |
| 41   | Compositor: `@archivos`, `@carpeta/`, `@diff`, `@staged` (nunca sensibles), `!comando`, historial y búsqueda difusa                                    | 40         |
| 42   | Transcripción: markdown completo, scroll propio, rueda del ratón, texto de una línea por herramienta, diffs                                            | —          |
| 43   | Aprobación con diff completo, `clarify` y plan en lugar del compositor; reglas «Sí, siempre» guardadas; modo `acceptEdits`                             | 23         |
| 44   | Diálogos (proveedores con `mayo setup` y prueba de clave, agentes), 10 temas con vista previa, barra lateral (`ctrl+b`), avisos                        | 40, 31     |
| 45   | Cuenta y métricas: costo y tokens por sesión, tok/s, aviso del límite de gasto, catálogo con caché/favoritos/recientes, entrar con correo y contraseña | 34         |

### 5x — Sistema y control del equipo (fase 6)

| SPEC | Qué                                                                                            | Depende de                      |
| ---- | ---------------------------------------------------------------------------------------------- | ------------------------------- |
| 50   | `sys_*` y procesos, `pc_power`, vaciar papelera (siempre con aprobación)                       | 11                              |
| 51   | Crate `mayo-computer`: capturas, ratón, teclado, ventanas; Windows primero; `Action::Computer` | 10, 17 (imágenes en resultados) |
| 52   | `vision_analyze` e `image_generate` (por la cuenta: `/api/models/image`)                       | 01                              |
| 53   | Control del equipo en macOS y Linux                                                            | 51                              |

### 6x — Memoria, skills, jobs, conectores y cuenta (fase 7)

| SPEC | Qué                                                                                                                                                          | Depende de |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 60   | Importar los datos del `mayo` de TypeScript (`<data>/mayo`: hilos y reglas). Va primero: nadie pierde conversaciones                                         | —          |
| 61   | `MEMORY.md`/`USER.md`, herramienta `memory`, revisión cada N turnos, `session_search`                                                                        | 30         |
| 62   | Skills locales: 9 oficiales, personales y de proyecto; `load_skill`, `skill_search`, `skill_manage`; diálogo de skills. Formato de `SKILL.md` igual al de TS | 30, 40     |
| 63   | Skills Hub (`mayo skills browse/install/update/remove`) y skills de la cuenta (`/api/skills`)                                                                | 62, 14     |
| 64   | Jobs (cron, cada, una vez)                                                                                                                                   | 13         |
| 65   | `mayo import` (Claude Code, Codex, OpenCode, memoria pegada)                                                                                                 | 60, 61     |
| 66   | `mayo insights [días]` y `/insights`; `mayo profiles`, `--profile`/`MAYO_PROFILE`                                                                            | 45         |
| 67   | MCP local (stdio): vida y cierre, registro dinámico con permisos por servidor, puente `tool_search`/`tool_describe`/`tool_call` pasadas 40                   | 10         |
| 68   | MCP remoto con OAuth (tokens en el llavero) y conectores de la cuenta (`/api/connections/tools`, `/:id/call`)                                                | 67, 12     |
| 69   | Chats y perfil de la cuenta en la terminal (`/api/chats`, `/api/profile`; R2)                                                                                | 61         |

### 7x — Calidad medida (fase 8)

| SPEC                                | Qué                                                                                                   | Depende de |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------- |
| [70](70-benchmarks-y-linea-base.md) | Benchmarks (arranque, TUI, herramientas) con línea base frente al CLI de TS; job del CI contra `main` | —          |
| 71                                  | Evals portados del motor TS y su ejecutor; resultados guardados                                       | 01, 30     |
| 72                                  | Fuzz de parsers (SSE, NDJSON, patches, markdown) con corpus mínimo; CI con umbrales                   | 21, 42     |

### 8x — Caras (fase 9, R8)

| SPEC | Qué                                                                                                | Depende de |
| ---- | -------------------------------------------------------------------------------------------------- | ---------- |
| 80   | Crate `mayo-server`: `mayo serve` con una persona, sesiones por SSE (puerto 4747)                  | 13         |
| 81   | Varias personas: tokens, carpetas por invitado, cofre AES-GCM (formato compatible con TS), límites | 80         |
| 82   | API compatible con OpenAI y hooks                                                                  | 81         |
| 83   | Sandbox Docker por invitado                                                                        | 81         |
| 84   | `connect` y servidores remotos en la TUI (`--server`, diálogo de servidor)                         | 80, 44     |
| 85   | Operación: `logs`, `backup`/`restore`, `service` (schtasks/systemd/launchd), `supervise`, `admin`  | 81         |
| 86   | HTTPS propio con ACME (`--domain`) y CORS de la web; imagen Docker y compose sin proxy             | 85         |
| 87   | `mayo gateway`: trait `Channel`, bucle con canal falso, Telegram                                   | 81         |
| 88   | Gateway: Discord, Slack, WhatsApp, correo; voz con Whisper                                         | 87         |
| 89   | `mayo acp` (Zed, JetBrains)                                                                        | 23         |

### 9x — Distribución y retiro (R9, fase 10)

| SPEC | Qué                                                                                           | Depende de                             |
| ---- | --------------------------------------------------------------------------------------------- | -------------------------------------- |
| 90   | Binarios de release en el CI: Windows, macOS y Linux x64/arm64 (glibc y musl)                 | 01                                     |
| 91   | npm: `@may-o/cli` + un paquete por plataforma + lanzador; `@next` (secret `NPM_TOKEN`)        | 90                                     |
| 92   | `latest` 1.0.0 al cumplir el criterio de reemplazo de `PARIDAD.md`; retirar `apps/cli`        | 91, 60, todo lo que «bloquea la 1.0.0» |
| 93   | `mayo engine --stdio` con el contrato `AgentEvent`; tests de contrato contra el cliente de TS | 92                                     |
| 94   | Retirar `packages/agent` cuando el escritorio use el motor de Rust                            | 93, SPEC 95 (adaptador del escritorio) |

### Cobertura de `PARIDAD.md`

| Etapa                     | Specs                                                                    |
| ------------------------- | ------------------------------------------------------------------------ |
| R1 Cuenta y modelos       | 01 (modelo real por la cuenta), 44 (`mayo setup`), 45, 52 (imágenes)     |
| R2 Datos de la cuenta     | 69, 63 (skills), 68 (conectores)                                         |
| R3 TUI                    | 40–45; diálogo de skills en 62, de servidor en 84                        |
| R4 Motor y herramientas   | 20–25, 30–34, 10 (contenido externo), 50 (`sys_*`), 52 (visión e imagen) |
| R5 Web y navegador        | 14–18                                                                    |
| R6 Memoria, skills, jobs… | 60–66                                                                    |
| R7 MCP                    | 67, 68                                                                   |
| R8 Caras                  | 80–89                                                                    |
| R9 Distribución           | 90–92                                                                    |

Sin spec porque no son paridad (pendientes de `ROADMAP.md` §4): encaminar un
turno, spill en vivo, consola persistente, herramienta `git`, árbol y tareas
en la TUI. Ya tienen entrada en el plan (26, 27, 35 y 46), como extras.

### Abierto (decide la persona dueña)

1. **Orden de web/navegador y control del equipo frente a la paridad.**
   `ROADMAP.md` los pone en las fases 5 y 6, antes que memoria y caras;
   `PARIDAD.md` dice que no bloquean el reemplazo. Recomendación: 10–13 ya
   (los reutilizan MCP, `AGENTS.md` del proyecto y `serve`), y 14–18, 51 y 53
   después de la 1.0.0, salvo que se quiera web antes. Si se acepta, se
   anota en `ROADMAP.md` §6.
2. **Decisiones de `FASE5.md` §10** que frenan specs concretos: D7 (antes
   del 14), D1 (antes del 16), D4 y D11 (antes de aprobar el 12). D10 sigue
   abierta: el 13 aplicó lo que dice §1.8 (`NeedsConfig` sale 0).

### De dónde viene

Los 14 specs del 2026-11-11 eran una fase entera cada uno. Se repartieron así:
01 → 01 · 02 → 10–13 · 03 → 14–18 · 04 → 40–45 · 05 → 20–25 · 06 → 02,
30–34 · 07 → 50–53 · 08 → 60–66, 69 · 09 → 67–68 · 10 → 70–72 · 11 → 80–86 ·
12 → 87–89 · 13 → 90–92 · 14 → 93–94.
