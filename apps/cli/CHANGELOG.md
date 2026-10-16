# Changelog

Formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/);
versiones con [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Agregado

- **Perfiles:** `mayo --profile <nombre>` (o `MAYO_PROFILE`) usa otro
  agente aislado, con su propio modelo, modo, conversaciones, memoria,
  skills, trabajos y AGENTS.md (`<home>/profiles/<nombre>`); las claves y la
  cuenta se comparten. `mayo profiles` los lista, `create <nombre>
[--from <otro>]` copia la config y el AGENTS.md, `remove` los archiva.
- **`/insights` y `mayo insights [días]`:** conversaciones, pedidos, días
  activos, tokens y costo por modelo, herramientas más usadas (con sus
  errores) y proyectos, sacado de tus datos locales.
- **`mayo import`:** muestra qué hay de Claude Code, Codex y OpenCode en el
  equipo; `mayo import claude-code|codex|opencode` trae sus conversaciones
  (`--since <días>`, `--limit <n>`; importar dos veces no duplica);
  `mayo import memory <archivo|->` agrega memorias copiadas de ChatGPT o
  Claude; `mayo import instructions <agente>` suma su CLAUDE.md/AGENTS.md
  global al de mayo.
- **Imágenes:** `visionModel` en `config.json` elige el modelo que mira
  imágenes de tu equipo (`vision_analyze`; sin él, el de la conversación) e
  `imageModel` (`openai:gpt-image-1`, `google:imagen-4.0-generate-001`…) el
  que las crea (`image_generate`, con tu clave de OpenAI o Google; nunca para
  quien entra a `mayo serve`).
- **`mayo skills`:** el Skills Hub. `mayo skills browse dueño/repo` lista
  las skills de un repo; `install` baja, muestra la revisión (archivos,
  licencia, avisos) y pregunta si es de «precaución» (`--yes` la acepta; una
  «peligrosa» nunca se instala); `update` la vuelve a bajar de su fuente y
  muestra qué cambia; `remove` la archiva; sin nada, la lista con su commit y
  si sigue intacta. Usa `GITHUB_TOKEN` (o `GH_TOKEN`) si está definido.
- **`mayo acp`:** el agente dentro de Zed, JetBrains y otros editores con
  Agent Client Protocol (stdin/stdout). Sesiones = conversaciones del CLI de
  esa carpeta (nuevas, cargar con su historia, listar), modos Manual /
  Automático / Plan, permisos («Sí», «Sí, siempre» para comandos normales,
  «No»), preguntas de clarify y el plan como opciones del editor, texto y
  razonamiento en streaming, herramientas con su tipo, archivos y resultado
  (lo escrito como diff), la lista de tareas como plan, comandos «/» y
  archivos adjuntos por el editor; cancelar detiene el turno.
- **GitHub:** las herramientas `github` y `github_publish` con tu `gh`, y
  `/pr [notas]` para subir la rama y abrir el PR. `"github": false` en
  `config.json` lo apaga.
- Formatea con el formateador del proyecto tras cada edición (Prettier,
  Biome, Ruff, Black, gofmt); `"format": false` en `config.json` lo apaga.
- `apply_patch` (los modelos GPT-5 y Codex): la línea dice qué archivos toca
  y el permiso muestra el parche.
- Comandos propios de `.mayo/commands/*.md` (y `<home>/data/commands/`):
  `/nombre argumentos` en la TUI, `mayo -p`, `mayo serve` y el gateway; Tab
  los completa y `/help` los lista. Agentes propios de `.mayo/agents/*.md`
  para `task`, con su `model:`.
- Servidores de lenguaje: errores de tipos tras cada edición y la
  herramienta `lsp` (TypeScript incluido; Pyright, gopls o rust-analyzer si
  están instalados). `"lsp": false` en `config.json` lo apaga.
- **`mayo`**, la TUI con Ink: la conversación con cada herramienta y su
  estado, diffs en color, la lista de tareas, permisos («Sí», «Sí, siempre»
  para un tipo de comando, «No») con la vista previa del cambio, preguntas
  del agente (clarify) y el plan del modo Plan con «Ejecutar en Automático /
  en Manual / Pedir cambios».
- `@archivo` con Tab (adjunta el archivo), `/comandos` con Tab, historial con
  ↑/↓, `\` + Enter para otra línea, pegar texto, encaminar mientras trabaja,
  Esc para detener.
- `/help`, `/new`, `/sessions`, `/resume`, `/model`, `/mode`, `/undo`,
  `/doctor`, `/exit`; `/init`, `/compact`, `/code`, `/assistant` y `/study`
  van al motor.
- **`mayo -p`** sin interfaz: la respuesta por stdout, lo que hace por
  stderr, `--json`, lee de una tubería; lo que pediría permiso se niega.
- **`mayo setup`**: clave propia (al llavero del sistema), servidor local con
  la lista de sus modelos, o la cuenta de May-O. `mayo login` y `mayo logout`.
- **`mayo doctor`**: Node y SQLite, carpeta de datos, llavero, modelo (y si el
  servidor local lo tiene), cuenta, May-O Server, consola, git y Papelera.
- Conversaciones por carpeta en el SQLite del motor; `-c` sigue la última.
- **`mayo serve`**: API HTTP + SSE con token para varias personas, cada una
  aislada (carpeta, conversaciones, memoria, claves cifradas con AES-256-GCM).
  Las invitadas trabajan encerradas en su carpeta y sin terminal; la dueña,
  con todo. Permisos y preguntas por la API, detener, encaminar y deshacer;
  límites de pedidos. `mayo users add|list|remove|token`.
- **`mayo gateway`** (Telegram): un bot por servidor; cada persona une su
  cuenta con un código (`POST /v1/telegram/pair`, enlace para QR). Texto,
  notas de voz (Whisper con su clave), fotos y archivos a su carpeta;
  permisos, preguntas y el plan con botones; encaminar mientras trabaja;
  `/new`, `/model`, `/mode`, `/undo`, `/stop`, `/sethome`, `/status`,
  `/unlink`; los trabajos programados llegan al chat de `/sethome`.
- **Docker:** `Dockerfile` (sin root, datos en el volumen `/data`, salud en
  `/v1/health`) y `docker-compose.yml` con Caddy para HTTPS (perfil
  `https`) y el bot de Telegram (perfil `telegram`). Guía «Tu May-O en un
  VPS» en `docs/VPS.md`.
- `serve.trustProxy` / `MAYO_TRUST_PROXY=1`: detrás de un proxy, el límite
  de tokens fallidos usa la IP real (`X-Forwarded-For`), no la del proxy.
