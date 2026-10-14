# @may-o/config

Configuración compartida del monorepo.

- `prettier/web` (apps/web, apps/desktop), `prettier/node` (packages/agent,
  apps/cli), `prettier/mobile` (apps/mobile), `prettier/server` (apps/server).
- `tsconfig/next.json` (apps/web, apps/desktop) y `tsconfig/node.json`
  (packages/agent, apps/cli). `paths`, `include` y `exclude` van en cada app:
  TypeScript los resuelve relativos al archivo que los declara.

ESLint queda en cada app: cada una tiene sus reglas de frontera.
