<div align="center">

# May-O

**Tu asistente personal de IA, al estilo de Jarvis y Viernes: chatea o habla con él usando modelos gratuitos o tus propias claves.**
Chatea, genera texto, crea imágenes y más — sin pagar suscripciones.

[![CI](https://github.com/iangelmanuel/may-o/actions/workflows/ci.yml/badge.svg)](https://github.com/iangelmanuel/may-o/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

[Reportar un bug](https://github.com/iangelmanuel/may-o/issues/new?template=bug_report.yml) ·
[Proponer una función](https://github.com/iangelmanuel/may-o/issues/new?template=feature_request.yml) ·
[Contribuir](./CONTRIBUTING.md)

</div>

---

> [!WARNING]
> May-O está en **desarrollo temprano** (`v0.x`). Las APIs, la estructura y las funciones pueden cambiar sin previo aviso hasta la versión `1.0.0`.

## Tabla de contenidos

- [Acerca del proyecto](#acerca-del-proyecto)
- [Características](#características)
- [Stack tecnológico](#stack-tecnológico)
- [Primeros pasos](#primeros-pasos)
  - [Requisitos](#requisitos)
  - [Instalación](#instalación)
  - [Variables de entorno](#variables-de-entorno)
- [Scripts disponibles](#scripts-disponibles)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Hoja de ruta](#hoja-de-ruta)
- [Contribuir](#contribuir)
- [Seguridad](#seguridad)
- [Licencia](#licencia)
- [Autor](#autor)

## Acerca del proyecto

**May-O** es un asistente personal de inteligencia artificial, al estilo de Jarvis y Viernes (los asistentes de Tony Stark). Es una aplicación web de chat y voz que centraliza el acceso a **modelos gratuitos** de distintos proveedores. En lugar de saltar entre plataformas, puedes elegir el modelo que mejor se adapte a cada tarea desde una única interfaz: conversar, redactar y resumir textos, generar imágenes y más.

El objetivo es ofrecer una experiencia moderna, rápida y accesible, construida sobre tecnologías web actuales y pensada para ser fácil de extender con nuevos proveedores y capacidades.

## Características

- 💬 **Chat conversacional** con respuestas en tiempo real (streaming).
- 🔀 **Múltiples modelos gratuitos** seleccionables por conversación.
- ✍️ **Generación de texto**: redacción, resúmenes, traducción y análisis.
- 🎨 **Generación de imágenes** a partir de descripciones en lenguaje natural.
- 🗂️ **Historial de conversaciones**.
- 📁 **Proyectos**: agrupan conversaciones con instrucciones, documentos (PDF, Markdown, CSV, código) que la IA consulta y cita, y una memoria compartida que May-O escribe al conversar.
- 🔌 **Herramientas y conexiones MCP**: leer páginas, buscar en tus documentos y usar las herramientas de servidores MCP, pidiéndote permiso antes de cambiar algo (una vez, siempre o nunca, por conexión).
- 🧩 **Extensiones**: crea las tuyas (skills con comandos `/` y servidores MCP) con un formulario o en YAML, úsalas al instante, publícalas para la comunidad (con revisión) e instala las de otros. También conectas servidores MCP directamente.
- ⚔️ **Batalla de modelos**: el mismo reto a varios modelos a la vez, con métricas y análisis.
- 🌗 **Tema claro / oscuro** y diseño responsive.
- ⚡ **SEO y PWA** listos: metadatos, `sitemap`, `robots` y `manifest`.

> Algunas funciones están planificadas y aún no disponibles. Consulta la [hoja de ruta](#hoja-de-ruta).

## Stack tecnológico

| Categoría     | Tecnología                                                        |
| ------------- | ----------------------------------------------------------------- |
| Framework     | [Next.js 16](https://nextjs.org) (App Router)                     |
| UI            | [React 19](https://react.dev)                                     |
| Lenguaje      | [TypeScript 5](https://www.typescriptlang.org)                    |
| Estilos       | [Tailwind CSS 4](https://tailwindcss.com)                         |
| Calidad       | [ESLint 9](https://eslint.org), [Prettier 3](https://prettier.io) |
| Gestor de paq | [pnpm](https://pnpm.io)                                           |
| CI            | [GitHub Actions](https://github.com/features/actions)             |

## Primeros pasos

### Requisitos

- [Node.js](https://nodejs.org) **20.9** o superior (se recomienda la LTS 22)
- [pnpm](https://pnpm.io/installation) **11** o superior (puedes activarlo con `corepack enable`)
- [Git](https://git-scm.com)

### Instalación

1. Clona el repositorio:

   ```bash
   git clone https://github.com/iangelmanuel/may-o.git
   cd may-o
   ```

2. Instala las dependencias:

   ```bash
   pnpm install
   ```

3. Copia el archivo de variables de entorno y completa los valores:

   ```bash
   cp .env.example .env
   ```

4. Inicia el servidor de desarrollo:

   ```bash
   pnpm dev
   ```

5. Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

### Variables de entorno

| Variable                               | Requerida | Descripción                                                                                 | Ejemplo                    |
| -------------------------------------- | --------- | ------------------------------------------------------------------------------------------- | -------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | No        | URL pública del sitio (SEO, sitemap, Open Graph). Sin `/` final.                            | `http://localhost:3000`    |
| `NEXT_PUBLIC_SUPABASE_URL`             | Sí        | URL del proyecto de Supabase.                                                               | `https://xxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sí        | Publishable key de Supabase (pública; la seguridad la dan las políticas RLS).               | `sb_publishable_...`       |
| `NEXT_PUBLIC_ENABLE_LOCAL_MODELS`      | No        | `"true"` activa los modelos locales (Ollama, LM Studio…). Solo si May-O corre en tu equipo. | `"false"`                  |

> [!NOTE]
> May-O no trae ninguna clave de IA. Cada persona conecta sus propias claves en **Configuración → Proveedores**: OpenRouter (con modelos gratis), OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral y xAI, ElevenLabs (voces para el modo voz) y servidores locales si la instalación lo permite. Las claves se guardan en su cuenta y solo el servidor las usa: nunca vuelven al navegador. Los modelos de pago usan el saldo de la cuenta de cada persona en ese proveedor.

### Supabase

1. Crea un proyecto en [Supabase](https://supabase.com) y aplica `supabase/migrations/*.sql` (tablas `profiles`, `provider_keys`, `chats`, `messages`, `usage_events`, `projects`, `project_files`, `project_chunks` (con la extensión `vector`), `skills`, `project_skills`, `mcp_connections`, `tool_permissions`, `plugins`, `plugin_installs`, sus políticas RLS y los buckets privados `attachments` y `project-files`).
2. **Authentication → Sign In / Providers → Email:** desactiva _Confirm email_ si quieres que la cuenta entre de una.
3. **Google:** crea un OAuth Client (Web) en Google Cloud con el redirect `https://<tu-proyecto>.supabase.co/auth/v1/callback` y pega el Client ID y el Secret en **Providers → Google**.
4. **Administrador de extensiones:** para revisar las que publica la comunidad, en el SQL Editor corre `update profiles set role = 'admin' where id = '<tu id de usuario>';` (el rol no se puede cambiar desde la app).
5. **Authentication → URL Configuration:** Site URL = tu dominio (o `http://localhost:3000`) y agrega `<tu dominio>/auth/callback` a las Redirect URLs.

## Scripts disponibles

| Comando               | Descripción                                 |
| --------------------- | ------------------------------------------- |
| `pnpm dev`            | Inicia el servidor de desarrollo.           |
| `pnpm build`          | Genera la build de producción.              |
| `pnpm start`          | Sirve la build de producción.               |
| `pnpm check`          | Revisa los tipos con TypeScript.            |
| `pnpm lint`           | Analiza el código con ESLint.               |
| `pnpm test`           | Corre los tests con Vitest.                 |
| `pnpm prettier`       | Formatea todo el proyecto con Prettier.     |
| `pnpm prettier:check` | Verifica el formato sin modificar archivos. |

## Estructura del proyecto

¿Primera vez en el código? Empieza por [docs/arquitectura.md](docs/arquitectura.md): cómo se conectan las partes, por dónde leer y recetas para agregar cosas.

```text
may-o/
├── app/                 # Rutas: cada page.tsx carga datos y renderiza su conector
│   ├── (auth)/          # /signin y /signup
│   ├── (chat)/chat/     # /chat (nueva) y /chat/[id] (guardada)
│   ├── (landing)/       # /
│   ├── auth/callback/   # Vuelta de Google (abre la sesión)
│   ├── (chat)/battle/   # /battle: batalla de modelos
│   ├── (chat)/projects/ # /projects y /projects/[id]
│   ├── (chat)/extensions/ # /extensions (descubrir, crear, revisar, conectores y permisos)
│   ├── plugins/schema.json/ # JSON Schema del manifiesto (público)
│   └── api/             # /api/chat y /api/battle (streaming), /api/speech (audio)
├── src/
│   ├── features/        # Cada feature: actions/ (una server action por
│   │                    # archivo: get-chats.ts, delete-chat.ts…), libs/,
│   │                    # hooks/, components/ (por áreas) y sections/.
│   │                    # Nunca importa otra feature (docs/arquitectura.md)
│   │   ├── chat/        # Chat: conversación, mensajes, modelos, adjuntos
│   │   ├── user/        # Usuarios: acceso, menú y modal de configuración
│   │   ├── voice/       # Voz: dictado, modo voz (llamada) y voces
│   │   ├── landing/     # La página de inicio (/)
│   │   ├── battle-ai/   # Batalla de modelos: mismo prompt, varios modelos
│   │   ├── projects/    # Proyectos: instrucciones, documentos y memoria
│   │   ├── skills/      # Skills: comandos / y su uso en el chat
│   │   ├── tools/       # Herramientas y conexiones MCP (pestaña de Extensiones)
│   │   └── plugins/     # Extensiones: manifiesto, editor, publicar, revisar e instalar
│   ├── connectors/      # Unen features: asistente, marco, enchufes del chat y páginas
│   ├── hooks/           # Hooks compartidos (useActionData)
│   ├── components/      # Base: formularios, Markdown, modelos, orb/ (el orbe, three.js)
│   │   ├── ai-elements/ # Vercel AI Elements (generados)
│   │   └── ui/          # shadcn/ui (generados)
│   ├── libs/            # Base: ai/ (proveedores y modelos), mcp/, SEO, formatos, Supabase
│   ├── types/           # Tipos compartidos (ActionResult, Profile)
│   ├── config/          # Configuración del sitio
│   └── styles/          # Estilos globales y colores
├── supabase/migrations/ # Esquema de la base de datos (SQL)
├── plugins/examples/    # Plugins de ejemplo (los oficiales)
├── docs/plugins.md      # Guía para crear y publicar plugins
├── proxy.ts             # Refresca la sesión y protege /chat
└── public/              # Archivos estáticos
```

## Hoja de ruta

- [x] Configuración base (Next.js, TypeScript, Tailwind, ESLint, Prettier, CI)
- [x] SEO: metadatos, sitemap, robots, manifest y JSON-LD
- [x] Interfaz de chat con streaming
- [x] Integración con modelos gratuitos de OpenRouter
- [x] Selector de modelo gratuito
- [ ] Generación de imágenes
- [x] Historial de conversaciones
- [x] Batalla de modelos
- [x] Proyectos con documentos y memoria
- [x] Skills y comandos con `/`
- [x] Herramientas y conexiones MCP
- [x] Extensiones (skills, MCP y comunidad)
- [x] Modo claro y oscuro
- [x] Adjuntar imágenes para modelos con visión
- [ ] Internacionalización (ES / EN)

Consulta los [issues abiertos](https://github.com/iangelmanuel/may-o/issues) para ver propuestas y errores conocidos.

## Contribuir

¡Las contribuciones son bienvenidas! Lee la [guía de contribución](./CONTRIBUTING.md) y el [código de conducta](./CODE_OF_CONDUCT.md) antes de abrir un issue o pull request.

## Seguridad

Si encuentras una vulnerabilidad, **no abras un issue público**. Sigue las instrucciones de la [política de seguridad](./SECURITY.md).

## Licencia

Distribuido bajo la licencia MIT. Consulta [`LICENSE`](./LICENSE) para más información.

## Autor

**Angel DM** — [@iangelmanuel](https://github.com/iangelmanuel)

<div align="center">

Si este proyecto te resulta útil, considera darle una ⭐ en GitHub.

</div>
