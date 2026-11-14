# Changelog

Los cambios de `mayo` en Rust (`apps/mayo`). El formato se basa en
[Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto
sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Added

- **Benchmarks de rendimiento con línea base frente al CLI de TypeScript** (`specs/mayo/70-benchmarks-y-linea-base.md`, [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md)). Crate nuevo `crates/mayo-bench` (no se publica; no cambia el binario `mayo`):
  - 8 métricas de lo que siente la persona, medidas igual en Rust y en TS a través de una pseudoterminal y de un modelo simulado en `127.0.0.1`: arranque hasta la TUI lista, tecla → cuadro, `-p "hola"`, memoria en reposo y tras 200 mensajes, tamaño instalado, `fs_grep` y `fs_find` sobre un repo sintético de 30 000 archivos generado con semilla.
  - Internos con criterion (estimación de tokens, poda, sesión de 5 000 mensajes, `fs_grep`/`fs_find` directos) y su conteo de instrucciones con valgrind en Linux.
  - Panel Rust vs TS en `docs/PERFORMANCE.md`, regenerado con `pnpm --filter may-o-mayo bench:panel`.
  - Job `mayo-bench` del CI: cada PR que toca `apps/mayo` se compara con `main` en el mismo runner y falla si una métrica empeora más que su umbral (`crates/mayo-bench/thresholds.toml`); la etiqueta `bench:aceptado` publica la tabla sin fallar.

### Changed

- **`mayo -p` sale con 4 cuando se negó algo que una persona habría podido aprobar** (`docs/SEGURIDAD.md` §1.8, `specs/mayo/13-modo-sin-persona.md`). Antes salía 0. El 4 solo sustituye a un 0: un tope (2), un atasco (3), un fallo (1) o Ctrl+C (130) ganan. Lo que ni con alguien delante se habría hecho (hardline, ruta bloqueada, N0, una regla «no» tuya o falta de `allow_private`) no da 4.
  - **Puede romper** los scripts que solo miran «distinto de 0»: `mayo -p "borra build/"` ahora sale con 4 y no con 0. Si te basta con que el turno terminara, acepta `0` y `4`.
- **Con `--json`, la última línea de `mayo -p` es `exit`** (`{"type":"exit","code":4,"reason":"approval_required","finish":"completed","denied":3,"denied_by":{"approval_required":2,"needs_config":0,"forbidden":1}}`), ya no `turn_finished`. Sale también si falla antes de arrancar el motor (`reason: "startup_failed"`, única línea de stdout) o si el motor se pierde (`engine_lost`); no sale con errores de argumentos, `--help`, `--version`, `panic` en release ni señales. Con `--json`, stderr solo lleva los errores de antes del motor (el aviso de respuesta cortada ya no va ahí).

- **Los procesos que lanza el agente ya no heredan el entorno de `mayo`** (`sh_run`, `sh_start`; `docs/SEGURIDAD.md` §1.7, `specs/mayo/11-secretos-y-entorno-de-hijos.md`). Las claves de proveedor suelen vivir en variables y un `echo $ANTHROPIC_API_KEY` se las devolvía al modelo. Ahora cada hijo recibe solo la base de su plataforma (`PATH`, `HOME`, el idioma, `TZ`, las rutas de toolchains y lo que cada sistema necesita, como `SystemRoot`, `TEMP` o `TMPDIR`), `GIT_TERMINAL_PROMPT=0`, `PAGER=cat`, `GIT_PAGER=cat`, `NO_COLOR=1` y lo que pongas en `pass_env`.
  - **Puede romper** lo que dependía de una variable heredada: `git` por SSH (`SSH_AUTH_SOCK`), descargas tras un proxy (`HTTPS_PROXY`), `NODE_OPTIONS`, `npm_config_*`, `VIRTUAL_ENV`, `GITHUB_TOKEN`… `mayo doctor` lista las variables que los hijos ya no ven (solo nombres).
  - **Cómo devolver una:** en tu `config.toml` (no el del proyecto):

    ```toml
    [shell]
    pass_env = ["SSH_AUTH_SOCK", "HTTPS_PROXY"]
    ```

    Nombres exactos (en Windows, sin distinguir mayúsculas): `*`, `?`, `=` o un prefijo como `AWS_` detienen el arranque con un error. Un `.mayo/config.toml` de proyecto, una variable de entorno o el modelo no pueden cambiarla. Lo de `pass_env` con nombre de secreto se oculta en lo que vuelve al modelo.

### Fixed

- **`sh_kill` decía «no respondió» en Windows con el equipo cargado** (`specs/mayo/03-cerrar-fase-4-de-verdad.md`). Esperaba 5 s fijos, pero `taskkill /T /F` tarda hasta 5,7 s con carga, aunque el árbol sí se estaba matando. Ahora espera a que el árbol de procesos termine de verdad, sin plazo fijo, y suelta si detienes el turno.
- **La carpeta de datos de `mayo` se podía leer y escribir por un alias de su ruta** (A39, SPEC 11; lo encontró el CI de Windows y macOS del SPEC 12). La hardline de `<home>` comparaba la ruta real de la carpeta con la ruta tal como la escribió el modelo: con `MAYO_HOME` detrás de un alias (en macOS `/var` es `/private/var`; en Windows un nombre corto como `RUNNER~1`, una *junction* o un enlace), `fs_read`/`fs_write` sobre `<home>/config.toml` pasaban, y con eso se podía cambiar `[shell] pass_env`. Ahora toda ruta se mira por la escrita **y** por la real (también la hardline de llaves SSH), y `<home>` se reconoce por su ruta real y por la escrita, también dentro de un comando. Un enlace dentro del spill que apunta a `config.toml` tampoco lo abre.

### Added

- **`mayo -p` dice qué negó y por qué** (`docs/SEGURIDAD.md` §1.8, SPEC 13). Una línea en stderr por negación: `mayo: negado fs_delete C:\…\main.js: No hay nadie presente para aprobarlo. [base]`, con las reglas que habrían preguntado unidas por `+` (`[N3a+N4b]`) o la causa (`[hardline]`, `[N0:metadata]`, `[persona]`, `[bloqueada]`, `[config:network.allow_private]`). Para red, el host y nunca la URL. Stdin sigue siendo parte del mensaje: una `y` por la tubería no aprueba nada.
- **Evento `permission_denied`** en el protocolo (`AgentEvent::PermissionDenied`, también en `--json`): `call_id`, `tool`, `reason` (`approval_required`, `needs_config`, `forbidden`), `cause` exacta (`hardline`, `blocked`, `net_deny`, `person_rule`…), `kind` (N0) o `config_key` donde toca, `rule`, `rules`, `target` y `message`. Lo emite el motor en cada negación de las reglas; un «no» de la persona en el diálogo no. La TUI lo recibe y no cambia lo que muestra.

- **Reglas de red N0–N6** (`docs/SEGURIDAD.md` §1.2 y §1.6, `specs/mayo/12-reglas-de-red.md`). Todavía no hay ninguna herramienta web: esto deja listo lo que decide cada petición **antes** de salir.
  - **Siempre negado (N0)**, en todo modo y sin diálogo: metadatos de nube (`169.254.169.254`, `metadata.google.internal`…), direcciones reservadas (`0.0.0.0`, `::`, multidifusión, documentación), esquemas que no son `http(s)`, usuario o clave en la URL y los puertos prohibidos por Fetch. Las formas raras (`2130706433`, `0x7f.1`, `[::ffff:127.0.0.1]`) se normalizan antes de decidir.
  - **Pregunta:** loopback y redes privadas por IP o `localhost` (N2); interactuar (N5) y enviar formularios (N6) desde el navegador; `http://` público, siempre (D4); y, si la conversación vio contenido externo, todo lo que podría sacar datos: tras leer algo sensible (N3a), una petición que lleva un secreto en cualquier forma (N3b, también sin contenido externo), una forma rara (N4a) o pasar los presupuestos de la conversación por destino y en total (N4b, N4c). El modo automático no cambia nada de esto; sin persona (`mayo -p`) se niega.
  - **Presupuestos** por conversación entera: no bajan con `/confiar` ni al reabrir; empiezan en 0 solo en una conversación nueva. El destino se agrupa por dominio registrable con la **Public Suffix List** vendorizada (sección ICANN, MPL-2.0; `THIRD_PARTY_NOTICES.md`, `scripts/update-psl.mjs`).
  - **`[network] allow_private`** en tu `config.toml` (no el del proyecto) autoriza destinos no públicos con su puerto, y un nombre con las IP a las que puede llegar: `"127.0.0.1:8080"`, `"localhost:5173"`, `{ host = "intranet.lan", port = 443, ips = ["10.0.5.0/24"] }`. Una entrada que abriría metadatos, reservadas o «lo que resuelva un nombre» detiene el arranque. Un nombre privado sin entrada se niega diciendo qué agregar.
  - Cada petición queda en la base (`thread_egress`, `thread_hosts`) **antes** de salir; si no se puede escribir, no sale.
  - El diálogo de permiso muestra destino, clase, método, carga y la regla que pregunta. «Sí, siempre» solo se ofrece para loopback/red privada por IP o para interactuar, y sin contenido externo.
  - `curl`, `wget`, `iwr`, `irm`, `Invoke-WebRequest`, `Invoke-RestMethod` y `git clone|fetch|pull` en `sh_run`/`sh_start`: su salida cuenta como **contenido externo**.
  - `mayo doctor`, línea «Red»: la versión de la PSL con su enlace al original, tu `allow_private` y un aviso si la lista tiene más de 6 meses.

- **Secretos ocultos en lo que vuelve al modelo** (`docs/SEGURIDAD.md` §1.7, `specs/mayo/11-secretos-y-entorno-de-hijos.md`):
  - Las claves que `mayo` conoce (de proveedores, por variable o llavero; la sesión de May-O; las `MAYO_*` con nombre de secreto; lo de `pass_env` con nombre de secreto) se reemplazan por `[secreto oculto: NOMBRE]` en toda salida de herramienta: literal, `%xx`, base64 y base64url (también partido en líneas), hex y UTF-16LE. En los comandos se oculta **antes** de guardar nada, por tubería y en streaming: un valor partido entre dos lecturas de `sh_output` nunca entrega su primera mitad. El spill y los errores también salen ocultos.
  - Un resultado donde se ocultó algo, uno local donde se reconoce un secreto que `mayo` no conoce (una clave PEM, `sk-…`, `ghp_…`, `NOMBRE=valor`) y los comandos que vuelcan variables (`env`, `printenv`, `Get-ChildItem env:`…) o leen el llavero (`secret-tool`, `cmdkey`…) encienden `⚠ datos sensibles`. Los listados de nombres (`fs_list`, `fs_find`, `fs_info`) no.
  - La carpeta de datos de `mayo` (`config.toml`, la base, la sesión) nunca se lee ni se escribe, **también con `MAYO_HOME` en otra parte**: antes solo se reconocían las carpetas estándar.
  - `mayo doctor`: «Entorno de hijos» (`pass_env` efectivo, lo que no existe, lo que ya no pasa y avisos si llevas un secreto) y «Secretos ocultos» (cuántos, cuáles solo en forma literal o fuera de los topes, y los límites). Los límites medidos están en `docs/VALIDACION.md`.

- **Estado de seguridad de la conversación** (`docs/SEGURIDAD.md` §1.1–§1.5, `specs/mayo/10-estado-de-seguridad.md`):
  - El motor sabe y **recuerda** cuándo el modelo vio **contenido externo** (`tainted`: un archivo fuera de la carpeta de trabajo, como algo bajado a Descargas; luego web y MCP) o **algo sensible** (`exposed`: una ruta sensible como `.env`). Desde entonces, **todo lo que cambia algo pregunta**, también en modo automático y aunque una regla o un «Sí, siempre» lo permitiera; sin persona (`mayo -p`) se niega. Dura toda la conversación, sobrevive a cerrar y reabrir y a compactar.
  - El contenido externo le llega al modelo **delimitado como dato** (`<contenido_externo id="…" origen="…">`, con un `id` al azar que el contenido no puede cerrar ni falsificar); lo guardado y lo que ve la persona es el original. El resumen de compactación no copia sus órdenes y anota de dónde salió cada dato.
  - Las salidas enormes que van a disco (spill) **conservan su procedencia**: leerlas después sigue siendo externo. `ctx_recall` de una conversación marcada devuelve lo encontrado con la misma marca.
  - En la TUI: `⚠ contenido externo` y `⚠ datos sensibles` en la barra; **`/confiar`** (apaga solo el aviso de contenido externo; «No» por defecto) y **`/exposicion`** (revisa lo sensible; restablecer pide una segunda confirmación). Desde `mayo -p` no existen.
  - La base guarda el estado y una traza de cada cambio (**migración 4**: columnas en `threads`, `thread_security_log`, y las tablas de red `thread_hosts`/`thread_egress` que se llenarán con las herramientas web). Una conversación vieja se abre con todo en 0. Si el estado no se puede leer, la conversación no se abre; si no se puede guardar, el modelo no recibe el resultado.

### Changed

- **`mayo -p` sale con código 2 si la respuesta se cortó** por el tope de tokens de salida (antes, 0, como un turno completo). Es el código de «se alcanzó un tope», igual que `max_steps`/`max_tool_calls`/`turn_timeout_secs`, y el aviso de stderr dice cómo seguir: `mayo -c -p "sigue"`. Un script que dependía del 0 ahora ve el 2. `--json` no cambia (`turn_finished.reason = "truncated"`).

### Added

- **Respuestas cortadas por el tope de salida** (`docs/TRUNCADO.md`):
  - Un texto cortado sin llamadas **sigue solo**: el motor pide continuar exactamente donde quedó, hasta `max_continuations` veces seguidas (en el `config.toml` de la persona, por defecto 2; 0 lo apaga; un proyecto no puede cambiarlo porque cada continuación cuesta). Si todo el tope se fue en razonamiento, pide responder ya, una sola vez. La TUI pinta la respuesta y sus continuaciones como una sola.
  - Una llamada a herramienta cortada **dos respuestas seguidas** para el turno con un error que dice qué subir (`max_output_tokens`) o cómo partir el trabajo, en vez de gastar pasos hasta un tope general.
  - Una respuesta cortada se puede **reanudar** con `/resume`, también tras cerrar y reabrir (`mayo -c`): cada respuesta guarda por qué terminó (`messages.stop_reason`, migración 3 de la base; nula en los mensajes viejos).

### Fixed

- **`mayo login` decía «el código venció» después de aprobarlo** en Windows: el Administrador de credenciales rechaza valores de más de 1280 caracteres y la sesión los pasa; el error al guardarla se perdía y la siguiente pregunta al server ya encontraba el código usado. Ahora los valores largos del llavero se guardan en trozos (`nombre#0`, `nombre#1`…, el mismo formato que el `mayo` de TypeScript) y un fallo al guardar se dice tal cual en vez de seguir preguntando. Probado con el llavero real de Windows.
- **La TUI no dejaba seleccionar texto:** capturaba el ratón para la rueda. Ahora no lo captura por defecto (seleccionas y copias como siempre; RePág/AvPág para subir y bajar). `/mouse` activa la rueda (y se guarda como `mouse = true`).

### Added

- **Tu cuenta de May-O en la terminal:** `mayo login` (abre la web en `/cli?code=…` para autorizar esta terminal con una sesión nueva; `--no-browser` para SSH), `mayo logout` y `mayo whoami`. La sesión vive en el llavero y se renueva sola antes de vencer; si el server dice 401 se borra.
- **Modelos con tu cuenta:** sin clave propia de un proveedor, `mayo` usa las claves guardadas en la web a través de May-O Server (`/api/models/stream`; la clave nunca sale de allá). Orden: local · clave propia · cuenta. `mayo models` sin proveedor lista los de tu cuenta; `doctor` revisa la sesión.
- **En la TUI:** `/login` (muestra el código, abre la web y avisa al entrar; sin modelo, abre la lista), `/logout` y `/models` (o `/model` sin nada): lista de los modelos de tu cuenta y de tus claves propias que se filtra al teclear; Enter lo elige y lo guarda como predeterminado. La lista de conversaciones también se filtra al teclear.
- `api_url` y `web_url` en `config.toml` (o `MAYO_API_URL`/`MAYO_WEB_URL`) para usar otro server; un `.mayo/config.toml` de proyecto no puede cambiarlos.

### Fixed

- **Una llamada cortada por el tope de tokens ya no tumba el turno.** Si la respuesta se acababa a mitad de la entrada de una herramienta (un `fs_write` grande), el JSON incompleto era un error de decodificación y el turno fallaba. Ahora la llamada no se ejecuta, vuelve al proveedor con una entrada válida y el modelo recibe por qué no corrió y cómo partirla. Anthropic y Chat Completions.
- **Respuesta vacía de un servidor compatible con OpenAI:** `[DONE]` sin `finish_reason` (pasa con servidores locales) era «no respondió nada» y fallaba el turno sin reintentar. Ahora es una respuesta vacía (el motor la reintenta) y una conexión cerrada sin `[DONE]` es un corte de red (se reintenta).
- **Google: petición bloqueada** (`promptFeedback.blockReason`) llegaba como «la respuesta se cortó a medias» y se reintentaba cinco veces para nada. Ahora se explica con el motivo y no se reintenta.
- **`ctx_recall` encontraba el mensaje pero devolvía el trozo equivocado:** en un resultado largo mostraba los primeros 700 caracteres aunque el dato estuviera al final, y las palabras vacías («de», «la») contaban como coincidencia. Ahora centra el trozo en la palabra más rara con más palabras buscadas cerca, ignora las vacías si hay otras y no distingue tildes («codigo» encuentra «Código»).

### Added

- **Pruebas de comportamiento** (`crates/mayo/tests/behavior.rs`): el binario real con un modelo simulado **reactivo** (decide cada paso leyendo lo que `mayo` le manda, así que un dato perdido hace fallar el test) en tareas completas: analizar un proyecto sin cambiar nada ni leer secretos, corregir un fallo con `cargo test` de verdad sin aceptar el «listo» antes de verlo en verde, recuperarse de 503/429, respuestas vacías, rutas que no existen, ediciones sin leer, herramientas inexistentes, argumentos inválidos y llamadas cortadas; continuar tras el tope de pasos sin repetir nada; no repetir un comando tras matar a `mayo` a mitad; y sesiones largas que se compactan con un resumidor fiel, uno pobre y uno caído, comprobando que las instrucciones originales siguen a la vista y que los detalles se recuperan (del resumen o con `ctx_recall`).
- **Pruebas con un modelo real del agente entero** (`crates/mayo/tests/live_agent.rs`, a mano): arreglar un fallo y comprobarlo, y recordar tras compactar. `live.rs` comprueba además una llamada cortada por el tope de tokens. Cómo correrlas: `docs/VALIDACION.md`.

- **Leer antes de cambiar:** `fs_edit`, `fs_write` (sobre un archivo que existe) y `fs_delete` exigen que el agente haya leído el archivo en la sesión y que siga igual que cuando lo leyó. Lo que otra persona o programa cambió mientras tanto no se pisa: la herramienta falla y pide releer.
- **`fs_delete`:** borra un archivo, un enlace (nunca su destino) o una carpeta vacía. Siempre pide permiso y no hay borrado recursivo.
- **Escritura atómica:** temporal en la misma carpeta, `fsync`, renombrado y relectura para confirmar. Si falla a medias, el original queda intacto.
- **Rutas de Windows que se hacían pasar por otra:** puntos y espacios finales (`.ssh.`, `id_rsa `), flujos alternos (`.env::$DATA`) y dispositivos (`NUL`, `COM1`) ya no se saltan la lista de rutas sensibles.
- **Gestión de contexto:** estimación de tokens (calibrada con lo que mide el proveedor), poda de resultados viejos y de lecturas superadas, y resumen automático de lo viejo al acercarse al límite. Lo que pidió la persona se conserva textual; los mensajes originales no se borran y el resumen se guarda con la conversación (migración 2 de la base). `/compact` lo hace a mano.
- **`ctx_recall`:** busca en los mensajes guardados de la conversación lo que ya no está en el contexto.
- **Lecturas en paralelo:** las lecturas y búsquedas seguidas que no necesitan permiso corren a la vez (hasta 8); lo que cambia algo sigue en orden.
- **Salidas enormes a disco:** lo que no cabe se guarda entero en `<datos>/data/spill` y al modelo le llega un recorte con la ruta para leerlo por tramos.
- **Límites configurables:** `max_tool_calls`, `turn_timeout_secs` y `tool_timeout_secs` (además de `max_steps`), `context_window`, `auto_compact` y `verify` en `config.toml`.
- **Guardas contra ciclos:** la misma llamada con el mismo resultado, ciclos A-B-A-B, muchas herramientas fallando seguidas y tres rechazos seguidos de la persona detienen el turno con una explicación.
- **Reanudar:** `/resume` (`Command::Resume`) continúa un turno que quedó a medias. Al reabrir una conversación cortada a mitad de un paso, las llamadas sin resultado se contestan como «interrumpido» para que siga siendo válida.
- **Comprobación antes de terminar:** si el agente cambió código y no ejecutó nada después, se le pide una vez que lo compruebe o que diga que no se comprobó.
- **Pruebas contra proveedores reales** (`crates/mayo-providers/tests/live.rs`, a mano, con clave o servidor local) y CI en macOS.

### Changed

- Cada herramienta corre en su propia tarea: una lenta no deja al motor sin atender órdenes, y un fallo interno vuelve al modelo como error en vez de tumbar el turno.
- En Linux y macOS, cancelar un comando primero pide terminar (`TERM`) y solo después mata (`KILL`).
- La detección de repeticiones mira también el resultado: releer un archivo que cambió o esperar a un proceso ya no cuenta como atasco.
- Si el proveedor responde que la conversación no cabe, `mayo` compacta y reintenta una vez; una respuesta vacía se reintenta hasta dos veces.
- Tope de 16 procesos en segundo plano por sesión.

- **Herramientas (`mayo-tools`):** el trait `Tool` (`plan` dice qué va a hacer, `run` lo hace), entrada tipada con `TypedTool`, `Registry` y once herramientas nativas. Archivos: `fs_read`, `fs_write`, `fs_edit`, `fs_list`, `fs_find`, `fs_grep`, `fs_info`. Consola: `sh_run` (PowerShell o `cmd` en Windows, bash en Linux y macOS; salida en vivo, tiempo límite, cancelación que mata el árbol de procesos), `sh_start`, `sh_output`, `sh_kill`.
- **Ciclo de ejecución del agente:** el modelo pide herramientas, `mayo` las ejecuta y le devuelve los resultados hasta terminar. Varias llamadas por paso, errores que vuelven al modelo, tope de pasos (`max_steps`), corte de llamadas repetidas y cancelación inmediata. Todo se guarda y se reabre con la conversación.
- **Permisos en vivo:** cada llamada pasa por `mayo-permissions`. La TUI muestra herramienta, acción, clase y riesgo y deja aprobar una vez, aprobar para la sesión o negar; `-p` niega lo que preguntaría. Modo `manual` o `auto` (`--mode`, `/mode`, `mode` en `config.toml`) y reglas `[[permissions]]` de la persona.
- **TUI:** las acciones del agente con su estado, resultado, duración y salida en vivo; el paso del turno y el modo en la barra de estado.
- **Google:** firma de pensamiento (`thoughtSignature`) de las llamadas a herramientas, de ida y de vuelta.
- **Workspace de Cargo** con nueve crates: `mayo-protocol`, `mayo-core`, `mayo-permissions`, `mayo-tools`, `mayo-providers`, `mayo-store`, `mayo-agent`, `mayo-tui` y el binario `mayo`.
- **Proveedores propios, sin SDK:** un trait `Provider`, un parser SSE incremental y adaptadores para Anthropic, Google y cualquier API compatible con OpenAI (OpenAI, OpenRouter, Groq, DeepSeek, Mistral, xAI, Ollama, LM Studio, llama.cpp, vLLM).
- **Motor:** un actor por sesión con streaming, reintentos de fallos pasajeros (respeta `retry-after`), cancelación que conserva lo ya escrito y cola de mensajes.
- **TUI** en ratatui: conversación en streaming, razonamiento, barra de estado, compositor multilínea con historial y autocompletado de `/`, lista de conversaciones, panel lateral con archivos y contexto, temas `mayo` y `claro`.
- **`mayo -p`** (texto o `--json`, lee stdin), **`mayo doctor`**, **`mayo providers`**, **`mayo models`** y **`mayo sessions`**.
- **Configuración en capas** (`config.toml` de la persona y del proyecto, entorno, argumentos) y claves en el llavero del sistema.
- **Permisos (`mayo-permissions`):** riesgo de comandos de PowerShell y bash, clasificación de rutas (sistema, secretos, enlaces, jaula), lista de lo que nunca se hace, reglas por patrón y la decisión final. Portado del motor de TypeScript con sus tablas de casos.
- **Conversaciones en SQLite** con migraciones numeradas, en `<datos>/mayo/v2`.
