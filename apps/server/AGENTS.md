# AGENTS.md

Guía para agentes de IA (Claude Code, Codex…) que trabajan en este repositorio.

## Proyecto

**May-O Server**: el backend de May-O en **Express 5 + Supabase**, en TypeScript. Es el único backend de la web (`../web`), el escritorio (`../desktop`) y la app (`../mobile`): las server actions de Next y las funciones de la app solo llaman a sus rutas. Es el único que habla con Supabase, también para la sesión (`/api/auth/*`). En el escritorio, Work corre en el equipo (archivos, terminal) pero usa el modelo, las skills, los conectores y el uso por aquí (`/api/models/stream`…). Textos para personas en español (`es-CO`), con "tú".

Producción: **`https://may-o-server.vercel.app`** (`PUBLIC_URL`). Local: `http://127.0.0.1:4000`.

## Sistema May-O

Un monorepo (ver `AGENTS.md` de la raíz); este es `apps/server`:

| Repo                 | Qué es                                                 | Qué guarda o corre en el cliente                                                                                                                                                  |
| -------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/server` (este) | El **único backend** (Express 5 + Supabase, en Vercel) | Nada de cliente. Habla con Supabase (Auth, Postgres con RLS, Storage) y con los proveedores de IA. Los secretos de los conectores (`GOOGLE_MCP_*`, `SLACK_MCP_*`) viven solo aquí |
| `apps/web`           | Cliente Next.js 16 en `https://may-o.vercel.app`       | Páginas y server actions que llaman aquí; la sesión en sus cookies. Sin acceso a Supabase                                                                                         |
| `apps/desktop`       | Electron: copia de la web en `http://127.0.0.1:47831`  | Work (`/api/work`: archivos y terminal del equipo), el asistente de voz, los MCP locales (stdio) y Pulso; el modelo de Work pasa por `/api/models/stream`                         |
| `apps/mobile`        | Cliente Expo (teléfono)                                | Solo pantallas; vuelve de Google y de los conectores por `mayo://` (Expo Go: `exp://`)                                                                                            |

El esquema de Supabase vive **aquí**: `supabase/migrations/*.sql` (todas, también `voice_routines`; los clientes ya no tienen migraciones). Se aplican al proyecto de `SUPABASE_URL`; después de un cambio, regenera `src/types/database.types.ts`.

Todavía sin paquetes compartidos: la lógica pura (`src/libs/ai`, `src/libs/chat`, `src/libs/projects`…) es **copia** de `apps/desktop/src` (pasarla a `packages/` es la fase 2 del monorepo). Cuando allá cambie algo, se trae a mano (`git diff` en el escritorio y se aplica aquí). Cada archivo copiado lo dice en su comentario.

## Comandos

`pnpm install` va en la raíz del monorepo (ver el `AGENTS.md` de la raíz); los scripts de abajo corren dentro de `apps/server` (o `pnpm dev:server` desde la raíz).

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

## Arquitectura (MVC)

```
src/
  index.ts        arranca (listen, apagado limpio) y exporta la app para Vercel
  create-app.ts   createApp(): seguridad → registro → límites → JSON → rutas → 404 → errores
  config/         env.ts (zod sobre process.env; nadie más lee process.env) y site.ts (SITE)
  routes/         un Router por recurso (chats.routes.ts → ChatsController); index.ts los une bajo /api
  middlewares/    auth (Bearer → req.auth), rate-limit, validate (zod), error, not-found, request-logger, security (helmet + CORS)
  validators/     esquemas zod de cada body/params
  controllers/    una clase por archivo de rutas, con métodos static: TODA la lógica de cada ruta
  models/         una clase por tabla, con métodos static: lo único que habla con Supabase
  utils/          lógica que comparten varios controllers (credenciales, turno del chat, conectores, http…)
  libs/           lógica pura sin capas (IA, prompts, red, logger, errores)
  types/          tipos compartidos (database.types.ts generado, chat, auth, express.d.ts)
tests/            pruebas de la tubería HTTP con supertest
```

**Flujo:** `route (middlewares) → Controller.metodo → Model.metodo → Supabase`. La "vista" es la respuesta: JSON, stream de UI del AI SDK, texto por partes o mp3.

```ts
// routes/chats.routes.ts
chatsRoutes.patch(
  "/:id",
  validate({ params: ChatParams, body: RenameBody }),
  ChatsController.rename
)

// controllers/chats.controller.ts
export class ChatsController {
  static async rename(req: Request, res: Response) {
    const name = req.body.title.trim().slice(0, renameLength)
    if (!name) return res.json({ error: "Escribe un nombre." })

    const saved = await ChatModel.rename(
      getAuth(req),
      req.params.id as string,
      name
    )
    res.json(saved ? {} : { error: "No pudimos cambiar el nombre." })
  }
}

// models/chat.model.ts
export class ChatModel {
  static async rename(auth: RequestAuth, id: string, title: string) {
    const { error } = await auth.supabase
      .from("chats")
      .update({ title })
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }
}
```

**Reglas** (las capas las hace cumplir `eslint.config.mjs`):

- Sin `this` ni instancias: controllers y models son clases con métodos `static`.
- Un **controller** lee lo validado (`req.body`, `req.params`), hace la lógica y responde (`res.json(...)`, o `sendUIStream`/`sendTextStream`/`sendBytes`/`sendLines` de `utils/http.ts`). Quién llama: `getAuth(req)`. Lo que solo usa ese controller va como función privada al final de su archivo.
- Un **model** recibe `auth` (`{ supabase, user }`: el cliente con el token de la persona) como primer argumento, filtra siempre por `user_id` (además de RLS) y no conoce Express. `AuthModel` es Supabase Auth (iniciar, crear, renovar sesiones).
- **utils/** es solo para lo que usan varios controllers (no una capa más: funciones normales).
- **libs** no importa ninguna capa.
- Las rutas usan `validate({ body, params })` y, si llaman a un modelo de IA, `aiLimit`.
- Ruta nueva: un esquema en `validators/`, un método `static` en el controller de ese recurso (y en su model si toca la base de datos) y la línea en su `*.routes.ts`.

## Seguridad

- **Solo el token de la persona.** `requireUser` valida el Bearer con `supabase.auth.getUser` y deja `req.auth = { user, supabase }`. Nunca hay clave de servicio (`service_role`): RLS protege cada fila.
- Las claves de `provider_keys` nunca salen en una respuesta (el perfil solo trae `keyHint`, los últimos 4). Viven cifradas en Supabase Vault (`20261013120000_provider_keys_vault.sql`): se guardan con la RPC `save_provider_key`, se leen descifradas con `provider_key_secrets()` (solo las propias; el nombre del secreto `provider_key:<user>:<provider>` lo amarra a su dueño) y `ProviderKeyModel.hints` lee `key_hint` sin descifrar. La tabla no acepta INSERT/UPDATE directos ni `api_key` con texto.
- Límites por minuto: `generalLimit` (por IP, antes de la sesión) y `aiLimit` (por persona). Con `UPSTASH_REDIS_REST_URL` + `_TOKEN` usan `UpstashStore` (`src/libs/upstash-store.ts`: REST, ventana fija con INCR + PEXPIRE NX, cae a memoria si Upstash no responde); sin ellas, en memoria de cada instancia.
- Errores en texto plano y en español; nunca stack ni SQL (eso va al registro). El registro tapa `Authorization`, cookies y claves.
- `HOST=127.0.0.1` por defecto. Proveedores locales (`ENABLE_LOCAL_MODELS`) solo en el equipo de la persona (riesgo de SSRF). Toda petición hacia afuera con una URL que no es fija (leer páginas, MCP, Skills Hub) pasa por `guardedFetch` (`libs/net/network-guard.ts`): revisa la IP también al conectar (DNS rebinding). `base_url` solo vale en proveedores locales (`apiBaseUrl`).
- Streams: `abortOnClose(res)` corta el modelo si el cliente se va.

## Rutas

| Ruta                           | Respuesta                         |
| ------------------------------ | --------------------------------- |
| GET `/api/health`              | `{ ok, name, version }` (pública) |
| `/api/auth/*`                  | `{ session }` · Google (públicas) |
| GET `/api/profile`             | `Profile` sin claves              |
| GET `/api/models`              | `{ models, failed }`              |
| POST `/api/models/stream`      | NDJSON (Work del escritorio)      |
| POST `/api/models/image`       | `{ mediaType, base64 }` (Work)    |
| POST `/api/chat`               | UI message stream (`useChat`)     |
| POST `/api/battle`             | UI message stream                 |
| POST `/api/title`              | texto por partes                  |
| POST `/api/speech`             | `audio/mpeg`                      |
| POST `/api/projects/:id/files` | `ActionResult` (multipart `file`) |

Y una ruta por cada server action de la web (chats, proyectos, skills, extensiones, conectores, permisos, perfil, claves, gasto, uso, voces, rutinas): tabla completa en `docs/api.md`. Públicas: `/api/health`, `/api/auth/*`, `/api/shared/:shareId` (un chat compartido o la copia de una conversación de Work, `work_shares`), `/api/mcp/oauth/callback`. Sigue en el escritorio (local): `/api/work`; de Work solo llegan aquí las copias compartidas (`/api/work-shares`).

## Vueltas de OAuth

- **Entrar con Google:** `GET /api/auth/google?returnTo=` → Supabase con `redirectTo=<PUBLIC_URL>/api/auth/callback` (verificador PKCE en la cookie `mayo_oauth`) → `GET /api/auth/callback` → `returnTo#access_token=…&refresh_token=…&expires_at=…` (o `#error=google`). Web: `<web>/auth/callback`; escritorio y teléfono: `mayo://auth/callback` (Expo Go: `exp://…`).
- **Conectores MCP:** el cliente manda `x-app-return`; el servicio vuelve a `<PUBLIC_URL>/api/mcp/oauth/callback` (`SITE.server.mcpOAuthCallback`), que solo reenvía `code`/`state` a esa dirección (`state = app.<uuid>.<vuelta en base64url>`); el cliente termina con `POST /api/mcp/oauth/finish`. Web y escritorio: `<origen>/api/mcp/oauth/callback`; teléfono: `mayo://mcp-oauth`.
- Toda vuelta pasa por `safeAppReturn` (`libs/mcp/app-return.ts`): el esquema `mayo:` (más `exp:`/`exps:` de Expo Go solo fuera de producción y de Vercel) o un origen de `ALLOWED_ORIGINS`.
- `PUBLIC_URL` en Vercel: si falta, `env.ts` usa `https://$VERCEL_PROJECT_PRODUCTION_URL`.

## Convenciones

- Prettier: sin punto y coma, comillas dobles, sin comas finales, 80 columnas; imports ordenados (`@trivago/prettier-plugin-sort-imports`).
- Archivos en kebab-case con el sufijo de su capa (`chats.controller.ts`, `chat.model.ts`). Clases en PascalCase con métodos `static` (`ChatsController.rename`, `ChatModel.rename`).
- Comentarios en español: `/** */` de una línea arriba de lo exportado cuando el nombre no lo dice todo; `/* */` arriba del archivo para el porqué; pasos numerados (`// 1. …`) en los métodos largos.
- Nunca un número mágico ni una ruta escritos a mano: van en `SITE` (`src/config/site.ts`).
- Conventional Commits; ramas `feat/`, `fix/`, `docs/`, `refactor/`, `chore/` desde `main` (ver el `CONTRIBUTING.md` de la raíz). Lo visible para clientes va a `CHANGELOG.md` en `[Unreleased]`.
- Una ruta nueva o cambiada se documenta en `docs/api.md`; un cambio de capas o decisiones, en `docs/arquitectura.md`.
