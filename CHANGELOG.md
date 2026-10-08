# Changelog

Todos los cambios visibles para los clientes (rutas, respuestas, variables de entorno).
Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · versiones [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Added

- Despliegue en Vercel: `vercel.json`, entrada `api/index.js` sobre la build de tsup y guía paso a paso en `docs/despliegue.md`.

### Changed

- `src/index.ts` exporta la app y solo escucha un puerto fuera de Vercel (`VERCEL=1`); `src/app.ts` pasa a `src/create-app.ts`.
- Las memorias que se reescriben después de responder usan `waitUntil` para que Vercel no congele la función antes de tiempo.

## [0.1.0] - 2026-10-07

### Added

- Servidor Express 5 + Supabase con estructura MVC: rutas, controladores en clases, servicios, modelos por tabla y middlewares.
- Rutas con los mismos contratos que la web: `GET /api/health`, `GET /api/profile`, `GET /api/models`, `POST /api/chat`, `POST /api/battle`, `POST /api/title`, `POST /api/speech` y `POST /api/projects/:id/files`.
- Sesión por `Authorization: Bearer` validada con Supabase; cada consulta pasa por RLS con el token de la persona.
- Seguridad: helmet, CORS con lista blanca, límites por minuto (general y de IA), validación con zod, errores sin detalles internos y registro con tokens tapados.
- Pruebas de la tubería HTTP con supertest y las pruebas de la lógica copiada del escritorio.
- Archivos para GitHub: CI (tipos, lint, pruebas, formato y build), plantillas de issues y PR, Dependabot, guías de contribución, seguridad y soporte, y documentación en `docs/`.

[Unreleased]: https://github.com/iangelmanuel/may-o-server/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/iangelmanuel/may-o-server/releases/tag/v0.1.0
