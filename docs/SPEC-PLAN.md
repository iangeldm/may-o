# Specs por crear

Plan único de specs de todo el monorepo. Prompts listos para `/spec`, en orden: pega uno, o escribe `/spec` y su número.
Cada spec conserva el número que tiene aquí y vive en `specs/NN-slug.md`. El mapa por áreas de `apps/mayo`, con las dependencias y las
decisiones abiertas, está en [`specs/README.md`](../specs/README.md).

Antes de escribir un spec, lee también [las reglas](#reglas-para-todas-las-entradas) de este archivo.

Etapas de `apps/mayo`: **A** medir y cimientos del motor · **B** TUI a la par · **C** datos, memoria, skills y MCP ·
**D** sistema e imágenes · **E** caras · **F** distribución, 1.0.0 y escritorio · **G** después de la 1.0.0 (o antes, si se
decide). Etapas de `apps/desktop`: **A** confianza · **B** interfaz · **C** distribución.

El orden vale dentro de cada proyecto. Entre proyectos manda «Depende de»: el SPEC 96 va antes que los demás de Sentry (98, 104 y
111).

| Spec                                             | Proyecto       | Etapa | Tema                                                                                          | Versión | Estado       |
| ------------------------------------------------ | -------------- | ----- | --------------------------------------------------------------------------------------------- | ------- | ------------ |
| [01](../specs/01-cerrar-fase-4.md)               | `apps/mayo`    | —     | Cerrar la fase 4 con un modelo real                                                           | —       | Implementado |
| [02](../specs/02-respuestas-truncadas.md)        | `apps/mayo`    | —     | Respuestas truncadas por el tope de salida                                                    | —       | Implementado |
| [03](../specs/03-cerrar-fase-4-de-verdad.md)     | `apps/mayo`    | —     | Cerrar la fase 4 de verdad                                                                    | —       | Implementado |
| [10](../specs/10-estado-de-seguridad.md)         | `apps/mayo`    | —     | Estado de seguridad y contenido externo (5.0, parte 1)                                        | —       | Implementado |
| [11](../specs/11-secretos-y-entorno-de-hijos.md) | `apps/mayo`    | —     | Secretos y entorno de los procesos hijos (5.0, parte 2)                                       | —       | Implementado |
| [12](../specs/12-reglas-de-red.md)               | `apps/mayo`    | —     | Reglas de red N0–N6 y decisión estructurada (5.0, parte 3)                                    | —       | Implementado |
| [13](../specs/13-modo-sin-persona.md)            | `apps/mayo`    | —     | Modo sin persona: negaciones y código 4 (5.0, parte 4)                                        | —       | Implementado |
| [70](../specs/70-benchmarks-y-linea-base.md)     | `apps/mayo`    | A     | [Benchmarks y línea base](#70--benchmarks-y-línea-base)                                       | —       | Implementado |
| 20                                               | `apps/mayo`    | A     | [Edición de archivos propia](#20--edición-de-archivos-propia)                                 | —       | Pendiente    |
| 23                                               | `apps/mayo`    | A     | [`todo`, `clarify` y modo Plan](#23--todo-clarify-y-modo-plan)                                | —       | Pendiente    |
| 30                                               | `apps/mayo`    | A     | [Perfiles y prompt congelado](#30--perfiles-y-prompt-congelado)                               | —       | Pendiente    |
| 33                                               | `apps/mayo`    | A     | [Guardas, reintentos y reparación](#33--guardas-reintentos-y-reparación)                      | —       | Pendiente    |
| 34                                               | `apps/mayo`    | A     | [Proveedores completos](#34--proveedores-completos)                                           | —       | Pendiente    |
| 71                                               | `apps/mayo`    | A     | [Evals de calidad](#71--evals-de-calidad)                                                     | —       | Pendiente    |
| 31                                               | `apps/mayo`    | A     | [Instrucciones del proyecto](#31--instrucciones-del-proyecto)                                 | —       | Pendiente    |
| 32                                               | `apps/mayo`    | A     | [Instantáneas y deshacer](#32--instantáneas-y-deshacer)                                       | —       | Pendiente    |
| 21                                               | `apps/mayo`    | A     | [`apply_patch`](#21--apply_patch)                                                             | —       | Pendiente    |
| 22                                               | `apps/mayo`    | A     | [Formateador y LSP](#22--formateador-y-lsp)                                                   | —       | Pendiente    |
| 24                                               | `apps/mayo`    | A     | [Subagentes](#24--subagentes)                                                                 | —       | Pendiente    |
| 25                                               | `apps/mayo`    | A     | [GitHub](#25--github)                                                                         | —       | Pendiente    |
| 26                                               | `apps/mayo`    | A     | [Herramienta `git` (extra)](#26--herramienta-git-extra)                                       | —       | Pendiente    |
| 27                                               | `apps/mayo`    | A     | [Consola persistente y spill en vivo (extra)](#27--consola-persistente-y-spill-en-vivo-extra) | —       | Pendiente    |
| 35                                               | `apps/mayo`    | A     | [Encaminar un turno (extra)](#35--encaminar-un-turno-extra)                                   | —       | Pendiente    |
| 36                                               | `apps/mayo`    | A     | [Hooks de ciclo de vida (extra)](#36--hooks-de-ciclo-de-vida-extra)                           | —       | Pendiente    |
| 40                                               | `apps/mayo`    | B     | [Registro único de comandos](#40--registro-único-de-comandos)                                 | —       | Pendiente    |
| 41                                               | `apps/mayo`    | B     | [Compositor](#41--compositor)                                                                 | —       | Pendiente    |
| 42                                               | `apps/mayo`    | B     | [Transcripción](#42--transcripción)                                                           | —       | Pendiente    |
| 72                                               | `apps/mayo`    | B     | [Fuzz de parsers](#72--fuzz-de-parsers)                                                       | —       | Pendiente    |
| 43                                               | `apps/mayo`    | B     | [Aprobación, clarify y plan en la TUI](#43--aprobación-clarify-y-plan-en-la-tui)              | —       | Pendiente    |
| 44                                               | `apps/mayo`    | B     | [Diálogos, temas y barra lateral](#44--diálogos-temas-y-barra-lateral)                        | —       | Pendiente    |
| 45                                               | `apps/mayo`    | B     | [Cuenta y métricas](#45--cuenta-y-métricas)                                                   | —       | Pendiente    |
| 46                                               | `apps/mayo`    | B     | [Árbol y tareas en la TUI (extra)](#46--árbol-y-tareas-en-la-tui-extra)                       | —       | Pendiente    |
| 60                                               | `apps/mayo`    | C     | [Importar el `mayo` de TypeScript](#60--importar-el-mayo-de-typescript)                       | —       | Pendiente    |
| 61                                               | `apps/mayo`    | C     | [Memoria](#61--memoria)                                                                       | —       | Pendiente    |
| 62                                               | `apps/mayo`    | C     | [Skills locales](#62--skills-locales)                                                         | —       | Pendiente    |
| 67                                               | `apps/mayo`    | C     | [MCP local](#67--mcp-local)                                                                   | —       | Pendiente    |
| 14                                               | `apps/mayo`    | C     | [Cliente HTTP guardado (`mayo-web`)](#14--cliente-http-guardado-mayo-web)                     | —       | Pendiente    |
| 68                                               | `apps/mayo`    | C     | [MCP remoto y conectores de la cuenta](#68--mcp-remoto-y-conectores-de-la-cuenta)             | —       | Pendiente    |
| 63                                               | `apps/mayo`    | C     | [Skills Hub y skills de la cuenta](#63--skills-hub-y-skills-de-la-cuenta)                     | —       | Pendiente    |
| 64                                               | `apps/mayo`    | C     | [Jobs](#64--jobs)                                                                             | —       | Pendiente    |
| 65                                               | `apps/mayo`    | C     | [`mayo import`](#65--mayo-import)                                                             | —       | Pendiente    |
| 66                                               | `apps/mayo`    | C     | [Insights y perfiles de cuenta](#66--insights-y-perfiles-de-cuenta)                           | —       | Pendiente    |
| 69                                               | `apps/mayo`    | C     | [Chats y perfil de la cuenta](#69--chats-y-perfil-de-la-cuenta)                               | —       | Pendiente    |
| 50                                               | `apps/mayo`    | D     | [Sistema y procesos](#50--sistema-y-procesos)                                                 | —       | Pendiente    |
| 52                                               | `apps/mayo`    | D     | [Visión e imágenes](#52--visión-e-imágenes)                                                   | —       | Pendiente    |
| 80                                               | `apps/mayo`    | E     | [`mayo serve` (una persona)](#80--mayo-serve-una-persona)                                     | —       | Pendiente    |
| 81                                               | `apps/mayo`    | E     | [Varias personas](#81--varias-personas)                                                       | —       | Pendiente    |
| 82                                               | `apps/mayo`    | E     | [API compatible con OpenAI y hooks](#82--api-compatible-con-openai-y-hooks)                   | —       | Pendiente    |
| 83                                               | `apps/mayo`    | E     | [Sandbox Docker por invitado](#83--sandbox-docker-por-invitado)                               | —       | Pendiente    |
| 84                                               | `apps/mayo`    | E     | [Conectar la TUI a un servidor](#84--conectar-la-tui-a-un-servidor)                           | —       | Pendiente    |
| 85                                               | `apps/mayo`    | E     | [Operación](#85--operación)                                                                   | —       | Pendiente    |
| 86                                               | `apps/mayo`    | E     | [Docker y compose](#86--docker-y-compose)                                                     | —       | Pendiente    |
| 87                                               | `apps/mayo`    | E     | [Gateway y Telegram](#87--gateway-y-telegram)                                                 | —       | Pendiente    |
| 88                                               | `apps/mayo`    | E     | [Más canales y voz](#88--más-canales-y-voz)                                                   | —       | Pendiente    |
| 89                                               | `apps/mayo`    | E     | [`mayo acp`](#89--mayo-acp)                                                                   | —       | Pendiente    |
| 90                                               | `apps/mayo`    | F     | [Binarios de release](#90--binarios-de-release)                                               | —       | Pendiente    |
| 91                                               | `apps/mayo`    | F     | [npm](#91--npm)                                                                               | —       | Pendiente    |
| 92                                               | `apps/mayo`    | F     | [1.0.0 y retirar `apps/cli`](#92--100-y-retirar-appscli)                                      | —       | Pendiente    |
| 93                                               | `apps/mayo`    | F     | [Motor por stdio](#93--motor-por-stdio)                                                       | —       | Pendiente    |
| 95                                               | `apps/desktop` | F     | [Adaptador del escritorio](#95--adaptador-del-escritorio)                                     | —       | Pendiente    |
| 94                                               | `apps/mayo`    | F     | [Retirar `packages/agent`](#94--retirar-packagesagent)                                        | —       | Pendiente    |
| 15                                               | `apps/mayo`    | G     | [`web_fetch`](#15--web_fetch)                                                                 | —       | Pendiente    |
| 16                                               | `apps/mayo`    | G     | [`web_search`](#16--web_search)                                                               | —       | Pendiente    |
| 17                                               | `apps/mayo`    | G     | [Navegador de solo lectura](#17--navegador-de-solo-lectura)                                   | —       | Pendiente    |
| 18                                               | `apps/mayo`    | G     | [Navegador con interacción](#18--navegador-con-interacción)                                   | —       | Pendiente    |
| 51                                               | `apps/mayo`    | G     | [Control del equipo en Windows](#51--control-del-equipo-en-windows)                           | —       | Pendiente    |
| 53                                               | `apps/mayo`    | G     | [Control del equipo en macOS y Linux](#53--control-del-equipo-en-macos-y-linux)               | —       | Pendiente    |
| 96                                               | `apps/server`  | —     | [Sentry y el filtro de datos personales](#96--sentry-y-el-filtro-de-datos-personales)         | —       | Pendiente    |
| 97                                               | `apps/server`  | —     | [Notificaciones push](#97--notificaciones-push)                                               | —       | Pendiente    |
| 98                                               | `apps/web`     | —     | [Sentry](#98--sentry)                                                                         | —       | Pendiente    |
| 99                                               | `apps/web`     | —     | [Varios servidores propios](#99--varios-servidores-propios)                                   | —       | Pendiente    |
| 100                                              | `apps/web`     | —     | [Inglés](#100--inglés)                                                                        | —       | Pendiente    |
| 101                                              | `apps/web`     | —     | [Documentación para usuarios](#101--documentación-para-usuarios)                              | —       | Pendiente    |
| 102                                              | `apps/desktop` | A     | [Aprobación nativa para lo irreversible](#102--aprobación-nativa-para-lo-irreversible)        | —       | Pendiente    |
| 103                                              | `apps/desktop` | A     | [Más tests](#103--más-tests)                                                                  | —       | Pendiente    |
| 104                                              | `apps/desktop` | A     | [Sentry](#104--sentry)                                                                        | —       | Pendiente    |
| 105                                              | `apps/desktop` | A     | [Firma del instalador](#105--firma-del-instalador)                                            | —       | Pendiente    |
| 106                                              | `apps/desktop` | B     | [Paleta de comandos y buscar en la página](#106--paleta-de-comandos-y-buscar-en-la-página)    | —       | Pendiente    |
| 107                                              | `apps/desktop` | B     | [Contexto, temas y paneles divididos](#107--contexto-temas-y-paneles-divididos)               | —       | Pendiente    |
| 108                                              | `apps/desktop` | B     | [Inglés](#108--inglés)                                                                        | —       | Pendiente    |
| 109                                              | `apps/desktop` | B     | [Perfiles](#109--perfiles)                                                                    | —       | Pendiente    |
| 110                                              | `apps/desktop` | C     | [Más plataformas](#110--más-plataformas)                                                      | —       | Pendiente    |
| 111                                              | `apps/mobile`  | —     | [Sentry](#111--sentry)                                                                        | —       | Pendiente    |
| 112                                              | `apps/mobile`  | —     | [Notificaciones push](#112--notificaciones-push)                                              | —       | Pendiente    |
| 113                                              | `apps/mobile`  | —     | [Actualizaciones con EAS Update](#113--actualizaciones-con-eas-update)                        | —       | Pendiente    |

## Antes de empezar

- [ ] Confirmar las 2 casillas que quedan del SPEC 03 (llavero real en
      `ubuntu-latest` y job `mayo-rust` en verde en los tres sistemas) y
      ponerlo `Implementado`.
- [ ] Decidir «Abierto 1» de `specs/README.md`: este plan asume **web, navegador y
      control del equipo después de la 1.0.0**, salvo el SPEC 14 (cliente
      HTTP guardado), que se adelanta porque lo necesitan el 63 y el 68.
- [ ] Decidir **D7** de `apps/mayo/docs/FASE5.md` §10 antes de la entrada
      del SPEC 14.
- [ ] Aceptar que el bloque 7x (calidad medida) entra en el camino: el 70
      va primero y el 71 y 72 en cuanto exista lo que miden. Anotarlo en
      `ROADMAP.md` §6.
- [ ] Antes de los specs de `apps/mobile`: la cuenta de expo.dev y `eas init` en `apps/mobile` (los hace la persona dueña).

## Reglas para todas las entradas

Para todas: se toma la primera pendiente cuyo «Espera» ya se cumplió.

De `apps/mayo`:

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
- **Al cerrar un spec** se actualizan también `PARIDAD.md` y, con lo no verificado, `VALIDACION.md`.

De `apps/web`: lo que se hace aquí se copia a mano al escritorio y, si es lógica pura, al teléfono con `pnpm sync:shared`
(`AGENTS.md` raíz, regla 5).

De `apps/desktop`:

- Lo que también existe en la web se hace primero en `apps/web` y se copia a mano (`AGENTS.md` raíz, regla 5); el spec del
  escritorio solo cubre lo propio de Electron.
- Cambios visibles al `[Unreleased]` del `CHANGELOG.md` del escritorio.

## 70 · Benchmarks y línea base

> Implementado (rama `spec-mayo-70-benchmarks-y-linea-base`); falta
> verificar el job `mayo-bench` en el CI (Linux, rojo/verde). Desde aquí, todo
> spec que toque una ruta caliente añade o actualiza su benchmark
> (`apps/mayo/AGENTS.md`, regla 15).

```text
/spec SPEC 70 (apps/mayo) — Benchmarks de rendimiento con línea base frente al CLI de TypeScript y umbrales en el CI.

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

## 20 · Edición de archivos propia

```text
/spec SPEC 20 (apps/mayo) — Edición de archivos tolerante con diseño propio: fs_multi_edit transaccional, coincidencia flexible sin ambigüedad, mover/copiar y borrar carpetas con papelera.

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

## 23 · `todo`, `clarify` y modo Plan

```text
/spec SPEC 23 (apps/mayo) — Herramientas todo, clarify y plan_exit con el modo Plan aplicado por los permisos, no por el prompt.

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

## 30 · Perfiles y prompt congelado

```text
/spec SPEC 30 (apps/mayo) — Perfiles (código, asistente, estudio, plan) y un system prompt de tres niveles congelado, validado con un modelo real.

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

## 33 · Guardas, reintentos y reparación

```text
/spec SPEC 33 (apps/mayo) — Guardas que faltan en el motor (bucles, ciclos, tres negaciones seguidas), reintentos y reparación de llamadas mal formadas.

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

## 34 · Proveedores completos

```text
/spec SPEC 34 (apps/mayo) — Proveedores a la par: caché de prompts de Anthropic, API Responses de OpenAI, esfuerzo de razonamiento, precios y modelo auxiliar.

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

## 71 · Evals de calidad

```text
/spec SPEC 71 (apps/mayo) — Evals de comportamiento del agente con modelo real, ejecutor propio y resultados guardados para comparar versiones.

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

## 31 · Instrucciones del proyecto

```text
/spec SPEC 31 (apps/mayo) — AGENTS.md del proyecto con revisión de inyecciones, agentes y comandos propios en .mayo/ y reglas de proyecto que solo restringen.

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

## 32 · Instantáneas y deshacer

```text
/spec SPEC 32 (apps/mayo) — Instantáneas por turno y /undo sin ensuciar el git de la persona, con worktree opcional por conversación.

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

## 21 · `apply_patch`

```text
/spec SPEC 21 (apps/mayo) — apply_patch con el formato de parches de Codex, ofrecida solo a modelos GPT-5/Codex.

Objetivo: que los modelos entrenados con ese formato editen con él, sobre el mismo motor de edición del SPEC 20.
Depende de: 20. Bloquea la 1.0.0: sí.
Entra:
- Parser propio del formato (agregar, borrar, actualizar, mover), puro y con tests de casos límite.
- Aplicar con la cascada de coincidencia del SPEC 20, todo o nada, `write_atomic`, `require_fresh`.
- Registro: solo se expone a los modelos que lo usan (por catálogo); el resto sigue con `fs_edit`/`fs_multi_edit`.
Fuera: fuzz del parser (72).
Hazlo propio: solo el formato es de interoperabilidad; el parser y la aplicación son nuestros.
```

## 22 · Formateador y LSP

```text
/spec SPEC 22 (apps/mayo) — Formateador del proyecto tras escribir y cliente LSP propio: diagnósticos tras cada edición y herramienta lsp.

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

## 24 · Subagentes

```text
/spec SPEC 24 (apps/mayo) — Subagentes task (explorar, investigar, organizar) con presupuesto propio y la seguridad heredada del padre.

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

## 25 · GitHub

```text
/spec SPEC 25 (apps/mayo) — Herramientas github y github_publish sobre gh, con lo leído de GitHub marcado como contenido externo.

Objetivo: trabajar issues, PRs y revisiones desde mayo sin abrir la puerta a inyecciones.
Depende de: 12. Bloquea la 1.0.0: sí.
Entra:
- `github` (leer issues, PRs, comentarios, checks) como `ToolOutput::external`.
- `github_publish` (comentar, crear PR, etiquetar) siempre con aprobación; negado en `mayo -p` sin regla.
- Detección de `gh` y de la sesión en `doctor`.
Fuera: herramienta git local (26).
```

## 26 · Herramienta `git` (extra)

```text
/spec SPEC 26 (apps/mayo) — Herramienta git nativa: estado, diff, log, blame y commit estructurados, con commit y push siempre aprobados.

Objetivo: que el agente entienda el repo sin parsear texto de la terminal.
Depende de: 32. Bloquea la 1.0.0: no (no lo tiene el CLI de TS; diferenciador).
Entra: lectura estructurada (status, diff por archivo, log, blame) y escritura (`add`, `commit`) con aprobación; `push` nunca sin aprobación explícita; opción de rama y commit propuestos por tarea.
Fuera: GitHub (25).
Pregunta a resolver: `gix` (Rust puro) o llamar a `git`; medir en el SPEC 70.
```

## 27 · Consola persistente y spill en vivo (extra)

```text
/spec SPEC 27 (apps/mayo) — Consola persistente por conversación (cd y variables se conservan) y volcado en vivo de salidas enormes mientras el proceso corre.

Objetivo: que comandos largos y sesiones de shell se comporten como una terminal real sin perder seguridad.
Depende de: 11. Bloquea la 1.0.0: no (diferenciador).
Entra: una shell viva por conversación con `child_env` y `Redactor` por tubería; el modelo ve el final y el resto va al spill mientras se escribe; cerrar la conversación mata el árbol de procesos.
Fuera: `sh_run` actual no cambia.
```

## 35 · Encaminar un turno (extra)

```text
/spec SPEC 35 (apps/mayo) — Elegir el modelo de cada turno según la tarea (barato para lo simple, potente para lo difícil), explicable y configurable.

Objetivo: bajar costo y latencia sin perder calidad, medido con los evals del SPEC 71.
Depende de: 34, 71. Bloquea la 1.0.0: no (diferenciador).
Entra: reglas de encaminamiento en la config de la persona, motivo de cada elección como evento, opción de desactivarlo, comparación de costo/éxito en `EVALS.md`.
```

## 36 · Hooks de ciclo de vida (extra)

```text
/spec SPEC 36 (apps/mayo) — Hooks de ciclo de vida (antes y después de cada herramienta, al iniciar sesión, al terminar el turno) configurables por la persona.

Objetivo: que la persona automatice (formatear, avisar, bloquear) sin tocar el motor.
Depende de: 31, 11. Bloquea la 1.0.0: no (no lo tiene el CLI de TS).
Entra: hooks en la config de la persona (`PreToolUse`, `PostToolUse`, `SessionStart`, `Stop`) como comandos con `child_env`; un hook de antes puede negar, nunca permitir más; su salida entra como `ToolOutput::external`; eventos `AgentEvent` para que cada cara los muestre.
Fuera: los hooks de `mayo serve` por persona (82); hooks del proyecto (solo podrían restringir: se decide aquí).
```

## 40 · Registro único de comandos

```text
/spec SPEC 40 (apps/mayo) — Registro único de comandos de la TUI: barra /, paleta ctrl+p, /help y categorías.

Objetivo: que todo comando exista en un solo lugar y se pueda descubrir desde la barra o la paleta.
Depende de: nada. Bloquea la 1.0.0: sí (R3).
Entra: tipo `Comando` (nombre, alias, categoría, descripción, disponibilidad, efecto) en `mayo-tui`; migrar los comandos actuales (`/login`, `/models`, `/confiar`, `/exposicion`, `/resume`…); paleta con búsqueda difusa propia; `/help` generado del registro; fotos con `insta`.
Fuera: comandos propios de `.mayo/commands` (se enchufan aquí, los define el 31).
```

## 41 · Compositor

```text
/spec SPEC 41 (apps/mayo) — Compositor completo: @archivos, @carpeta/, @diff, @staged, !comando, historial y búsqueda difusa.

Objetivo: escribir mensajes con contexto del proyecto sin salir de la TUI.
Depende de: 40. Bloquea la 1.0.0: sí (R3).
Entra: menciones con autocompletado; nunca adjuntar rutas sensibles ni hardline; `@diff`/`@staged` del git del proyecto; `!comando` pasa por `decide` y su salida entra como mensaje; historial por carpeta con búsqueda difusa (ctrl+r); pegar texto largo como adjunto plegado.
Fuera: imágenes pegadas (52).
```

## 42 · Transcripción

```text
/spec SPEC 42 (apps/mayo) — Transcripción: markdown completo, scroll propio, rueda del ratón, una línea por herramienta y diffs.

Objetivo: leer conversaciones largas con fluidez y sin parpadeo.
Depende de: nada. Bloquea la 1.0.0: sí (R3).
Entra: render de markdown propio (títulos, listas, tablas, código con resaltado) incremental mientras llega el texto; scroll virtual (solo se dibuja lo visible); rueda del ratón; resumen de una línea por herramienta, expandible; diffs coloreados, lado a lado cuando el ancho alcanza.
Fuera: temas (44).
Hazlo propio: medir en el SPEC 70 tecla → cuadro con 1000 mensajes; meta: sin trabajo proporcional al largo de la conversación.
```

## 72 · Fuzz de parsers

```text
/spec SPEC 72 (apps/mayo) — Fuzz de los parsers (SSE, NDJSON, apply_patch, markdown) con corpus mínimo y ejecución en el CI.

Objetivo: que ninguna entrada del modelo o de la red tumbe a mayo.
Depende de: 21, 42. Bloquea la 1.0.0: no (recomendado antes de publicar).
Entra: objetivos `cargo fuzz` por parser, corpus semilla de casos reales, corrida corta en el CI y larga a mano; cada fallo encontrado se vuelve test.
```

## 43 · Aprobación, clarify y plan en la TUI

```text
/spec SPEC 43 (apps/mayo) — Aprobación, clarify y plan dibujados en lugar del compositor, y reglas «Sí, siempre» guardadas.

Objetivo: decidir permisos y responder al agente sin perder de vista la conversación.
Depende de: 23. Bloquea la 1.0.0: sí (R3).
Entra: panel de aprobación con el `Plan`, la `Decision` (causa y regla) y el diff completo del cambio (no de una línea); «Sí», «Sí, siempre» (solo donde la regla 14 lo permite), «No» y «No, y dile por qué»; reglas guardadas en la config de la persona y visibles en `/permisos`; panel de `clarify` con opciones; plan aprobable; lista `todo` visible; modo `acceptEdits` (ediciones sin preguntar, comandos y red sí) junto a manual y automático.
```

## 44 · Diálogos, temas y barra lateral

```text
/spec SPEC 44 (apps/mayo) — Diálogos de proveedores (mayo setup con prueba de clave) y agentes, 10 temas con vista previa, barra lateral ctrl+b y avisos.

Objetivo: configurar todo desde la TUI.
Depende de: 40, 31. Bloquea la 1.0.0: sí (R1, R3).
Entra: `mayo setup` y `/providers` (clave al llavero, probada antes de guardar); diálogo de agentes; temas propios de May-O (según `DESIGN.md`) con vista previa en vivo; barra lateral con sesión, modelo, archivos tocados y seguridad (`tainted`/`exposed`); avisos no bloqueantes.
```

## 45 · Cuenta y métricas

```text
/spec SPEC 45 (apps/mayo) — Métricas y cuenta en la TUI: costo y tokens por sesión, tok/s, aviso del límite de gasto, catálogo con caché/favoritos/recientes y entrar con correo y contraseña.

Objetivo: que la persona sepa cuánto gasta y elija modelo rápido.
Depende de: 34. Bloquea la 1.0.0: sí (R1).
Entra: costo y tokens del SPEC 34 en la barra; desglose del contexto (qué ocupa cuántos tokens); tok/s; `/api/models/check` → aviso de gasto; catálogo en caché con favoritos y recientes; `signIn` con correo y contraseña (sesión al llavero).
```

## 46 · Árbol y tareas en la TUI (extra)

```text
/spec SPEC 46 (apps/mayo) — Panel de árbol de archivos del proyecto y de tareas en curso (procesos, subagentes, jobs) en la TUI.

Objetivo: ver qué está haciendo mayo y en qué parte del proyecto, sin preguntar.
Depende de: 24, 44. Bloquea la 1.0.0: no (diferenciador).
Entra: árbol con archivos tocados en la conversación marcados; lista de procesos de fondo, subagentes y jobs con su estado y opción de cancelar.
```

## 60 · Importar el `mayo` de TypeScript

```text
/spec SPEC 60 (apps/mayo) — Importar los datos del mayo de TypeScript (<data>/mayo: hilos y reglas) a <home> v2 sin tocar el original.

Objetivo: que nadie pierda conversaciones ni permisos al cambiar al de Rust.
Depende de: nada. Bloquea la 1.0.0: sí (criterio de reemplazo).
Entra: lectura del formato de TS (solo lectura), conversión a `mayo-store`, reglas «Sí, siempre» a la config; idempotente (correrlo dos veces no duplica); ofrecido una vez al primer arranque y con `mayo import --legacy`; informe de lo importado y lo que no.
```

## 61 · Memoria

```text
/spec SPEC 61 (apps/mayo) — Memoria de largo plazo: MEMORY.md y USER.md, herramienta memory, revisión cada N turnos y session_search con búsqueda local rápida.

Objetivo: que mayo recuerde a la persona y sus proyectos entre conversaciones.
Depende de: 30. Bloquea la 1.0.0: sí (R6).
Entra: archivos de memoria personales y por proyecto; herramienta `memory` (agregar, editar, olvidar) con aprobación configurable; revisión periódica que propone recuerdos; `session_search` sobre todas las conversaciones con FTS5 de SQLite.
Hazlo propio: nada sensible entra a la memoria (detector de secretos); la persona ve y edita todo con `/memoria`.
```

## 62 · Skills locales

```text
/spec SPEC 62 (apps/mayo) — Skills locales: 9 oficiales, personales y de proyecto; load_skill, skill_search, skill_manage y diálogo de skills.

Objetivo: capacidades empaquetadas que el agente carga solo cuando las necesita.
Depende de: 30, 40. Bloquea la 1.0.0: sí (R6).
Entra: formato `SKILL.md` compatible con el de TS; las 9 oficiales embebidas; descubrimiento por descripción; carga perezosa (solo el índice va al prompt); skills de proyecto como contenido semiconfiable (igual que el 31); diálogo `/skills`.
```

## 67 · MCP local

```text
/spec SPEC 67 (apps/mayo) — Servidores MCP locales por stdio: ciclo de vida, permisos por servidor y puente tool_search/tool_describe/tool_call pasadas 40 herramientas.

Objetivo: conectar herramientas externas sin darles más poder que el que la persona aprueba.
Depende de: 10. Bloquea la 1.0.0: sí (R7).
Entra: cliente MCP propio; arranque bajo demanda con `child_env`; cierre limpio; resultados como `ToolOutput::external`; permisos por servidor y por herramienta; con más de 40 herramientas, solo el puente va al prompt; `mayo mcp add/list/remove`.
```

## 14 · Cliente HTTP guardado (`mayo-web`)

```text
/spec SPEC 14 (apps/mayo) — Crate mayo-web: GuardedClient con resolver propio, IP efectiva validada, redirecciones y límites, sin herramientas expuestas (subfase 5.1).

Objetivo: un único cliente HTTP por el que sale toda petición que el modelo provoque (lo usan el 15, 63 y 68).
Depende de: 12; exige D7 decidida (FASE5.md §10). Bloquea la 1.0.0: sí en este plan (lo necesitan 63 y 68).
Entra: lo que dice FASE5.md §1.2, §2, §4 y §7 para la 5.1; pruebas A34 y A41; integración verde en Windows y Linux.
Fuera: `web_fetch` y `web_search` (15, 16).
```

## 68 · MCP remoto y conectores de la cuenta

```text
/spec SPEC 68 (apps/mayo) — MCP remoto con OAuth (tokens en el llavero) y conectores de la cuenta de May-O vía /api/connections/tools y /:id/call.

Objetivo: usar en la terminal los mismos conectores que la web.
Depende de: 67, 14. Bloquea la 1.0.0: sí (R7, R2).
Entra: MCP por HTTP con OAuth (navegador + código), tokens solo en el llavero; toda petición por `GuardedClient` y `decide`; conectores de la cuenta ejecutados en el server con la sesión; resultados externos.
```

## 63 · Skills Hub y skills de la cuenta

```text
/spec SPEC 63 (apps/mayo) — Skills Hub (mayo skills browse/install/update/remove) y skills de la cuenta (/api/skills).

Objetivo: instalar y compartir skills con verificación.
Depende de: 62, 14. Bloquea la 1.0.0: sí (R6).
Entra: catálogo, instalación con revisión de contenido y hash, actualización y borrado; skills de la cuenta sincronizadas; todo lo descargado es semiconfiable.
```

## 64 · Jobs

```text
/spec SPEC 64 (apps/mayo) — Jobs programados (cron, cada X, una vez) que corren sin persona con las reglas de mayo -p.

Objetivo: tareas automáticas seguras.
Depende de: 13. Bloquea la 1.0.0: sí (R6).
Entra: `mayo jobs add/list/remove/run`; planificador propio; cada corrida es una conversación con su informe; lo que necesita aprobación se niega (código 4) y se avisa; registro en servicio del sistema queda para el 85.
```

## 65 · `mayo import`

```text
/spec SPEC 65 (apps/mayo) — mayo import desde Claude Code, Codex, OpenCode y memoria pegada.

Objetivo: traer conversaciones e instrucciones de otras herramientas.
Depende de: 60, 61. Bloquea la 1.0.0: sí (R6).
Entra: lectores de solo lectura de cada formato; vista previa antes de importar; lo importado entra marcado como externo.
```

## 66 · Insights y perfiles de cuenta

```text
/spec SPEC 66 (apps/mayo) — mayo insights [días] y /insights; mayo profiles con --profile y MAYO_PROFILE.

Objetivo: ver en qué se usa mayo y separar configuraciones (trabajo, personal).
Depende de: 45. Bloquea la 1.0.0: sí (R6).
Entra: resumen de uso (conversaciones, herramientas, costo, éxito) calculado del store local; perfiles con su `<home>` o su sección de config.
```

## 69 · Chats y perfil de la cuenta

```text
/spec SPEC 69 (apps/mayo) — Chats de la web y perfil de la cuenta en la terminal (/api/chats, /api/profile).

Objetivo: seguir en la terminal una conversación de la web y viceversa.
Depende de: 61. Bloquea la 1.0.0: sí (R2).
Entra: listar y abrir chats de la cuenta; guardar en la cuenta una conversación local (opcional, nunca por defecto); `mayo share` (enlace de la cuenta, siempre a pedido y pasando por el `Redactor`); memoria e instrucciones del perfil en el prompt.
```

## 50 · Sistema y procesos

```text
/spec SPEC 50 (apps/mayo) — Herramientas sys_* y de procesos, pc_power y vaciar papelera, siempre con aprobación.

Depende de: 11. Bloquea la 1.0.0: sí (R4).
Entra: información del sistema, listar y terminar procesos, apagar/reiniciar/suspender, vaciar papelera; cada acción destructiva con `Action` propia y aprobación; en Windows, macOS y Linux (lo no verificado a `VALIDACION.md`).
```

## 52 · Visión e imágenes

```text
/spec SPEC 52 (apps/mayo) — vision_analyze e image_generate por la cuenta (/api/models/image) e imágenes pegadas en el compositor.

Depende de: 01. Bloquea la 1.0.0: sí (R1, R4).
Entra: partes de imagen en `mayo-protocol`; analizar imágenes locales (ruta resuelta y permisos); generar por la cuenta y guardar en la carpeta con aprobación; pegar imágenes en la TUI.
```

## 80 · `mayo serve` (una persona)

```text
/spec SPEC 80 (apps/mayo) — Crate mayo-server: mayo serve para una persona con sesiones por SSE en el puerto 4747.

Depende de: 13. Bloquea la 1.0.0: sí (R8).
Entra: servidor HTTP que expone `Command`/`AgentEvent` por SSE, autenticado con token local; misma seguridad que la TUI; aprobaciones remotas.
```

## 81 · Varias personas

```text
/spec SPEC 81 (apps/mayo) — mayo serve multipersona: tokens, carpetas por invitado, cofre AES-GCM compatible con TS y límites.

Depende de: 80. Bloquea la 1.0.0: sí (R8).
Entra: invitados con su carpeta y su cuota; secretos en cofre AES-GCM con formato compatible con el de TS (migración sin pérdida); límites de pasos, costo y concurrencia por persona.
```

## 82 · API compatible con OpenAI y hooks

```text
/spec SPEC 82 (apps/mayo) — API compatible con OpenAI (chat completions) sobre mayo serve y hooks configurables.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
```

## 83 · Sandbox Docker por invitado

```text
/spec SPEC 83 (apps/mayo) — Sandbox Docker por invitado de mayo serve: herramientas de archivos y shell dentro de un contenedor propio.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
```

## 84 · Conectar la TUI a un servidor

```text
/spec SPEC 84 (apps/mayo) — mayo connect y --server: la TUI trabajando contra un mayo serve remoto, con diálogo de servidor.

Depende de: 80, 44. Bloquea la 1.0.0: sí (R8).
```

## 85 · Operación

```text
/spec SPEC 85 (apps/mayo) — Operación de mayo serve: logs, backup/restore, service (schtasks/systemd/launchd), supervise y admin.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
```

## 86 · Docker y compose

```text
/spec SPEC 86 (apps/mayo) — HTTPS propio con ACME (mayo serve --domain), CORS de la web por defecto, imagen Docker (binario estático musl) y compose sin proxy.

Depende de: 85. Bloquea la 1.0.0: sí (R8).
Entra: `--domain` y `serve.domain` piden y renuevan el certificado de Let's Encrypt (http-01 en el 80) y sirven HTTPS en el 443, sin Caddy ni túnel (decisión del 2026-10-19); con `--domain`, CORS por defecto para `https://may-o.vercel.app`, `http://localhost:3000` y `http://127.0.0.1:47831` (`--cors` solo añade); compose que expone 80/443; Caddy solo como alternativa documentada.
Fuera: el mensaje de la web que guía a `--domain` (SPEC 99).
Pregunta a resolver: librería ACME (con la regla de 2 semanas) o implementación mínima propia.
```

## 87 · Gateway y Telegram

```text
/spec SPEC 87 (apps/mayo) — mayo gateway: trait Channel, bucle probado con un canal falso y Telegram como primer canal.

Depende de: 81. Bloquea la 1.0.0: sí (R8).
Entra: mensajes de canales como contenido de la persona dueña solo si viene de un usuario autorizado; lo demás, externo; aprobaciones por el canal.
```

## 88 · Más canales y voz

```text
/spec SPEC 88 (apps/mayo) — Gateway: Discord, Slack, WhatsApp, correo y notas de voz con Whisper.

Depende de: 87. Bloquea la 1.0.0: sí (R8). Debe pronunciar y reconocer «Mayo» (es) y «May-O» (en).
Entra también: perfil «Voz + PC» (el mismo asistente que el escritorio para quien no usa Electron).
```

## 89 · `mayo acp`

```text
/spec SPEC 89 (apps/mayo) — mayo acp para editores (Zed, JetBrains) con el protocolo ACP.

Depende de: 23. Bloquea la 1.0.0: sí (R8).
Entra: los servidores MCP que pasa el editor y sus métodos `fs/*` (leer y escribir con el buffer del editor), con la misma seguridad.
```

## 90 · Binarios de release

```text
/spec SPEC 90 (apps/mayo) — Binarios de release en el CI: Windows x64/arm64, macOS x64/arm64 y Linux x64/arm64 (glibc y musl).

Depende de: 01. Bloquea la 1.0.0: sí (R9).
Entra: matriz de compilación, firmas/sumas, artefactos por etiqueta `mayo-vX.Y.Z`, prueba de humo de cada binario.
```

## 91 · npm

```text
/spec SPEC 91 (apps/mayo) — Publicar en npm: @may-o/cli con un paquete por plataforma, lanzador que elige el binario y canal @next.

Depende de: 90. Bloquea la 1.0.0: sí (R9). Necesita el secret NPM_TOKEN (lo crea la persona dueña).
```

## 92 · 1.0.0 y retirar `apps/cli`

```text
/spec SPEC 92 (apps/mayo) — Publicar latest 1.0.0 al cumplir el criterio de reemplazo de PARIDAD.md y retirar apps/cli del monorepo.

Depende de: 91, 60 y todo lo que bloquea la 1.0.0. Incluye la comparación final Rust vs TS de los SPEC 70 y 71 en el anuncio.
```

## 93 · Motor por stdio

```text
/spec SPEC 93 (apps/mayo) — mayo engine --stdio con el contrato AgentEvent y tests de contrato contra el cliente de TypeScript.

Objetivo: que el escritorio use el motor de Rust en vez de packages/agent.
Depende de: 92.
```

## 95 · Adaptador del escritorio

```text
/spec SPEC 95 (apps/desktop) — Adaptador en apps/desktop que arranca mayo engine --stdio y traduce su AgentEvent al AgentHost actual, detrás de una opción.

Depende de: SPEC 93. Es de apps/desktop, no de apps/mayo.
```

## 94 · Retirar `packages/agent`

```text
/spec SPEC 94 (apps/mayo) — Retirar packages/agent cuando el escritorio use el motor de Rust por defecto.

Depende de: 93, SPEC 95.
```

## 15 · `web_fetch`

```text
/spec SPEC 15 (apps/mayo) — web_fetch con extracción de contenido y defensas contra inyección probadas con modelo real (subfase 5.2).

Depende de: 14, 01. Diseño: FASE5.md §3, §5, §6.1.
```

## 16 · `web_search`

```text
/spec SPEC 16 (apps/mayo) — web_search con buscadores, cifras de presupuestos (D6) y E2E web (subfase 5.3).

Depende de: 15, 02. Exige D1 decidida (Brave, Tavily o SearXNG).
```

## 17 · Navegador de solo lectura

```text
/spec SPEC 17 (apps/mayo) — Crate mayo-browser de solo lectura: Chromium por CDP, proxy guardado, open/read/screenshot/tabs/close e imágenes en resultados (subfase 5.4).

Depende de: 14. Exige D5 decidida (visible u oculto).
```

## 18 · Navegador con interacción

```text
/spec SPEC 18 (apps/mayo) — Navegador con interacción: click, type, scroll, back y reglas N5–N6 (subfase 5.5).

Depende de: 17, 13.
```

## 51 · Control del equipo en Windows

```text
/spec SPEC 51 (apps/mayo) — Crate mayo-computer: capturas, ratón, teclado y ventanas en Windows con Action::Computer.

Depende de: 10, 17.
```

## 53 · Control del equipo en macOS y Linux

```text
/spec SPEC 53 (apps/mayo) — Control del equipo en macOS y Linux sobre el trait del SPEC 51.

Depende de: 51.
```

## 96 · Sentry y el filtro de datos personales

```text
/spec SPEC 96 (apps/server) — Sentry en May-O Server y el filtro común de datos personales que usan las cuatro apps.

Depende de: nada. Espera: el DSN del server.
Entra: errores de Express con contexto de la ruta, nunca del cuerpo; la lista de lo que se filtra (correos, tokens, claves, contenido de chats y archivos) como contrato que copian web, escritorio y teléfono; apagado si no hay DSN.
```

## 97 · Notificaciones push

```text
/spec SPEC 97 (apps/server) — Registrar tokens de push del teléfono y enviar notificaciones (jobs terminados, recordatorios).

Depende de: nada. Lo usa SPEC 112.
Entra: tabla y migración de tokens por dispositivo con RLS; rutas para registrar y borrar; envío por el servicio de push de Expo; quién dispara cada notificación.
Fuera: correo y otros canales.
```

## 98 · Sentry

```text
/spec SPEC 98 (apps/web) — Sentry en la web (cliente y rutas de Next), filtrando datos personales.

Depende de: SPEC 96 (define qué se filtra). Espera: el DSN de la web.
Entra: errores del navegador y del servidor de Next; `beforeSend` con el filtro común; apagado si no hay DSN.
```

## 99 · Varios servidores propios

```text
/spec SPEC 99 (apps/web) — Varias instancias de mayo serve en la web (lista de servidores, como mayo connect) y errores que guían a mayo serve --domain.

Depende de: SPEC 86 (HTTPS propio).
Entra: lista de servidores en vez de una sola instancia (`localStorage["may-o.remote-instance"]`), con migración de la que ya existe; elegir el activo; el error de contenido mixto (`remote-api.ts`, `remote-settings.tsx`) explica `mayo serve --domain`.
Fuera: guardar los tokens en la cuenta (siguen en el navegador).
Pregunta a resolver: si el token deja de ir en claro en `localStorage`.
```

## 100 · Inglés

```text
/spec SPEC 100 (apps/web) — Interfaz en inglés (i18n) con el español como base.

Depende de: nada.
Entra: librería o solución propia de traducciones (regla de 2 semanas); idioma por preferencia de la cuenta y del navegador; textos de la web, correos y metadatos; la base queda lista para que la copien el escritorio (SPEC 108) y el teléfono.
Pregunta a resolver: si el asistente también responde en inglés por defecto cuando la interfaz está en inglés.
```

## 101 · Documentación para usuarios

```text
/spec SPEC 101 (apps/web) — Sitio de documentación para quien usa May-O (web, escritorio, teléfono y mayo).

Depende de: nada.
Entra: sección pública de la web que parte de `apps/desktop/docs/guia-de-uso.md` y los README de cada app; búsqueda; enlaces desde la app.
Pregunta a resolver: dentro de `apps/web` o como app aparte.
```

## 102 · Aprobación nativa para lo irreversible

```text
/spec SPEC 102 (apps/desktop) — Diálogo nativo de Electron para pc_power, pc_empty_recycle_bin y pc_close_window, que la página no puede saltarse.

Objetivo: que una página comprometida no pueda apagar el equipo ni vaciar la papelera aunque se salte la aprobación del chat.
Depende de: nada. Espera: la decisión de la persona dueña.
Entra: el proceso principal pide confirmación con `dialog.showMessageBox` antes de ejecutar esas acciones, venga de Work, del chat o de la voz; la aprobación de la página sigue (son dos pasos); tests del proceso principal; e2e con el diálogo simulado.
Fuera: el resto de `pc_*` y `browser_*` (siguen con la aprobación de la página, ya arreglada en 2026-11-11).
Pregunta a resolver: si en voz el diálogo basta o hace falta también confirmar hablando.
```

## 103 · Más tests

```text
/spec SPEC 103 (apps/desktop) — Subir la cobertura del escritorio hasta 0,3 líneas de test por línea de código.

Objetivo: que los cambios grandes (adaptador de Rust, recortes) no rompan Work ni la voz sin que el CI lo diga.
Depende de: nada.
Entra: medir el número actual (último: 0,11 del 2026-10-13) con un script reproducible; tests de `/api/work`, aprobaciones (incluida `desktop-approval.ts`), store SQLite, comandos de voz, palabra de activación, texto hablado y scheduler; e2e de aprobar antes de ejecutar en Work y voz; el número en `apps/desktop/AGENTS.md`.
Fuera: evals con modelo real (las graba la persona dueña).
```

## 104 · Sentry

```text
/spec SPEC 104 (apps/desktop) — Sentry en el proceso principal y en la página, filtrando datos personales.

Depende de: SPEC 96 (define qué se filtra). Espera: el DSN del escritorio.
Entra: errores del proceso principal y del renderer; `beforeSend` con el filtro común; apagado si no hay DSN; opción en Configuración para no enviar nada.
```

## 105 · Firma del instalador

```text
/spec SPEC 105 (apps/desktop) — Firma del instalador de Windows y notarización de macOS en release-desktop.yml.

Depende de: nada. Espera: certificado (Azure Trusted Signing u OV/EV) y la cuenta de Apple Developer.
Entra: firma en el job de Windows con secrets del repo; notarización y actualización automática en macOS; verificación de la firma en el CI.
```

## 106 · Paleta de comandos y buscar en la página

```text
/spec SPEC 106 (apps/desktop) — Paleta de comandos (acciones, no solo chats) y buscar en la página con Ctrl+F.

Depende de: nada.
Entra: paleta con acciones de la app y de Work (hoy Ctrl+K solo busca conversaciones: `features/shell/components/search-dialog.tsx`); búsqueda en la página con `webContents.findInPage` y su barra.
Pregunta a resolver: tecla de la paleta (Ctrl+K pasa a paleta con chats dentro, o Ctrl+Shift+P aparte); si la paleta va también a la web.
```

## 107 · Contexto, temas y paneles divididos

```text
/spec SPEC 107 (apps/desktop) — Desglose del contexto en Work, temas y paneles divididos.

Depende de: nada.
Entra: qué ocupa cuántos tokens en la conversación (sistema, herramientas, archivos, historial); temas según `DESIGN.md`; dividir el espacio en dos conversaciones o conversación + archivo.
```

## 108 · Inglés

```text
/spec SPEC 108 (apps/desktop) — Interfaz del escritorio en inglés, sobre la base de la web.

Depende de: SPEC 100.
Entra: copiar la base de la web; textos propios de Electron (bandeja, menús nativos, diálogos, HUD de voz); voz y wake word siguen reconociendo «Mayo» y «May-O».
```

## 109 · Perfiles

```text
/spec SPEC 109 (apps/desktop) — Perfiles en el escritorio: varias configuraciones (modelo, voz, permisos, carpeta de Work) y cambio rápido.

Depende de: nada.
Entra: crear, cambiar y borrar perfiles; cada uno con sus datos aparte; el perfil activo visible en la barra.
Pregunta a resolver: si un perfil puede usar otra cuenta de May-O.
```

## 110 · Más plataformas

```text
/spec SPEC 110 (apps/desktop) — Builds para macOS Intel, Linux arm64, .rpm y .msix, y Piper en macOS y Linux ARM.

Depende de: SPEC 105 (la firma aplica a los nuevos).
Entra: objetivos nuevos en electron-builder y en el CI; binarios de Piper por plataforma; prueba de arranque en el CI donde haya runner.
Fuera: Microsoft Store (necesita la cuenta de Partner Center).
```

## 111 · Sentry

```text
/spec SPEC 111 (apps/mobile) — Sentry en el teléfono, filtrando datos personales.

Depende de: SPEC 96. Espera: el DSN del teléfono.
Entra: errores de JS y nativos; `beforeSend` con el filtro común; apagado si no hay DSN.
```

## 112 · Notificaciones push

```text
/spec SPEC 112 (apps/mobile) — Notificaciones push: permiso, token al server y abrir la conversación al tocar.

Depende de: SPEC 97.
Entra: pedir permiso en el momento justo (no al abrir la app); registrar y borrar el token al entrar y salir; tocar la notificación abre lo que la causó.
```

## 113 · Actualizaciones con EAS Update

```text
/spec SPEC 113 (apps/mobile) — EAS Update: canales de prueba y producción y cuándo aplicar una actualización.

Depende de: nada.
Entra: `expo-updates` configurado por perfil de build; aplicar al siguiente arranque, nunca a mitad de una conversación; cómo se publica en `apps/mobile/README.md`.
```

## Fuera del plan (decisión aparte)

### `apps/mayo`

- **Escritorio fuera de Electron** (p. ej. Tauri con el motor de Rust
  dentro): no está en ningún plan. Si se quiere, se decide después del
  SPEC 94 y es un spec más.
- **HTTPS propio con ACME y CORS en `serve`**: entró en el SPEC 86.

### `apps/desktop`

- **Recorte hacia Work + voz.** Por ahora se deja tal cual. Si se decide
  (esconder tras «Modo avanzado», borrar o solo reordenar), es un spec más.
  Lo que no es Work ni voz:

  | Qué                                               | Dónde                                                          |
  | ------------------------------------------------- | -------------------------------------------------------------- |
  | Batalla de modelos                                | `features/battle-ai`, `app/(chat)/battle`                      |
  | Extensiones, conectores y skills de la cuenta     | `features/plugins`, `features/skills`, `app/(chat)/extensions` |
  | Proyectos del Chat (se solapan con los de Work)   | `features/projects`                                            |
  | Instancia remota («Tu servidor»)                  | `features/remote`, `electron/remote-instance.ts`               |
  | Límites de gasto, modelos del navegador, importar | `features/user`                                                |
  | Pulso (métricas de voz)                           | `app/(chat)/pulse`                                             |

  No se tocan (Work y voz dependen de ellos): `ConversationSpace`,
  proveedores locales y claves, MCP locales, navegador y `pc_*`, doctor y
  actualizaciones.

- **Reentrenar «Hey Mayo» con voz real:** necesita grabaciones de la persona
  dueña; con ellas, el reentrenamiento es un spec más.

### `apps/web`

- **Fase 2: código compartido** entre web, escritorio y teléfono (paquetes en
  vez de copias). Es un cambio del monorepo: se decide antes y se escribe como uno o varios specs.
- **Docs duplicados** `apps/web/docs/*` ↔ `apps/desktop/docs/*`: decide la
  persona dueña.
