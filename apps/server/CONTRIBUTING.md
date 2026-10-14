# Guía de contribución

¡Gracias por tu interés en contribuir a **May-O Server**! Esta guía explica cómo reportar problemas, proponer mejoras y enviar cambios.

Al participar en este proyecto aceptas cumplir nuestro [Código de Conducta](./CODE_OF_CONDUCT.md).

## Tabla de contenidos

- [Formas de contribuir](#formas-de-contribuir)
- [Reportar bugs](#reportar-bugs)
- [Proponer funciones](#proponer-funciones)
- [Configurar el entorno](#configurar-el-entorno)
- [Flujo de trabajo](#flujo-de-trabajo)
- [Convención de ramas](#convención-de-ramas)
- [Convención de commits](#convención-de-commits)
- [Estilo de código](#estilo-de-código)
- [Agregar una ruta](#agregar-una-ruta)
- [Pull requests](#pull-requests)

## Formas de contribuir

- Reportar errores.
- Proponer nuevas rutas o mejoras.
- Migrar rutas que todavía viven en la web de May-O (por ejemplo, `/api/app/:action`).
- Mejorar la documentación.
- Corregir bugs o implementar issues abiertos (busca las etiquetas `good first issue` y `help wanted`).

## Reportar bugs

1. Busca en los [issues existentes](https://github.com/iangelmanuel/may-o/issues) para evitar duplicados.
2. Abre un issue con la plantilla **Reporte de bug** e incluye:
   - La petición (método, ruta y cuerpo) y la respuesta (código y texto).
   - Comportamiento esperado y comportamiento actual.
   - Versión de Node.js y sistema operativo.
   - Logs relevantes (**sin tokens de sesión, claves de API ni datos personales**).

> Las vulnerabilidades de seguridad **no** se reportan en issues públicos. Consulta [SECURITY.md](./SECURITY.md).

## Proponer funciones

Abre un issue con la plantilla **Solicitud de función** describiendo el problema que resuelve, la solución propuesta (ruta, entrada y respuesta) y las alternativas consideradas. Para cambios grandes, espera la discusión antes de empezar a programar.

## Configurar el entorno

Requisitos: Node.js **22.9+**, pnpm **11+** y un proyecto de [Supabase](https://supabase.com) con el esquema de May-O.

```bash
# 1. Haz fork del repositorio y clónalo
git clone https://github.com/<tu-usuario>/may-o.git
cd may-o

# 2. Agrega el repositorio original como upstream
git remote add upstream https://github.com/iangelmanuel/may-o.git

# 3. Instala dependencias
pnpm install   # en la raíz del monorepo
cd apps/server

# 4. Configura las variables de entorno
cp .env.example .env

# 5. Inicia el servidor de desarrollo
pnpm dev
```

## Flujo de trabajo

1. Sincroniza tu fork con `upstream/main`.
2. Crea una rama desde `main` siguiendo la [convención de ramas](#convención-de-ramas).
3. Haz commits pequeños y enfocados.
4. Antes de abrir el PR, verifica que todo pase localmente:

   ```bash
   pnpm check
   pnpm lint
   pnpm test
   pnpm prettier:check
   pnpm build
   ```

5. Abre un pull request hacia `main` completando la plantilla.

## Convención de ramas

| Prefijo     | Uso                                  | Ejemplo                  |
| ----------- | ------------------------------------ | ------------------------ |
| `feat/`     | Nueva funcionalidad o ruta           | `feat/app-actions-route` |
| `fix/`      | Corrección de errores                | `fix/title-stream`       |
| `docs/`     | Documentación                        | `docs/api-reference`     |
| `refactor/` | Refactorización sin cambio funcional | `refactor/chat-service`  |
| `chore/`    | Mantenimiento, dependencias, config  | `chore/update-deps`      |

## Convención de commits

Usamos [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/):

```text
<tipo>(<ámbito opcional>): <descripción en imperativo>
```

Tipos permitidos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Ejemplos:

```text
feat(chat): agregar conectores MCP al contexto
fix(rate-limit): contar por persona después de la sesión
docs: documentar la ruta de documentos de proyectos
```

Los cambios que rompen el contrato de una ruta se marcan con `!` o con `BREAKING CHANGE:` en el cuerpo: los clientes (escritorio y teléfono) dependen de él.

## Estilo de código

- **Capas**: `route → middlewares → controller → service → model`. Un controller no toca Supabase, un service no conoce `req`/`res` y un model no tiene reglas de negocio. ESLint lo hace cumplir; el detalle está en [`AGENTS.md`](./AGENTS.md) y [`docs/arquitectura.md`](./docs/arquitectura.md).
- **TypeScript estricto**: evita `any`; tipa entradas con zod (`src/validators/`) y retornos públicos.
- **Formato**: Prettier es la fuente de verdad (sin punto y coma, comillas dobles, 80 columnas). Ejecuta `pnpm prettier` antes de hacer commit.
- **Imports**: se ordenan automáticamente; usa el alias `@/` para importar desde `src/`.
- **Configuración**: los números, límites y rutas van en `SITE` (`src/config/site.ts`); las variables de entorno solo se leen en `src/config/env.ts`.
- **Mensajes**: lo que ve la persona va en español y en "tú".
- **Secretos**: nunca una clave de servicio de Supabase; cada consulta usa el token de quien llama (RLS). Las claves de IA nunca salen en una respuesta.

## Agregar una ruta

1. **Validador** en `src/validators/<recurso>.schema.ts` (zod, mensajes en español).
2. **Model** en `src/models/` si hace falta una tabla nueva (extiende `BaseModel`, filtra por `user_id`).
3. **Service** en `src/services/` (extiende `BaseService`; lanza `HttpError` cuando algo no se puede).
4. **Controller** en `src/controllers/` (método flecha; usa los helpers de `BaseController`).
5. **Route** en `src/routes/<recurso>.routes.ts` con `validate(...)` y, si llama a un modelo de IA, `aiLimit`. Súmala en `src/routes/index.ts`.
6. **Prueba** en `tests/` con supertest y la ruta en [`docs/api.md`](./docs/api.md).

## Pull requests

- Un PR debe resolver **un solo** problema o función.
- Enlaza el issue relacionado (`Closes #123`).
- Actualiza la documentación y la sección `[Unreleased]` del [CHANGELOG](./CHANGELOG.md) cuando aplique.
- El CI debe pasar antes de la revisión.
- Responde a los comentarios de revisión; los PR inactivos por más de 30 días pueden cerrarse.

---

¿Dudas? Revisa [SUPPORT.md](./SUPPORT.md) o abre una [discusión](https://github.com/iangelmanuel/may-o/discussions).
