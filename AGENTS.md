# AGENTS.md

Guía para agentes de IA (Claude Code, Codex…) que trabajan en este repositorio.

## Proyecto

**May-O Server**: el backend de May-O en **Express 5 + Supabase**, en TypeScript. Sirve las mismas rutas `/api/*` que hoy sirve la web (`../may-o`, Next.js) con los mismos contratos, para que **may-o-desktop** y **may-o-app** solo cambien la URL base. La web todavía no lo usa: primero se prueba aquí. Textos para personas en español (`es-CO`), con "tú".

No hay monorepo: la lógica pura (`src/libs/ai`, `src/libs/chat`, `src/libs/projects`…) es **copia** de `may-o-desktop/src`. Cuando allá cambie algo, se trae a mano (`git diff` en el escritorio y se aplica aquí). Cada archivo copiado lo dice en su comentario.

## Comandos

```bash
pnpm dev       # tsx watch, lee .env
pnpm build     # tsup → dist/index.js
pnpm start     # node dist/index.js
pnpm check     # tsc --noEmit
pnpm lint      # ESLint (incluye la regla de capas)
pnpm test      # Vitest (+ supertest)
pnpm prettier
```

**Vercel** (guía en `docs/despliegue.md`): `vercel.json` (`framework: null`, `pnpm build`, 300 s, todo → `/api`) y `api/index.js`, que reexporta `dist/index.js`. No uses el preset Express: compila `src/` archivo por archivo y deja los `@/…` sin resolver. `src/index.ts` exporta la app y no escucha si `ENV.VERCEL`. Trabajo después de responder → `waitUntil` de `@vercel/functions`. Cuerpo máximo en Vercel: 4.5 MB.

## Arquitectura (MVC por capas)

```
src/
  index.ts        arranca (listen, apagado limpio) y exporta la app para Vercel
  create-app.ts   createApp(): seguridad → registro → límites → JSON → rutas → 404 → errores
  config/         env.ts (zod sobre process.env; nadie más lee process.env) y site.ts (SITE)
  routes/         Router de Express por recurso; index.ts los une bajo /api
  middlewares/    auth (Bearer → req.auth), rate-limit, validate (zod), error, not-found, request-logger, security (helmet + CORS)
  validators/     esquemas zod de cada body/params
  controllers/    clases; HTTP ↔ service; métodos flecha; una instancia exportada por archivo
  services/       clases; lógica de negocio; se crean por petición con `req.auth`
  models/         clases; una por tabla; único lugar que habla con Supabase
  libs/           lógica pura sin capas (IA, prompts, red, logger, errores)
  types/          tipos compartidos (database.types.ts generado, chat, auth, express.d.ts)
tests/            pruebas de la tubería HTTP con supertest
```

**Flujo:** `route → middlewares → controller → service → model → Supabase`. La "vista" es la respuesta: JSON, stream de UI del AI SDK, texto por partes o mp3.

**Reglas de capas** (las hace cumplir `eslint.config.mjs`):

- Un **model** no importa Express, services ni controllers. Recibe el cliente de Supabase con el token de la persona y su id (`BaseModel`), filtra siempre por `user_id` (además de RLS).
- Un **service** no conoce `req`/`res` (no importa Express). Extiende `BaseService`, usa `this.model(XModel)` y otros services. Lanza `HttpError` cuando algo no se puede (`badRequest`, `notFound`…).
- Un **controller** no importa models ni tiene lógica: lee lo validado, llama al service y responde con los helpers de `BaseController` (`json`, `sendUIStream`, `sendTextStream`, `sendBytes`).
- **libs** no importa ninguna capa.
- Las rutas usan `validate({ body, params })` y, si llaman a un modelo de IA, `aiLimit`.

## Seguridad

- **Solo el token de la persona.** `requireUser` valida el Bearer con `supabase.auth.getUser` y deja `req.auth = { user, supabase }`. Nunca hay clave de servicio (`service_role`): RLS protege cada fila.
- Las claves de `provider_keys` nunca salen en una respuesta (el perfil solo trae `keyHint`, los últimos 4).
- Límites por minuto: `generalLimit` (por IP, antes de la sesión) y `aiLimit` (por persona) — en memoria; con varias instancias hay que pasarlos a Redis/Upstash.
- Errores en texto plano y en español; nunca stack ni SQL (eso va al registro). El registro tapa `Authorization`, cookies y claves.
- `HOST=127.0.0.1` por defecto. Proveedores locales (`ENABLE_LOCAL_MODELS`) solo en el equipo de la persona (riesgo de SSRF). Leer páginas pasa por `libs/net/network-guard.ts`.
- Streams: `abortOnClose(res)` corta el modelo si el cliente se va.

## Rutas

| Ruta                           | Respuesta                         |
| ------------------------------ | --------------------------------- |
| GET `/api/health`              | `{ ok, name, version }` (pública) |
| GET `/api/profile`             | `Profile` sin claves              |
| GET `/api/models`              | `{ models, failed }`              |
| POST `/api/chat`               | UI message stream (`useChat`)     |
| POST `/api/battle`             | UI message stream                 |
| POST `/api/title`              | texto por partes                  |
| POST `/api/speech`             | `audio/mpeg`                      |
| POST `/api/projects/:id/files` | `ActionResult` (multipart `file`) |

Siguen en la web: `/api/app/:action`, `/api/mcp/oauth/*`. Sigue en el escritorio (local): `/api/work`. Pendiente v1.1: conectores MCP en el chat (`ChatContextService`).

## Convenciones

- Prettier: sin punto y coma, comillas dobles, sin comas finales, 80 columnas; imports ordenados (`@trivago/prettier-plugin-sort-imports`).
- Archivos en kebab-case con el sufijo de su capa (`chat.service.ts`). Clases en PascalCase; la instancia de un controller en camelCase (`chatController`).
- Comentarios en español: `/** */` de una línea arriba de lo exportado cuando el nombre no lo dice todo; `/* */` arriba del archivo para el porqué; pasos numerados (`// 1. …`) en los métodos largos.
- Nunca un número mágico ni una ruta escritos a mano: van en `SITE` (`src/config/site.ts`).
- Conventional Commits; ramas `feat/`, `fix/`, `docs/`, `refactor/`, `chore/` desde `main` (ver `CONTRIBUTING.md`). Lo visible para clientes va a `CHANGELOG.md` en `[Unreleased]`.
- Una ruta nueva o cambiada se documenta en `docs/api.md`; un cambio de capas o decisiones, en `docs/arquitectura.md`.
