<div align="center">

<img src="./docs/img/may-o-server-mockup.webp" width="860" alt="Portada de May-O Server: el orbe azul de May-O junto a una terminal que muestra las rutas /api respondiendo, con el título «El backend de May-O, en Express»" />

### El backend de May-O: Express 5 + Supabase, con las mismas rutas `/api` para la web, el escritorio y el teléfono

[![CI](https://github.com/iangeldm/may-o/actions/workflows/ci.yml/badge.svg)](https://github.com/iangeldm/may-o/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-000000)](../../LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=node.js&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-RLS-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-iangeldm-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

**[May-O](https://may-o.vercel.app/)** &nbsp;•&nbsp; **[Arquitectura](./docs/arquitectura.md)** &nbsp;•&nbsp; **[API](./docs/api.md)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

[May-O](https://github.com/iangeldm/may-o) es un asistente personal de IA al
estilo de Jarvis, por texto y por voz. Su backend vivía dentro de la web
(Next.js); **May-O Server** lo saca a una app propia en Express y es **el único
backend** de los tres clientes: la [web](https://github.com/iangeldm/may-o),
[May-O Desktop](https://github.com/iangeldm/may-o) y la app del
teléfono. Ningún cliente habla con Supabase: la sesión, cada server action de la
web y el streaming pasan por aquí, con las mismas respuestas. Está en `v0.x` y
corre en **[may-o-server.vercel.app](https://may-o-server.vercel.app/api/health)**.

### Sistema May-O

| Proyecto                                           | Rol                                                                                    | Qué queda en el cliente                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **May-O Server** (este repo)                       | El único backend: Supabase, proveedores de IA y secretos de los conectores             | —                                                                                                                           |
| [May-O](https://github.com/iangeldm/may-o) (web)   | Cliente Next.js en [may-o.vercel.app](https://may-o.vercel.app), sin acceso a Supabase | Las páginas; la sesión en sus cookies                                                                                       |
| [May-O Desktop](https://github.com/iangeldm/may-o) | Copia de la web en Electron (Windows y macOS), en `http://127.0.0.1:47831`             | Work (archivos y terminal del equipo, con el modelo por `/api/models/stream`), el asistente de voz, los MCP locales y Pulso |
| May-O App                                          | Cliente Expo para el teléfono                                                          | Solo las pantallas; vuelve por `mayo://`                                                                                    |

Ningún cliente lleva secretos: las claves de IA de cada persona viven en
Supabase y las de los conectores de Google y Slack, solo en este servidor.

- **Sesión.** Entrar con correo o con Google (`/api/auth/*`), renovar y salir;
  la sesión vuelve al cliente en el fragmento de la URL.
- **Chat en streaming.** El formato de `useChat` del AI SDK: historial guardado,
  adjuntos, artefactos, skills, conectores MCP, proyectos con documentos y
  memoria que se reescribe sola.
- **Todo lo que guarda la cuenta.** Conversaciones (fijar, archivar, compartir,
  exportar e importar), proyectos, extensiones, skills, conectores y sus
  permisos, perfil, claves, límites de gasto, uso y rutinas de voz.
- **Conectores MCP con OAuth.** El servicio vuelve a
  `/api/mcp/oauth/callback`, que reenvía el código al cliente que lo pidió
  (`x-app-return`); el cliente lo termina en `/api/mcp/oauth/finish`.
- **Work del escritorio.** Las herramientas corren en el equipo, pero el modelo
  pasa por `/api/models/stream`: la clave nunca sale del servidor.
- **Batalla, títulos y voces.** La batalla de modelos sin guardar, el nombre de
  cada conversación escrito por la IA y las voces de OpenAI y ElevenLabs.
- **Modelos de 8 proveedores.** OpenRouter (gratis), OpenAI, Anthropic, Google,
  Groq, DeepSeek, Mistral y xAI, con las claves de cada persona y límites de
  gasto mensuales.
- **Documentos de proyectos.** PDF y texto → trozos → embeddings, en segundo
  plano.
- **Seguro por defecto.** Sesión de Supabase validada en cada petición, RLS en
  cada consulta, CORS con lista blanca, límites por minuto y errores sin
  detalles internos.

## Stack

Hecho con [Express](https://expressjs.com) 5 en [TypeScript](https://www.typescriptlang.org)
sobre [Node.js](https://nodejs.org) 22, el [AI SDK](https://ai-sdk.dev) 7 para
los modelos, [Supabase](https://supabase.com) para cuentas, datos y archivos,
[zod](https://zod.dev) para validar, [pino](https://getpino.io) para el registro
y [Vitest](https://vitest.dev) + [supertest](https://github.com/ladjs/supertest)
para las pruebas. La decisión que lo define: **nunca hay clave de servicio**;
cada consulta usa el token de quien llama y RLS protege cada fila. Las claves de
IA son de cada persona y solo las lee el servidor.

```text
route → middlewares → controller → model → Supabase
```

## Empezar

Requisitos: [Node.js](https://nodejs.org) 22.9+, [pnpm](https://pnpm.io) 11 y
un proyecto de [Supabase](https://supabase.com) con el esquema de May-O
aplicado (`supabase/migrations/*.sql`, en orden).

```bash
git clone https://github.com/iangeldm/may-o.git
cd may-o
pnpm install           # en la raíz: instala todo el monorepo
cd apps/server
cp .env.example .env   # SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY y ALLOWED_ORIGINS
pnpm dev               # http://127.0.0.1:4000/api
```

Comprueba que está arriba con `curl http://127.0.0.1:4000/api/health`. Las
claves de IA no van en el `.env`: viven en Supabase y se conectan desde May-O,
en **Configuración → Proveedores**.

### Variables de entorno

Todas en [`.env.example`](./.env.example).

| Variable                                                                                             | Para qué                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`                                                           | El mismo proyecto de Supabase que usan los clientes (obligatorias)                                                                                                                                                                          |
| `ALLOWED_ORIGINS`                                                                                    | Orígenes de navegador que pueden llamar, separados por coma: el de la web y `http://127.0.0.1:47831` (el escritorio). También son las únicas vueltas permitidas de Google y de los conectores, aparte de los esquemas de la app (`mayo://`) |
| `PUBLIC_URL`                                                                                         | La dirección pública del servidor (`http://127.0.0.1:4000` en local, `https://may-o-server.vercel.app` en producción). Regístrala en Supabase (`<PUBLIC_URL>/api/auth/callback`) y en Google/Slack (`<PUBLIC_URL>/api/mcp/oauth/callback`)  |
| `HOST`, `PORT`                                                                                       | Dónde escucha (`127.0.0.1:4000`; `0.0.0.0` para el teléfono en tu Wi-Fi). En Vercel no se usan                                                                                                                                              |
| `GOOGLE_MCP_CLIENT_ID`, `GOOGLE_MCP_CLIENT_SECRET`, `SLACK_MCP_CLIENT_ID`, `SLACK_MCP_CLIENT_SECRET` | Opcionales: los conectores de Google y Slack. Sin ellas no aparecen                                                                                                                                                                         |
| `ENABLE_LOCAL_MODELS`                                                                                | Proveedores locales (Ollama, LM Studio…). Solo si el servidor corre en tu equipo                                                                                                                                                            |
| `TRUST_PROXY`                                                                                        | Saltos de proxy a confiar para leer la IP real (`1` en Vercel)                                                                                                                                                                              |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                 | Opcionales: los límites por minuto se comparten entre instancias (Upstash Redis). Sin ellas, cada instancia cuenta en memoria                                                                                                               |
| `GITHUB_TOKEN`                                                                                       | Opcional: token de GitHub sin permisos para el Skills Hub. Sin él, GitHub deja 60 peticiones por hora a la IP del servidor                                                                                                                  |
| `LOG_LEVEL`                                                                                          | `trace` · `debug` · `info` · `warn` · `error` · `fatal` · `silent`                                                                                                                                                                          |

Para publicarlo en Vercel, sigue [`docs/despliegue.md`](./docs/despliegue.md).

| Comando               | Qué hace                                      |
| --------------------- | --------------------------------------------- |
| `pnpm dev`            | Servidor de desarrollo (se recarga solo)      |
| `pnpm build`          | Build de producción en `dist/`                |
| `pnpm start`          | Sirve la build de producción                  |
| `pnpm check`          | Tipos con TypeScript                          |
| `pnpm lint`           | ESLint, incluida la regla de capas            |
| `pnpm test`           | Tests con Vitest y supertest                  |
| `pnpm prettier`       | Formatea todo el proyecto                     |
| `pnpm prettier:check` | Verifica el formato sin cambiar archivos (CI) |

## Conectar las apps

Cada cliente necesita la URL del servidor; es obligatoria, porque ya no tienen
otro backend.

| App                                                | Variable              | Desarrollo                  | Producción                        |
| -------------------------------------------------- | --------------------- | --------------------------- | --------------------------------- |
| [May-O](https://github.com/iangeldm/may-o) (web)   | `NEXT_PUBLIC_API_URL` | `http://127.0.0.1:4000`     | `https://may-o-server.vercel.app` |
| [May-O Desktop](https://github.com/iangeldm/may-o) | `NEXT_PUBLIC_API_URL` | `http://127.0.0.1:4000`     | `https://may-o-server.vercel.app` |
| May-O App (teléfono)                               | `EXPO_PUBLIC_API_URL` | `http://<IP de tu PC>:4000` | `https://may-o-server.vercel.app` |

`ALLOWED_ORIGINS` debe incluir el origen de la web (`http://localhost:3000` en
desarrollo, `https://may-o.vercel.app` en producción) y `http://127.0.0.1:47831`
(el escritorio, también instalado); la app nativa no manda `Origin` y vuelve por
`mayo://` (`exp://` en Expo Go). Para el teléfono en local, arranca el servidor
con `HOST=0.0.0.0` (misma red Wi-Fi). Las vueltas de Google y de los conectores
están en [`docs/despliegue.md`](./docs/despliegue.md#6-inicios-de-sesión-externos).

## Rutas

Todas cuelgan de `/api`. Son públicas `health`, `auth/*`, `shared/:shareId` y
`mcp/oauth/callback`; el resto exige `Authorization: Bearer <token>`.

| Área                              | Rutas                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estado                            | `GET /health`                                                                                                                                                                                                                                                                                                                                                         |
| Sesión                            | `POST /auth/sign-in`, `/auth/sign-up`, `/auth/refresh`, `/auth/sign-out`; `GET /auth/google?returnTo=` → Google → `GET /auth/callback`                                                                                                                                                                                                                                |
| IA (streaming, con límite propio) | `POST /chat`, `/battle`, `/title`, `/speech`                                                                                                                                                                                                                                                                                                                          |
| Modelos                           | `GET /models`; `POST /models/check` y `/models/stream` (Work del escritorio)                                                                                                                                                                                                                                                                                          |
| Conversaciones (`/chats`)         | `GET`, `POST`, `DELETE /`; `GET /archived`, `/search`, `/export`; `POST /import`, `/browser-turn`, `/browser-turn/finish`; `GET`, `PATCH`, `DELETE /:id`; `GET`, `POST /:id/messages`; `POST /:id/pin`, `/:id/archive`, `/:id/move`, `/:id/permission`, `/:id/rewind`; `DELETE /:id/last-answer`; `GET`, `POST`, `DELETE /:id/share`. Pública: `GET /shared/:shareId` |
| Proyectos (`/projects`)           | `GET`, `POST /`; `GET /names`; `DELETE /files/:fileId`; `GET`, `PATCH`, `DELETE /:id`; `PATCH /:id/memory`; `GET /:id/chats`; `GET`, `POST /:id/files` (multipart); `GET`, `PUT /:id/skills`                                                                                                                                                                          |
| Skills (`/skills`)                | `GET /`, `/commands`, `/chat`                                                                                                                                                                                                                                                                                                                                         |
| Extensiones (`/plugins`)          | `GET`, `POST /`; `GET /review`; `GET /:slug`; `DELETE /:id`; `POST /:id/submit`, `/:id/review`; `POST`, `DELETE /:id/install`                                                                                                                                                                                                                                         |
| Conectores MCP                    | `GET /connectors`; `GET`, `POST /connections`; `GET /connections/tools`; `POST /connections/catalog/:catalogId`, `/connections/:id/reconnect`, `/connections/:id/test`, `/connections/:id/call`; `PATCH /connections/:id/enabled`, `/connections/:id/approval`; `DELETE /connections/:id`; `POST /mcp/oauth/finish`. Pública: `GET /mcp/oauth/callback`               |
| Permisos de herramientas          | `GET`, `POST /tool-permissions`; `DELETE /tool-permissions/:tool`                                                                                                                                                                                                                                                                                                     |
| Perfil (`/profile`)               | `GET /`; `PATCH /name`, `/username`, `/preferences`, `/memory`, `/hidden-models`, `/model-filter`, `/model-visibility`                                                                                                                                                                                                                                                |
| Cuenta                            | `PUT`, `DELETE /provider-keys/:provider`; `GET`, `PUT /spend-limits`; `DELETE /spend-limits/:scope`; `GET`, `POST /usage`; `GET /sent-files`, `/voices`; `GET`, `POST /routines`; `PUT`, `DELETE /routines/:id`                                                                                                                                                       |

Entradas, respuestas y errores de cada una en [`docs/api.md`](./docs/api.md).

## Documentación

| Documento                                        | Contenido                                             |
| ------------------------------------------------ | ----------------------------------------------------- |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Las capas MVC, el recorrido de una petición y por qué |
| [`docs/api.md`](./docs/api.md)                   | Cada ruta: entrada, respuesta, errores y curl         |
| [`docs/despliegue.md`](./docs/despliegue.md)     | Desplegar en Vercel paso a paso y sus límites         |
| [`docs/conectores.md`](./docs/conectores.md)     | Configurar Google, Slack y el resto de conectores MCP |
| [`AGENTS.md`](./AGENTS.md)                       | Reglas para agentes de IA que trabajan en el código   |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md)           | Cómo contribuir y cómo agregar una ruta               |
| [`SECURITY.md`](../../SECURITY.md)               | Cómo reportar una vulnerabilidad sin hacerla pública  |

## Lo que viene

- El agente de May-O en el servidor: sesiones y eventos en vivo (SSE).

## Licencias

- **Código:** MIT, en [`LICENSE`](../../LICENSE).
- **Lógica de IA, chat y proyectos** (`src/libs/`): viene de
  [May-O](https://github.com/iangeldm/may-o), con la misma licencia.

## Support the project

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Support%20May--O-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

## Author

**Angel De La Torre**

- GitHub: [@iangeldm](https://github.com/iangeldm)
- LinkedIn: [@iangeldm](https://www.linkedin.com/in/iangeldm)
- X: [@iangeldm](https://x.com/iangeldm)
- Website: [angeldm.dev](https://angeldm.dev)

---

<div align="center">

If anything in this repo helped you, leave a star ⭐

A project by [Angel DM](https://angeldm.dev)

<a href="https://verlun.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/img/verlun-signature-dark.svg">
    <img src="../../docs/img/verlun-signature-light.svg" width="136" height="48" alt="Developed by Verlun">
  </picture>
</a>

</div>
