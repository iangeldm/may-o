# `mayo` en Rust: auditoría, arquitectura y hoja de ruta

Estado al 2026-11-11. Lo marcado **hecho** tiene tests y se ejecutó de verdad;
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
| `mayo-store` | SQLite: conversaciones, mensajes y resúmenes de lo compactado, migraciones numeradas | hecho (faltan tablas de fases 7–8) |
| `mayo-agent` | Un actor por sesión: el ciclo modelo → herramientas → modelo, permisos, streaming, reintentos, cancelación, cola de mensajes, contexto (poda y resumen), guardas, límites y reanudación | hecho (§5) |
| `mayo-tui` | Estado puro + vista + bucle de eventos | esqueleto hecho; ver §5 |
| `mayo` | Binario: TUI, `-p`, `doctor`, `providers`, `models`, `sessions` | hecho |
| `mayo-permissions` | Riesgo de comandos (PowerShell y bash), rutas (bloqueadas, sensibles, enlaces, jaula), hardline, reglas por patrón y la decisión final | hecho (portado con sus tablas de casos) y conectado al motor |
| `mayo-tools` | Trait `Tool`/`TypedTool`, `Registry`, `ToolContext` (con el rastreo de lecturas y el volcado de salidas); familias `fs` (8) y `shell` (4) | hecho lo de archivos y consola; el resto de familias en fases 6–8 |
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
`PermissionResolved`, `PermissionDenied`, `ToolStarted`, `ToolOutput`,
`ToolFinished`, `State`).

- **Un actor por sesión.** Una tarea de tokio dueña de su estado; las órdenes
  llegan por un canal acotado y se atienden también en pleno turno
  (`tokio::select!` entre el stream del modelo, la herramienta que corre y
  las órdenes).
- **Varias llamadas por paso.** El modelo puede pedir varias herramientas
  en una respuesta. Las **lecturas seguidas** (`fs_read`, `fs_list`,
  `fs_find`, `fs_grep`, `fs_info`) que no necesitan preguntar corren a la vez,
  hasta 8. Todo lo demás corre de una en una y en el orden pedido: lo que
  cambia algo puede depender de lo anterior, y los permisos se preguntan de
  uno en uno. Una lectura que va después de una escritura espera a que la
  escritura termine. Los resultados vuelven en un solo mensaje, en el orden
  de las llamadas.
- **Cada herramienta en su tarea.** El motor no ejecuta la herramienta en su
  propio hilo de control: la lanza (`tokio::spawn`) y sigue atendiendo
  órdenes, salida en vivo y relojes. Una herramienta que se cuelga no deja
  sorda a la TUI, y un fallo interno (`panic`) vuelve al modelo como error.
- **Lo aprobado es lo que corre.** Justo antes de ejecutar se vuelve a
  calcular el plan; si la acción o el objetivo cambiaron desde que se decidió
  el permiso (un enlace movido, un archivo que apareció), no corre.
- **Toda llamada recibe respuesta.** Los proveedores rechazan una llamada sin
  resultado: lo cancelado, lo negado y lo que quedó a medias al cortarse el
  stream se contestan con un resultado de error. La conversación sigue siendo
  válida tras cualquier interrupción.
- **Los errores vuelven al modelo.** Herramienta que no existe, argumentos
  inválidos, archivo que falta, permiso negado: el modelo lee el motivo y
  corrige. No se reintenta una herramienta a ciegas.
- **Límites** (todos en el `config.toml` de la persona; un proyecto no puede
  aflojarlos): `max_steps` (50) → `StepLimit`; `max_tool_calls` (300) →
  `ToolLimit`, con las llamadas pendientes contestadas como «sin ejecutar»;
  `turn_timeout_secs` (sin tope de serie) → `TimeLimit`, que corta también la
  llamada al modelo o la herramienta en curso; `tool_timeout_secs` (900): la
  herramienta se cancela y el modelo recibe «tiempo agotado», el turno sigue.
- **Guardas** (`tools.rs`, `LoopGuard`). No se ejecuta, y el modelo recibe
  un aviso: la misma llamada con la misma entrada **y el mismo resultado**
  más de 3 veces seguidas (20 para `sh_output`: esperar a un proceso es
  repetir a propósito), o un ciclo de 2 o 3 llamadas que ya dio 3 vueltas
  idénticas. El turno se detiene (`Stalled`) si el modelo insiste 3 veces
  tras el aviso, si 12 herramientas fallan una tras otra o si la persona
  niega 3 acciones seguidas. Si el resultado cambia (un archivo que se
  volvió a escribir, un proceso que avanza) no es un atasco.
- **Errores recuperables y no.** Recuperables, sin molestar a la persona:
  fallo pasajero del proveedor (reintento con espera), «la conversación no
  cabe» (compactar y reintentar una vez), respuesta vacía (hasta 2 reintentos),
  cualquier error de una herramienta (vuelve al modelo), fallo interno de una
  herramienta, resumen de compactación que falla (resumen de emergencia sin
  modelo). No recuperables, el turno termina con `Failed` y el motivo: clave
  o modelo inválidos (4xx), error de la base, respuesta que no se entiende.
- **Comprobar antes de terminar.** Si en el turno se cambió código
  (`fs_write`, `fs_edit`, `fs_delete` sobre algo que no es prosa) y no se
  ejecutó ningún comando después del último cambio, cuando el modelo quiere
  terminar el motor le pide, una sola vez, que lo compruebe o que diga
  explícitamente que no se comprobó (`verify = false` lo apaga). Es una nota
  del motor (`Part::Notice`), no un mensaje de la persona.
- **Reanudar.** `Command::Resume` (`/resume`) continúa un turno que quedó a
  medias (tope, corte, fallo) sin un mensaje nuevo: añade una nota que le
  pide al modelo comprobar qué quedó hecho antes de repetir nada. Nunca se
  repite una acción por cuenta del motor, y los permisos siguen valiendo. Si
  `mayo` murió a mitad de un paso, al reabrir la conversación las llamadas
  sin resultado se contestan como «interrumpido: no se sabe si terminó» (sin
  eso ningún proveedor aceptaría seguir) y se avisa con `Resumable`.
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

### Contexto

`crates/mayo-agent/src/context.rs` (puro) y `Engine::fit_context`. Antes de
cada llamada al modelo:

1. **Estimar.** Caracteres / 3,3 por parte, más el sistema y los esquemas de
   las herramientas. Tras cada respuesta se compara con lo que el proveedor
   dice que leyó y se corrige el factor (`Calibration`, media móvil; una
   medida absurda se ignora). La ventana sale de `context_window` o de una
   tabla por familia de modelo que tira a poco.
2. **Podar** si pasa del 80 % de lo usable (ventana menos la reserva para la
   respuesta). Sin modelo: una lectura de un archivo que después se volvió a
   leer o se cambió se sustituye por una línea; un resultado largo que quedó
   fuera de «lo reciente» (≈30 % de lo usable, nunca se toca) se queda en su
   principio. Los errores y las llamadas se conservan: cada llamada sigue
   con su resultado.
3. **Resumir** si aun así pasa de la mitad. Se corta al empezar un turno o,
   en un turno larguísimo, entre dos pasos; nunca entre una llamada y su
   resultado. Lo anterior al corte pasa a un resumen con secciones fijas
   (objetivo, instrucciones, decisiones, hecho, errores, pendiente) que
   escribe `aux_model` o el modelo de la conversación.

Lo que no depende de quien resume:

- **Lo que pidió la persona va textual** en la nota de resumen (acotado a un
  cuarto de lo que debe ocupar la conversación; si no cabe todo, el primer
  encargo y lo más reciente), y sobrevive a compactaciones sucesivas.
- **Nada se borra.** Los mensajes siguen en `messages`; el resumen va a
  `summaries` (`upto_seq`) y solo cambia lo que se manda al modelo. La
  persona ve la conversación entera; al reabrirla, el modelo recibe el
  resumen y lo posterior.
- **`ctx_recall`** busca en los mensajes originales lo que el resumen no
  trae (una ruta, un valor, el texto de un error).
- **Si resumir falla** (el modelo no responde, tarda más de 3 minutos), se
  usa un resumen de emergencia sin modelo: la lista de acciones con su
  resultado y lo último que dijo el asistente. El turno no se cae.
- **Si el proveedor dice que no cabe** (la estimación se quedó corta), se
  compacta a la fuerza, guardando menos de lo reciente, y se reintenta una vez.

Eventos: `Context` (lo usado y la ventana, en cada paso), estado
`Compacting`, `Compacted` (antes, después, cuánto se recortó y se resumió).
`Command::Compact` (`/compact`) lo hace a mano.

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
| `fs_write` | Crea o reemplaza un archivo, con sus carpetas. Lo que existe hay que haberlo leído | escritura (pregunta fuera de la carpeta) |
| `fs_edit` | Reemplaza un fragmento exacto y único; respeta CRLF. Exige lectura previa y sin cambios | escritura |
| `fs_delete` | Borra un archivo ya visto, un enlace (no su destino) o una carpeta vacía | pregunta siempre |
| `fs_list` | Lista una carpeta | lectura |
| `fs_find` | Busca archivos por glob, respeta `.gitignore` | lectura |
| `fs_grep` | Busca contenido por expresión regular | lectura |
| `fs_info` | Metadatos sin leer el contenido | lectura |
| `sh_run` | Ejecuta un comando y espera: salida, código, tiempo límite | según el comando |
| `sh_start` | Lo deja en segundo plano | según el comando |
| `sh_output` | Lee lo nuevo que escribió un proceso | ninguno |
| `sh_kill` | Lo detiene con su árbol | pregunta siempre |
| `ctx_recall` | Busca en los mensajes guardados de la conversación (vive en `mayo-agent`: necesita la base) | ninguno |

- **Rutas.** Todo pasa por `ToolContext::resolve` (`mayo_permissions::resolve_path`):
  relativas a la carpeta de trabajo, `~`, «Escritorio»; se clasifica la ruta
  real (un enlace que apunta afuera cuenta como afuera).
- **Leer antes de cambiar.** `ToolContext::files` (`fs/track.rs`) anota el
  tamaño y la huella (FNV-1a) de cada archivo que el agente lee o escribe.
  Editar, sobrescribir y borrar exigen que el archivo esté anotado y siga
  igual; si no, la herramienta falla diciendo que hay que leerlo (otra vez).
  Para borrar un binario o algo enorme basta haberlo consultado con `fs_info`.
- **Escritura atómica** (`fs/atomic.rs`): temporal en la misma carpeta,
  `fsync`, renombrado, relectura. A través de un enlace se escribe en su
  destino. Un archivo de solo lectura no se pisa. Límites en `PLATAFORMAS.md`.
- **Salidas enormes** (`spill.rs`). Lo que pasa de 30.000 caracteres se guarda
  entero en `<home>/data/spill` y al modelo le llega el recorte (principio y
  final) con la ruta: lo lee por tramos con `fs_read` o lo busca con
  `fs_grep`. Es la única carpeta de datos de `mayo` que el agente puede leer
  (y nunca escribir a mano). Se borra al cerrar la sesión; lo que deje una
  sesión que murió, a los 3 días. El motor aplica el mismo tope (60.000) a
  cualquier herramienta, también a las que vengan después.
- **Búsquedas.** `fs_find`/`fs_grep` no siguen enlaces, se saltan `.git`, los
  binarios y los archivos con secretos (`.env`, llaves): esos se leen de uno
  en uno, con permiso.
- **Consola.** PowerShell en Windows (`pwsh` si está; salida en UTF-8 y el
  código de salida del último programa) o `cmd` si se pide; bash en Linux y
  macOS. Sin entrada (`stdin` nulo), sin paginador ni preguntas de git, sin
  ventana de consola propia (no puede pintar en la terminal de la TUI).
  stdout y stderr se juntan en orden de llegada. Se guarda como mucho 1 MiB
  (se descarta lo más viejo); al modelo le llegan 30.000 caracteres
  (principio y, sobre todo, final) y el resto queda en disco.
- **`cmd`.** El analizador de riesgo no entiende su sintaxis: cada parte se
  clasifica como PowerShell, nunca cuenta como «solo lectura», las reglas ven
  `cmd /c …` y no se puede recordar en la sesión.
- **Procesos.** Matar es matar el árbol: `taskkill /T /F` en Windows; en
  Unix, `TERM` al grupo de procesos y `KILL` si en 1,5 s no cayó. Sin
  `unsafe`. Los de segundo plano mueren al cerrar la sesión y hay un tope de
  16 a la vez.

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

Cada `Deny` que sale de `decide` (y la regla «no» de una herramienta sin
acción) llega a la cara como `PermissionDenied`, con la causa estructurada
de `Decision` (`cause`, `rules`) y un `target` sin URL: el host para red, la
ruta para archivos, el resumen del plan para lo demás. Un «no» de la persona
en el diálogo no lo emite (ya tiene `PermissionResolved` y `ToolFinished`).

Sin persona (`mayo -p`) lo que preguntaría se niega: es la misma `decide`
con `interactive = false`, que devuelve `Deny` con causa
`ApprovalRequired`. `headless.rs` escribe una línea `mayo: negado …` por
negación (o, con `--json`, el evento tal cual), cuenta las negaciones por
`reason` y calcula el código: primero el del turno (0, 1, 2, 3, 130) y el
4 solo en lugar de un 0 si hubo alguna `ApprovalRequired`. Con `--json`
cierra con la línea `exit`, que no es un `AgentEvent` (`docs/FASE5.md`
§1.8). Stdin solo es texto del mensaje; ninguna variable aprueba nada.
`mode` y `permissions` solo se leen de la configuración de la persona: un
repositorio clonado no puede darse permiso a sí mismo.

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
| Ejecución | Lecturas seguidas en paralelo; lo demás en serie | Leer no depende del orden; los efectos sí, y los permisos se preguntan de uno en uno |
| Contexto | Estimar por caracteres y calibrar con el uso real; podar antes de resumir | Sin tokenizador por proveedor (cada uno cuenta distinto); podar es gratis y no pierde decisiones |
| Compactación | El resumen reemplaza lo que ve el modelo, no lo guardado; lo pedido por la persona va textual | Un mal resumen no puede perder una instrucción ni borrar la conversación |
| Lectura previa | Huella del contenido, no la fecha | La fecha miente (resolución de 1–2 s, herramientas que la restauran); el contenido no |
| Escritura | Temporal + `fsync` + renombrado | Entero o nada; cuesta los enlaces duros y las ACL propias (documentado) |
| Búsqueda | `ignore` + `globset` + `regex` | `.gitignore` bien hecho no es trivial; `regex` es de tiempo lineal (el patrón lo escribe el modelo) |
| Procesos | `taskkill` / `kill` al grupo, por proceso | Matar el árbol sin `unsafe` ni dependencias de plataforma |
| Firmas | `Part::ToolCall.signature` opaca | Gemini exige de vuelta la `thoughtSignature` de cada llamada |

## 4. Qué está verificado y qué no

Verificado al 2026-11-11, con Rust 1.99.1:

| | Windows 11 (MSVC) | Linux (Ubuntu 26.04, WSL2) | macOS |
| --- | --- | --- | --- |
| `cargo test --workspace` | 271 pasan, 0 fallan | 272 pasan, 0 fallan | sin correr (el CI aún no lo ha corrido) |
| `cargo clippy --workspace --all-targets -- -D warnings` | limpio | limpio | sin correr |
| `cargo fmt --all --check` | limpio | limpio | — |
| `cargo build --release` + `--version`, `sessions`, `doctor` | sí (8,9 MB) | sí | sin correr |

(5 tests más quedan sin correr en los dos: los de proveedores y del agente
con un modelo real, que se piden a mano; ver `docs/VALIDACION.md`. Linux tiene uno más que Windows porque los de enlaces
simbólicos solo corren en Unix y el de `cmd` solo en Windows.)

- Adaptadores: codificación y decodificación con SSE grabado (texto,
  razonamiento, llamadas a herramientas en paralelo, firmas de Gemini, uso,
  errores y cortes) y contra un servidor HTTP local (cabeceras de clave,
  rutas, 429 con `retry-after`, 401, sin conexión). Reconocer «la
  conversación no cabe» con el texto de cada API.
- Herramientas (43 tests, todos con ejecución real en una carpeta temporal):
  leer por tramos, binarios y carpetas; crear, sobrescribir y editar (único,
  repetido, CRLF); **no editar, sobrescribir ni borrar lo que no se leyó o
  cambió por fuera**; **escritura atómica** (sin temporales, original
  intacto si falla, solo lectura respetado, permisos y enlaces en Unix);
  **`fs_delete`** (archivo visto, carpeta vacía, enlace sin su destino);
  no dañar archivos que no son UTF-8; **volcado a disco** de salidas
  enormes; listar; buscar por nombre y contenido respetando `.gitignore` y
  saltando secretos; metadatos; PowerShell, `cmd` y bash de verdad (salida,
  stderr, código, UTF-8, carpeta, tiempo límite que mata el proceso,
  cancelación); procesos en segundo plano.
- Permisos (56 tests): además de las tablas portadas, los alias de Windows
  (puntos y espacios finales, flujos alternos, dispositivos).
- Contexto (9 tests puros): estimación, calibración, presupuesto, poda
  (lecturas superadas, resultados viejos, errores intactos, idempotente),
  corte que nunca separa una llamada de su resultado, lo pedido por la
  persona textual entre compactaciones, resumen de emergencia, recuperación.
- El ciclo (40 tests con `ScriptedProvider` y herramientas reales). Lo de
  antes (encadenar pasos, errores que vuelven al modelo, permisos, cancelar,
  salida en vivo, tope de pasos, ids únicos) y lo nuevo: lecturas a la vez
  (4 lecturas de 250 ms en menos de 900 ms; lo que cambia algo, de uno en
  uno) con los resultados en orden; leer antes de editar y cambio ajeno
  conservado; compactar al no caber, con lo pedido textual, sin perder
  mensajes y **recordándolo al reabrir**; resumen que falla; `/compact`;
  «no cabe» del proveedor; llamada repetida, ciclo A-B, tres rechazos;
  tope de llamadas y reanudar; tope de tiempo del turno (mata el comando);
  herramienta que tarda demasiado; **reparar y reanudar un turno cortado a
  mitad de un paso**; comprobación antes de terminar; respuesta vacía;
  salida enorme a disco y borrada al cerrar; `ctx_recall`; plan que cambia
  entre el permiso y la ejecución.
- **El binario de punta a punta** (`crates/mayo/tests/scenario.rs`, en
  Windows y en Linux): `mayo -p --json` contra un servidor que habla Chat
  Completions por SSE (lo único simulado es el modelo). Arregla un fallo en
  un proyecto en disco: la edición a ciegas vuelve como error, lee con dos
  herramientas a la vez, edita, el motor no acepta el «listo» sin comprobar,
  corre un comando y termina; `-c` sigue la conversación guardada. Y sin
  nadie delante no borra, ni en modo `auto`.
- **Comportamiento** (`crates/mayo/tests/behavior.rs`, fase 4): el binario
  real con un modelo simulado **reactivo** que decide leyendo lo que recibe
  (un dato perdido hace fallar el test) en diez tareas completas: analizar,
  corregir con `cargo test` real, recuperarse de siete clases de error,
  continuar tras el tope de pasos y tras matar `mayo` a mitad de un comando,
  y sesiones largas compactadas con un resumidor fiel, uno pobre y uno
  caído. Detalle en `docs/VALIDACION.md`.
- La base: una del esquema 1 se migra al 2 al abrirla sin perder mensajes.
- De la fase anterior, sin repetir ahora: la TUI en una pseudo-terminal real
  (ConPTY): streaming, panel, permisos con teclas. Los cambios de esta fase
  en la TUI (avisos del motor, `/resume`, `/compact`) están cubiertos por
  tests del estado y un snapshot, **no** por una sesión en terminal real.

Medido en este equipo en la fase anterior con el binario de release (15 corridas, lanzado desde
Node, que añade su propio costo de crear el proceso):

| Medida | `mayo` Rust | `mayo` TypeScript |
| --- | --- | --- |
| `--version` (mediana) | 34 ms | 1.548 ms |
| `sessions` (abre SQLite y el registro) | 41 ms | — |
| `providers` (lee el llavero) | 41 ms | — |
| Memoria pico de `-p` con una respuesta en streaming | ~13 MB | sin medir |
| Tamaño del binario (con herramientas) | 9,3 MB | necesita Node ≥ 22 |

Sin medir aún: primer token contra un proveedor real, dibujo con
conversaciones largas, memoria de la TUI en sesiones largas (fase 9).

**No verificado todavía:**

- **Ninguna llamada a un proveedor real** (Anthropic, Google, OpenAI ni
  locales). En este equipo no hay claves (ni en el entorno ni en el llavero)
  ni un servidor local, y no se pudo montar uno: Docker tiene su disco en
  solo lectura y la instalación de Ollama no se autorizó. Lo que sí queda
  listo es la prueba: `crates/mayo-providers/tests/live.rs` pasa a cada
  proveedor por texto en streaming con su consumo, una llamada con
  argumentos, varias llamadas en una respuesta, la vuelta completa con
  resultados (uno con error) y firmas de razonamiento, y una clave mala.
  Con una clave se corre en un minuto (ver el README). Hasta entonces, el
  formato de Anthropic y de Google sale de su documentación y de SSE
  grabado, no de la API viva; la `thoughtSignature` de Gemini también.
- **macOS**: nada corrió allí. El CI lo comprobará (`macos-latest`).
- **Linux con llavero real** (Secret Service): los tests usan `MAYO_NO_KEYRING=1`.
- **Calidad del resumen de compactación con un modelo real**: probado con
  tres resumidores simulados (fiel, pobre, caído) y que, aun con uno pobre,
  las instrucciones siguen textuales y los detalles se recuperan con
  `ctx_recall`. Qué tan bien resume un modelo real lo mide
  `live_agent.rs`, sin correr por falta de clave.
- **La estimación de tokens** contra el conteo real de cada proveedor: la
  calibración está probada con números inventados.
- **Observado una vez, sin reproducir:** en la primera corrida completa en
  Linux, los dos tests del escenario tardaron más de 60 s (pasaron); en tres
  repeticiones tardaron 0,2 s. Coincidió con la compilación y con el disco
  del equipo al 99 %.
- Qué tan bien usa un modelo real estas herramientas: `live_agent.rs` lo
  mide en dos tareas (arreglar y comprobar, recordar tras compactar); sin
  correr por falta de clave. Evals amplios, fase 9.

## 5. Lo que falta, por fase

> Esta es la numeración original, por áreas. El orden de trabajo y la
> numeración que usan los commits están en `docs/ROADMAP.md` (fuente única
> de verdad), con la correspondencia entre ambas. La fase 7 de aquí («web y
> ordenador») se reparte en la 5 (web y navegador, `docs/FASE5.md`) y la 6
> (control del equipo) de la hoja de ruta.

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
5. **Motor** — hecho: `mayo-permissions`, el ciclo de herramientas con
   permisos a la cara, reglas desde `config.toml`, modo manual/auto, topes
   de pasos, de llamadas y de tiempo, guardas contra ciclos y rechazos,
   gestión de contexto (estimar, podar, resumir, persistir, recuperar),
   reanudar un turno interrumpido y comprobación antes de terminar. Falta:
   marcar el turno como contaminado cuando entre contenido externo
   (`tainted`, hoy siempre falso porque aún no hay web ni MCP), encaminar un
   turno en curso, instrucciones del proyecto (`AGENTS.md`), perfiles,
   reglas de proyecto que solo restrinjan, marcas de caché de Anthropic
   (la poda cambia el prefijo: hoy solo se poda al compactar).
6. **Herramientas** — hecho: archivos y consola (12 herramientas), leer
   antes de editar, escritura atómica, borrar, lecturas en paralelo, volcado
   a disco de las salidas enormes, `ctx_recall`. Falta: `apply_patch` y
   edición tolerante, mover/copiar archivos, borrar carpetas con contenido
   (con papelera), volcar a disco *mientras* corre el comando (hoy se guarda
   el último MiB), sesiones de consola persistentes, git, inteligencia de
   código (tree-sitter + LSP), sistema, plan/todo, MCP, automatización,
   subagentes.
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
