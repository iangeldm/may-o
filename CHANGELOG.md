# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

## [0.1.0] - 2026-09-16

Primera versión: base del proyecto sobre la que se construirá el asistente de IA.

### Added

#### Base del proyecto

- Proyecto inicial con Next.js 16 (App Router), React 19, TypeScript 5 (modo estricto) y Tailwind CSS 4.
- Alias de importación `@/*` apuntando a `src/`.
- Estructura de carpetas `src/` con `components/`, `config/`, `libs/` y `styles/`.
- Estilos globales en `src/styles/globals.css` con tema oscuro por defecto.
- Configuración de Next.js con `typedRoutes`, `reactStrictMode`, cabecera `X-Powered-By` desactivada y formatos de imagen AVIF/WebP.
- Gestión de dependencias con pnpm.

#### Configuración y SEO

- Configuración centralizada del sitio en `src/config/site.ts` (información, contacto, navegación, redes sociales y SEO).
- Variable de entorno `NEXT_PUBLIC_SITE_URL` para la URL pública del sitio.
- Utilidad `buildMetadata` para generar metadatos por página: canonical, `hreflang`, robots, Open Graph y Twitter Cards.
- Datos estructurados JSON-LD (organización, sitio web y breadcrumbs) con el componente `JsonLd`.
- Rutas de metadatos `manifest.ts` (PWA), `robots.ts` y `sitemap.ts`.
- Colores de tema claro/oscuro en el `viewport`.

#### Calidad de código

- ESLint 9 con `eslint-config-next` (Core Web Vitals y TypeScript) y compatibilidad con Prettier.
- Prettier 3 con ordenamiento automático de imports y de clases de Tailwind.
- Scripts `lint`, `prettier` y `prettier:check`.
- Workflow de CI en GitHub Actions para verificar calidad de código y build.
- Configuración de Dependabot para dependencias npm y GitHub Actions.

#### Documentación y comunidad

- `README.md` con descripción del proyecto, instalación, variables de entorno, scripts y hoja de ruta.
- Guía de contribución (`CONTRIBUTING.md`), código de conducta (`CODE_OF_CONDUCT.md`), política de seguridad (`SECURITY.md`) y soporte (`SUPPORT.md`).
- Licencia MIT.
- Archivo `.env.example` con las variables de entorno documentadas.
- Plantillas de issues (bug y solicitud de función), plantilla de pull request y `CODEOWNERS`.
- `CLAUDE.md` con guía para agentes de IA que trabajan en el repositorio.

[Unreleased]: https://github.com/iangelmanuel/many-ai/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/iangelmanuel/many-ai/releases/tag/v0.1.0
