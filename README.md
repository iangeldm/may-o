<div align="center">

<img src="./docs/img/may-o-server-mockup.webp" width="860" alt="Portada de May-O Server: el orbe azul de May-O junto a una terminal que muestra las rutas /api respondiendo, con el título «El backend de May-O, en Express»" />

### El backend de May-O: Express 5 + Supabase, con las mismas rutas `/api` para el escritorio y el teléfono

[![CI](https://github.com/iangelmanuel/may-o-server/actions/workflows/ci.yml/badge.svg)](https://github.com/iangelmanuel/may-o-server/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22-5FA04E?logo=node.js&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-RLS-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**[May-O](https://may-o.vercel.app/)** &nbsp;•&nbsp; **[Arquitectura](./docs/arquitectura.md)** &nbsp;•&nbsp; **[API](./docs/api.md)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

[May-O](https://github.com/iangelmanuel/may-o) es un asistente personal de IA al
estilo de Jarvis, por texto y por voz. Hasta ahora su backend vivía dentro de la
web (Next.js); **May-O Server** lo saca a una app propia en Express, con **los
mismos contratos**: [May-O Desktop](https://github.com/iangelmanuel/may-o-desktop)
y la app del teléfono solo cambian la URL a la que llaman. Está en `v0.x` y en
pruebas: la web todavía usa su propio backend.

- **Chat en streaming.** El formato de `useChat` del AI SDK: historial guardado,
  adjuntos, artefactos, skills, proyectos con documentos y memoria que se
  reescribe sola.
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
route → middlewares → controller → service → model → Supabase
```

## Empezar

Requisitos: [Node.js](https://nodejs.org) 22.9+, [pnpm](https://pnpm.io) 11 y
un proyecto de [Supabase](https://supabase.com) con el esquema de May-O (las
migraciones están en el repo de la [web](https://github.com/iangelmanuel/may-o)).

```bash
git clone https://github.com/iangelmanuel/may-o-server.git
cd may-o-server
pnpm install
cp .env.example .env   # SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY
pnpm dev               # http://127.0.0.1:4000/api
```

Comprueba que está arriba con `curl http://127.0.0.1:4000/api/health`. Las
variables están en [`.env.example`](./.env.example); ninguna es secreta: las
claves de IA viven en Supabase y se conectan desde May-O, en **Configuración →
Proveedores**.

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

Sin estas variables, cada app sigue usando su backend de siempre.

| App                                                            | Variable                                        | Qué pasa por el servidor                                                       |
| -------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------ |
| [May-O Desktop](https://github.com/iangelmanuel/may-o-desktop) | `NEXT_PUBLIC_API_URL=http://127.0.0.1:4000`     | Chat, batalla, títulos y voces. Work y el asistente de voz siguen en el equipo |
| May-O App (teléfono)                                           | `EXPO_PUBLIC_API_URL=http://<IP de tu PC>:4000` | Chat, batalla, títulos, voces, modelos, perfil y documentos                    |

Para el teléfono, arranca el servidor con `HOST=0.0.0.0` (misma red Wi-Fi). Para
el escritorio, `ALLOWED_ORIGINS` debe incluir `http://127.0.0.1:47831`. Desplegado
en Vercel, ambas apps usan `https://may-o-server.vercel.app`.

## Rutas

| Ruta                           | Respuesta                                 |
| ------------------------------ | ----------------------------------------- |
| `GET /api/health`              | Estado del servidor (pública)             |
| `GET /api/profile`             | El perfil, sin claves                     |
| `GET /api/models`              | Los modelos de todas las claves           |
| `POST /api/chat`               | La respuesta en streaming (`useChat`)     |
| `POST /api/battle`             | Un modelo de la batalla, sin guardar      |
| `POST /api/title`              | El nombre de una conversación, por partes |
| `POST /api/speech`             | El audio (`audio/mpeg`) de un texto       |
| `POST /api/projects/:id/files` | Sube un documento a un proyecto           |

Entradas, respuestas y errores de cada una en [`docs/api.md`](./docs/api.md).

## Documentación

| Documento                                        | Contenido                                             |
| ------------------------------------------------ | ----------------------------------------------------- |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Las capas MVC, el recorrido de una petición y por qué |
| [`docs/api.md`](./docs/api.md)                   | Cada ruta: entrada, respuesta, errores y curl         |
| [`docs/despliegue.md`](./docs/despliegue.md)     | Desplegar en Vercel paso a paso y sus límites         |
| [`AGENTS.md`](./AGENTS.md)                       | Reglas para agentes de IA que trabajan en el código   |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md)           | Cómo contribuir y cómo agregar una ruta               |
| [`SECURITY.md`](./SECURITY.md)                   | Cómo reportar una vulnerabilidad sin hacerla pública  |

## Lo que viene

- Conectores MCP dentro del chat.
- Migrar `/api/app/:action` (extensiones y conexiones) y el OAuth de MCP desde la web.
- Límites de peticiones compartidos entre instancias (Redis/Upstash).
- El agente de May-O en el servidor: sesiones y eventos en vivo (SSE).

## Licencias

- **Código:** MIT, en [`LICENSE`](./LICENSE).
- **Lógica de IA, chat y proyectos** (`src/libs/`): viene de
  [May-O](https://github.com/iangelmanuel/may-o), con la misma licencia.

## Autor

**Angel De La Torre**

- GitHub: [@iangelmanuel](https://github.com/iangelmanuel)
- LinkedIn: [@iangelmanuel](https://www.linkedin.com/in/iangelmanuel)
- X: [@iangelmanuel](https://x.com/iangelmanuel)
- Website: [angeldm.dev](https://angeldm.dev)

---

<div align="center">

Si May-O Server te sirve, déjale una estrella en GitHub ⭐

Hecho por [Angel DM](https://angeldm.dev)

</div>
