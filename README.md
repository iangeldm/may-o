<div align="center">

<img src="./apps/web/public/img/may-o-mockup.webp" width="860" alt="Portada de May-O: el orbe azul de energía sobre fondo oscuro con el título «Tu asistente de IA, a una palabra» y el botón Probar el chat" />

### Asistente personal de IA por texto y por voz: web, escritorio, teléfono, servidor y terminal en un solo repo

[![CI](https://github.com/iangelmanuel/may-o/actions/workflows/ci.yml/badge.svg)](https://github.com/iangelmanuel/may-o/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![pnpm](https://img.shields.io/badge/pnpm-11-F69220?logo=pnpm&logoColor=white)](https://pnpm.io)
[![Turborepo](https://img.shields.io/badge/Turborepo-2-EF4444?logo=turborepo&logoColor=white)](https://turborepo.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**[may-o.vercel.app](https://may-o.vercel.app/)** &nbsp;•&nbsp; **[Descargar el escritorio](https://github.com/iangelmanuel/may-o-desktop-releases/releases/latest)** &nbsp;•&nbsp; **[Contribuir](./CONTRIBUTING.md)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

May-O es un asistente al estilo de Jarvis: le escribes o le hablas y responde
con el modelo que elijas, desde los gratuitos de OpenRouter hasta tus claves de
OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral o xAI. No es un proveedor de
IA ni trae claves propias: cada persona conecta las suyas. Está en `v0.x`.

Este repositorio reúne todas sus caras y el motor que comparten:

- **Web** ([`apps/web`](./apps/web)). Chat en streaming con adjuntos y
  razonamiento, modo llamada por voz, proyectos con documentos y memoria,
  extensiones (skills con comandos `/` y servidores MCP en YAML), conectores
  que piden permiso y batalla de modelos. Corre en
  [may-o.vercel.app](https://may-o.vercel.app).
- **Escritorio** ([`apps/desktop`](./apps/desktop)). Todo lo de la web dentro
  de Electron, más lo que solo se puede hacer en tu equipo: «Hey Mayo» con
  whisper local, acciones en el PC, el navegador de Mayo y **Work**, el agente
  que lee, edita y ejecuta en una carpeta tuya. Windows, macOS (Apple Silicon)
  y Linux.
- **Teléfono** ([`apps/mobile`](./apps/mobile)). La misma cuenta en iOS y
  Android con Expo: chat completo, voz, proyectos, batalla, extensiones y el
  orbe.
- **Servidor** ([`apps/server`](./apps/server)). **El único backend**, en
  Express + Supabase: sesión, datos, modelos de 8 proveedores, voces,
  documentos y conectores MCP con OAuth. Corre en
  [may-o-server.vercel.app](https://may-o-server.vercel.app/api/health).
- **Terminal** ([`apps/cli`](./apps/cli)). `mayo`: el agente en una TUI, sin
  interfaz con `mayo -p`, como servidor para varias personas
  (`mayo serve`, con API compatible con OpenAI) y en mensajería
  (`mayo gateway`: Telegram, WhatsApp, Discord, Slack y correo). También en
  Docker.
- **Motor** ([`packages/agent`](./packages/agent)). `@may-o/agent`: el bucle,
  las herramientas, los permisos, la memoria, las skills, los trabajos
  programados y las evals, sin interfaz. Lo usan el escritorio y la terminal.

## Cómo encaja

```text
            ┌──────────── apps/server (Express + Supabase) ────────────┐
            │  sesión · datos (RLS) · modelos · voces · conectores MCP │
            └───────▲──────────────────▲──────────────────▲────────────┘
                    │ Bearer           │ Bearer           │ Bearer
              apps/web           apps/desktop        apps/mobile
              (Next.js)      (Electron + Next.js)    (Expo / RN)
                                      │
                               packages/agent ◄──── apps/cli (mayo)
                           (Work, voz, MCP locales)  (TUI, serve, gateway)
```

Las decisiones que lo definen:

- **Un solo backend.** Solo `apps/server` habla con Supabase y guarda los
  secretos de los conectores. Los clientes usan la sesión como `Bearer`.
- **Nunca hay clave de servicio.** Cada consulta usa el token de quien llama y
  RLS protege cada fila. Las claves de IA son de cada persona, van cifradas y
  solo las lee el servidor.
- **El motor no importa caras.** `packages/agent` nunca importa Next, React,
  Electron ni Express: todo pasa por `AgentHost` y todo cambio es un
  `AgentEvent`.
- **Privado por diseño.** Work, la voz del escritorio y lo que oye el
  micrófono se quedan en tu equipo.

## Proyectos

| Carpeta                                | Paquete         | Stack                | Dónde corre                                                                            |
| -------------------------------------- | --------------- | -------------------- | -------------------------------------------------------------------------------------- |
| [`apps/web`](./apps/web)               | `may-o-web`     | Next.js 16, React 19 | Vercel, [may-o.vercel.app](https://may-o.vercel.app)                                   |
| [`apps/desktop`](./apps/desktop)       | `may-o-desktop` | Electron + Next.js   | [Instaladores](https://github.com/iangelmanuel/may-o-desktop-releases/releases/latest) |
| [`apps/mobile`](./apps/mobile)         | `may-o-app`     | Expo, React Native   | EAS                                                                                    |
| [`apps/server`](./apps/server)         | `may-o-server`  | Express 5, Supabase  | Vercel, [may-o-server.vercel.app](https://may-o-server.vercel.app/api/health)          |
| [`apps/cli`](./apps/cli)               | `@may-o/cli`    | Node, Ink            | La terminal, un VPS o Docker                                                           |
| [`packages/agent`](./packages/agent)   | `@may-o/agent`  | TypeScript, AI SDK   | Dentro del escritorio y de la terminal                                                 |
| [`packages/config`](./packages/config) | `@may-o/config` | Prettier, tsconfig   | —                                                                                      |

Cada uno tiene su `README.md`, su `CHANGELOG.md` y su `AGENTS.md` con lo propio.

## Stack

Todo en [TypeScript](https://www.typescriptlang.org) estricto, con
[pnpm](https://pnpm.io) workspaces y [Turborepo](https://turborepo.com). Los
modelos pasan por el [AI SDK](https://ai-sdk.dev) 7; los datos, las cuentas y
los archivos por [Supabase](https://supabase.com). La web y el escritorio usan
[Next.js](https://nextjs.org) 16, [React](https://react.dev) 19 y
[Tailwind CSS](https://tailwindcss.com) 4; el teléfono,
[Expo](https://expo.dev) y React Native; el servidor,
[Express](https://expressjs.com) 5 con [zod](https://zod.dev) y
[pino](https://getpino.io); la terminal, [Ink](https://github.com/vadimdemedes/ink).
Las pruebas, con [Vitest](https://vitest.dev) (y Playwright en el escritorio).

## Empezar

Requisitos: [Node.js](https://nodejs.org) 22.13+ y [pnpm](https://pnpm.io) 11.
Para el servidor, un proyecto de Supabase con las migraciones de
`apps/server/supabase/` aplicadas.

```bash
git clone https://github.com/iangelmanuel/may-o.git
cd may-o
pnpm install           # una sola vez, en la raíz (un solo pnpm-lock.yaml)
```

Cada app lee su propio `.env` (copia su `.env.example`); nunca hay uno en la
raíz. Para trabajar en un cliente basta con apuntarlo al servidor de
producción, o levantar el local:

| App        | Variable principal                         | Puerto local         |
| ---------- | ------------------------------------------ | -------------------- |
| Servidor   | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | `127.0.0.1:4000/api` |
| Web        | `NEXT_PUBLIC_API_URL`                      | `localhost:3000`     |
| Escritorio | `NEXT_PUBLIC_API_URL`                      | `127.0.0.1:47831`    |
| Teléfono   | `EXPO_PUBLIC_API_URL` (visto desde él)     | Expo                 |
| Terminal   | `mayo setup` (Docker: `apps/cli/.env`)     | `mayo serve`: `4747` |

## Comandos

| Comando                            | Qué hace                                                   |
| ---------------------------------- | ---------------------------------------------------------- |
| `pnpm dev:web`                     | La web en `http://localhost:3000`                          |
| `pnpm dev:desktop`                 | Next en `127.0.0.1:47831` + la ventana de Electron         |
| `pnpm dev:mobile`                  | `expo start`                                               |
| `pnpm dev:server`                  | El servidor en `http://127.0.0.1:4000/api`                 |
| `pnpm dev:cli`                     | Build en modo watch de `dist/mayo.js`                      |
| `pnpm verify`                      | `check` + `lint` + `test` + `prettier:check` de todo       |
| `pnpm build`                       | Build de todo lo que tiene build                           |
| `pnpm --filter <paquete> <script>` | Un script de una app (p. ej. `--filter may-o-desktop e2e`) |

Dentro de cada carpeta (`cd apps/desktop`) también sirven sus scripts de
siempre (`pnpm dev`, `pnpm test`, `pnpm dist`…).

## CI y despliegue

- **CI** ([`ci.yml`](./.github/workflows/ci.yml)): corre por proyecto solo lo
  que cambió o lo que depende de eso (`packages/agent` → escritorio y
  terminal; `apps/web/src` → teléfono). Incluye Windows para el motor y la
  terminal, evals, Docker, e2e e instaladores del escritorio y `expo export`.
- **Escritorio** ([`release-desktop.yml`](./.github/workflows/release-desktop.yml)):
  la etiqueta `desktop-vX.Y.Z` publica la versión en
  [may-o-desktop-releases](https://github.com/iangelmanuel/may-o-desktop-releases).
- **Vercel:** un proyecto para el servidor (_Root Directory_ `apps/server`) y
  otro para la web (`apps/web`).
- **Docker de la terminal:** `docker build -f apps/cli/Dockerfile .` desde la
  raíz, o `docker compose` dentro de `apps/cli`.

## Documentación

| Documento                                            | Contenido                                            |
| ---------------------------------------------------- | ---------------------------------------------------- |
| [`AGENTS.md`](./AGENTS.md)                           | Mapa del monorepo y reglas comunes del código        |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md)               | Cómo contribuir: bugs, ramas, commits y PR           |
| [`SECURITY.md`](./SECURITY.md)                       | Cómo reportar una vulnerabilidad sin hacerla pública |
| [`SUPPORT.md`](./SUPPORT.md)                         | Dónde pedir ayuda y problemas frecuentes             |
| [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)         | Código de conducta                                   |
| [`DESIGN.md`](./DESIGN.md)                           | Sistema de diseño de web, escritorio y teléfono      |
| [`specs/`](./specs/README.md)                        | Specs de las funciones grandes                       |
| [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) | Código y recursos de terceros, con su licencia       |

## Licencias

- **Código:** MIT, en [`LICENSE`](./LICENSE), para todo el monorepo.
- **Código de terceros:** el motor y la terminal de TypeScript
  (`packages/agent`, `apps/cli`) adaptan algunas piezas de
  [opencode](https://github.com/sst/opencode) y
  [hermes-agent](https://github.com/NousResearch/hermes-agent) (MIT). Cada
  archivo lo dice en su primera línea y los avisos completos están en
  [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
- **Recursos de terceros** (logos de proveedores, fuentes, whisper.cpp y
  modelos de voz): en la sección «Licencias» del README de cada app.

## Autor

**Angel De La Torre**

- GitHub: [@iangelmanuel](https://github.com/iangelmanuel)
- LinkedIn: [@iangelmanuel](https://www.linkedin.com/in/iangelmanuel)
- X: [@iangelmanuel](https://x.com/iangelmanuel)
- Website: [angeldm.dev](https://angeldm.dev)

---

<div align="center">

Si May-O te sirve, déjale una estrella en GitHub ⭐

Hecho por [Angel DM](https://angeldm.dev)

</div>
