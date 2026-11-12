# May-O (monorepo)

Asistente personal de IA por texto y por voz: web, escritorio, teléfono, un
backend, la terminal `mayo` y el motor del agente, en un solo repo pnpm.
Responde siempre en español; los comentarios del código y los textos de la
interfaz también van en español.

Cada app y paquete tiene **su propio `AGENTS.md`** con su arquitectura, reglas
y comandos. Léelo antes de tocar esa carpeta: lo de aquí es solo lo común.

## Mapa

| Carpeta           | Paquete         | Qué es                                                                                       | Dónde corre                               |
| ----------------- | --------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `apps/web`        | `may-o-web`     | Web en Next.js 16. Cliente del server.                                                       | Vercel, `https://may-o.vercel.app`        |
| `apps/desktop`    | `may-o-desktop` | Electron + una copia de la web. Work, voz, MCP locales y Pulso corren en el PC.              | Instaladores en `may-o-desktop-releases`  |
| `apps/mobile`     | `may-o-app`     | Expo (iOS y Android). Copia lógica pura de `apps/web` con `pnpm sync:shared`.                | EAS                                       |
| `apps/server`     | `may-o-server`  | Express 5 + Supabase. **El único backend**; migraciones en `apps/server/supabase/`.          | Vercel, `https://may-o-server.vercel.app` |
| `apps/cli`        | `@may-o/cli`    | `mayo`: TUI, `mayo -p`, `mayo serve` (varias personas por servidor), `mayo gateway`, Docker. | La terminal o un VPS                      |
| `apps/mayo`       | `may-o-mayo`    | `mayo` nativo en **Rust** (workspace de Cargo): motor, TUI y herramientas. En construcción.  | La terminal (reemplazará a CLI y motor)   |
| `packages/agent`  | `@may-o/agent`  | El motor del agente y su contrato (`@may-o/agent/protocol`). Librería sin interfaz.          | Dentro del escritorio y del CLI           |
| `packages/config` | `@may-o/config` | Prettier y bases de tsconfig compartidas.                                                    | —                                         |
| `docs/`           | —               | `TODO.md` (lo que sigue), `PLAN.md` (diseños), `HISTORIAL.md`, `ESCRITORIO.md`, `MCP.md`.    | —                                         |

`may-o-desktop-releases` sigue siendo un repo aparte (solo descargas públicas).
Los nombres de los paquetes no cambian: `may-o-desktop` decide la carpeta de
datos de Electron (cambiarlo perdería los datos de quien ya la usa).

## Comandos

Todo se instala una vez en la raíz; cada app se corre por separado.

```bash
pnpm install                       # en la raíz (un solo pnpm-lock.yaml)
pnpm dev:web                       # http://localhost:3000
pnpm dev:desktop                   # Next en 127.0.0.1:47831 + Electron
pnpm dev:mobile                    # expo start
pnpm dev:server                    # http://127.0.0.1:4000/api
pnpm dev:cli                       # build --watch de dist/mayo.js
pnpm verify                        # check + lint + test + prettier:check de todo (Turbo)
pnpm build                         # build de todo lo que tiene build
pnpm --filter <paquete> <script>   # un script de una app (p. ej. --filter may-o-desktop e2e)
```

Dentro de una carpeta (`cd apps/desktop`) también sirven sus scripts de
siempre (`pnpm dev`, `pnpm test`, `pnpm dist`…).

## Configuración por proyecto

- **Variables de entorno:** cada app tiene su `.env` y su `.env.example` en su
  carpeta (`apps/web`, `apps/desktop`, `apps/mobile`, `apps/server`; el CLI usa
  `apps/cli/.env` solo para Docker). Nunca en la raíz. Puertos: web 3000,
  escritorio 47831, server 4000, `mayo serve` 4747.
- **Formato y tipos:** `prettier.config.mjs` de cada app reexporta su variante
  de `@may-o/config` (`web`, `node`, `mobile`, `server`); `tsconfig.json`
  extiende `@may-o/config/tsconfig/{next,node}.json` y conserva sus `paths`.
  ESLint es propio de cada app (reglas de frontera distintas).
- **Instrucciones para agentes:** solo `AGENTS.md` (Claude Code lo lee solo
  desde la v2.1.277; no agregues `CLAUDE.md`, que lo taparía). Cada app y
  paquete tiene su `AGENTS.md`; todo lo demás (skills, agentes, hooks, MCP,
  comandos, plugins) vive solo en el `.claude/` de la raíz. Impeccable no se
  versiona: se instala con `npx impeccable install --providers=claude
--project` desde la raíz.
- **Diseño y producto:** `DESIGN.md` y `PRODUCT.md` viven en la raíz y valen
  para web, escritorio y teléfono (impeccable los busca hacia arriba). El
  teléfono solo agrega `apps/mobile/PRODUCT.md` para lo propio del móvil.
- **Archivos del monorepo:** `LICENSE`, `CODE_OF_CONDUCT.md`, `SECURITY.md`,
  `SUPPORT.md` y `CONTRIBUTING.md` viven en la raíz y valen para todo. Cada
  app conserva su `README.md`, su `CHANGELOG.md` (versiones propias) y, si
  tiene algo propio que contar, un `CONTRIBUTING.md` corto que enlaza al de la
  raíz. Lo que cambia del monorepo (CI, Turbo, `@may-o/config`) va al
  `CHANGELOG.md` de la raíz.
- **`package.json`:** todos con las claves en este orden (las que tenga):
  `name`, `version`, `private`, `description`, `keywords`, `homepage`, `bugs`,
  `license`, `author`, `repository`, `type`, `main`, `bin`, `exports`,
  `files`, `packageManager`, `engines`, `scripts`, `dependencies`,
  `devDependencies`, `peerDependencies`.

## Reglas comunes

1. **El motor no importa caras:** `packages/agent` nunca importa Next, React,
   Electron ni Express (ESLint + `architecture.test.ts`). Todo pasa por
   `AgentHost` y todo cambio es un `AgentEvent`.
2. **Un solo backend:** solo `apps/server` habla con Supabase y guarda
   secretos de conectores. Los clientes usan `NEXT_PUBLIC_API_URL` /
   `EXPO_PUBLIC_API_URL` y la sesión como Bearer.
3. **Secretos nunca en el cliente** ni en el repo (`.env*` ignorados; el
   escritorio mete su `.env` público en el instalador, nada secreto ahí).
4. **Dependencias:** se agregan con `pnpm --filter <paquete> add …` desde la
   raíz. `nodeLinker: hoisted` (`pnpm-workspace.yaml`) porque electron-builder
   no sigue symlinks. React: web, escritorio y CLI usan 19.3; el teléfono
   19.2.3 (lo exige React Native) y `apps/mobile/metro.config.js` fuerza su
   copia. `electron` va con versión exacta (electron-builder la lee de
   `package.json`). No uses versiones publicadas hace menos de 2 semanas.
5. **Copias entre apps** (todavía no hay paquetes de código compartido: es la
   fase 2): escritorio ← web a mano, server ← escritorio a mano, teléfono ←
   web con `pnpm sync:shared`. Cada archivo copiado lo dice en su comentario.
6. **Commits:** la persona dueña hace los commits y el push; tú dejas los
   cambios listos y propones el mensaje (Conventional Commits).
7. **Finales de línea LF** (`.gitattributes`).
8. **`apps/mayo` es Rust:** sus scripts de `package.json` solo llaman a `cargo`
   (hace falta rustup; en Windows, las Build Tools de C++). Mientras se
   construye, `apps/cli` y `packages/agent` siguen siendo los que se publican:
   ahí solo arreglos, las funciones nuevas van al Rust.

## Specs (desarrollo guiado por specs)

Las funciones grandes se definen antes de programarse, con las skills `/spec`
y `/spec-impl` (`.claude/skills/spec*`, adaptadas de `klerith/fernando-skills`,
MIT). Un spec es el contrato: si es vago, el código improvisa.

**Estructura.** Un spec pertenece a **un solo proyecto** y vive en su carpeta:

```text
specs/
├── .spec-config.yml        # AutoCreateBranch, AutoCommitSteps y Projects: (proyecto → carpeta)
├── README.md               # índice de specs por proyecto y estado
├── web/  desktop/  mobile/  server/  cli/  agent/  config/
└── mayo/
    ├── README.md           # mapa del proyecto: bloques, dependencias, estado y lo planeado
    ├── 01-cerrar-fase-4.md # NN-slug.md; la numeración es independiente por proyecto
    └── …
```

Proyectos válidos (claves de `Projects:`): `web`, `desktop`, `mobile`,
`server`, `cli`, `mayo`, `agent`, `config`. Para otro proyecto nuevo, agrega su
carpeta en `specs/` y su clave en `.spec-config.yml`.

**Mapa por proyecto.** Un proyecto con muchos specs lleva
`specs/<proyecto>/README.md` (hoy, `mayo`): numeración por bloques (la decena
es el área), dependencias, estado y lo **planeado**. Un spec solo tiene
archivo cuando está escrito de verdad; lo planeado vive en el mapa. Un spec
nuevo toma el número que le da el mapa (o el siguiente libre de su bloque) y
se anota ahí. Un spec = una rama = 3 a 7 pasos; si no cabe, se parte.

**Filtro por proyecto.** `/spec <proyecto> <descripción>` y
`/spec-impl <proyecto> <NN-slug>`: el primer argumento elige la carpeta; solo
se leen, numeran e implementan specs de `specs/<proyecto>/`, y solo se tocan
archivos de la carpeta de ese proyecto. Una función que cruza proyectos se parte
en un spec por proyecto, enlazados en `Depende de:` (`server/SPEC 02`); el
contrato compartido (ruta del server, `AgentEvent`) lo define el spec del dueño.

**Formato de cada spec** (en español, como el resto del repo):

```markdown
# SPEC NN — Título corto

> **Estado:** Borrador | En revisión | Aprobado | Implementado | Obsoleto
> **Proyecto:** mayo (apps/mayo)
> **Depende de:** SPEC 01, server/SPEC 02
> **Fecha:** AAAA-MM-DD
> **Objetivo:** Una sola frase.
```

Secciones, en este orden: **Alcance** (`Entra` y `Fuera de alcance`, ambos
obligatorios) · **Modelo de datos** (o «no introduce estructuras nuevas») ·
**Plan de implementación** (pasos numerados; cada uno deja el sistema
funcionando) · **Criterios de aceptación** (casillas verificables, sí/no) ·
**Decisiones** (sí/no con razón) · **Riesgos** (opcional) · **Qué no entra**.
Sin TODOs, nombres concretos de archivos, sin código largo.

**Flujo.**

1. `/spec <proyecto> …` hace preguntas, escribe `specs/<proyecto>/NN-slug.md` en
   `Borrador` y se detiene. Nunca escribe código ni lo marca `Aprobado`.
2. La persona dueña lo relee y cambia el estado a `Aprobado` a mano.
3. `/spec-impl <proyecto> NN-slug` solo corre con `Aprobado`: crea la rama
   `spec-<proyecto>-NN-slug`, muestra objetivo/alcance/plan/criterios e
   implementa **un paso a la vez**, pausando para revisar el diff.
4. Al terminar, se verifican los criterios uno por uno y la persona dueña pone
   `Implementado`.

**Compatibilidad con las reglas comunes.** `AutoCommitSteps` queda en `false`:
la persona dueña hace los commits y el push (regla 6). Si algún día se activa,
cada paso es un commit `spec-<proyecto>-NN-step-MM`, sin push. Lo que un spec
deja fuera va a otro spec, no a la misma rama.

## CI y despliegue

- `.github/workflows/ci.yml`: corre por proyecto solo lo que cambió (o lo que
  depende de lo que cambió: `packages/agent` → escritorio y CLI; `apps/web/src`
  → teléfono). Incluye Windows para motor y CLI, evals, Docker, e2e e
  instaladores del escritorio y `expo export`.
- `.github/workflows/release-desktop.yml`: etiqueta `desktop-vX.Y.Z` → release
  `vX.Y.Z` en `may-o-desktop-releases` (secret `RELEASES_TOKEN`).
- Vercel: el proyecto del server con _Root Directory_ `apps/server` y el de la
  web con `apps/web`.
- Docker del CLI: `docker build -f apps/cli/Dockerfile .` desde la raíz (o
  `docker compose` dentro de `apps/cli`).

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
