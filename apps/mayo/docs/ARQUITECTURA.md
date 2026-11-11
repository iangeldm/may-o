# `mayo` en Rust: auditoría, arquitectura y hoja de ruta

Estado al 2026-11-10. Lo marcado **hecho** tiene tests y se ejecutó de verdad;
lo demás es diseño.

## 1. De dónde partimos

`mayo` era TypeScript: `apps/cli` (~19.000 líneas) conduce a `packages/agent`
(~16.600 líneas), el motor que también usa el escritorio (Electron).

| Área TypeScript | Líneas | Qué se hace |
| --- | --- | --- |
| `packages/agent/src/session` (loop, guards, retry, repair, compaction, cache, fallback, subagent, store) | 2.160 | **Reconstruir.** El bucle vive dentro de `streamText`/`prepareStep` del AI SDK; aquí es una máquina de estados propia. Se conservan las ideas: guardas (doom loop, ciclos A-B-A-B, 3 rechazos), poda + resumen, encaminar (steer), prefijo de prompt estable para el caché |
| `permissions/` (gate, command-policy, command-split, path-policy, hardline, rules, redact, smart-review) | 1.670 | **Conservar el diseño** y portar sus tests (son tablas de casos). Se añaden clases explícitas: lectura, escritura, ejecución, red, sistema, destructivo |
| `tools/` (`fs_*`, `apply_patch`, replacers, `sh_*`, `sys_*`, github, todo/clarify/plan_exit, task, memory, jobs, media, truncate/spill, external/taint) | 4.930 | **Reconstruir** sobre un trait `Tool` tipado. Se conservan los contratos: leer antes de editar, edición tolerante, spill a disco, marca de contenido externo |
| `prompt/text/*.md`, `profiles/` | — | **Conservar** los `.md` (se incrustan con `include_str!`) |
| `platform/` | 690 | **Reconstruir** con `cfg(target_os)` |
| `lsp/`, `skills/` (+hub), `custom/`, `jobs/`, `memory/`, `import/`, `insights/` | ~5.000 | Portar (fase 8) |
| `apps/cli/src/tui` (Ink/React) | 5.740 | **Eliminar y reconstruir** en ratatui; se conservan los papeles de color de `theme.ts`, los comandos y los atajos |
| `apps/cli/src/{models,providers,catalog,connections,account,secrets}` | ~1.500 | **Reconstruir** como capa de proveedores propia (eran SDK de terceros) |
| `server/`, `gateway/`, `acp/` | 7.300 | Portar al final (fase 10) |
| Escritorio: `pc_*`, `browser_*` | — | Pasan a ser herramientas nativas del motor |

Limitaciones que el rediseño ataca: necesita Node ≥ 22; el bucle depende de un
SDK; la TUI no tiene explorador de archivos ni panel de tareas; `pc_*` y
`browser_*` solo existen en el escritorio; los permisos no distinguen red ni
sistema.

Decisiones de la persona dueña: el motor Rust reemplazará también al del
escritorio; `serve`, `gateway` y `acp` se portan; el código vive junto al
actual hasta la paridad; se empieza con datos limpios (`<datos>/mayo/v2`).

## 2. Arquitectura

```
                    ┌──────────────── mayo (binario) ────────────────┐
                    │  clap · Context (config + secretos + base)     │
                    └───────┬────────────────────────────┬───────────┘
            Command ▼   ▲ AgentEvent                     │ arma
   mayo-tui ──────────────────► mayo-agent ──► mayo-providers ──► API del modelo
   (ratatui)   mayo-protocol    (actor por        (trait + SSE)
   -p / serve                    sesión)    ──► mayo-store (SQLite)
                                            ──► mayo-tools ──► mayo-permissions
                                            ──► mayo-computer                     (fase 7)
            mayo-core: carpetas, configuración, secretos, registro
```

| Crate | Responsabilidad | Estado |
| --- | --- | --- |
| `mayo-protocol` | `Message`/`Part`, `ModelEvent`, `AgentEvent`, `Command`. Solo serde | hecho |
| `mayo-core` | `Home`, `config.toml` en capas, secretos (llavero; el entorno gana), registro redactado | hecho |
| `mayo-providers` | `Provider` + parser SSE propio + adaptadores Anthropic, OpenAI-compatible, Google; catálogo y `resolve` | hecho (ver §4) |
| `mayo-store` | SQLite: conversaciones y mensajes, migraciones numeradas | hecho (faltan tablas de fases 5–8) |
| `mayo-agent` | Un actor por sesión: el ciclo modelo → herramientas → modelo, permisos, streaming, reintentos, cancelación, cola de mensajes | hecho; faltan guardas y compactación (§5) |
| `mayo-tui` | Estado puro + vista + bucle de eventos | esqueleto hecho; ver §5 |
| `mayo` | Binario: TUI, `-p`, `doctor`, `providers`, `models`, `sessions` | hecho |
| `mayo-permissions` | Riesgo de comandos (PowerShell y bash), rutas (bloqueadas, sensibles, enlaces, jaula), hardline, reglas por patrón y la decisión final | hecho (portado con sus tablas de casos) y conectado al motor |
| `mayo-tools` | Trait `Tool`/`TypedTool`, `Registry`, `ToolContext`; familias `fs` (7) y `shell` (4) | hecho lo de archivos y consola; el resto de familias en fases 6–8 |
| `mayo-computer` | Pantalla, ratón, teclado, ventanas; navegador por CDP | fase 7 |
| `mayo-server` | `serve`, `gateway`, `acp`, `engine --stdio` | fases 10–11 |

### Fronteras

- `mayo-protocol` no depende de ningún crate nuestro.
- `mayo-tui` depende solo de `mayo-protocol` y `mayo-core`. Habla con el motor
  por dos canales: `Command` hacia dentro, `AgentEvent` hacia fuera. Nunca lee
  la base ni llama a un proveedor.
- `mayo-permissions` no depende de ningún crate nuestro: texto y rutas entran, una decisión sale.
- `mayo-tools` depende de `mayo-protocol` y `mayo-permissions`: cada
  herramienta dice qué acción pide, pero no decide si se puede ni conoce al motor.
- `mayo-agent` no conoce ninguna cara. Recibe un `ModelResolver` (la cara
  decide de dónde salen las claves).
- Solo el binario lo arma todo.

### El ciclo del agente

```text
Entrada → Contexto → Modelo (stream) ─┬─ sin llamadas ──────────► Terminar
             ▲                        └─ llamadas, en orden:
             │                             Plan → Permiso → Ejecutar → Resultado
             └────────── resultados ◄──────┘        (un «paso» por vuelta)
```

`crates/mayo-agent/src/engine.rs`. Cada transición emite un `AgentEvent`
(`StepStarted`, `ToolCallPending`, `ToolCall`, `PermissionRequested`,
`PermissionResolved`, `ToolStarted`, `ToolOutput`, `ToolFinished`, `State`).

- **Un actor por sesión.** Una tarea de tokio dueña de su estado; las órdenes
  llegan por un canal acotado y se atienden también en pleno turno
  (`tokio::select!` entre el stream del modelo, la herramienta que corre y
  las órdenes).
- **Varias llamadas por paso, en orden.** El modelo puede pedir varias
  herramientas en una respuesta; corren una tras otra (los permisos se
  preguntan de uno en uno) y todos los resultados vuelven en un solo mensaje.
  Leer en paralelo es una optimización pendiente.
- **Toda llamada recibe respuesta.** Los proveedores rechazan una llamada sin
  resultado: lo cancelado, lo negado y lo que quedó a medias al cortarse el
  stream se contestan con un resultado de error. La conversación sigue siendo
  válida tras cualquier interrupción.
- **Los errores vuelven al modelo.** Herramienta que no existe, argumentos
  inválidos, archivo que falta, permiso negado: el modelo lee el motivo y
  corrige. No se reintenta una herramienta a ciegas.
- **Límites.** `max_steps` (50 por defecto, `config.toml`) corta el turno con
  `FinishReason::StepLimit`. La misma llamada con la misma entrada más de 3
  veces seguidas no se ejecuta: el modelo recibe un aviso de atasco.
- **Ids únicos.** Los resultados se emparejan por id. Los proveedores que no
  dan id o lo repiten en cada respuesta (Gemini, servidores locales) reciben
  uno propio al guardar (`CallIds`).
- **Cancelación.** `Cancel` corta el stream (soltarlo cierra la conexión),
  dispara el `CancellationToken` de la herramienta en curso (un comando muere
  con todo su árbol de procesos) y cierra la petición de permiso abierta. Lo
  ya escrito se guarda. Una herramienta que no suelta en 10 s se abandona.
- **Reintentos.** Solo fallos pasajeros del proveedor (red, 408/409/425/429/5xx,
  `overloaded`) y solo si aún no se mostró nada. Espera exponencial con tope,
  respetando `retry-after`. Nunca ante 4xx definitivos.
- **Mensajes durante un turno.** Se encolan y corren al terminar.
- **Persistencia.** La pregunta se guarda antes de llamar al modelo; cada
  respuesta del asistente (con sus llamadas) y cada mensaje de resultados, al
  completarse. Reabrir una conversación trae las herramientas con su resultado.
- **Contrapresión.** El canal de eventos y el de la salida en vivo de una
  herramienta son acotados: si la cara se atrasa, el motor (y el proceso que
  escribe) esperan en vez de acumular memoria.

### Herramientas

`crates/mayo-tools`. Una herramienta implementa `TypedTool`: nombre,
descripción, `Input` (un struct con `serde`, `deny_unknown_fields`), su JSON
Schema y dos mitades:

- `plan(&Input, &ToolContext) -> Plan`: valida y dice **qué va a hacer** sin
  tocar nada: la `Action` de `mayo-permissions` (o `None` si no toca nada
  fuera del agente), el texto que se compara con las reglas (comando o ruta
  absoluta), una línea para la persona y qué se podría recordar en la sesión.
- `run(Input, &ToolContext, ToolIo) -> ToolOutput`: lo hace. Recibe un
  `CancellationToken` y un canal para la salida en vivo. Devuelve el contenido
  para el modelo (texto o JSON), un resumen de una línea y si salió mal.

`TypedTool` da `Tool` (el trait dinámico que usa el motor) gratis: la entrada
se valida con `serde` antes de `plan` y de `run`. El `Registry` las guarda en
orden estable (caché de prompt), reemplaza por nombre y esconde las que una
regla niega del todo.

| Herramienta | Qué hace | Permiso |
| --- | --- | --- |
| `fs_read` | Lee un archivo con líneas numeradas, entero o por tramos | lectura (pregunta si es sensible) |
| `fs_write` | Crea o reemplaza un archivo, con sus carpetas | escritura (pregunta fuera de la carpeta) |
| `fs_edit` | Reemplaza un fragmento exacto y único; respeta CRLF | escritura |
| `fs_list` | Lista una carpeta | lectura |
| `fs_find` | Busca archivos por glob, respeta `.gitignore` | lectura |
| `fs_grep` | Busca contenido por expresión regular | lectura |
| `fs_info` | Metadatos sin leer el contenido | lectura |
| `sh_run` | Ejecuta un comando y espera: salida, código, tiempo límite | según el comando |
| `sh_start` | Lo deja en segundo plano | según el comando |
| `sh_output` | Lee lo nuevo que escribió un proceso | ninguno |
| `sh_kill` | Lo detiene con su árbol | pregunta siempre |

- **Rutas.** Todo pasa por `ToolContext::resolve` (`mayo_permissions::resolve_path`):
  relativas a la carpeta de trabajo, `~`, «Escritorio»; se clasifica la ruta
  real (un enlace que apunta afuera cuenta como afuera).
- **Búsquedas.** `fs_find`/`fs_grep` no siguen enlaces, se saltan `.git`, los
  binarios y los archivos con secretos (`.env`, llaves): esos se leen de uno
  en uno, con permiso.
- **Consola.** PowerShell en Windows (`pwsh` si está; salida en UTF-8 y el
  código de salida del último programa) o `cmd` si se pide; bash en Linux y
  macOS. Sin entrada (`stdin` nulo), sin paginador ni preguntas de git, sin
  ventana de consola propia (no puede pintar en la terminal de la TUI).
  stdout y stderr se juntan en orden de llegada. Se guarda como mucho 1 MiB
  (se descarta lo más viejo) y al modelo le llegan 30.000 caracteres
  (principio y, sobre todo, final).
- **`cmd`.** El analizador de riesgo no entiende su sintaxis: cada parte se
  clasifica como PowerShell, nunca cuenta como «solo lectura», las reglas ven
  `cmd /c …` y no se puede recordar en la sesión.
- **Procesos.** Matar es matar el árbol: `taskkill /T /F` en Windows, la señal
  al grupo de procesos en Unix. Sin `unsafe`. Los de segundo plano mueren al
  cerrar la sesión.

Para añadir una familia (web, navegador, control del equipo): implementar
`TypedTool`, devolver en `plan` la acción `Network`, `System` o `Publish` que
`mayo-permissions` ya conoce y registrarla. El motor y la TUI no cambian.

### Permisos en el ciclo

Antes de ejecutar, el motor pasa el `Plan` por `mayo_permissions::decide` con
las reglas de la persona (`[[permissions]]` en su `config.toml`) seguidas de
las de la sesión (gana la última), el modo y si hay alguien presente:

- `Allow` → corre.
- `Deny` (hardline, ruta bloqueada, regla, o nadie presente) → no corre; el
  motivo va al modelo. No se pregunta.
- `Ask` → `PermissionRequested` con la herramienta, el resumen, el texto
  completo, la clase (lectura, escritura, ejecución, red, sistema,
  destructivo) y el riesgo. El motor espera `Command::PermissionReply`
  (`once`, `session`, `deny`) sin dejar de atender órdenes. `session` añade
  una regla que vale hasta cerrar `mayo`: el tipo de comando (`git commit *`)
  o la ruta exacta. Borrar, matar y lo peligroso no se pueden recordar:
  preguntan cada vez, también en modo `auto`.

Sin persona (`mayo -p`) lo que preguntaría se niega. `mode` y `permissions`
solo se leen de la configuración de la persona: un repositorio clonado no
puede darse permiso a sí mismo.

### Proveedores

`Provider::stream(ModelRequest) -> Stream<ModelEvent>`. Cada adaptador son dos
funciones puras: `encode` (petición → JSON) y un `Decoder` (evento SSE →
`ModelEvent`), más el pegamento HTTP común (`http.rs`: un cliente por proceso,
`retry-after`, mensajes de error legibles y sin la URL). El modelo se nombra
`proveedor:modelo`; sin prefijo es de OpenRouter.

`Usage.input_tokens` nunca incluye lo leído del caché: cada adaptador lo
normaliza para que sumar sea correcto.

### Configuración y secretos

`config.toml` en capas: valores por defecto < persona (`<home>/config.toml`) <
proyecto (`.mayo/config.toml`) < entorno (`MAYO_MODEL`, `MAYO_THEME`,
`MAYO_MODE`) < argumentos (`-m`, `--mode`). Un proyecto solo puede fijar
`model`, `aux_model` y `max_output_tokens`: si pudiera cambiar la URL de un
proveedor, un repositorio ajeno recibiría la clave de la persona; si pudiera
fijar `mode` o `permissions`, se daría permiso a sí mismo. Una regla de
permisos mal escrita detiene el arranque (ignorarla podría dejar pasar lo
que se quiso negar).

Las claves van al llavero del sistema (`mayo-v2` / `provider:<id>`); la
variable `<ID>_API_KEY` gana. `MAYO_NO_KEYRING=1` (contenedores) deja solo el
entorno. El registro (`<home>/logs/mayo.log`) pasa por `redact`.

## 3. Decisiones técnicas

| Tema | Decisión | Por qué |
| --- | --- | --- |
| Async | tokio multihilo, canales acotados | Streaming y órdenes a la vez sin bloquear la TUI |
| HTTP | reqwest + rustls; SSE propio | Sin SDK de proveedor: control del streaming y de los errores |
| TUI | ratatui + crossterm; estado puro, vista aparte | Se prueba sin terminal (`TestBackend` + snapshots) |
| Datos | rusqlite con SQLite incluido, WAL, `STRICT` | Un binario sin dependencias del sistema |
| Secretos | keyring (API v1) | Credential Manager, Keychain, Secret Service |
| Errores | `thiserror` en librerías, `anyhow` en el binario | Errores tipados donde se decide (reintentar o no) |
| Seguridad | `unsafe_code = "forbid"`, `Debug` a mano en proveedores | Ninguna clave sale por un `{:?}` |
| Release | `lto = "fat"`, `codegen-units = 1`, `panic = "abort"`, `strip` | Arranque y tamaño |
| Herramientas | `plan` separado de `run`; esquema escrito a mano junto a un `Input` con `serde` | El permiso se decide sobre lo que se va a hacer, antes de hacerlo. Sin `schemars`: once esquemas no justifican otra dependencia; un test comprueba que cada esquema es coherente |
| Ejecución | Llamadas de un paso en serie | Los permisos se preguntan de uno en uno y el orden de los efectos es el que pidió el modelo |
| Búsqueda | `ignore` + `globset` + `regex` | `.gitignore` bien hecho no es trivial; `regex` es de tiempo lineal (el patrón lo escribe el modelo) |
| Procesos | `taskkill` / `kill` al grupo, por proceso | Matar el árbol sin `unsafe` ni dependencias de plataforma |
| Firmas | `Part::ToolCall.signature` opaca | Gemini exige de vuelta la `thoughtSignature` de cada llamada |

## 4. Qué está verificado y qué no

Verificado en este equipo (Windows 11, Rust 1.99.1, MSVC):

- `cargo test --workspace` (204 tests), `cargo clippy --workspace --all-targets -- -D warnings`, `cargo fmt --all -- --check`, `cargo build --release`.
- Adaptadores: codificación y decodificación con SSE grabado (texto,
  razonamiento, llamadas a herramientas en paralelo, firmas de Gemini, uso,
  errores y cortes) y contra un servidor HTTP local (cabeceras de clave,
  rutas, 429 con `retry-after`, 401, sin conexión).
- Herramientas (31 tests, todos con ejecución real en una carpeta temporal):
  leer por tramos, binarios y carpetas; crear, sobrescribir y editar (único,
  repetido, CRLF); listar; buscar por nombre y contenido respetando
  `.gitignore` y saltando secretos; metadatos; PowerShell y `cmd` de verdad
  (salida, stderr, código, UTF-8, carpeta, tiempo límite que mata el proceso,
  cancelación); procesos en segundo plano (arrancar, leer por tramos,
  detener, cerrar todo).
- El ciclo (12 tests con `ScriptedProvider` y herramientas reales): encadenar
  pasos, varias llamadas por paso, errores que vuelven al modelo, permiso
  negado / una vez / sesión, sin persona, modo `auto`, hardline y reglas,
  cancelar a mitad de un comando y a mitad de un permiso, salida en vivo,
  tope de pasos, llamada repetida, ids únicos.
- El binario de punta a punta contra un servidor compatible con OpenAI
  simulado: streaming, reintento tras 503, `-c`, `sessions`, llavero, stdin,
  `doctor`; y el ciclo de herramientas con llamadas en el formato real de
  Chat Completions (argumentos a trozos): crea, lee, edita y busca en disco;
  `-p` niega lo que preguntaría; `--mode auto` deja pasar lo normal y niega
  borrar; reglas de `config.toml` (permitir y esconder); regla inválida.
- La TUI en una pseudo-terminal real (ConPTY): streaming, panel lateral,
  autocompletado, lista de conversaciones, Esc detiene, Ctrl+C sale; y un
  turno con herramientas: pide permiso, `a` aprueba para la sesión y el
  comando corre, lo destructivo no ofrece la sesión, `n` lo niega y el
  agente sigue hasta terminar.

Medido en este equipo con el binario de release (15 corridas, lanzado desde
Node, que añade su propio costo de crear el proceso):

| Medida | `mayo` Rust | `mayo` TypeScript |
| --- | --- | --- |
| `--version` (mediana) | 34 ms | 1.548 ms |
| `sessions` (abre SQLite y el registro) | 41 ms | — |
| `providers` (lee el llavero) | 41 ms | — |
| Memoria pico de `-p` con una respuesta en streaming | ~13 MB | sin medir |
| Tamaño del binario (con herramientas) | 9,1 MB | necesita Node ≥ 22 |

Sin medir aún: primer token contra un proveedor real, dibujo con
conversaciones largas, memoria de la TUI en sesiones largas (fase 9).

**No verificado todavía:**

- Ninguna llamada a un proveedor real (Anthropic, OpenAI, Google, OpenRouter,
  locales): el equipo no tenía claves ni servidores locales. El formato sale
  de la documentación de cada API; falta confirmarlo con una clave.
- Linux y macOS (compilación, llavero, terminal, `bash`, matar el grupo de
  procesos con `kill`). El CI lo comprobará en Linux.
- Herramientas con un modelo real: el ciclo se probó con respuestas
  simuladas en el formato de OpenAI; Anthropic y Google solo con SSE grabado
  y `encode`. La `thoughtSignature` de Gemini sale de su documentación.
- Qué tan bien usa un modelo real estas herramientas (descripciones, prompt
  de `prompts/tools.md`): no hay evals todavía.

## 5. Lo que falta, por fase

0. ~~Toolchain y esqueleto~~ — hecho.
1. ~~Auditoría y arquitectura~~ — este documento.
2. ~~Núcleo~~ — hecho.
3. **Proveedores** — hechos los directos. Falta: OpenAI por la API Responses,
   razonamiento configurable (`effort`), marcas de caché de Anthropic, cuenta
   de May-O (`mayo login` + `/api/models/stream`, que hoy habla el formato
   `wire` del AI SDK: se decide entre reimplementarlo o un endpoint neutro en
   `apps/server`), precios para mostrar el costo, modelo auxiliar.
4. **TUI** — hecho: conversación con streaming, razonamiento, barra de estado
   (estado, modelo, proveedor, carpeta, tokens), compositor multilínea con
   historial y autocompletado de `/`, lista de conversaciones, panel lateral
   (archivos + contexto), dos temas, tres anchos; acciones del agente (estado,
   resumen, resultado, duración, salida en vivo), diálogo de permiso sobre el
   compositor, paso del turno y modo en la barra, `/mode`. Falta: Markdown completo
   (listas, énfasis, tablas, resaltado), `@archivos`, `!comando`, paleta,
   diálogos de modelos/proveedores, árbol de archivos navegable, panel de
   tareas, resto de temas, caché de líneas ya cortadas.
5. **Motor** — hecho: `mayo-permissions` (55 tests), el ciclo de herramientas
   con permisos a la cara, reglas desde `config.toml`, modo manual/auto,
   tope de pasos y corte de llamadas repetidas. Falta: marcar el turno como
   contaminado cuando entre contenido externo (`tainted`, hoy siempre falso
   porque aún no hay web ni MCP), tres rechazos seguidos, compactación,
   encaminar un turno en curso, reanudar uno interrumpido, instrucciones del
   proyecto (`AGENTS.md`), perfiles, reglas de proyecto que solo restrinjan.
6. **Herramientas** — hecho: archivos y consola (11 herramientas). Falta:
   leer antes de editar (rastreo de lecturas), `apply_patch` y edición
   tolerante, mover/copiar/borrar archivos, volcar a disco las salidas enormes
   (hoy se recortan), lecturas en paralelo, sesiones de consola persistentes,
   git, inteligencia de código (tree-sitter + LSP), sistema, plan/todo, MCP,
   automatización, subagentes.
7. **Web y ordenador** — búsqueda y extracción, navegador por CDP, capturas,
   ratón, teclado, ventanas; validación visual.
8. **Memoria, skills, jobs, import, insights.**
9. **Rendimiento** — benchmarks (arranque, memoria, primer token, dibujo con
   conversaciones largas), evals portados, fuzz de parsers.
10. **Caras** — `serve`, `gateway`, `acp`, Docker.
11. **Escritorio y retiro** — `mayo engine --stdio`, adaptador en
    `apps/desktop`, retirar `packages/agent` y `apps/cli`, publicar binarios.

## 6. Riesgos

1. **Tamaño.** ~45.000 líneas TypeScript con tests. Mitiga: fases con puerta
   de verificación; el `mayo` de TypeScript sigue vivo hasta la paridad.
2. **Dos motores** hasta la fase 11: en `packages/agent`, solo arreglos.
3. **Cuenta de May-O** atada al formato `wire` del AI SDK (fase 3).
4. **Ordenador multiplataforma** (Wayland, permisos de macOS): Windows
   primero; lo que no funcione se anuncia en `mayo doctor`, no se simula.
5. **Dependencias transitivas.** Cargo no tiene edad mínima de publicación:
   las directas se fijan a mano y `node scripts/check-age.mjs [--fix]` revisa
   (y baja) las del `Cargo.lock`. Hay que correrlo tras cada `cargo update`.
6. **Fidelidad** de prompts y guardas: se portan los tests del motor como
   escenarios con `ScriptedProvider`.
