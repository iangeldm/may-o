<div align="center">

<img src="./public/img/may-o-mockup.webp" width="860" alt="Portada de May-O: el orbe azul de energía sobre fondo oscuro con el título «Tu asistente de IA, a una palabra»" />

# May-O Desktop

### May-O para Windows, macOS y Linux: chat, un asistente de voz que actúa en tu PC y un agente que trabaja en tus carpetas

[![CI](https://github.com/iangeldm/may-o/actions/workflows/ci.yml/badge.svg)](https://github.com/iangeldm/may-o/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/iangeldm/may-o-desktop-releases?include_prereleases)](https://github.com/iangeldm/may-o-desktop-releases/releases)
[![License](https://img.shields.io/badge/license-MIT-000000)](../../LICENSE)
[![Electron](https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white)](https://www.electronjs.org)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-iangeldm-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

**[Descargar](https://github.com/iangeldm/may-o-desktop-releases/releases/latest)** &nbsp;•&nbsp; **[La web](https://github.com/iangeldm/may-o)** &nbsp;•&nbsp; **[Arquitectura](./docs/arquitectura.md)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

La app de escritorio de [May-O](https://github.com/iangeldm/may-o), el
asistente al estilo de Jarvis. Trae todo lo de la web (chat con el modelo que
elijas, proyectos, extensiones, batalla de modelos) y le suma lo que solo se
puede hacer en tu equipo. Está en `v0.x`: Windows es la versión
completa; macOS (Apple Silicon) y Linux (x64) son nuevas y aún no hacen las
acciones del sistema (ver abajo).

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
  carpeta de tu equipo. Lee, crea, edita y mueve archivos, ejecuta comandos
  (PowerShell en Windows, zsh o bash en macOS y Linux) y verifica lo que hizo. Lo peligroso siempre pide permiso y un
  botón deshace el último pedido.
- **Privado por diseño.** Work, «Mayo · voz» y lo que oye el micrófono se quedan
  en tu equipo; nunca van a la base de datos.
- **De escritorio de verdad.** Ventana con Mica, bandeja, modo compacto,
  invocador rápido con Alt+Espacio, arranque con Windows y actualizaciones
  automáticas.

## Descargar

De la [última versión](https://github.com/iangeldm/may-o-desktop-releases/releases/latest):

| Sistema                      | Archivo                 |
| ---------------------------- | ----------------------- |
| Windows 10/11                | `May-O-Setup-x.y.z.exe` |
| macOS 12+ (Apple Silicon)    | `May-O-x.y.z-arm64.dmg` |
| Linux x64 (cualquier distro) | `May-O-x.y.z.AppImage`  |
| Ubuntu / Debian x64          | `may-o_x.y.z_amd64.deb` |

En Windows y con el AppImage la app se actualiza sola. En macOS, hasta que la app
esté firmada, **Buscar actualizaciones** abre esta página para bajar el `.dmg`
nuevo.

La primera vez que le hablas, May-O descarga el modelo de voz (de 57 a 547 MB,
según el que elijas en **Configuración → Asistente**). Con una tarjeta NVIDIA
puedes activar **Usar la tarjeta gráfica**: descarga unos 285 MB más y entiende
unas 6 veces más rápido.

> Los instaladores aún no están firmados:
>
> - **Windows:** SmartScreen puede pedirte confirmar con **Más información →
>   Ejecutar de todas formas**.
> - **macOS:** la primera vez dice que no puede verificar la app. Ábrela desde
>   **Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente**.
> - **Linux:** el AppImage necesita permiso de ejecución
>   (`chmod +x May-O-*.AppImage`) y, en Ubuntu 22.04+, `libfuse2`.

## Cómo funciona

Al abrir la app, Electron arranca el servidor de Next que va dentro del
instalador (en `127.0.0.1:47831`, solo visible desde tu equipo) y abre una
ventana con él. La página no ve Node ni Electron: solo `window.mayoDesktop`, y
el proceso principal valida cada mensaje.

El backend es [May-O Server](https://github.com/iangeldm/may-o)
(Express), el mismo de la web y del teléfono: la cuenta, el chat, la batalla,
los proyectos, las extensiones, los conectores, las voces de la nube y las
claves de IA viven allá. La app no habla con Supabase: la sesión viene del
servidor (`/api/auth/*`) y se guarda en cookies de la app; «Entrar con Google»
se abre en tu navegador y vuelve por `mayo://auth/callback`. Lo que sigue en tu
equipo: **Work** (herramientas, archivos y conversaciones; el modelo responde a
través del servidor), el **asistente de voz**, los **servidores MCP locales**
(stdio) y **Pulso**.

| Pieza                | Dónde                                      | Qué hace                                                                    |
| -------------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| Servidor y página    | `app/`, `src/` (copia de la web)           | La interfaz; los datos de la cuenta los pide a May-O Server; Work local     |
| Proceso principal    | `electron/`                                | Ventanas, bandeja, atajos, voz local, acciones del PC, navegador de Mayo    |
| Asistente de voz     | `src/features/assistant`                   | Escucha, entiende, decide qué decir y pide las acciones                     |
| Agente del PC (Work) | `src/features/work`                        | Archivos, terminal, permisos y deshacer, guardado en `%APPDATA%\May-O\work` |
| Voz local            | whisper.cpp (`vendor/whisper`), Silero VAD | Transcribe en tu equipo, con CPU o con la GPU (CUDA)                        |

Lo que cambia respecto a la web está en [`AGENTS.md`](./AGENTS.md); la
estructura del código, en [`docs/arquitectura.md`](./docs/arquitectura.md).

## Empezar (desarrollo)

Requisitos: Windows 10/11, macOS 12+ (con `cmake` para la voz local:
`brew install cmake`) o Linux x64; [Node.js](https://nodejs.org) 20.9+,
[pnpm](https://pnpm.io) 11 y [May-O Server](https://github.com/iangeldm/may-o):
el de producción (`https://may-o-server.vercel.app`, el valor de
`.env.example`) o uno local (`http://127.0.0.1:4000`).

```bash
git clone https://github.com/iangeldm/may-o.git
cd may-o
pnpm install           # en la raíz: instala todo el monorepo
cd apps/desktop
cp .env.example .env   # NEXT_PUBLIC_API_URL: la URL de May-O Server
pnpm dev               # Next en 127.0.0.1:47831 + la ventana de Electron
```

| Variable                          | Valor                                                                                                 |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`             | **Obligatoria.** May-O Server: `https://may-o-server.vercel.app` (o `http://127.0.0.1:4000` en local) |
| `NEXT_PUBLIC_SITE_URL`            | `http://127.0.0.1:47831` (puerto fijo, también en `pnpm dev`)                                         |
| `NEXT_PUBLIC_ENABLE_LOCAL_MODELS` | `true`: Ollama, LM Studio… corren en tu equipo                                                        |
| `NEXT_PUBLIC_WEB_URL`             | Opcional. La web de los enlaces para compartir (por defecto `https://may-o.vercel.app`)               |

En May-O Server, `ALLOWED_ORIGINS` (CORS) debe incluir
`http://127.0.0.1:47831` (también es la vuelta permitida de los conectores);
`mayo://auth/callback` ya lo acepta el servidor como vuelta de «Entrar con
Google», y en Supabase Auth la URL de vuelta es la del servidor
(`<servidor>/api/auth/callback`). No hace falta tener la web corriendo: la interfaz va en
la app. `pnpm dev` y `pnpm build` descargan whisper.cpp y onnxruntime-web la
primera vez.

> Todo lo de `.env` queda dentro del instalador: ahí solo van valores
> públicos. Las claves de IA se conectan en la app, en **Configuración →
> Proveedores**, y las guarda y usa May-O Server; nunca vuelven a la app.

| Comando               | Qué hace                                             |
| --------------------- | ---------------------------------------------------- |
| `pnpm dev`            | Next (127.0.0.1:47831) y la ventana de Electron      |
| `pnpm build`          | Compila Next (standalone) y el código de Electron    |
| `pnpm dist`           | El instalador del sistema actual en `release/`       |
| `pnpm release`        | Compila y sube el instalador al borrador del release |
| `pnpm check`          | Tipos con TypeScript                                 |
| `pnpm lint`           | ESLint, incluida la regla de imports                 |
| `pnpm test`           | Tests con Vitest                                     |
| `pnpm prettier`       | Formatea todo el proyecto                            |
| `pnpm prettier:check` | Verifica el formato sin cambiar archivos (CI)        |

## Publicar una versión

1. Sube `version` en `package.json` y mueve lo de `[Unreleased]` del
   [CHANGELOG](./CHANGELOG.md) a la nueva versión.
2. Crea y sube la etiqueta: `git tag v0.3.0 && git push --tags`.
3. El workflow [`release.yml`](./.github/workflows/release.yml) compila el
   instalador y lo publica en los releases del repo público
   [`may-o-desktop-releases`](https://github.com/iangeldm/may-o-desktop-releases)
   (este repo es privado: las apps instaladas no podrían leer sus releases).
   Necesita el secret `RELEASES_TOKEN`: un token fine-grained con «Contents:
   Read and write» solo en `may-o-desktop-releases`. `NEXT_PUBLIC_API_URL` queda dentro del instalador al compilar: el
   workflow usa la variable del repositorio `NEXT_PUBLIC_API_URL` o, sin ella,
   `https://may-o-server.vercel.app`. Las apps instaladas encuentran la versión
   nueva solas.

También se puede publicar desde tu equipo con `GH_TOKEN` (el mismo token, o
`gh auth token`) y `pnpm release`.

## Traer cambios de la web

`app/`, `src/`, `public/`, `plugins/` y `docs/` son una copia de
[May-O](https://github.com/iangeldm/may-o), no un enlace: el escritorio
puede ser distinto. Un arreglo o una función nueva de la web se trae a mano
(ver el `git diff` allá y aplicarlo aquí), cuidando las diferencias de
[`AGENTS.md`](./AGENTS.md).

## Pendiente

- Acciones del sistema en macOS y Linux (volumen, brillo, teclas multimedia,
  bloquear, apagar, papelera): hoy usan PowerShell y responden «Por ahora solo
  en Windows». La voz, el chat, Work y el navegador de Mayo sí funcionan.
- macOS con Intel y Linux ARM (whisper.cpp se prepara solo para Apple Silicon
  y Linux x64).
- Firma de código: Windows (SmartScreen) y macOS (Developer ID + notarización,
  que además activa la actualización automática en Mac).
- Conectores de Google y Slack: van por May-O Server (sus secretos
  `GOOGLE_MCP_*` / `SLACK_MCP_*` viven solo allá, nunca en el instalador) y
  aparecen cuando el servidor los tiene configurados.

## Documentación

| Documento                                        | Contenido                                             |
| ------------------------------------------------ | ----------------------------------------------------- |
| [`AGENTS.md`](./AGENTS.md)                       | Diferencias con la web, voz, Work y reglas del código |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Cómo está organizado el código y por dónde empezar    |
| [`docs/extensiones.md`](./docs/extensiones.md)   | Crear, publicar e instalar extensiones                |
| [`docs/conexiones.md`](./docs/conexiones.md)     | Herramientas, conectores MCP y permisos               |
| [`docs/guia-de-uso.md`](./docs/guia-de-uso.md)   | Cada función de la app y cómo probarla a mano         |
| [`DESIGN.md`](../../DESIGN.md)                   | El sistema de diseño y la capa de escritorio          |
| [`SECURITY.md`](../../SECURITY.md)               | Cómo reportar una vulnerabilidad sin hacerla pública  |

## Licencias

- **Código:** MIT, en [`LICENSE`](../../LICENSE).
- **whisper.cpp** (MIT) y **onnxruntime-web** (MIT) se descargan al compilar;
  los modelos de voz vienen de [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp).
- **Logos de proveedores** (`public/logos`): de
  [@lobehub/icons-static-svg](https://www.npmjs.com/package/@lobehub/icons-static-svg);
  cada marca es de su dueño.

## Support the project

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Support%20May--O-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

## Author

**Angel De La Torre**

- GitHub: [@iangeldm](https://github.com/iangeldm)
- LinkedIn: [@iangeldm](https://www.linkedin.com/in/iangeldm)
- X: [@iangeldm](https://x.com/iangeldm)
- Website: [angeldm.dev](https://angeldm.dev)

---

<div align="center">

If anything in this repo helped you, leave a star ⭐

A project by [Angel DM](https://angeldm.dev)

<a href="https://verlun.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/img/verlun-signature-dark.svg">
    <img src="../../docs/img/verlun-signature-light.svg" width="136" height="48" alt="Developed by Verlun">
  </picture>
</a>

</div>
