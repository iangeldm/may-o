# Paridad con el `mayo` de TypeScript

**Decisión (2026-11-11):** el `mayo` de Rust reemplaza por completo a
`apps/cli` (y, para la terminal, a `packages/agent`). Se publica en npm como
`@may-o/cli` cuando cumpla **todo** lo de esta tabla; hasta entonces el de
TypeScript sigue siendo el publicado y solo recibe arreglos (regla 8 del
`AGENTS.md` de la raíz).

El escritorio también usa `packages/agent`: retirarlo de ahí es la fase 10
(`mayo engine --stdio` + adaptador), aparte de esta paridad.

Este documento es la lista de lo que falta. El orden de trabajo sigue
mandándolo `ROADMAP.md`; cada etapa de aquí dice en qué fase cae. Estado:
**hecho** (tests + probado de verdad), **parcial**, **falta**.

## Inventario

Fuente: `apps/cli/AGENTS.md`, `apps/cli/src/**` (18,8k líneas) y
`packages/agent/src/**` (16,6k). Rust hoy: ~21k líneas.

### R1. Cuenta de May-O y modelos (fase 4, cerrada el 2026-11-13)

| Función (TypeScript) | Dónde en TS | Rust | Estado |
| --- | --- | --- | --- |
| `mayo login` con el navegador (código de dispositivo, `/cli?code=`) | `account.ts` | `mayo/src/account.rs`, `mayo-providers/src/account.rs` | **hecho** (tests HTTP; código pedido a producción) |
| `mayo logout`, sesión en el llavero, renovar antes de vencer | `account.ts`, `secrets.ts` | ídem (`account:session` en el llavero `mayo-v2`) | **hecho** |
| Modelo por la cuenta (`/api/models/stream`, NDJSON del AI SDK) | `models.ts` | `mayo-providers/src/remote.rs` | **hecho**: tests y modelo real. `live.rs` y `live_agent.rs` 3 de 3 con `openrouter:nvidia/nemotron-3-ultra-550b-a55b:free`, 2026-11-13 (SPEC 03, `VALIDACION.md`) |
| Tres caminos: local · clave propia · cuenta | `models.ts` | `catalog::resolve_with_account` | **hecho** |
| Lista de modelos de la cuenta (`GET /api/models`) | `catalog.ts` | `mayo models` sin proveedor | **hecho** |
| `doctor` revisa la cuenta | `doctor.ts` | `doctor.rs` («Cuenta de May-O») | **hecho** |
| Entrar, salir y elegir modelo dentro de la TUI (`/login`, `/logout`, `/models` con filtro) | `tui/dialogs/` (login, models) | `mayo-tui/src/services.rs`, `mayo/src/tui_services.rs` | **hecho** (tests y fotos de pantalla) |
| Entrar con correo y contraseña | `account.ts` `signIn` | — | falta |
| Aviso del límite de gasto (`/api/models/check` → `spendWarning`) | `models.ts` | — | falta |
| Catálogo con caché, favoritos y recientes | `catalog.ts` | — | falta |
| Costo y tokens por sesión, tok/s | `tui/metrics.ts` | — | falta |
| Imágenes por la cuenta (`/api/models/image`) | `models.ts` | — | falta (con `image_generate`, R4) |
| `mayo setup` (TUI en /providers), probar la clave antes de guardar | `connections.ts` | `mayo providers set` | parcial (sin TUI) |

### R2. Datos de tu cuenta en la terminal (fase 4 → 7)

Nuevo: tampoco lo tiene el de TypeScript. Todo por May-O Server con tu sesión.

| Función | Ruta del server | Estado |
| --- | --- | --- |
| Ver y seguir los chats de la web; guardar allá lo de la terminal | `/api/chats…` | falta |
| Memoria e instrucciones personalizadas del perfil | `/api/profile` | falta |
| Skills de la cuenta | `/api/skills` | falta (R6) |
| Conectores MCP de la cuenta (las herramientas corren en el server) | `/api/connections/tools`, `/:id/call` | falta (R7) |

### R3. TUI a la par (fase 4, áreas pendientes)

| Función | Dónde en TS | Estado |
| --- | --- | --- |
| Pantalla completa, transcripción con scroll propio, burbujas, compositor | `tui/app`, `transcript`, `composer/` | parcial (esqueleto) |
| Registro único de comandos: `/`, `ctrl+p`, `/help`, categorías | `commands.ts` | falta |
| `@archivos`, `@carpeta/`, `@diff`, `@staged` (nunca sensibles) | `mentions.ts` | falta |
| `!comando` | `shell.ts` | falta |
| Historial y búsqueda difusa | `history.ts`, `fuzzy.ts` | falta |
| Markdown completo | `tui/markdown` | falta |
| Aprobación, `clarify` y plan en lugar del compositor | `tui/prompts` | parcial (aprobación) |
| Diálogos: modelos, proveedores, login, sesiones, agentes, skills, servidor | `tui/dialogs/` | parcial (modelos con filtro, login, sesiones) |
| 10 temas con vista previa (`/theme`) | `tui/theme.ts` | parcial |
| Rueda del ratón, barra lateral (`ctrl+b`), avisos | `tui/mouse.ts`, `chrome` | falta |
| Texto de una línea por herramienta y diffs | `tool-text.ts` | parcial |
| `-p --json`, stdin | `headless.ts` | **hecho** |
| `-c` (seguir la última de la carpeta), sesiones por carpeta | `session.ts` | **hecho** |
| Reglas «Sí, siempre» guardadas | `session.ts` | falta |

### R4. Motor y herramientas a la par (fases 4–6)

| Función | Dónde en TS | Estado |
| --- | --- | --- |
| `fs_*`, `sh_*`, leer antes de cambiar, escritura atómica, volcado | `work-tools.ts` | **hecho** |
| `fs_multi_edit`, `fs_edit` tolerante (misma idea que opencode, código propio en Rust: no se porta `replacers.ts`, que es código adaptado de opencode) | `fs/replacers.ts` | falta |
| `apply_patch` (formato Codex) para GPT-5/Codex | `fs/patch.ts` | falta |
| Formateador del proyecto tras escribir | `fs/format.ts` | falta |
| LSP (diagnósticos tras escribir, herramienta `lsp`) | `lsp/` | falta |
| `todo`, `clarify`, `plan_exit` y el modo Plan | `plan-tools.ts` | falta |
| Subagentes `task` (explorar/investigar/organizar) | `task-tool.ts` | falta |
| Perfiles (código, asistente, estudio, plan) y prompt de tres niveles congelado | `prompt/`, `profiles/` | parcial |
| `AGENTS.md` del proyecto con revisión de inyecciones | `prompt/instructions.ts` | falta |
| Agentes y comandos propios (`.mayo/agents|commands`) | `custom/` | falta |
| `sys_*`, procesos | `shell/system.ts` | falta (fase 6) |
| `vision_analyze`, `image_generate` | `media-tools.ts` | falta |
| `github` / `github_publish` con `gh` | `github/gh.ts` | falta |
| Worktree por conversación, instantáneas y deshacer | `snapshot/` | falta |
| Guardas (bucle, ciclos, 3 negaciones), reintentos, reparar llamadas | `session/` | parcial |
| Caché de prompts de Anthropic | `session/cache.ts` | falta |
| Contenido externo marcado y `tainted` | `tools/external.ts` | falta (fase 5.0) |

### R5. Web y navegador (fase 5)

Diseño en `FASE5.md`. No lo tiene el CLI de TypeScript (solo el escritorio):
no bloquea la paridad, va después de R4.

### R6. Memoria, skills, jobs, import, insights, perfiles (fase 7)

| Función | Dónde en TS | Estado |
| --- | --- | --- |
| `MEMORY.md`/`USER.md`, `memory`, revisión cada N turnos | `memory/` | falta |
| `session_search` | `memory-tools.ts` | parcial (`ctx_recall` dentro de la conversación) |
| Skills: 9 oficiales, personales, de proyecto, de la cuenta; `load_skill`, `skill_search`, `skill_manage` | `skills/` | falta |
| Skills Hub y `mayo skills browse/install/update/remove` | `skills/hub/`, `skills.ts` | falta |
| Jobs (cron / cada / una vez) | `jobs/` | falta |
| `mayo import` (Claude Code, Codex, OpenCode, memoria pegada) | `import/`, `import.ts` | falta |
| Importar los datos del `mayo` de TypeScript (`<data>/mayo`, hilos y reglas) | — | falta (nuevo: para que nadie pierda sus conversaciones al cambiar) |
| `mayo insights [días]` y `/insights` | `insights/` | falta |
| `mayo profiles`, `--profile`/`MAYO_PROFILE` | `profiles.ts` | falta |

### R7. Conectores MCP (fase 7)

| Función | Estado |
| --- | --- |
| MCP locales (stdio) y remotos con OAuth | falta |
| Puente `tool_search`/`tool_describe`/`tool_call` pasadas 40 herramientas | falta |
| Conectores de la cuenta por May-O Server | falta |

### R8. Caras y operación (fase 9)

| Función | Dónde en TS | Estado |
| --- | --- | --- |
| `mayo serve`: varias personas, tokens, carpetas por invitado, cofre AES-GCM, límites, SSE | `server/` | falta |
| API compatible con OpenAI y hooks | `server/openai.ts`, `hooks.ts` | falta |
| Sandbox Docker por invitado | `server/sandbox.ts` | falta |
| `mayo gateway`: Telegram, Discord, Slack, WhatsApp, correo; voz con Whisper | `gateway/` | falta |
| `mayo acp` (Zed, JetBrains) | `acp/` | falta |
| `connect`, servidores remotos en la TUI (`--server`) | `backend.ts`, `ops.ts` | falta |
| `logs`, `backup`/`restore`, `service` (schtasks/systemd/launchd), `supervise` | `ops.ts`, `logs.ts` | falta |
| `admin` | `admin.ts` | falta |
| Imagen Docker y compose (Caddy, gateway) | `Dockerfile` | falta |

### R9. Distribución y retiro

| Paso | Estado |
| --- | --- |
| Binarios de release por plataforma en el CI (Windows x64/arm64, macOS x64/arm64, Linux x64/arm64 glibc y musl) | falta |
| npm: `@may-o/cli` con un paquete por plataforma (`@may-o/cli-<os>-<arch>`, `optionalDependencies`) y un lanzador que elige el binario | falta |
| Secret `NPM_TOKEN` en GitHub (lo crea la persona dueña) | falta |
| Publicar `@may-o/cli@next` para probar, luego `latest` (1.0.0) | falta |
| Marcar `apps/cli` como retirado y quitarlo del monorepo | falta |

## Criterio de reemplazo

Se publica como `latest` cuando: todas las filas de R1, R3, R4 (salvo
R5), R6, R7 y R8 están **hechas**; la fase 4 está cerrada con un modelo real
(se puede usar la cuenta: `mayo login` y un modelo de la cuenta en
`live_agent.rs`); el CI pasa en Windows, Linux y macOS; y quien venga del
de TypeScript conserva sus conversaciones (importar `<data>/mayo`).
