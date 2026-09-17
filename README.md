<div align="center">

# Many IA

**Asistente de IA conversacional que reúne modelos gratuitos en una sola interfaz.**
Chatea, genera texto, crea imágenes y más — sin pagar suscripciones.

[![CI](https://github.com/iangelmanuel/many-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/iangelmanuel/many-ai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

[Reportar un bug](https://github.com/iangelmanuel/many-ai/issues/new?template=bug_report.yml) ·
[Proponer una función](https://github.com/iangelmanuel/many-ai/issues/new?template=feature_request.yml) ·
[Contribuir](./CONTRIBUTING.md)

</div>

---

> [!WARNING]
> Many IA está en **desarrollo temprano** (`v0.x`). Las APIs, la estructura y las funciones pueden cambiar sin previo aviso hasta la versión `1.0.0`.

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

**Many IA** es una aplicación web de chat con inteligencia artificial que centraliza el acceso a **modelos gratuitos** de distintos proveedores. En lugar de saltar entre plataformas, puedes elegir el modelo que mejor se adapte a cada tarea desde una única interfaz: conversar, redactar y resumir textos, generar imágenes y más.

El objetivo es ofrecer una experiencia moderna, rápida y accesible, construida sobre tecnologías web actuales y pensada para ser fácil de extender con nuevos proveedores y capacidades.

## Características

- 💬 **Chat conversacional** con respuestas en tiempo real (streaming).
- 🔀 **Múltiples modelos gratuitos** seleccionables por conversación.
- ✍️ **Generación de texto**: redacción, resúmenes, traducción y análisis.
- 🎨 **Generación de imágenes** a partir de descripciones en lenguaje natural.
- 🗂️ **Historial de conversaciones**.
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
   git clone https://github.com/iangelmanuel/many-ai.git
   cd many-ai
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

| Variable               | Requerida | Descripción                                                      | Ejemplo                 |
| ---------------------- | --------- | ---------------------------------------------------------------- | ----------------------- |
| `NEXT_PUBLIC_SITE_URL` | No        | URL pública del sitio (SEO, sitemap, Open Graph). Sin `/` final. | `http://localhost:3000` |

> [!CAUTION]
> Nunca subas tu archivo `.env` al repositorio. Las claves de API de los proveedores de IA deben usarse **solo en el servidor** y nunca con el prefijo `NEXT_PUBLIC_`.

## Scripts disponibles

| Comando               | Descripción                                 |
| --------------------- | ------------------------------------------- |
| `pnpm dev`            | Inicia el servidor de desarrollo.           |
| `pnpm build`          | Genera la build de producción.              |
| `pnpm start`          | Sirve la build de producción.               |
| `pnpm lint`           | Analiza el código con ESLint.               |
| `pnpm prettier`       | Formatea todo el proyecto con Prettier.     |
| `pnpm prettier:check` | Verifica el formato sin modificar archivos. |

## Estructura del proyecto

```text
many-ai/
├── .github/            # Workflows de CI, plantillas de issues y PRs
├── app/                # Rutas y layouts (App Router)
│   ├── layout.tsx
│   ├── page.tsx
│   ├── manifest.ts     # Manifest PWA
│   ├── robots.ts
│   └── sitemap.ts
├── public/             # Archivos estáticos
├── src/
│   ├── components/     # Componentes reutilizables
│   ├── config/         # Configuración del sitio
│   ├── libs/           # Utilidades y helpers
│   └── styles/         # Estilos globales
└── ...
```

## Hoja de ruta

- [x] Configuración base (Next.js, TypeScript, Tailwind, ESLint, Prettier, CI)
- [x] SEO: metadatos, sitemap, robots, manifest y JSON-LD
- [ ] Interfaz de chat con streaming
- [ ] Integración con proveedores de modelos gratuitos
- [ ] Selector de modelo por conversación
- [ ] Generación de imágenes
- [ ] Historial de conversaciones
- [ ] Soporte de archivos adjuntos
- [ ] Internacionalización (ES / EN)

Consulta los [issues abiertos](https://github.com/iangelmanuel/many-ai/issues) para ver propuestas y errores conocidos.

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
