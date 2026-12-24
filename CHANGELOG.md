# Changelog

Todos los cambios relevantes del monorepo (CI, Turbo, configuración compartida y archivos comunes) se documentan en este archivo. Los de cada app están en su propio `CHANGELOG.md`:
[web](./apps/web/CHANGELOG.md) · [escritorio](./apps/desktop/CHANGELOG.md) · [teléfono](./apps/mobile/CHANGELOG.md) · [servidor](./apps/server/CHANGELOG.md) · [terminal](./apps/cli/CHANGELOG.md) · [motor](./packages/agent/CHANGELOG.md).

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Added

- **Monorepo con pnpm y Turborepo:** la web, el escritorio, el teléfono, el servidor, la terminal y el motor del agente viven en un solo repo con un solo `pnpm-lock.yaml`, `pnpm verify` y un CI que corre solo lo que cambió.
- **`@may-o/config`:** Prettier y bases de tsconfig compartidas.
- `README.md` y `CHANGELOG.md` de la raíz.
- **`apps/mayo`:** `mayo` nativo en Rust (workspace de Cargo) entra al monorepo junto al CLI de TypeScript; su `package.json` enlaza los scripts de Turbo con `cargo` y el CI gana el job `mayo-rust` (formato, clippy, tests y binario de release en Linux, Windows y macOS).

### Changed

- README con la estructura común de todos los proyectos, en inglés.
- `LICENSE`, `SECURITY.md` y `CODE_OF_CONDUCT.md` a nombre de Verlun.
- Dependencias a su última versión compatible. TypeScript sigue en 6.0 (lo pide `typescript-eslint`) y el teléfono en Expo 57.
- `LICENSE`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md` y `CONTRIBUTING.md` pasan a la raíz y valen para todo el monorepo; cada app conserva solo un `CONTRIBUTING.md` corto con lo propio.
- Todos los `package.json` tienen las claves en el mismo orden y los mismos metadatos (`keywords`, `homepage`, `bugs`, `author`, `repository`).

### Removed

- Los `CLAUDE.md` (`@AGENTS.md`): Claude Code lee `AGENTS.md` directamente.
