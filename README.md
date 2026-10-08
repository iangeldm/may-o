<div align="center">

<img src="./assets/images/icon.png" width="120" alt="Ícono de May-O" />

# May-O App

### May-O para iOS y Android: tu asistente personal de IA por texto y por voz, con la misma cuenta que la web

[![CI](https://github.com/iangelmanuel/may-o-app/actions/workflows/ci.yml/badge.svg)](https://github.com/iangelmanuel/may-o-app/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Expo](https://img.shields.io/badge/Expo-SDK_57-000020?logo=expo&logoColor=white)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React_Native-0.86-61DAFB?logo=react&logoColor=black)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

**[La web](https://github.com/iangelmanuel/may-o)** &nbsp;•&nbsp; **[Escritorio](https://github.com/iangelmanuel/may-o-desktop)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

La app de teléfono de [May-O](https://github.com/iangelmanuel/may-o), el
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

| Proyecto                                                         | Tecnología          | Para               |
| ---------------------------------------------------------------- | ------------------- | ------------------ |
| [`may-o`](https://github.com/iangelmanuel/may-o)                 | Next.js             | La web y su `/api` |
| `may-o-app` (este)                                               | Expo / React Native | iOS y Android      |
| [`may-o-desktop`](https://github.com/iangelmanuel/may-o-desktop) | Electron + Next.js  | Windows            |

## Cómo funciona

La app no tiene servidor propio. Lee y guarda en
[Supabase](https://supabase.com) con tu sesión (protegido por RLS) y le pide a
la web lo que necesita un servidor: el chat, los modelos, los títulos y las
herramientas (`/api/*` con `Authorization: Bearer`). Las claves de IA nunca
llegan al teléfono.

La lógica pura (tipos, formatos, reglas del chat, manifiestos de extensiones…)
es una copia de la web: `pnpm sync:shared` la trae de `../may-o` y
`pnpm sync:check` avisa si quedó vieja. Las reglas del código están en
[`AGENTS.md`](./AGENTS.md).

## Empezar

Requisitos: [Node.js](https://nodejs.org) 20.9+, [pnpm](https://pnpm.io) 11,
un teléfono con [Expo Go](https://expo.dev/go) o un emulador, y la
[web de May-O](https://github.com/iangelmanuel/may-o) corriendo (con su
Supabase). Para `sync:shared`, clona ambos repos en la misma carpeta.

```bash
git clone https://github.com/iangelmanuel/may-o-app.git
cd may-o-app
pnpm install
cp .env.example .env   # la web vista desde el teléfono + Supabase
pnpm start             # escanea el QR con Expo Go, o `a` para Android
```

1. `EXPO_PUBLIC_SITE_URL` es la dirección de la web **vista desde el
   teléfono**: la IP de tu equipo en la red (`http://192.168.1.20:3000`) o
   `http://10.0.2.2:3000` en el emulador de Android. Las claves de Supabase son
   las mismas públicas de la web.
   Opcional: `EXPO_PUBLIC_API_URL` apunta a May-O Server (`../may-o-server`,
   p. ej. `http://192.168.1.20:4000`) para el chat, la batalla, los títulos,
   las voces, los modelos, el perfil y los documentos.
2. En Supabase → Authentication → URL Configuration, agrega
   `mayo://auth/callback` (y `exp://**` para desarrollo con Expo Go) a las
   Redirect URLs para que funcione Google. Los conectores MCP vuelven por la
   web a `mayo://mcp-oauth`.
3. El reconocimiento de voz necesita un development build
   (`npx expo run:android` o EAS): en Expo Go la app avisa en vez de escuchar.
   iOS se compila en una Mac o con EAS (`npx eas-cli build`).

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
- Leer los documentos de los proyectos en la app (hoy se leen en la web).

## Documentación

| Documento                              | Contenido                                            |
| -------------------------------------- | ---------------------------------------------------- |
| [`AGENTS.md`](./AGENTS.md)             | Cómo está hecho y las reglas para trabajar el código |
| [`PRODUCT.md`](./PRODUCT.md)           | Para quién es y qué promete May-O                    |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Cómo contribuir                                      |
| [`SECURITY.md`](./SECURITY.md)         | Cómo reportar una vulnerabilidad sin hacerla pública |

## Licencias

- **Código:** MIT, en [`LICENSE`](./LICENSE).
- **Fuentes:** Funnel Sans y Funnel Display (SIL Open Font License), vía
  `@expo-google-fonts`.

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
