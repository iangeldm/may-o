# Arquitectura

Cómo está organizado May-O Server y por dónde empezar a leerlo.

## La idea

May-O tiene tres apps: la web (`may-o`, Next.js), el escritorio (`may-o-desktop`, Electron) y el teléfono (`may-o-app`, Expo). Hasta ahora el backend vivía dentro de la web, en sus rutas `app/api/*`. Este servidor saca ese backend a una app propia, con **los mismos contratos**, para que el escritorio y el teléfono solo cambien la URL a la que llaman.

```text
  May-O Desktop ─┐                       ┌─▶ Supabase (Auth, Postgres con RLS, Storage)
                 ├──▶  May-O Server  ─────┤
  May-O App ─────┘   (Express 5, /api)    └─▶ Proveedores de IA (con las claves de cada persona)
```

Lo que **no** se mueve aquí:

- `/api/work` (Work y el asistente de voz) toca archivos y programas del equipo de la persona: sigue en el escritorio.
- `/api/app/:action` (extensiones, conexiones) y el OAuth de MCP: siguen en la web por ahora.

## Capas (MVC)

```text
petición
  │
  ▼
routes/        qué método y ruta, qué middlewares
  │            validate(zod) · aiLimit · multer
  ▼
controllers/   HTTP ↔ service: lee lo validado, responde (JSON, stream, audio)
  │
  ▼
services/      la lógica: qué se puede hacer y en qué orden
  │
  ▼
models/        una clase por tabla: el único lugar que habla con Supabase
  │
  ▼
Supabase (con el token de la persona → RLS)
```

La "vista" de este MVC es la respuesta: JSON, el stream de UI del [AI SDK](https://ai-sdk.dev) (el formato que entiende `useChat`), texto por partes o un mp3.

| Capa           | Puede usar                           | No puede usar             |
| -------------- | ------------------------------------ | ------------------------- |
| `routes/`      | controllers, middlewares, validators | models, services          |
| `controllers/` | services, libs, tipos                | models (ESLint lo impide) |
| `services/`    | models, otros services, libs         | Express (`req`, `res`)    |
| `models/`      | el cliente de Supabase, tipos        | Express, services         |
| `libs/`        | otras libs, config                   | ninguna capa              |

### Cómo se ve cada pieza

**Model** — recibe el cliente de la petición y el id de quien llama:

```ts
export class ChatModel extends BaseModel {
  async find(id: string): Promise<ChatDetail | null> {
    const { data } = await this.db
      .from("chats")
      .select("id, title, permission_mode, project_id")
      .eq("id", id)
      .eq("user_id", this.userId)
      .maybeSingle()
    // …
  }
}
```

**Service** — se crea por petición con `req.auth` y pide sus models con `this.model(...)`:

```ts
export class TitleService extends BaseService {
  async write(input: TitleInput, signal: AbortSignal) {
    const chat = await this.model(ChatModel).find(input.chatId)
    if (!chat) throw HttpError.notFound("No encontramos esta conversación.")
    // …
  }
}
```

**Controller** — métodos flecha (se pasan al router sin perder `this`), una instancia por archivo:

```ts
class TitleController extends BaseController {
  write = async (req: Request, res: Response) => {
    const stream = await new TitleService(this.auth(req)).write(
      req.body as TitleBody,
      abortOnClose(res)
    )
    await this.sendTextStream(res, stream)
  }
}

export const titleController = new TitleController()
```

**Route**:

```ts
aiRoutes.post(
  "/title",
  aiLimit,
  validate({ body: TitleBody }),
  titleController.write
)
```

## El recorrido de una petición

`create-app.ts` arma la cadena una sola vez:

1. `securityHeaders` (helmet) y `corsPolicy` (lista blanca de `ALLOWED_ORIGINS`).
2. `requestLogger` (pino-http, con `X-Request-Id` y los tokens tapados).
3. `generalLimit`: peticiones por minuto por IP.
4. `express.json` con tope de tamaño.
5. `routes` bajo `/api`:
   - `/health` es pública.
   - `requireUser` valida el Bearer con Supabase y deja `req.auth = { user, supabase }`.
   - Cada ruta: `aiLimit` (por persona) → `validate` → controller.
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
  controllers/      base.controller.ts + uno por recurso
  services/         base.service.ts + la lógica (chat, chat-turn, chat-context, battle, title…)
  models/           base.model.ts + una clase por tabla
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

No hay monorepo (todavía). Lo puro de `src/libs/ai`, `src/libs/chat`, `src/libs/projects`, `src/libs/skills`, `src/libs/tools` y `src/libs/voice` es **copia** de `may-o-desktop/src`, sin `import "server-only"` y sin APIs de Next (`after`, caché de `fetch`). Cuando allá cambie algo, se trae a mano. Las pruebas de esas libs también se copiaron y corren aquí.

## Decisiones

- **Express 5** y no Hono o Fastify: es el más conocido y documentado; los conceptos se pasan igual a los otros si algún día hace falta.
- **Mismos contratos que la web**: los clientes no cambian código, solo la URL. Por eso los errores son texto plano en español, como en la web.
- **Solo el token de la persona**: nunca una clave de servicio. Si una consulta necesitara saltarse RLS, eso es una señal de que falta una política o una función en Supabase.
- **Límites en memoria**: suficientes para una instancia. Con varias, se pasan a Redis/Upstash cambiando el `store` de `express-rate-limit`.
- **Lo que sigue**: sumar el motor del agente de May-O (sesiones REST y eventos por SSE) con estas mismas capas, cuando el motor salga del escritorio como paquete propio.
