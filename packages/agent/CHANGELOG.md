# Changelog

Formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/);
versiones con [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Corregido

- **Permisos de las lecturas (`work-tools.ts`):** `fs_read`, `fs_list`,
  `fs_find`, `fs_grep` y `fs_info` no llamaban a `allow` en `execute`.
  Como `needsApproval` solo devuelve `true` con «ask», una decisión
  `deny` (regla «no» de la persona, o algo que pediría permiso sin nadie
  presente: `.env` en `mayo -p` o en una tarea) se ejecutaba igual. Ahora
  vuelven a decidir al ejecutarse, como las demás; `work-gate.test.ts`
  recorre todas las herramientas con permiso (una nueva sin entrada en su
  tabla hace fallar la prueba).
- **Conectores que mandan algo con turno contaminado (`external.ts`):**
  `OUTWARD` exigía que el nombre de la herramienta empezara por el verbo
  (`gmail__send_message`), así que `slack__slack_send_message`,
  `notion__notion-create-pages`, `github__merge_pull_request` o
  `calendar__events_update` corrían sin preguntar después de leer una página
  o un correo. `isOutward` busca el verbo como palabra en cualquier parte del
  nombre (también en camelCase) y suma verbos (`merge`, `submit`, `publish`,
  `comment`, `save`…); `external.test.ts`.

### Agregado

- **`/insights` (`insights/`):** `computeInsights` saca de `mayo.db` las
  conversaciones, mensajes, días activos, la hora con más trabajo, tokens y
  costo por modelo, las herramientas más usadas (y cuántas fallaron), los
  proyectos y los eventos de la línea de tiempo; `formatInsights` lo deja en
  Markdown. `AgentStore.messagesSince`.
- **Importar de otros agentes (`import/`):** lee (sin tocar) las sesiones
  locales de Claude Code, Codex y OpenCode y las trae como conversaciones
  (solo texto) con un id estable, en el proyecto de su carpeta; también sus
  instrucciones globales y memorias pegadas como texto (a `USER.md`, sin
  repetir ni pasarse del presupuesto, sin inyecciones).
- **`vision_analyze`:** un modelo que ve (`AgentHost.visionModel`) mira una
  imagen de este equipo y responde la pregunta; en el contexto solo queda la
  respuesta. Pide permiso como leer, y fuera del proyecto marca la salida
  como de afuera.
- **`image_generate`:** crea una imagen con `AgentHost.imageModel` y la
  guarda como archivo nuevo (por defecto en `imagenes-generadas/` de la
  carpeta de trabajo o en Imágenes/May-O), con permiso de crear y
  punto de restauración.

### Agregado

- **Navegador avanzado en las reglas:** `browser_console` cuenta como
  lectura web (perfiles que solo leen); `browser_click_point`,
  `browser_dialog` y `browser_connect` cambian algo (no van en esos perfiles)
  y, con el turno contaminado, piden permiso (`OUTWARD`). El prompt menciona
  la captura con números, la consola, los diálogos y el Chrome de la persona.
- **Skills Hub** (`skills/hub/`): instala skills del formato de
  agentskills.io desde GitHub (`dueño/repo`, `dueño/repo/ruta@rama` o un
  enlace `…/tree/…`) o desde una URL https a un `SKILL.md`. Baja solo texto
  de un commit fijo (tope de archivos y bytes en `AGENT_CONFIG.skills.hub`) y
  la revisa antes: formato del estándar, inyecciones (`scanText`) en todos
  sus archivos y scripts dañinos (bajar y ejecutar, borrar el disco, shells
  remotas, persistencia). Veredicto `segura` / `precaución` (pide confirmar) /
  `peligrosa` (nunca se instala). Queda como skill personal con su
  procedencia en `skills/.hub.json` (fuente, commit, licencia, veredicto,
  sha256 de cada archivo): `checkHubSkills` dice si alguien la cambió, y
  actualizar muestra qué archivos cambian y archiva la versión anterior. Al
  cargarse se revisa como las del proyecto, lista también `scripts/` y
  `assets/`, y `load_skill` devuelve su procedencia y su carpeta.
- **Formateador tras editar** (`tools/fs/format.ts`): después de `fs_write`,
  `fs_edit` y `fs_multi_edit`, el del proyecto según sus señales (Biome con
  `biome.json`, Prettier con su configuración o dependencia, Ruff o Black con
  su sección en `pyproject.toml`, gofmt en Go). El resultado trae `formatter`
  (y `formatError` si falló) y el diff de lo que quedó. Solo dentro de la
  carpeta de trabajo elegida; `AgentHost.format: false` lo apaga, y nunca
  corre con `jail` ni con la consola en Docker.
- **`apply_patch`** (`tools/fs/patch.ts`): el formato de parche de Codex
  (crear, cambiar con bloques `@@`, renombrar y borrar a la Papelera, varios
  archivos a la vez; todo o nada). Búsqueda tolerante a espacios y comillas
  tipográficas, conserva CRLF y BOM, pide leer antes de cambiar, permisos por
  archivo (borrar va como `fs_delete`) y el diff de cada archivo. Los modelos
  GPT-5 y Codex la ven en vez de `fs_edit`/`fs_multi_edit`/`fs_write`
  (`usesApplyPatch`); los demás no. Entra en los grupos `edit` y `write`.
- **Agentes y comandos propios** (`src/custom/`): un `.md` por cada uno en
  `<dataDir>/agents|commands/` (personales) y `.mayo/agents|commands/` del
  proyecto (gana el proyecto; lo del proyecto pasa por el escáner de
  inyección). Los agentes (`description`, `tools` con patrones y `!`,
  `model`, `steps`) son subagentes de `task`; su `model:` lo resuelve la
  cara con el nuevo `AgentHost.resolveModel`. Los comandos (`description`,
  `argument-hint`, `agent`) se expanden con `expandCustomCommand`:
  `$ARGUMENTS`, `$1`…`$9`, `@archivo` dentro de la carpeta (nunca sensibles).
  `listCustomAgents`, `listCustomCommands`, `RESERVED_COMMANDS`. El modelo
  guionado ahora también responde a `generateText` (subagentes).
- **LSP** (`src/lsp/`): cliente JSON-RPC propio sobre stdio, servidores por
  lenguaje que arrancan solos (uno por servidor y raíz, se reusan, se cierran
  tras 10 min sin uso): TypeScript/JavaScript (`typescript-language-server`,
  nueva dependencia, con el `typescript` del proyecto), Python (basedpyright,
  pyright o pylsp), Go (gopls) y Rust (rust-analyzer); nada se descarga.
  Tras `fs_write`, `fs_edit`, `fs_multi_edit` y `apply_patch` el resultado
  trae `diagnostics` (solo errores, máx. 20). Herramienta `lsp`:
  `definition`, `references`, `hover`, `symbols`, `workspace_symbols` (grupo
  `read`). `AgentHost.lsp: false` lo apaga; nunca con `jail` ni con Docker.
  `tools/bins.ts` junta la búsqueda de programas (formateador y LSP).
- **Volver y bifurcar:** `AgentStore.forkThread` (copia una conversación
  hasta un mensaje, con sus resúmenes) y, en `snapshot/checkpoints.ts`,
  `previewTurns` / `undoTurns` (deshacer varios turnos de una vez, del más
  nuevo al más viejo). `transaction` del store ahora admite anidarse.
- **GitHub** (`tools/github/gh.ts`): `github` (leer: `status`, `pr_view`,
  `pr_list`, `pr_checks`, `pr_diff`, `issue_view`, `issue_list`; contenido de
  afuera, vale en Plan e Investigar) y `github_publish` (`pr_create`: sube la
  rama y abre el PR contra la principal; `comment` en un PR o issue) con el
  `gh` de la persona (su sesión; el agente no ve el token). Acción de permiso
  nueva `publish`: pregunta también en Automático, solo una regla la deja ir
  sola y tras contenido de afuera vuelve a preguntar. `AgentHost.github`
  (encendida si `gh` está instalado; nunca con `jail`). `PR_PROMPT` para `/pr`.
- **Worktrees** (`snapshot/worktree.ts`): `createWorktree` (rama
  `mayo/<nombre>` desde el HEAD, en `defaultWorktreeRoot()` =
  `~/.mayo/worktrees`), `worktreeChanges`, `applyWorktree` (trae commits y
  cambios sin commit al repo como cambios sin commit; todo o nada) y
  `removeWorktree` (respeta lo sin commit salvo `force`; borra la rama solo
  si no tiene commits). `ThreadRow.worktree` (columna nueva, agregada sola en
  bases de antes; `NewThread` para crear sin ella). `stopLspIn(carpeta)`
  cierra los servidores de lenguaje de una carpeta. `ShadowGit` reusa los
  objetos del repo también desde un worktree (`.git` archivo).
- **`@may-o/agent`:** el motor que vivía en `may-o-desktop/src/agent`, sin
  cambios de comportamiento. Los topes que estaban en `SITE.ai.agent` y
  `SITE.ai.work` del escritorio ahora son `AGENT_CONFIG`. Subrutas
  `@may-o/agent/commands` (el clasificador de comandos, sin Node) y
  `@may-o/agent/testing` (el modelo guionado).
- **`@may-o/agent/protocol`:** `AgentEvent`, `toDataPart`, el esquema de `clarify`,
  `UndoPreview`, `MAX_STEPS_RANGE`, `lintSkill` y, en `protocol/wire`, el formato del
  stream entre el escritorio y May-O Server.
- Evals: las grabaciones van en `src/evals/recordings/`; para
  grabar, `MAYO_API_URL` (si falta, producción).
- `architecture.test.ts`, ESLint y CI (Ubuntu y Windows, evals en Windows).
- **`src/platform/`:** un adaptador por sistema (Windows, macOS, Linux) para la
  consola, la Papelera, los procesos y las rutas; el resto del motor ya no mira
  `process.platform` (lo revisa `architecture.test.ts`). Exporta
  `detectPlatform`, `currentPlatform` y `platformFor`.
- Linux sin `gio` (servidor, Docker): la Papelera de freedesktop.org se escribe
  a mano. Las carpetas con nombre salen de `xdg-user-dirs` («Escritorio»,
  «Descargas» en un Linux en español). `sys_info` dice la distribución.
- **`AgentHost.jail`** (servidor con varias personas): fuera de esa carpeta
  toda ruta queda bloqueada, también por enlaces, salvo el spill del agente;
  sin Escritorio ni Documentos y con `~` = la carpeta. Prompt de superficie
  `server`.
- macOS: `/usr/bin/trash` (macOS 15+) antes que el Finder, «videos» es
  `~/Movies` y `sys_info` dice la versión.

### Cambiado

- Dependencias a su última versión compatible.
