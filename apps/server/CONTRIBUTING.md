# Guía de contribución: May-O Server

Lo común a todo el monorepo (bugs, ramas, commits, pull requests y proveedores nuevos) está en la [guía de contribución](../../CONTRIBUTING.md) de la raíz. Aquí va solo lo propio del servidor.

## Formas de contribuir

- Proponer nuevas rutas o mejoras.
- Migrar rutas que todavía viven en la web de May-O (por ejemplo, `/api/app/:action`).

## Reportar bugs

Además de lo que pide la guía común, incluye la petición (método, ruta y cuerpo) y la respuesta (código y texto). Al proponer una función, describe la ruta, su entrada y su respuesta.

## Configurar el entorno

Requisitos: Node.js **22.9+**, pnpm **11+** y un proyecto de [Supabase](https://supabase.com) con el esquema de May-O (`supabase/`).

```bash
pnpm install   # en la raíz del monorepo
cd apps/server

# Configura las variables de entorno
cp .env.example .env

# Inicia el servidor de desarrollo (http://127.0.0.1:4000/api)
pnpm dev
```

## Antes del PR

```bash
pnpm check
pnpm lint
pnpm test
pnpm prettier:check
pnpm build
```

Los cambios que rompen el contrato de una ruta se marcan con `!` o con `BREAKING CHANGE:` en el commit: los clientes (escritorio y teléfono) dependen de él.

## Estilo de código

- **Capas**: `route → middlewares → controller → service → model`. Un controller no toca Supabase, un service no conoce `req`/`res` y un model no tiene reglas de negocio. ESLint lo hace cumplir; el detalle está en [`AGENTS.md`](./AGENTS.md) y [`docs/arquitectura.md`](./docs/arquitectura.md).
- **Validación**: tipa las entradas con zod (`src/validators/`).
- **Configuración**: los números, límites y rutas van en `SITE` (`src/config/site.ts`); las variables de entorno solo se leen en `src/config/env.ts`.
- **Secretos**: nunca una clave de servicio de Supabase; cada consulta usa el token de quien llama (RLS). Las claves de IA nunca salen en una respuesta.

## Agregar una ruta

1. **Validador** en `src/validators/<recurso>.schema.ts` (zod, mensajes en español).
2. **Model** en `src/models/` si hace falta una tabla nueva (extiende `BaseModel`, filtra por `user_id`).
3. **Service** en `src/services/` (extiende `BaseService`; lanza `HttpError` cuando algo no se puede).
4. **Controller** en `src/controllers/` (método flecha; usa los helpers de `BaseController`).
5. **Route** en `src/routes/<recurso>.routes.ts` con `validate(...)` y, si llama a un modelo de IA, `aiLimit`. Súmala en `src/routes/index.ts`.
6. **Prueba** en `tests/` con supertest y la ruta en [`docs/api.md`](./docs/api.md).
