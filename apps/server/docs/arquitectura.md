# Arquitectura

Cómo está organizado May-O Server y por dónde empezar a leerlo.

## Sistema May-O

Cuatro proyectos: este servidor y tres clientes. El servidor
(`https://may-o-server.vercel.app`) es su único backend: el único que habla con
Supabase (también para la sesión), con los proveedores de IA y con los
servicios de los conectores que piden un cliente registrado (Google, Slack: sus
secretos viven solo aquí).

```text
  May-O (web) ───┐                       ┌─▶ Supabase (Auth, Postgres con RLS, Storage)
  May-O Desktop ─┼──▶  May-O Server  ─────┼─▶ Proveedores de IA (con las claves de cada persona)
  May-O App ─────┘   (Express 5, /api)    └─▶ Servidores MCP (conectores)
```

| Proyecto        | Qué es                                               | Qué queda en el cliente                                                                                                                                                               |
| --------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `may-o`         | Web Next.js (`https://may-o.vercel.app`)             | Páginas y server actions que llaman aquí; la sesión en sus cookies. No habla con Supabase                                                                                             |
| `may-o-desktop` | Electron, copia de la web (`http://127.0.0.1:47831`) | Work (`/api/work`: archivos y terminal del equipo), el asistente de voz, los MCP locales (stdio) y Pulso. Usa el modelo, las skills y los conectores por aquí (`/api/models/stream`…) |
| `may-o-app`     | Expo (teléfono)                                      | Solo pantallas; vuelve de Google y de los conectores por `mayo://`                                                                                                                    |

El esquema de la base de datos vive aquí, en `supabase/migrations/` (todas las
migraciones, también las que crean `voice_routines`), con sus tipos generados
en `src/types/database.types.ts`.

## Capas (MVC)

```text
petición
  │
  ▼
routes/        qué método y ruta, qué middlewares
  │            validate(zod) · aiLimit · multer
  ▼
controllers/   la lógica de la ruta (métodos static) y la respuesta
  │            (comparten lo repetido en utils/)
  ▼
models/        una clase por tabla (métodos static): lo único que habla con Supabase
  │
  ▼
Supabase (con el token de la persona → RLS)
```

La "vista" de este MVC es la respuesta: JSON, el stream de UI del [AI SDK](https://ai-sdk.dev) (el formato que entiende `useChat`), texto por partes, un mp3 o líneas NDJSON.

| Capa           | Puede usar                           | No puede usar               |
| -------------- | ------------------------------------ | --------------------------- |
| `routes/`      | controllers, middlewares, validators | —                           |
| `controllers/` | models, utils, libs, tipos           | routes                      |
| `utils/`       | models, libs, tipos                  | routes, controllers         |
| `models/`      | el cliente de Supabase, libs, tipos  | Express, controllers, utils |
| `libs/`        | otras libs, config                   | ninguna capa                |

No hay services ni instancias: controllers y models son clases con métodos `static`, sin `this`.

### Cómo se ve cada pieza

**Model** — recibe `auth` (el cliente con el token de la persona y quién es):

```ts
export class ChatModel {
  static async find(auth: RequestAuth, id: string): Promise<ChatDetail | null> {
    const { data } = await auth.supabase
      .from("chats")
      .select("id, title, permission_mode, project_id")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    // …
  }
}
```

**Controller** — la lógica de cada ruta, en un método `static`:

```ts
export class AiController {
  static async title(req: Request, res: Response) {
    const auth = getAuth(req)
    const chat = await ChatModel.find(auth, req.body.chatId)
    if (!chat) throw HttpError.notFound("No encontramos esta conversación.")

    const key = await getModelCredential(auth, req.body.model) // utils/credentials.ts
    // … streamText …
    await sendTextStream(res, toTextStream({ stream: result.stream }))
  }
}
```

**Route**:

```ts
aiRoutes.post(
  "/title",
  aiLimit,
  validate({ body: TitleBody }),
  AiController.title
)
```

**utils/** — solo lo que usan varios controllers: `credentials` (clave y límite de gasto de un modelo), `chat-turn` y `chat-context` (lo que hace el chat antes de responder; también los modelos del navegador), `connections` (abrir y probar conectores MCP), `attachments`, `memory`, `profile`, `usage` y `http` (`getAuth` y las respuestas en streaming).

## El recorrido de una petición

`create-app.ts` arma la cadena una sola vez:

1. `securityHeaders` (helmet) y `corsPolicy` (lista blanca de `ALLOWED_ORIGINS`).
2. `requestLogger` (pino-http, con `X-Request-Id` y los tokens tapados).
3. `generalLimit`: peticiones por minuto por IP.
4. `express.json` con tope de tamaño.
5. `routes` bajo `/api`:
   - Públicas: `/health`, `/auth/*`, `/shared/:shareId` y `/mcp/oauth/callback`.
   - `requireUser` valida el Bearer con Supabase y deja `req.auth = { user, supabase }`.
   - Cada ruta: `aiLimit` (por persona) → `validate` → `XController.metodo`.
6. `notFound` y al final `errorHandler`: `HttpError` → su código y mensaje; cualquier otro error → 500 genérico (el detalle solo va al registro).

Express 5 pasa al `errorHandler` los errores de las funciones `async` sin tener que envolverlas en `try/catch`.

## Carpetas

```text
src/
  index.ts          arranca y apaga limpio (SIGINT/SIGTERM)
  create-app.ts     createApp() (las pruebas la usan sin abrir un puerto)
  config/
    env.ts          variables de entorno validadas con zod (único lugar que lee process.env)
    site.ts         SITE: límites, tiempos y datos fijos (copia parcial del SITE de la web)
  routes/           index.ts + un router por recurso
  middlewares/      auth, rate-limit, validate, error, not-found, request-logger, security
  validators/       esquemas zod de cada ruta
  controllers/      uno por archivo de rutas, con métodos static (la lógica)
  models/           una clase por tabla con métodos static (+ auth.model.ts: Supabase Auth)
  utils/            lo que comparten varios controllers
  libs/
    ai/             proveedores, modelos, costos, gasto, memoria, errores amables
    chat/           mensajes, prompt del sistema, artefactos, tope de herramientas
    projects/       trozos, tipos de archivo, embeddings, prompt del proyecto
    skills/  tools/  voice/  battle/
    net/            guardas contra SSRF para leer páginas
    supabase/       createUserClient(token)
    errors/         HttpError
    logger.ts  stream.ts  format.ts
  types/            database.types.ts (generado), chat, auth, express.d.ts
tests/              tubería HTTP con supertest
```

## Código copiado del escritorio

Todavía sin paquetes compartidos en el monorepo. Lo puro de `src/libs/ai`, `src/libs/chat`, `src/libs/projects`, `src/libs/skills`, `src/libs/tools` y `src/libs/voice` es **copia** de `apps/desktop/src`, sin `import "server-only"` y sin APIs de Next (`after`, caché de `fetch`). Cuando allá cambie algo, se trae a mano. Las pruebas de esas libs también se copiaron y corren aquí.

## Decisiones

- **Express 5** y no Hono o Fastify: es el más conocido y documentado; los conceptos se pasan igual a los otros si algún día hace falta.
- **Mismos contratos que la web**: los clientes no cambian código, solo la URL. Por eso los errores son texto plano en español, como en la web.
- **Solo el token de la persona**: nunca una clave de servicio. Si una consulta necesitara saltarse RLS, eso es una señal de que falta una política o una función en Supabase.
- **Límites por minuto**: en memoria por defecto (suficiente para una instancia). Con `UPSTASH_REDIS_REST_*`, `UpstashStore` los comparte entre instancias y, si Upstash no responde, cae a memoria.
- **Lo que sigue**: sumar el motor del agente de May-O (sesiones REST y eventos por SSE) con estas mismas capas, cuando el motor salga del escritorio como paquete propio.
