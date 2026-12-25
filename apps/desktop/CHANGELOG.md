# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

## [0.6.1] - 2026-12-25

### Fixed

- **Seguridad: las acciones del computador ya no se hacen antes de que las apruebes.** En Work, en el chat y por voz, apagar o reiniciar, vaciar la Papelera, cerrar ventanas, mirar la pantalla, bloquear o hacer clic en «pagar/enviar/borrar» se ejecutaban apenas el modelo las pedía, y el permiso se preguntaba cuando ya habían ocurrido. Ahora esperan tu «sí»; con un «no», no pasa nada.
- **Modo Auto ya no apaga ni borra sin preguntar.** Apagar/reiniciar/suspender, vaciar la Papelera, cerrar ventanas, los clics y diálogos que pagan, envían o borran, y conectarse a tu Chrome piden permiso también en Auto.
- **Las reglas «no» y las lecturas sin nadie presente se respetan en todas las herramientas de archivos** (motor `@may-o/agent`): leer, listar, buscar e info de un archivo no corrían el control al ejecutarse, así que una regla «no» de la persona no las frenaba y una tarea programada podía leer un `.env` sin permiso.
- **Conectores después de leer una página o un correo:** herramientas como «enviar mensaje» de Slack, «crear página» de Notion o «actualizar evento» del calendario no se reconocían como acciones que mandan algo (el verbo no iba al principio del nombre) y corrían sin preguntar. Ahora preguntan.

### Changed

- Titular y responsable de los datos: Verlun, con su correo. Versión legal 2026-12-24.
- Instaladores con el copyright de Verlun.
- **Los instaladores y las actualizaciones salen del repo de May-O** (etiquetas `desktop-vX.Y.Z`), no de `may-o-desktop-releases`. **Quien tenga la 0.6.0 o anterior debe instalar esta versión a mano una vez**; desde ahí se actualiza sola.
- Dependencias a su última versión compatible.

## [0.6.0] - 2026-10-15

### Added

- **Uso de May-O Work:** Configuración → Uso tiene una sección «May-O Work» con las respuestas, los tokens y el costo de Work del escritorio (también la voz y sus tareas). Cuenta desde esta versión; los modelos locales no pasan por la cuenta.
- **Skills Hub en tu cuenta (espacio Chat):** Extensiones → Habilidades → Descubrir → «Desde GitHub» instala skills en tu cuenta, igual que en la web y el teléfono, para usarlas en el chat. El hub de Work (skills en este equipo, con sus scripts) está en Configuración → Asistente.
- **Tu propio Chrome para el asistente:** si se lo pides, Mayo se conecta a tu Chrome (o Edge, o Brave) con tus sesiones abiertas (`browser_connect`, siempre con tu permiso). Hay que activar la depuración remota en chrome://inspect/#remote-debugging y aceptar el aviso de Chrome. Mayo lee y maneja tus pestañas, pero abre las suyas en una ventana aparte y solo cierra esas; «vuelve al navegador de Mayo» lo desconecta.
- **Consola y diálogos de las páginas:** `browser_console` muestra los errores de JavaScript, avisos y recursos que fallaron; los avisos (`alert`) se aceptan solos y se cuentan, y un `confirm` o «¿salir de la página?» queda esperando hasta que el asistente lo responde con `browser_dialog` (pagar, enviar o borrar pide tu confirmación, como los botones).
- **Voces que leen sin internet:** en la llamada de voz, «En este equipo» trae cuatro voces en español (México, Argentina, España) que corren con Piper en tu PC. Cada una se descarga una vez (60 a 115 MB) y después lee cada frase en menos de medio segundo, sin claves ni saldo; el asistente («Mayo») las usa igual que las demás y «más despacio/rápido» también les cambia la velocidad. Por ahora en Windows y Linux x64.
- **Modo dictado:** «Mayo, modo dictado» y lo que dices se escribe en la ventana que tengas al frente (un correo, un documento). «Nueva línea» o «punto y aparte» saltan de renglón; «fin del dictado» (o 20 s callado) termina.
- **«¿Qué estaba haciendo?»:** May-O mira lo último de Work (conversaciones, proyecto, lo último que pediste y lo que cambió) y te lo cuenta en una o dos frases.
- **Rutinas que corren solas:** en Configuración → Asistente → Rutinas, cada rutina puede correr sola al desbloquear el equipo dentro de una franja de horas (por defecto, de 7:00 a 10:00 entre semana), una vez al día. Se guarda en este equipo.
- **`/insights` en Work:** escribe `/insights` (o `/insights 7`) y May-O te cuenta cómo lo has usado en este equipo: conversaciones, días, tokens y costo por modelo, herramientas más usadas y con errores, proyectos y a qué hora trabajas más.
- **Traer de otros agentes:** Configuración → Asistente → «Traer de otros agentes» trae las conversaciones de Claude Code, Codex y OpenCode de este equipo (solo el texto, como conversaciones de Work en el proyecto de su carpeta, sin duplicar), sus instrucciones globales y las memorias que copies de ChatGPT o Claude.
- **El asistente maneja el equipo también en macOS y Linux:** música y volumen, bloquear, ventanas abiertas (traer al frente, cerrar, ver el escritorio), escribir y pulsar atajos, abrir apps y páginas de Configuración, apagar/reiniciar/suspender, vaciar la Papelera y la batería en «info del sistema». En macOS con AppleScript (los atajos «ctrl» se vuelven ⌘); en Linux con pactl, playerctl, xdotool y wmctrl (si falta uno, dice cuál instalar). El brillo sigue solo en Windows y Linux.
- **Mirar y crear imágenes:** en Work y por voz, May-O mira capturas, fotos y gráficos de tu equipo y responde lo que preguntas (solo deja la respuesta en la conversación), y crea imágenes que guarda en la carpeta de trabajo o en Imágenes/May-O. Configuración → Asistente → «Modelo para ver imágenes» (sin elegir, el de la conversación) y «Modelo para crear imágenes» (GPT Image, DALL·E 3 o Imagen 4, con tu clave de OpenAI o Google, la de este equipo o la de tu cuenta).
- **Skills Hub para Work:** Configuración → Asistente → «Skills de GitHub para Work» busca skills del formato de agentskills.io en un repo (`dueño/repo`, una ruta o una URL), las revisa antes de instalar (formato, inyecciones, scripts peligrosos) y muestra el veredicto, los archivos y el commit. Las de «precaución» piden que lo confirmes; las peligrosas no se instalan. Quedan como skills personales de Work con su procedencia; se pueden actualizar desde la misma fuente o quitar (quedan archivadas). Avisa si alguien cambió sus archivos después.
- **Detector ligero de «Mayo»:** un modelo pequeño (openWakeWord, entrenado con voces sintéticas y voz real) escucha «Mayo» en español y «May-O» en inglés antes de transcribir. Solo esas frases pasan a whisper: con la tele o una conversación cerca el procesador ya no trabaja con cada frase. Se apaga en Configuración → Asistente → Despertar, y la sensibilidad también lo mueve.
- **Mirar la página con números:** `browser_screenshot` dibuja el número de cada elemento sobre la captura (el modelo ve qué tocar) y `browser_click_point` hace clic en un punto de la imagen para lo que no tiene número (mapas, gráficos, lienzos).

### Fixed

- Work: el aviso de la barra de abajo (p. ej. «1 archivo en …, sin commit.» al traer los cambios de un worktree) ya no desaparece cuando la ventana es angosta o los nombres son largos.
- **Navegador de Mayo:** el primer clic en una ventana recién abierta a veces no llegaba a la página (ahora los clics y el Enter van por CDP).

## [0.5.0] - 2026-10-14

Work se vuelve un entorno de código completo (terminal, revisión, worktrees, volver atrás, GitHub, servidores de lenguaje), con modelos locales y claves propias, y se puede compartir una conversación.

### Added

- **Compartir una conversación de Work** («⋯» → Compartir…): sube una copia a tu cuenta y da un enlace público de solo lectura en la web. Se ven los mensajes, el razonamiento, los artefactos y cada paso del agente («Editó login.tsx», «Ejecutó `pnpm test`»), nunca lo que leyó o devolvió; las claves que aparezcan se tapan. La copia se actualiza a mano y se borra al dejar de compartir o al eliminar la conversación o su proyecto. `NEXT_PUBLIC_WEB_URL` (opcional) cambia la web de los enlaces.
- **Formato tras editar en Work:** cada archivo que escribe o edita el agente pasa por el formateador del proyecto (Prettier, Biome, Ruff, Black o gofmt, si el proyecto lo usa). Se apaga con `"format": false` en `desktop.json`.
- **`apply_patch` en Work:** con modelos GPT-5 y Codex, el agente edita con parches de varios archivos; Work muestra el parche al pedir permiso y el diff de cada archivo, con su nombre, al terminar.
- **Agentes y comandos propios en Work:** los `.md` de `.mayo/agents/` y `.mayo/commands/` del proyecto (o de tu carpeta de datos de Work) se vuelven subagentes del agente y comandos del menú «/» (`$ARGUMENTS`, `$1`…, `@archivo`).
- **Servidores de lenguaje en Work:** tras cada edición el agente ve los errores de tipos del proyecto y puede ir a la definición, buscar referencias y símbolos. TypeScript viene incluido (con el `typescript` del proyecto); Python, Go y Rust si tienes Pyright/pylsp, gopls o rust-analyzer. `"lsp": false` en `desktop.json` lo apaga.
- **Terminal integrada en Work:** un panel abajo de la conversación con pestañas de consolas reales (PowerShell 7 o Windows PowerShell; tu zsh o bash en macOS y Linux) en la carpeta del proyecto. Se abre con el botón del encabezado o Ctrl+J (⌘J), se arrastra su borde para cambiar el alto, y las consolas siguen vivas al cambiar de conversación (al volver se ve lo que escribieron). Es tu terminal: el agente no la ve.
- **Revisión en Work:** un panel a la derecha (botón del encabezado o los «+N −M» de la barra de estado) con los cambios sin commit del proyecto: el diff de cada archivo con números de línea, «Revertir» por bloque y por archivo (con confirmación; un archivo nuevo va a la Papelera), y la pestaña Archivos con el árbol del proyecto (lo cambiado, marcado) para ver cualquier archivo. Se actualiza al terminar el agente y al volver a la ventana. Necesita git en la carpeta.
- **Volver a un mensaje y bifurcar en Work:** en tus mensajes, «Volver aquí» quita ese mensaje y lo que siguió y, si quieres, deja los archivos como estaban antes (con la foto del turno en repos de git o los puntos de restauración sin git); el diálogo muestra qué archivos vuelven, tu texto regresa al cuadro para cambiarlo y en Actividad queda para rehacerlo. En las respuestas, «Bifurcar desde aquí» abre una conversación nueva con la historia hasta ahí (los archivos no cambian).
- **GitHub en Work:** con GitHub CLI (`gh`) instalado y con sesión, el agente lee PR, issues, checks y diffs del repo, y con tu permiso (también en Automático) sube la rama y abre un PR o comenta; la tarjeta de permiso muestra el título y el texto que se publican. `/pr` le pide todo el camino. `"github": false` en `desktop.json` lo apaga.
- **Worktrees en Work:** antes del primer mensaje, la barra de la carpeta deja elegir «Worktree aparte»: el agente trabaja en otra carpeta (`~/.mayo/worktrees/…`) con su propia rama `mayo/…` salida de tu último commit, sin tocar la del proyecto; la terminal, la revisión, la rama y «Abrir en…» la siguen. El chip «Worktree» trae sus cambios a la carpeta del proyecto (sin commit; si algo choca no cambia nada) o quita el worktree. Las conversaciones en un worktree llevan su icono en la barra lateral.
- **Instancia remota:** Configuración → «Instancia remota» agrega tu propio servidor de May-O (`mayo serve`) con su dirección y tu token (cifrado con el almacén del sistema en `remote-instance.json`), prueba la conexión, elige el modelo de allá y «Conectar Telegram» muestra el QR del enlace del bot con tu código. En Work → «Tu servidor» hablas con su agente (permisos, preguntas, plan, encaminar y detener); todo queda guardado en el servidor.
- **Modelos locales en Work y en la voz:** Ollama y LM Studio se detectan solos; llama.cpp, vLLM, LocalAI o cualquier servidor compatible con OpenAI («Otro compatible con OpenAI»), con su dirección. Configuración → Proveedores → «En tu equipo». Work y «Mayo» los llaman directo desde el PC.
- **Claves solo en este equipo:** OpenRouter, OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral y xAI, cifradas con el almacén del sistema (DPAPI, Llavero, libsecret) en `provider-keys.json`. Work y la voz llaman al proveedor directo, sin pasar por May-O Server ni contar para los límites de la cuenta; el chat sigue con las claves de la cuenta.
- **Catálogo de models.dev** para las claves propias: precio, contexto, herramientas e imágenes (guardado un día; sin red, el último).
- **Modelo de respaldo** (Configuración → Asistente): si el modelo de Work o de la voz falla antes de responder (sin saldo, caído, sin internet), el mismo paso sigue con este y lo avisa.
- **Sin conexión:** con un modelo local, Work, la voz, la memoria y los trabajos programados siguen sin internet (la sesión y el perfil quedan guardados en el equipo; sin red ya no te saca de la cuenta).
- **Pantalla de fallo de arranque:** si el servidor local no arranca o se cae, en vez de una ventana en blanco: qué falló, «Reintentar», «Copiar diagnóstico» y «Abrir registros».
- **Diagnóstico** (Configuración → Escritorio): servidor local y su puerto, May-O Server, sesión, motor de voz, bases de Work (SQLite), micrófono y disco, más el final del registro; «Copiar diagnóstico» oculta tu carpeta personal, tokens y claves.
- **Novedades tras actualizar:** al abrir una versión nueva se muestran sus notas (y las de las versiones que te saltaste). También en Configuración → Escritorio → Novedades.
- **Pruebas e2e sobre Electron** (`pnpm e2e:build && pnpm e2e`, Playwright) con un modelo local falso y sin May-O Server: responder, aprobar y rechazar, deshacer, Plan, modo compacto, lanzador rápido, diagnóstico y claves cifradas. Corren en CI (Windows), junto con las evals en modo replay.
- **Skills v2.** Las skills (de la cuenta y locales) pueden traer archivos de apoyo (`references/`, `templates/`, `examples/`) que la IA lee con `read_skill_file` solo cuando el proceso lo pide; `skill_search` busca entre todas cuando el índice no alcanza (el índice tiene tope y prioriza las fijadas). Editor de extensiones con «Archivos de apoyo» y sugerencias de calidad (`lintSkill` de `@may-o/agent/protocol`). Guía de autoría en `docs/skills.md`.
- Las 8 skills oficiales de Work reescritas como carpetas con guías (multiplataforma, con verificaciones y reglas) y una nueva, **crear-skill**, que enseña al agente a guardar procedimientos con el formato v2. `skill_manage` escribe y quita archivos de apoyo y avisa de problemas de calidad.
- Extensiones oficiales v2 (`plugins/examples`) y `scripts/extensions-sql.mjs`, que genera su migración para May-O Server.

### Changed

- **Switch Chat | Work** redondo, con una pastilla que se desliza al espacio elegido. **Sidebar más compacto** (filas de 32px) y **Configuración reorganizada** en tarjetas con filas y acordeones que guardan los formularios (también Escritorio, Asistente, Instancia remota y las claves de este equipo). La memoria se prende y apaga al tocar el switch.
- **El motor del agente es su propio paquete** (`@may-o/agent`, en `packages/agent` del monorepo `may-o`): `src/agent` sale de la app y el contrato con la interfaz (eventos, esquemas, `skill-lint`) es su subruta `@may-o/agent/protocol`. El escritorio vive ahora en `apps/desktop` del monorepo y se publica con la etiqueta `desktop-vX.Y.Z`. Sin cambios para quien usa la app. Las evals y sus grabaciones se mudaron al paquete.

### Security

- **Contenido externo:** lo que traen los conectores por `tool_call`/`tool_search` y los archivos leídos fuera del proyecto ahora entran marcados y contaminan el turno; tras contenido de afuera, guardar memoria, crear skills o trabajos programados y mandar/crear/borrar en un conector preguntan (sin persona, se niegan). La contaminación sigue entre pedidos del mismo turno (herramientas del PC, aprobaciones). Tests de inyección de punta a punta.
- **Trabajos programados sin persona:** un script previo peligroso o de la lista prohibida ya no corre solo.

### Fixed

- El enlace para compartir un chat apuntaba al Next del equipo (`127.0.0.1`); ahora apunta a la web pública.
- Work exigía una clave de la cuenta aunque el modelo elegido fuera local.
- Si la primera carga de la ventana se interrumpía, no se creaban el lanzador rápido, el asistente de voz ni la bandeja.
- Envolver un modelo con reintentos perdía su proveedor (fallaba con «reading 'split'» en modelos que son clases del AI SDK).
- El curador de skills ahora corre (una vez al día, desde los trabajos programados); antes nunca se llamaba.
- Skills repetidas entre fuentes: una sola por nombre (proyecto > personal > cuenta > oficial). `load_skill` encuentra también por slug («facturas-mensuales»).
- Corregir una skill personal ya no la desfija. Las skills de un proyecto se revisan contra inyecciones antes de entrar al prompt.
- El repaso de fondo solo guarda skills que se pueden seguir (con proceso y reglas).

## [0.4.0] - 2026-10-12

Instaladores para macOS (Apple Silicon) y Linux (x64), y un motor de agente propio para Work y «Mayo».

### Security

- **Clasificador de comandos del agente reescrito:** ya no pasan como «solo lectura» los borrados escondidos en bloques (`gci | % { Remove-Item $_ }`, `% Delete`, `$_.Delete()`, `(Remove-Item x)`), `find -exec / -delete`, `xargs`, `env`, `git diff --output`, `git branch nueva` o `git remote add`. `powershell -EncodedCommand`, `& $cmd`, `[ScriptBlock]::Create` y alias hacia comandos peligrosos son peligrosos (preguntan también en Auto), y la lista de lo que nunca se hace lee el base64. Una comilla tras `"C:\temp\"` ya no esconde el comando siguiente. `ping` y `nslookup` dejaron de ser de solo lectura (podían sacar datos por DNS).
- **Los datos de May-O protegidos donde de verdad están:** `%APPDATA%\May-O` (instalada) además de `may-o-desktop` (desarrollo), y en macOS/Linux; ni leer (la sesión vive ahí) ni escribir, también desde la terminal.
- **Rutas reales:** un enlace o junction dentro de la carpeta que apunta afuera cuenta como afuera.
- **«Sí, siempre» por partes:** `git commit *` ya no aprueba `git commit -m x; node otro.js`. Tras contenido de afuera, un comando con bloques o subcomandos pregunta.
- La terminal del agente apaga `core.fsmonitor` de repos ajenos y nunca se queda esperando una contraseña o un editor.

### Changed

- **Turnos largos:** hasta 200 pasos por respuesta en Work (antes 40), configurable en Configuración → Asistente → «Pasos por turno»; subagentes 60 y trabajos programados 80. Al llegar al límite, May-O resume y basta con escribir «sigue».
- **Menos gasto con Claude:** caché del prompt (system prompt, herramientas e historia) en cada paso del agente y de los subagentes, por Anthropic directo o por OpenRouter: lo repetido se cobra a 0,1×. El costo mostrado ya cuenta el caché.
- **«Modelo de subagentes»** (Configuración → Asistente): explorar e investigar con uno rápido y barato mientras el principal razona con el mejor.
- **Work en macOS y Linux:** la terminal usa tu zsh o bash (con tu PATH), la Papelera es la del Finder o `gio trash`, procesos y sistema sin PowerShell, y las rutas del sistema (`/etc`, `/System`…) bloqueadas.

### Fixed

- Razonamiento con Claude 4.6 en adelante (Opus 5.5, Sonnet 5.5, Opus 4.8…): pensamiento adaptativo con `effort` en vez de un presupuesto que esos modelos rechazan con 400.
- `/api/work` valida el cuerpo: un JSON roto responde 400 en vez de 500.
- **El instalador ya no lleva el repositorio:** el rastreo de archivos de Next copiaba el proyecto entero (`.git`, `.env`, `src/`, `release/`) a `.next/standalone`, que va dentro de la app; en macOS la firma fallaba sobre `.git`. `next.config.ts` lo excluye (`outputFileTracingExcludes`) y `after-pack` nunca copia `.git` ni `.env`. El instalador de Windows baja de 146 a 137 MB. El `.env` solo tenía valores `NEXT_PUBLIC_*`, que ya van en la app.

### Added

- **Instaladores para macOS y Linux:** `.dmg` para Apple Silicon (whisper.cpp compilado con Metal), AppImage y `.deb` para Linux x64 (whisper.cpp oficial con libgomp incluido). Release.yml arma los tres sistemas en paralelo sobre un mismo borrador y lo publica cuando están todos; el CI también los compila. Sin firma: en macOS la actualización se baja de la página (Buscar actualizaciones la abre).
- **Configuración → Escritorio → Navegador de Mayo:** abre el mismo navegador que usa Mayo, al frente, para que inicies sesión tú (dirección libre o atajos a Google, Microsoft, GitHub y WhatsApp). Las sesiones quedan en su perfil y Mayo las usa después; Mayo sigue sin escribir contraseñas. También está en el sidebar de Chat y de Work («Navegador de Mayo»).
- **Work: barra del proyecto encima del cuadro de texto:** la carpeta donde trabaja el agente (abrirla, copiar la ruta, cambiarla), la rama de git con commits por subir/bajar y los cambios sin commit (+ en verde, − en rojo, archivos), al día mientras el agente trabaja.
- **Work: contexto y costo arriba** (como en el chat): tokens usados del contexto, entrada, salida, razonamiento y lo gastado en la conversación.
- **Work: «Abrir en…»** (como opencode): abre la carpeta del proyecto en VS Code, Cursor, Windsurf, Zed, Sublime Text, Windows Terminal, PowerShell, Git Bash, GitHub Desktop o el Explorador, según lo que tengas instalado; recuerda la última que usaste.
- **Work: cambiar la carpeta de un proyecto** desde su menú "⋯" (Cambiar carpeta…): el agente trabaja en la nueva desde el siguiente mensaje y las conversaciones se quedan. Si el proyecto tenía el nombre de la carpeta, toma el de la nueva.
- **Un solo motor de agente para Work y «Mayo» (`src/agent`):** el bucle propio sobre el AI SDK (`prepareStep`) con guardas (repetir la misma llamada pregunta, ciclos, resultados repetidos, presupuesto de pasos con aviso y un último paso sin herramientas, tres rechazos detienen el turno), reintentos con `retry-after` y aviso «reintentando en N s…», y reparación de llamadas mal hechas.
- **Perfiles:** Código, Asistente y Estudio, elegidos solos (o con `/code`, `/assistant`, `/study` y «Mayo, modo estudio»).
- **Modo Plan:** el selector de permisos pasa a llamarse **Modo** (Manual, Automático y, en Work, Plan). En Plan el agente solo investiga y presenta un plan; tú eliges ejecutarlo en Automático (trabaja solo) o en Manual (con aprobación), o pides cambios.
- **Prompt en tres niveles** (estable, contexto, volátil) armado una vez por conversación, con reglas por familia de modelo y las **instrucciones del proyecto**: `AGENTS.md` o `CLAUDE.md` (y los de subcarpetas al leer un archivo), revisadas contra inyecciones. `/init` escribe el `AGENTS.md` del proyecto.
- **Herramientas nuevas:** lista de tareas visible, preguntas con opciones (formulario en Work, en voz de a una), subagentes (explorar, investigar, organizar; hasta 3 a la vez, también en segundo plano), `fs_multi_edit`, `fs_read` que ve imágenes, buscar en conversaciones pasadas, memoria local, skills locales y del proyecto, y trabajos programados.
- **Editar tolerante:** `fs_edit` encuentra el texto aunque cambien espacios o sangría, conserva CRLF/BOM, exige leer antes y muestra el diff real.
- **Salidas grandes** se guardan en disco y el agente lee solo lo que necesita.
- **Memoria y aprendizaje:** `MEMORY.md` y `USER.md` locales con presupuesto, un repaso en segundo plano cada 10 turnos que guarda preferencias o crea skills, y un curador que archiva las skills que nadie usa.
- **Contexto largo:** se podan salidas viejas y se resume con plantilla fija (`/compact` a mano); la voz recuerda lo de antes resumido en vez de olvidarlo.
- **Encaminar:** lo que escribes o dices mientras trabaja le llega en su siguiente paso.
- **Permisos:** reglas por patrón (`mayo.config.json` del proyecto), "Sí, siempre" por tipo de comando (`git commit *`), lista de cosas que nunca hace (también en Auto), revisor opcional de comandos en Auto, contenido de afuera marcado como datos (y lo que escribe o envía después pide permiso), comandos sin credenciales en su entorno, y "No, mejor…" para corregirlo.
- **Actividad** (`/actividad`): lo que hizo May-O (archivos y comandos) con fotos del proyecto por turno para volver atrás y rehacer (shadow git, sin tocar tu repo), y los trabajos programados con correr ya, pausar y borrar.
- **Trabajos programados:** «cada lunes a las 8 resúmeme mis correos»; corren con May-O abierta o en la bandeja y avisan con una notificación o en voz (nada si no hay novedades).
- **Configuración → Asistente:** modelo auxiliar, revisor de comandos, trabajos programados, instrucciones para todo (`AGENTS.md` global), lo que aprendió y tus skills.
- **Evals:** `pnpm eval` (15 tareas con resultado comprobable, grabar y reproducir).

### Changed

- **Work guarda en SQLite** (`<userData>/work/<usuario>/mayo.db`, `node:sqlite`) en vez de archivos JSON; los JSON se migran una vez y quedan como respaldo (`index.json.bak`, `threads.bak/`). Pide Node 22.13 o más (Electron trae Node 24).

### Fixed

- **Zoom con teclado en español:** Ctrl + (tecla «+» o la del teclado numérico) vuelve a agrandar después de Ctrl −; Ctrl 0 lo deja como estaba. Funciona en todas las ventanas, también en el navegador de Mayo.

## [0.3.3] - 2026-10-08

### Fixed

- **Conectores de Google (y cualquier otro) desde el escritorio:** el inicio de sesión se abre en el navegador del sistema (Google rechaza las ventanas embebidas con `disallowed_useragent`) y vuelve a la app por `mayo://mcp-oauth`, como en el teléfono. `electron/main.ts` manda al navegador cualquier navegación fuera de la app y `DEEP_LINKS` pasa cada `mayo://` a su página.

### Changed

- **Actualizaciones automáticas desde un repo público:** los instaladores se publican en [`may-o-desktop-releases`](https://github.com/iangeldm/may-o-desktop-releases); este repo es privado y las apps instaladas no podían leer sus releases. **Quien tenga la 0.3.2 o anterior debe instalar la 0.3.3 a mano una vez**; desde ahí se actualiza sola. `release.yml` publica con el secret `RELEASES_TOKEN` (sin él avisa y no publica).
- **Modelos locales (Ollama, LM Studio…) ocultos:** el chat y Work usan los modelos a través de May-O Server, que no llega a este equipo; Configuración → Proveedores lo explica y sugiere los modelos del navegador.
- **Política de privacidad:** dice que tus datos pasan por el servidor de May-O (alojado en Vercel).

## [0.3.2] - 2026-10-08

### Fixed

- **La sesión ya no se cierra sola al pasar una hora:** el escritorio tiene ahora el `proxy.ts` de la web (`src/libs/session-proxy.ts`), que renueva el token vencido antes de cada página y guarda las cookies nuevas. También manda a `/signin` a quien abre una ruta privada (chat, batalla, proyectos, extensiones, Work, Pulso) sin sesión.

### Changed

- **Política de cookies al día:** nombra las cookies propias de la sesión (`mayo-access`, `mayo-expires`, `mayo-refresh`) y la de «Continuar con Google» que pone May-O Server (`mayo_oauth`), en vez de las de Supabase. Los documentos legales pasan a la versión `2026-10-08` (`SITE.legal.version`).
- Dependencias al día: Next.js 16.3.8, React 19.3, TypeScript 6, `@streamdown/code` 2, `cn` y las acciones de GitHub (`checkout` 7, `setup-node` 6, `pnpm/action-setup` 6, `upload-artifact` 6).

### Removed

- Dependabot (`.github/dependabot.yml`): las dependencias se actualizan a mano.

## [0.3.1] - 2026-10-08

### Changed

- `src/libs/api/create-api.ts` vuelve a ser idéntico al de la web y la app: `readApiUrl` acepta `NEXT_PUBLIC_API_URL` sin protocolo (toma `https://`) y avisa con un mensaje claro si no es una URL. Los comentarios de `src/libs/api` muestran la URL real del servidor (`https://may-o-server.vercel.app`).

### Removed

- Las migraciones de Supabase del escritorio (`voice_assistant`, `work_mode`, `local_work`): se mudaron a May-O Server, el dueño de la base de datos.

## [0.3.0] - 2026-10-08

May-O Server es el backend: la app ya no habla con Supabase ni guarda claves de IA. Work, el asistente de voz, los servidores MCP locales y Pulso siguen en tu equipo.

### Changed

- **May-O Server es el backend** (`NEXT_PUBLIC_API_URL`, ahora obligatoria): las server actions ya no hablan con la base de datos, llaman al servidor con `api` (`src/libs/api`). El chat, la batalla, los títulos, las voces de la nube, los proyectos, las extensiones, las habilidades, los conectores y los ajustes de la cuenta van allá con el token de la sesión. El servidor debe permitir `http://127.0.0.1:47831` en su CORS.
- **La sesión viene de May-O Server** (`/api/auth/*`) y vive en cookies propias de la app (`src/libs/session.ts`). «Entrar con Google» abre `<API>/api/auth/google` en el navegador del sistema y vuelve por `mayo://auth/callback#access_token=…`.
- **Work usa el modelo a través del servidor** (`libs/ai/server/remote-model.ts`): la clave del proveedor no sale de allá, y el uso, las habilidades, los permisos y los conectores remotos también se piden al servidor. Las herramientas, los archivos, los proyectos de Work y «Mayo · voz» siguen solo en tu equipo.
- La vuelta del inicio de sesión de un conector la recibe May-O Server y la termina con `POST /mcp/oauth/finish`.
- El instalador apunta a May-O Server de producción (`https://may-o-server.vercel.app`); los workflows de CI y de publicación lo toman de la variable del repositorio `NEXT_PUBLIC_API_URL`, con esa URL por defecto. Los conectores de Google y Slack van por el servidor y aparecen cuando él tiene sus credenciales.

### Removed

- Las rutas locales `/api/chat`, `/api/battle`, `/api/speech`, `/api/models`, `/api/profile`, `/api/projects/:id/files`, `/api/app/:action` y `/api/mcp/oauth/finish`. `/api/title` queda solo para Work.
- Supabase en la app (`@supabase/ssr`, `@supabase/supabase-js`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) y los SDK de los proveedores de IA: ahora viven en May-O Server.
- El código que quedó sin uso al pasar al servidor: la reescritura de memorias, el cálculo de los límites de gasto, la lista de conectores, el filtro de chats compartidos, las instrucciones de la batalla, los tipos generados de Supabase, las migraciones viejas de `supabase/` y la dependencia `motion`.

### Security

- El instalador ya no lleva la URL ni la clave pública de Supabase; las claves de IA y las de los conectores (también `GOOGLE_MCP_*` y `SLACK_MCP_*`) viven solo en May-O Server.

## [0.2.0] - 2026-10-07

El asistente de voz «Hey Mayo», Work (el agente del PC) y la capa de escritorio de Windows. Basada en la web de May-O v0.13.0.

### Added

- **Ventana propia de escritorio:** sin barra de título del sistema; la barra de arriba de May-O hace de barra de título, con los botones de Windows (y Snap Layouts) encima, en la tinta del tema.
- **Mica en Windows 11:** el sidebar deja ver el material del sistema; el material y los botones de la ventana siguen el tema de la app.
- **Invocador rápido:** Alt+Espacio desde cualquier app abre una cápsula con el orbe; Enter abre la pregunta en una conversación nueva.
- **Bandeja y modo compacto:** cerrar deja a May-O en la bandeja; el modo compacto (Ctrl+Shift+M o el botón junto a los de la ventana) la deja pequeña, abajo a la derecha y siempre encima.

- **Asistente de voz en segundo plano («Hey Mayo»):** se despierta diciendo «Mayo» (o «Mayo, abre Spotify» de una vez) o con Ctrl+Alt+Espacio desde cualquier app, entiende con whisper local (sin internet ni claves), responde en voz alta y sigue escuchando unos segundos por si continúas. Una píldora discreta abajo al centro muestra lo que oye, lo que hace y lo que dice, con una señal viva mientras trabaja.
- **Acciones del computador por voz:** abrir apps, páginas y carpetas, buscar archivos, música y volumen, estado del equipo, portapapeles, capturas, temporizadores, recordatorios y bloquear el equipo. Lo que pide permiso se confirma de viva voz.
- **Work (agente del PC), un espacio aparte:** arriba del sidebar eliges Chat o Work. Work funciona como Codex: cada conversación vive en un proyecto, que es una carpeta de tu equipo, y todo (proyectos, conversaciones y deshacer) se guarda solo en tu PC, nunca en la nube. El agente crea, lee, edita, mueve, copia y borra archivos y carpetas (lo borrado va a la Papelera), busca por nombre y por contenido, ejecuta comandos de PowerShell (también procesos largos como servidores), revisa y cierra programas, da la información completa del equipo y puede mirar tu pantalla. En su carpeta crea y edita solo; borrar, comandos peligrosos, lo de afuera y cerrar programas siempre piden permiso, también en modo Auto.
- **Mayo habla como persona:** ya no lee comandos, rutas, código, JSON ni mensajes de error; lo que dice antes o entre acciones se reduce a una frase corta, las respuestas largas se cortan con «El resto está en pantalla» y los errores se dicen en una frase (el detalle queda en la píldora). Si una tarea tarda, avisa «Dame un momento».
- **Mayo entiende mejor:** whisper recibe los nombres de tus apps, tus carpetas, lo último que se habló y tus propias palabras (Configuración → Asistente → «Palabras que debe entender»); espera más si dejas la frase a medias («abre la carpeta de…»), pregunta «¿Cómo dijiste?» si solo oyó ruido y, con una tarjeta NVIDIA, puede transcribir con la GPU (unas 6 veces más rápido).
- **Comandos de voz propios:** «Mayo, olvida la conversación», «repite», «más despacio» / «más rápido» (también la velocidad de la voz en Configuración).
- **Borrar conversación en «Mayo · voz»:** borra los mensajes y las copias para deshacer, y Mayo olvida lo hablado (Pulso se queda).
- **El navegador de Mayo:** una ventana propia que Mayo abre, lee, en la que busca, hace clic, escribe, desplaza y cambia de pestaña; las sesiones que inicies ahí se guardan. No escribe contraseñas ni tarjetas, y los botones de pagar, enviar o borrar se confirman en voz alta.
- **Más acciones del PC:** ventanas abiertas, traer al frente o cerrar una ventana, mostrar el escritorio, escribir texto y atajos de teclado en la app de enfrente, brillo, páginas de Configuración de Windows, suspender/reiniciar/apagar (con permiso), vaciar la Papelera (con permiso), notificaciones y búsqueda en internet.
- **Crear en tus carpetas sin preguntar:** carpetas y archivos nuevos en Escritorio, Documentos, Descargas, Imágenes, Música y Videos («Documentos/Facturas») se crean sin pedir permiso; reemplazar, mover o borrar sigue preguntando, y todo se puede deshacer.
- **Respaldo de modelo:** si el modelo del asistente está saturado o llegó a su límite, Mayo reintenta una vez con el modelo de tu cuenta.
- **Deshacer en Work:** un botón devuelve los archivos y carpetas a como estaban antes de tu último pedido (los comandos no se deshacen y se avisa).
- **«Mayo · voz»:** todo lo que le pides por voz queda en una conversación propia, guardada solo en tu equipo, y Mayo recuerda lo que hablaron hace un rato («ábrelo», «bórrala»).
- **Configuración → Escritorio:** micrófono con prueba de nivel (y cancelación de eco, ruido y volumen automático), los atajos globales se pueden cambiar, qué hace cerrar la ventana, arrancar con Windows (visible o en la bandeja), modo compacto encima, permisos al empezar en Work, y los datos del equipo: dónde están, cuánto ocupan, registros, versión y buscar actualizaciones.
- **Más ajustes del asistente:** mostrar u ocultar la píldora y dónde aparece, sonidos, cuánto espera a que hables y cuánto sigue escuchando tras responder.
- **Modelo del asistente:** en Configuración → Asistente eliges con qué modelo responde y actúa por voz.
- **Rutinas:** una frase («modo trabajo», «buenos días») que hace varias cosas seguidas.
- **Pulso:** las métricas del asistente: reflejo, tiempo devuelto, autonomía, oído fino y ritmo.
- **Resumen del día y avisos:** al desbloquear el equipo, un resumen hablado; aviso de batería baja.
- **Servidores MCP locales (stdio):** programas de tu equipo como conectores (archivos, memoria…).
- **Dictado y llamada en el escritorio:** ahora funcionan con whisper local.
- **Arrancar con Windows:** May-O puede abrirse escondida en la bandeja al iniciar sesión.

- **Publicación en GitHub:** licencia MIT, guías de contribución, seguridad y soporte, código de conducta, plantillas de issues y PR, CI (tipos, lint, tests, formato e instalador de Windows) y un workflow que publica el instalador en GitHub Releases al subir una etiqueta `v*`.

### Changed

- En el escritorio, "Fase experimental" es una insignia junto al nombre en el sidebar en lugar de la barra de arriba.

## [0.1.0] - 2026-10-06

Primera versión: la web de May-O (v0.13.0) dentro de Electron para Windows.

### Added

- **App de escritorio con Electron:** al abrirla arranca el servidor de Next que va dentro del instalador (`127.0.0.1:47831`) y abre una ventana con May-O. Una sola instancia, enlaces externos en el navegador del sistema y el registro del servidor en `%APPDATA%\May-O\server.log`.
- **Sin landing:** la app abre en iniciar sesión / crear cuenta, o directo en el chat si ya hay sesión. Las páginas legales tienen una barra para volver.
- **Modelos locales activos:** el servidor corre en tu equipo, así que Ollama, LM Studio, llama.cpp, vLLM y LocalAI aparecen en Proveedores.
- **Iniciar sesión con Google desde el navegador:** se abre en tu navegador y vuelve a la app por `mayo://auth/callback`.
- **Actualizaciones automáticas** con `electron-updater` desde GitHub Releases.
- Instalador de Windows (NSIS) con `pnpm dist`, que registra `mayo://`.

### Changed

- Reemplaza la versión anterior hecha con React Native Windows, que corría el código del teléfono.

### Security

- La página no tiene acceso a Node ni a Electron (`contextIsolation`, `sandbox`); solo ve `window.mayoDesktop`.
- El instalador no lleva secretos: los conectores de Google y Slack no están hasta que pasen por la web desplegada.

[Unreleased]: https://github.com/iangeldm/may-o/compare/desktop-v0.6.1...HEAD
[0.6.1]: https://github.com/iangeldm/may-o/releases/tag/desktop-v0.6.1
[0.6.0]: https://github.com/iangeldm/may-o/releases/tag/desktop-v0.6.0
[0.5.0]: https://github.com/iangeldm/may-o/releases/tag/desktop-v0.5.0
[0.4.0]: https://github.com/iangeldm/may-o-desktop/compare/v0.3.3...v0.4.0
[0.3.3]: https://github.com/iangeldm/may-o-desktop/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/iangeldm/may-o-desktop/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/iangeldm/may-o-desktop/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/iangeldm/may-o-desktop/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/iangeldm/may-o-desktop/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iangeldm/may-o-desktop/releases/tag/v0.1.0
