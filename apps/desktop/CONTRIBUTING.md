# Guía de contribución: May-O Desktop

Lo común a todo el monorepo (bugs, ramas, commits, pull requests y proveedores nuevos) está en la [guía de contribución](../../CONTRIBUTING.md) de la raíz. Aquí va solo lo propio del escritorio.

## Formas de contribuir

- Mejorar el asistente de voz «Mayo», Work y las acciones del computador.
- Mejorar la integración con Windows, macOS y Linux (instaladores, actualizaciones, bandeja).

## Reportar bugs

Además de lo que pide la guía común, incluye:

- Versión de May-O Desktop y del sistema operativo.
- Si es del asistente de voz: el modelo de transcripción, si usas la GPU y lo que mostró la píldora.
- El registro del servidor (`%APPDATA%\May-O\server.log`) si viene al caso.

## Configurar el entorno

Requisitos: **Windows 10/11**, **macOS 12+ (Apple Silicon)** o **Linux x64**, Node.js **22.13+** y pnpm **11+**. La voz local (whisper.cpp) se descarga en Windows y Linux; en macOS se compila y necesita `cmake` (`brew install cmake`).

```bash
pnpm install   # en la raíz del monorepo
cd apps/desktop

# Configura las variables de entorno (las mismas claves públicas de Supabase que la web)
cp .env.example .env

# Abre la app (Next en 127.0.0.1:47831 + la ventana de Electron)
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

## Estilo de código

- **Estilos**: Tailwind CSS; las clases se ordenan automáticamente con Prettier.
- **Componentes**: preferir Server Components; usar `"use client"` solo cuando sea necesario.
- **Electron**: la página nunca ve Node; todo pasa por `window.mayoDesktop` (`electron/preload.ts`) y el proceso principal valida cada mensaje. Una acción nueva del computador va en la lista única `src/features/assistant/libs/desktop-tools.ts` y en `electron/actions.ts`; nunca ejecutes texto del modelo como comando.
- **Copia de la web**: `app/`, `src/`, `public/`, `plugins/` y `docs/` vienen de `apps/web`. Si arreglas algo que también está en la web, arréglalo allá también; las diferencias del escritorio están en [AGENTS.md](./AGENTS.md).
- **Next.js**: este proyecto usa Next.js 16, que tiene cambios importantes respecto a versiones anteriores. Consulta la documentación en `node_modules/next/dist/docs/` antes de usar APIs del framework.
- **Secretos**: todo lo de `.env` queda dentro del instalador. No agregues secretos (claves de OAuth, claves de servicio); las claves de los proveedores de IA se guardan por usuario y solo se leen en el servidor local.
