<div align="center">

<img src="./public/img/may-o-mockup.webp" width="860" alt="Portada de May-O: el orbe azul de energía sobre fondo oscuro con el título «Tu asistente de IA, a una palabra»" />

# May-O Desktop

### May-O para Windows: chat, un asistente de voz que actúa en tu PC y un agente que trabaja en tus carpetas

[![CI](https://github.com/iangelmanuel/may-o-desktop/actions/workflows/ci.yml/badge.svg)](https://github.com/iangelmanuel/may-o-desktop/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/iangelmanuel/may-o-desktop?include_prereleases)](https://github.com/iangelmanuel/may-o-desktop/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Electron](https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white)](https://www.electronjs.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**[Descargar](https://github.com/iangelmanuel/may-o-desktop/releases/latest)** &nbsp;•&nbsp; **[La web](https://github.com/iangelmanuel/may-o)** &nbsp;•&nbsp; **[Arquitectura](./docs/arquitectura.md)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

La app de escritorio de [May-O](https://github.com/iangelmanuel/may-o), el
asistente al estilo de Jarvis. Trae todo lo de la web (chat con el modelo que
elijas, proyectos, extensiones, batalla de modelos) y le suma lo que solo se
puede hacer en tu equipo. Está en `v0.x` y por ahora es solo para Windows.

- **«Hey Mayo», desde cualquier app.** Di «Mayo» (o «Mayo, abre Spotify» de
  una vez) o pulsa Ctrl+Alt+Espacio. Entiende con whisper local, sin internet
  ni claves, y responde en voz alta como una persona: sin leer comandos, rutas
  ni errores. Una píldora discreta muestra lo que oye y lo que hace.
- **Actúa en tu PC.** Abre apps, páginas y carpetas; crea archivos y carpetas;
  maneja ventanas, teclado, música, volumen y brillo; mira tu pantalla; pone
  temporizadores y recordatorios. Lo delicado se confirma de viva voz.
- **El navegador de Mayo.** Una ventana propia que Mayo abre, lee y maneja:
  busca, hace clic, escribe y cambia de pestaña. No escribe contraseñas ni
  tarjetas, y pagar, enviar o borrar se confirma antes.
- **Work, el agente del PC.** Como Codex: cada conversación vive en una
  carpeta de tu equipo. Lee, crea, edita y mueve archivos, ejecuta comandos de
  PowerShell y verifica lo que hizo. Lo peligroso siempre pide permiso y un
  botón deshace el último pedido.
- **Privado por diseño.** Work, «Mayo · voz» y lo que oye el micrófono se quedan
  en tu equipo; nunca van a la base de datos.
- **De escritorio de verdad.** Ventana con Mica, bandeja, modo compacto,
  invocador rápido con Alt+Espacio, arranque con Windows y actualizaciones
  automáticas.

## Descargar

Baja `May-O Setup x.y.z.exe` de la
[última versión](https://github.com/iangelmanuel/may-o-desktop/releases/latest)
e instálalo. La app se actualiza sola.

La primera vez que le hablas, May-O descarga el modelo de voz (de 57 a 547 MB,
según el que elijas en **Configuración → Asistente**). Con una tarjeta NVIDIA
puedes activar **Usar la tarjeta gráfica**: descarga unos 285 MB más y entiende
unas 6 veces más rápido.

> El instalador aún no está firmado: Windows SmartScreen puede pedirte
> confirmar con **Más información → Ejecutar de todas formas**.

## Cómo funciona

Al abrir la app, Electron arranca el servidor de Next que va dentro del
instalador (en `127.0.0.1:47831`, solo visible desde tu equipo) y abre una
ventana con él. La página no ve Node ni Electron: solo `window.mayoDesktop`, y
el proceso principal valida cada mensaje.

| Pieza                | Dónde                                      | Qué hace                                                                    |
| -------------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| Servidor y página    | `app/`, `src/` (copia de la web)           | Chat, cuentas (Supabase), modelos, proyectos, extensiones, Work             |
| Proceso principal    | `electron/`                                | Ventanas, bandeja, atajos, voz local, acciones del PC, navegador de Mayo    |
| Asistente de voz     | `src/features/assistant`                   | Escucha, entiende, decide qué decir y pide las acciones                     |
| Agente del PC (Work) | `src/features/work`                        | Archivos, terminal, permisos y deshacer, guardado en `%APPDATA%\May-O\work` |
| Voz local            | whisper.cpp (`vendor/whisper`), Silero VAD | Transcribe en tu equipo, con CPU o con la GPU (CUDA)                        |

Lo que cambia respecto a la web está en [`AGENTS.md`](./AGENTS.md); la
estructura del código, en [`docs/arquitectura.md`](./docs/arquitectura.md).

## Empezar (desarrollo)

Requisitos: Windows 10/11, [Node.js](https://nodejs.org) 20.9+,
[pnpm](https://pnpm.io) 11 y un proyecto de [Supabase](https://supabase.com)
(el mismo de la web).

```bash
git clone https://github.com/iangelmanuel/may-o-desktop.git
cd may-o-desktop
pnpm install
cp .env.example .env   # NEXT_PUBLIC_SUPABASE_URL y _PUBLISHABLE_KEY
pnpm dev               # Next en 127.0.0.1:47831 + la ventana de Electron
```

En Supabase → Authentication → URL Configuration → Redirect URLs agrega
`mayo://auth/callback` (Google) y `http://127.0.0.1:47831/**`, y aplica
`supabase/migrations/*.sql`. No hace falta tener la web corriendo: la app trae
su propio servidor. `pnpm dev` y `pnpm build` descargan whisper.cpp y
onnxruntime-web la primera vez.

> Todo lo de `.env` queda dentro del instalador: ahí solo van valores
> públicos. Las claves de IA se conectan en la app, en **Configuración →
> Proveedores**, y solo las lee el servidor local.

| Comando               | Qué hace                                           |
| --------------------- | -------------------------------------------------- |
| `pnpm dev`            | Next (127.0.0.1:47831) y la ventana de Electron    |
| `pnpm build`          | Compila Next (standalone) y el código de Electron  |
| `pnpm dist`           | El instalador de Windows en `release/`             |
| `pnpm release`        | Compila y publica el instalador en GitHub Releases |
| `pnpm check`          | Tipos con TypeScript                               |
| `pnpm lint`           | ESLint, incluida la regla de imports               |
| `pnpm test`           | Tests con Vitest                                   |
| `pnpm prettier`       | Formatea todo el proyecto                          |
| `pnpm prettier:check` | Verifica el formato sin cambiar archivos (CI)      |

## Publicar una versión

1. Sube `version` en `package.json` y mueve lo de `[Unreleased]` del
   [CHANGELOG](./CHANGELOG.md) a la nueva versión.
2. Crea y sube la etiqueta: `git tag v0.2.0 && git push --tags`.
3. El workflow [`release.yml`](./.github/workflows/release.yml) compila el
   instalador y lo publica en GitHub Releases (necesita los secretos
   `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Las apps
   instaladas lo encuentran solas.

También se puede publicar desde tu equipo con `GH_TOKEN` (permiso `repo`) y
`pnpm release`.

## Traer cambios de la web

`app/`, `src/`, `public/`, `plugins/` y `docs/` son una copia de
[May-O](https://github.com/iangelmanuel/may-o), no un enlace: el escritorio
puede ser distinto. Un arreglo o una función nueva de la web se trae a mano
(ver el `git diff` allá y aplicarlo aquí), cuidando las diferencias de
[`AGENTS.md`](./AGENTS.md).

## Pendiente

- macOS (whisper.cpp y el instalador por ahora son solo de Windows).
- Firma de código del instalador.
- Conectores de Google y Slack (necesitan secretos que no pueden ir en el
  instalador: pasarán por la web desplegada).

## Documentación

| Documento                                        | Contenido                                             |
| ------------------------------------------------ | ----------------------------------------------------- |
| [`AGENTS.md`](./AGENTS.md)                       | Diferencias con la web, voz, Work y reglas del código |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Cómo está organizado el código y por dónde empezar    |
| [`docs/extensiones.md`](./docs/extensiones.md)   | Crear, publicar e instalar extensiones                |
| [`docs/conexiones.md`](./docs/conexiones.md)     | Herramientas, conectores MCP y permisos               |
| [`DESIGN.md`](./DESIGN.md)                       | El sistema de diseño y la capa de escritorio          |
| [`SECURITY.md`](./SECURITY.md)                   | Cómo reportar una vulnerabilidad sin hacerla pública  |

## Licencias

- **Código:** MIT, en [`LICENSE`](./LICENSE).
- **whisper.cpp** (MIT) y **onnxruntime-web** (MIT) se descargan al compilar;
  los modelos de voz vienen de [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp).
- **Logos de proveedores** (`public/logos`): de
  [@lobehub/icons-static-svg](https://www.npmjs.com/package/@lobehub/icons-static-svg);
  cada marca es de su dueño.

## Autor

**Angel De La Torre**

- GitHub: [@iangelmanuel](https://github.com/iangelmanuel)
- LinkedIn: [@iangelmanuel](https://www.linkedin.com/in/iangelmanuel)
- X: [@iangelmanuel](https://x.com/iangelmanuel)
- Website: [angeldm.dev](https://angeldm.dev)

---

<div align="center">

Si May-O te sirve, déjale una estrella en GitHub ⭐

Hecho por [Angel DM](https://angeldm.dev)

</div>
