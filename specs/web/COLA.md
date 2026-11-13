# Cola de specs de la web (`apps/web`) — en orden

Specs que faltan escribir, en el orden en que se escriben. Cada entrada es el
texto que se pega para generarlo con `/spec`; al aprobarlo vive en
`specs/web/NN-slug.md` y entra en el índice (`specs/README.md`).

Lo que se hace aquí se copia a mano al escritorio y, si es lógica pura, al
teléfono con `pnpm sync:shared` (`AGENTS.md` raíz, regla 5).

### [ ] 1. SPEC 01 — Sentry

```text
/spec web SPEC 01 — Sentry en la web (cliente y rutas de Next), filtrando datos personales.

Depende de: server/SPEC 01 (define qué se filtra). Espera: el DSN de la web.
Entra: errores del navegador y del servidor de Next; `beforeSend` con el filtro común; apagado si no hay DSN.
```

### [ ] 2. SPEC 02 — Varios servidores propios

```text
/spec web SPEC 02 — Varias instancias de mayo serve en la web (lista de servidores, como mayo connect) y errores que guían a mayo serve --domain.

Depende de: mayo/SPEC 86 (HTTPS propio).
Entra: lista de servidores en vez de una sola instancia (`localStorage["may-o.remote-instance"]`), con migración de la que ya existe; elegir el activo; el error de contenido mixto (`remote-api.ts`, `remote-settings.tsx`) explica `mayo serve --domain`.
Fuera: guardar los tokens en la cuenta (siguen en el navegador).
Pregunta a resolver: si el token deja de ir en claro en `localStorage`.
```

### [ ] 3. SPEC 03 — Inglés

```text
/spec web SPEC 03 — Interfaz en inglés (i18n) con el español como base.

Depende de: nada.
Entra: librería o solución propia de traducciones (regla de 2 semanas); idioma por preferencia de la cuenta y del navegador; textos de la web, correos y metadatos; la base queda lista para que la copien el escritorio (desktop/SPEC 08) y el teléfono.
Pregunta a resolver: si el asistente también responde en inglés por defecto cuando la interfaz está en inglés.
```

### [ ] 4. SPEC 04 — Documentación para usuarios

```text
/spec web SPEC 04 — Sitio de documentación para quien usa May-O (web, escritorio, teléfono y mayo).

Depende de: nada.
Entra: sección pública de la web que parte de `apps/desktop/docs/guia-de-uso.md` y los README de cada app; búsqueda; enlaces desde la app.
Pregunta a resolver: dentro de `apps/web` o como app aparte.
```

## Fuera de esta cola (decisión aparte)

- **Fase 2: código compartido** entre web, escritorio y teléfono (paquetes en
  vez de copias). Es un cambio del monorepo: se decide antes y se parte en un
  spec por proyecto.
- **Docs duplicados** `apps/web/docs/*` ↔ `apps/desktop/docs/*`: decide la
  persona dueña.
