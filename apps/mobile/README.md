<div align="center">

<img src="./assets/images/icon.png" width="120" alt="Ícono de May-O" />

# May-O App

### May-O para iOS y Android: tu asistente personal de IA por texto y por voz, con la misma cuenta que la web

[![CI](https://github.com/iangeldm/may-o/actions/workflows/ci.yml/badge.svg)](https://github.com/iangeldm/may-o/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-000000)](../../LICENSE)
[![Expo](https://img.shields.io/badge/Expo-SDK_57-000020?logo=expo&logoColor=white)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React_Native-0.86-61DAFB?logo=react&logoColor=black)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-iangeldm-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

**[La web](https://github.com/iangeldm/may-o)** &nbsp;•&nbsp; **[May-O Server](https://github.com/iangeldm/may-o)** &nbsp;•&nbsp; **[Escritorio](https://github.com/iangeldm/may-o)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

La app de teléfono de [May-O](https://github.com/iangeldm/may-o), el
asistente al estilo de Jarvis, hecha con [Expo](https://expo.dev) y React
Native. Misma idea, misma interfaz y misma cuenta que la web: lo que haces en
una se ve en la otra. Está en `v0.x`.

- **Chat completo.** Streaming con cualquier modelo de tus claves, regenerar
  con otro modelo, versiones, editar, adjuntos (fotos, cámara y PDF), comandos
  `/`, conectores, herramientas que piden permiso, artefactos y compartir.
- **Voz.** Dictado, llamada con la IA (te escucha, responde hablando y se calla
  si la interrumpes) y leer en voz alta, con voces del sistema, OpenAI o
  ElevenLabs.
- **Proyectos.** Instrucciones, documentos, skills y memoria compartida.
- **Batalla de modelos.** Hasta 8 modelos con el mismo reto, lado a lado.
- **Extensiones y conectores.** El marketplace de la web, crear con formulario
  o YAML y conexiones MCP con inicio de sesión que vuelve a la app.
- **El orbe.** El mismo plasma de la web (su shader, con `expo-gl`), que late
  con tu voz y la de la IA.

| Proyecto                                             | Tecnología          | Para                             |
| ---------------------------------------------------- | ------------------- | -------------------------------- |
| [`may-o-server`](https://github.com/iangeldm/may-o)  | Express             | El backend de todos los clientes |
| [`may-o`](https://github.com/iangeldm/may-o)         | Next.js             | La web                           |
| `may-o-app` (este)                                   | Expo / React Native | iOS y Android                    |
| [`may-o-desktop`](https://github.com/iangeldm/may-o) | Electron + Next.js  | Windows                          |

## Cómo funciona

La app no tiene servidor propio ni habla con la base de datos: todo pasa por
[May-O Server](https://github.com/iangeldm/may-o) (`../server`,
Express), el mismo backend de la web y el escritorio. Conversaciones,
proyectos, extensiones, conectores, configuración, el chat, los modelos, los
títulos y las voces son rutas `/api/*` que la app llama con
`Authorization: Bearer <token>`. La sesión también la da el servidor
(`/api/auth/*`) y se guarda en el teléfono; "Entrar con Google" y el inicio de
sesión de los conectores MCP van y vuelven por él. Las claves de IA nunca
llegan al teléfono.

La lógica pura (tipos, formatos, reglas del chat, manifiestos de extensiones…)
es una copia de la web: `pnpm sync:shared` la trae de `../web` y
`pnpm sync:check` avisa si quedó vieja. Las reglas del código están en
[`AGENTS.md`](./AGENTS.md).

## Empezar

Requisitos: [Node.js](https://nodejs.org) 20.9+, [pnpm](https://pnpm.io) 11,
un teléfono con [Expo Go](https://expo.dev/go) o un emulador, y
[May-O Server](https://github.com/iangeldm/may-o) corriendo (con
`HOST=0.0.0.0` para que el teléfono lo alcance). `sync:shared` copia de
`apps/web` (está en el mismo monorepo).

```bash
git clone https://github.com/iangeldm/may-o.git
cd may-o
pnpm install           # en la raíz: instala todo el monorepo
cd apps/mobile
cp .env.example .env   # May-O Server y la web vistos desde el teléfono
pnpm start             # escanea el QR con Expo Go, o `a` para Android
```

1. `EXPO_PUBLIC_API_URL` (**obligatoria**) es la dirección de May-O Server
   **vista desde el teléfono**: la IP de tu equipo en la red
   (`http://192.168.1.20:4000`) o `http://10.0.2.2:4000` en el emulador de
   Android. Sin ella la app no arranca.
2. `EXPO_PUBLIC_SITE_URL` es la dirección de la web, solo para los enlaces
   públicos (conversaciones compartidas y páginas legales), p. ej.
   `http://192.168.1.20:3000`.
3. Google y los conectores MCP vuelven a la app por May-O Server
   (`mayo://auth/callback` y `mayo://mcp-oauth`; `exp://` con Expo Go): el
   servidor ya acepta esos esquemas. Lo que pide Google se configura en el
   servidor (ver su README).
4. El reconocimiento de voz necesita un development build
   (`npx expo run:android` o EAS): en Expo Go la app avisa en vez de escuchar.
   iOS se compila en una Mac o con EAS (`npx eas-cli build`).
5. EAS compila en la nube sin tu `.env`: los perfiles de `eas.json`
   (`development`, `preview` con APK, `production`) ya traen
   `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_SITE_URL` de producción. La primera vez:
   `npx eas-cli login` y `npx eas-cli init` (agrega el `projectId` a
   `app.json`); luego `npx eas-cli build -p android --profile preview`.

| Comando               | Qué hace                                        |
| --------------------- | ----------------------------------------------- |
| `pnpm start`          | Servidor de desarrollo de Expo                  |
| `pnpm android`        | Abre en Android                                 |
| `pnpm ios`            | Abre en iOS (Mac)                               |
| `pnpm check`          | Tipos con TypeScript                            |
| `pnpm lint`           | ESLint de Expo                                  |
| `pnpm test`           | Tests de la lógica compartida (Vitest)          |
| `pnpm prettier`       | Formatea todo el proyecto                       |
| `pnpm prettier:check` | Verifica el formato sin cambiar archivos (CI)   |
| `pnpm sync:shared`    | Copia otra vez la lógica de la web              |
| `pnpm sync:check`     | Avisa si la copia quedó vieja respecto a la web |

## Pendiente

- Publicar en Google Play y App Store (builds con EAS).
- Leer los documentos de los proyectos en la app (hoy los lee May-O Server).

## Documentación

| Documento                              | Contenido                                            |
| -------------------------------------- | ---------------------------------------------------- |
| [`AGENTS.md`](./AGENTS.md)             | Cómo está hecho y las reglas para trabajar el código |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Cómo contribuir                                      |
| [`SECURITY.md`](../../SECURITY.md)     | Cómo reportar una vulnerabilidad sin hacerla pública |

## Licencias

- **Código:** MIT, en [`LICENSE`](../../LICENSE).
- **Fuentes:** Funnel Sans y Funnel Display (SIL Open Font License), vía
  `@expo-google-fonts`.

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
