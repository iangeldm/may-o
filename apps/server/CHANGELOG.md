# Changelog

Todos los cambios visibles para los clientes (rutas, respuestas, variables de entorno).
Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · versiones [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Security

- **Entrar con Google y los conectores ya no vuelven a `exp://`/`exps://` en producción** (`NODE_ENV=production` o Vercel): Expo Go abre el proyecto de cualquier host, así que un enlace con `returnTo=exp://otro-host/…` entregaba la sesión a ese proyecto. En producción solo `mayo:` y los orígenes de `ALLOWED_ORIGINS`; Expo Go sigue sirviendo contra un server local.
- **La guarda de red revisa la IP al conectar** (`undici` con `lookup` propio): un dominio que cambia de IP entre la revisión y la conexión (DNS rebinding) ya no llega a la red interna. Más rangos bloqueados: `198.18/15`, `192.0.0/24`, los de documentación, IPv6 con IPv4 adentro (mapeadas en hexadecimal, NAT64, 6to4, compatibles), Teredo, de sitio y multicast.
- **`base_url` solo cuenta en los proveedores locales** (y con `ENABLE_LOCAL_MODELS`): los de la nube usan siempre la URL del catálogo, aunque la fila de `provider_keys` traiga otra.
- **Leer una página baja como mucho 2 MB** antes de recortarla (`SITE.ai.readUrlMaxBytes`).

### Changed

- Versión legal 2026-12-24.
- Dependencias a su última versión compatible.

## [0.4.0] - 2026-10-16

### Agregado

- **Entrar a `mayo` (la terminal) con el navegador:** `POST /api/auth/device` (código), `GET /api/auth/device/:userCode` (qué equipo lo pide), `POST /api/auth/device/approve` y `/deny` (con sesión) y `POST /api/auth/device/token` (la terminal pregunta y recibe la sesión una sola vez). La sesión que recibe la terminal es nueva (la web vuelve a entrar), nunca la del navegador. Migración `20261016120000_cli_logins.sql`: tabla `cli_logins` sin acceso directo, funciones `create_/peek_/approve_/deny_/take_cli_login` y la sesión por entregar cifrada en el Vault (10 minutos).

## [0.3.0] - 2026-10-15

### Agregado

- **`GET /api/usage/work`:** lo sumado de Work del escritorio (respuestas, tokens y costo). Migración `20261015235358_usage_source.sql`: columna `usage_events.source` (`chat` | `work`; lo que llega por `POST /api/usage` es `work`) y vista `usage_by_source`. El uso anterior queda como `chat`.
- **Skills Hub en la nube:** `GET /api/skills/hub`, `POST /api/skills/hub/browse` · `/review` · `/install` y `DELETE /api/skills/hub/:id`. Baja una skill de GitHub (o de una URL a un SKILL.md) en un commit fijo, la revisa como el motor (formato de agentskills.io, inyecciones; «peligrosa» nunca se instala, «precaución» pide confirmar) y la guarda en `skills` con su procedencia. Instalar vuelve a bajar el commit revisado y exige el mismo `digest`. Los scripts no se bajan. Migración `20261015222354_skills_hub.sql` (columna `skills.hub`); `GET /api/skills` trae `hubRef`. Variable opcional `GITHUB_TOKEN` y límite propio por minuto (`hub: 10`).
- **`POST /api/models/image`:** una imagen para `image_generate` de Work con la clave de OpenAI o Google de la cuenta; revisa el límite de gasto y lleva el límite por minuto de la IA.

### Security

- **Claves de IA cifradas con Supabase Vault.** Migración `20261013120000_provider_keys_vault.sql`: las claves existentes pasan al Vault, `provider_keys` guarda solo el id del secreto y los últimos 4 caracteres, y ya no acepta claves en claro ni INSERT/UPDATE directos (todo pasa por la RPC `save_provider_key`). Borrar una clave o la cuenta borra su secreto. **Aplicar la migración y desplegar enseguida:** el server anterior no puede leer las claves migradas.

### Added

- **Compartir una conversación de Work.** Migración `20261015021223_work_shares.sql` (tabla `work_shares` + RPC `get_shared_work`) y rutas `GET /api/work-shares`, `GET/PUT/DELETE /api/work-shares/:threadId`: el escritorio sube una copia limpia (solo texto, razonamiento, artefactos y los pasos del agente como frases; `WorkShareBody` rechaza cualquier otra parte) y `GET /api/shared/:shareId` la devuelve con `kind: "work"`, en el mismo enlace `/share/<id>` que un chat.
- **Límites por minuto compartidos con Upstash Redis** (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`, opcionales): con varias instancias de Vercel el tope es global. Si Upstash no responde, cada instancia sigue contando en memoria.

- **Skills con archivos de apoyo** (formato v2): cada skill del manifiesto puede traer `files` (hasta 8 guías, plantillas o ejemplos en `references/`, `templates/` o `examples/`, de hasta 12 000 caracteres). Migración `20261012222650_skill_files.sql` (columna `skills.files`). `load_skill` devuelve la lista de archivos y la nueva herramienta `read_skill_file` lee uno; la skill pedida con `/` también puede leer los suyos. `GET /api/skills` trae `fileCount` y `/api/skills/chat` los archivos.
- Las 13 extensiones oficiales pasan a la versión 2 (3 en Escritura y Tutor de idiomas): skills reescritas con objetivo, proceso verificable, formato de salida, reglas, errores comunes y archivos de apoyo. Migración `20261012230000_extensions_v2.sql`, generada con `may-o-desktop/scripts/extensions-sql.mjs`.
- Las migraciones locales tienen ahora las mismas versiones que el historial de la base (se habían aplicado con otras), y se agregó `20260921194139_revoke_handle_new_user.sql`, que la base tenía aparte: `supabase db push` ya no falla con «Remote migration versions not found in local migrations directory».

### Changed

- El manifiesto de una extensión puede tener hasta 200 000 caracteres (antes 40 000).

### Fixed

- Razonamiento de Claude 4.6 en adelante (Opus 5.5, Sonnet 5.5, Opus 4.8…): pensamiento adaptativo con `effort`; antes se mandaba un presupuesto fijo de tokens, que esos modelos rechazan con 400. Los modelos anteriores siguen con presupuesto.
- El costo estimado cobra aparte lo leído y escrito en el caché del prompt (antes se contaba como entrada completa).
- `POST /api/models/stream`: cuando el proveedor rechaza la llamada (límite diario de OpenRouter, clave inválida, sin saldo…) responde con su código y su motivo en vez de "Algo falló en el servidor", así Work del escritorio muestra el error real.

## [0.2.2] - 2026-10-08

### Changed

- `SITE.legal.version` pasa a `2026-10-08` (la política de cookies cambió): es la versión que se guarda al aceptar los términos.

### Removed

- Dependabot (`.github/dependabot.yml`): las dependencias se actualizan a mano.

## [0.2.1] - 2026-10-08

### Added

- **Las migraciones de Supabase viven aquí** (`supabase/migrations/`, 20 archivos): las que estaban en la web y las del escritorio (`voice_routines`). Los clientes ya no tienen esquema.

### Changed

- En Vercel, sin `PUBLIC_URL` se usa la URL de producción del proyecto (`https://$VERCEL_PROJECT_PRODUCTION_URL`) en vez de `http://127.0.0.1:4000`.
- Documentación: producción en `https://may-o-server.vercel.app`, `ALLOWED_ORIGINS` con la web (`https://may-o.vercel.app`) y la configuración de Supabase, Google y Slack en `docs/despliegue.md`.

## [0.2.0] - 2026-10-08

### Added

- El servidor es el backend completo de la web, el escritorio y la app: cada
  server action de la web es una ruta (`/api/chats`, `/api/projects`,
  `/api/plugins`, `/api/connections`, `/api/tool-permissions`, `/api/skills`,
  `/api/profile/*`, `/api/provider-keys`, `/api/spend-limits`, `/api/usage`,
  `/api/sent-files`, `/api/voices`, `/api/routines`, `/api/shared/:id`) con la
  misma respuesta.
- Conectores MCP en el chat y su inicio de sesión (OAuth):
  `/api/mcp/oauth/callback` reenvía el código al cliente (el que dijo
  `x-app-return`: un esquema de la app o un origen de `ALLOWED_ORIGINS`) y
  `/api/mcp/oauth/finish` lo termina. Nuevas variables `PUBLIC_URL`,
  `GOOGLE_MCP_*` y `SLACK_MCP_*`.
- La sesión de los tres clientes: `/api/auth/sign-in`, `/sign-up`,
  `/refresh`, `/sign-out` y "Entrar con Google" (`/api/auth/google` →
  Google → `/api/auth/callback`, que vuelve al cliente con la sesión en el
  fragmento). Ningún cliente habla ya con Supabase.
- Work del escritorio por el servidor: `/api/models/check`,
  `/api/models/stream` (un paso del modelo; la clave no sale del servidor),
  `POST /api/usage`, `/api/skills/chat`, `/api/connections/tools` y
  `/api/connections/:id/call`.
- Despliegue en Vercel: `vercel.json`, entrada `api/index.js` sobre la build de tsup y guía paso a paso en `docs/despliegue.md`.

### Changed

- Estructura más simple: sin services. Cada archivo de rutas tiene su
  controller con la lógica en métodos `static`, y los models son clases con
  métodos `static` (sin `this` ni instancias). Lo que comparten varios
  controllers vive en `src/utils/`.
- CORS acepta `PUT` y el encabezado `X-App-Return`. El `.env.example` agrega
  la web (`http://localhost:3000`) a `ALLOWED_ORIGINS`.
- `src/index.ts` exporta la app y solo escucha un puerto fuera de Vercel (`VERCEL=1`); `src/app.ts` pasa a `src/create-app.ts`.
- Las memorias que se reescriben después de responder usan `waitUntil` para que Vercel no congele la función antes de tiempo.
- `GET /api/health` responde la versión `0.2.0`.

## [0.1.0] - 2026-10-07

### Added

- Servidor Express 5 + Supabase con estructura MVC: rutas, controladores en clases, servicios, modelos por tabla y middlewares.
- Rutas con los mismos contratos que la web: `GET /api/health`, `GET /api/profile`, `GET /api/models`, `POST /api/chat`, `POST /api/battle`, `POST /api/title`, `POST /api/speech` y `POST /api/projects/:id/files`.
- Sesión por `Authorization: Bearer` validada con Supabase; cada consulta pasa por RLS con el token de la persona.
- Seguridad: helmet, CORS con lista blanca, límites por minuto (general y de IA), validación con zod, errores sin detalles internos y registro con tokens tapados.
- Pruebas de la tubería HTTP con supertest y las pruebas de la lógica copiada del escritorio.
- Archivos para GitHub: CI (tipos, lint, pruebas, formato y build), plantillas de issues y PR, Dependabot, guías de contribución, seguridad y soporte, y documentación en `docs/`.

[Unreleased]: https://github.com/iangeldm/may-o/compare/server-v0.4.0...HEAD
[0.4.0]: https://github.com/iangeldm/may-o/compare/server-v0.3.0...server-v0.4.0
[0.3.0]: https://github.com/iangeldm/may-o/releases/tag/server-v0.3.0
[0.2.2]: https://github.com/iangeldm/may-o-server/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/iangeldm/may-o-server/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/iangeldm/may-o-server/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iangeldm/may-o-server/releases/tag/v0.1.0
