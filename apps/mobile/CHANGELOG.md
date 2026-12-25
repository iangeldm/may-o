# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Changed

- Titular y responsable de los datos: Verlun, con su correo. Versión legal 2026-12-24.
- La descarga del escritorio apunta a los releases del repo de May-O.

## [0.5.0] - 2026-10-16

### Fixed

- **Instancia remota:** el rol de tu persona en el servidor es `admin` o `user` (decía `guest`).

### Added

- **iOS:** permite conectar a un servidor de tu red local por `http` (`NSAllowsLocalNetworking`). En Android falta habilitar el tráfico en claro (`expo-build-properties`, requiere un development build).

## [0.4.0] - 2026-10-15

### Added

- **Uso de May-O Work:** Configuración → Uso tiene una sección «May-O Work» con las respuestas, los tokens y el costo de Work del escritorio (también la voz y sus tareas). Cuenta desde esta versión; los modelos locales no pasan por la cuenta.
- **Skills Hub:** Extensiones → Habilidades → Descubrir → «Desde GitHub» busca skills por `dueño/repo`, una ruta o una URL, muestra la revisión (veredicto, hallazgos, archivos y licencia) y las instala en tu cuenta, igual que en la web. Se actualizan o se quitan desde su tarjeta, y «Mis skills» dice de qué repo vino cada una. No necesita un build nuevo.
- **Instancia remota:** Configuración → «Instancia remota» agrega tu propio servidor de May-O (`mayo serve`) con su dirección y tu token (en el llavero del teléfono con `expo-secure-store`), prueba la conexión, elige el modelo de allá y «Conectar Telegram» abre el bot con tu código (y muestra su QR). «Tu servidor» en el menú lista sus conversaciones y habla con su agente (permisos y detener). Necesita un development build nuevo (módulo nativo).
- El editor de extensiones conserva los archivos de apoyo de las skills (formato v2) al editar en el formulario y dice cuáles trae; se editan en la vista de código.

## [0.3.3] - 2026-10-08

### Added

- `eas.json` con los perfiles `development`, `preview` (APK) y `production`, que traen `EXPO_PUBLIC_API_URL` y `EXPO_PUBLIC_SITE_URL` de producción (EAS compila sin el `.env`). Pasos en el README.

## [0.3.2] - 2026-10-08

### Changed

- Los documentos legales pasan a la versión `2026-10-08` (copia de `config/site.ts` de la web).
- `pnpm sync:shared` ignora los saltos de línea de Windows: ya no marca como desactualizados archivos iguales.
- Dependencias al día: parches de Expo SDK 57 (`expo install --fix`), `lucide-react-native` 1.52 y las acciones de GitHub (`checkout` 7, `setup-node` 6, `pnpm/action-setup` 6).

### Removed

- Dependabot (`.github/dependabot.yml`): las dependencias se actualizan a mano.

## [0.3.1] - 2026-10-08

### Fixed

- Las voces de la nube no aparecían: la app las pedía a `/api/app/getCloudVoices`, una ruta que ya no existe. Ahora usa `GET /api/voices` (`getCloudVoices` en `src/features/voice/api/voices.ts`, como la action de la web).

### Changed

- El cliente de May-O Server vive en `src/libs/api/`, como en la web y el escritorio: `index.ts` (`api`, `apiFetch`, `apiUrl`, `apiHeaders`) y `create-api.ts`, que ahora se copia de la web con `pnpm sync:shared`. `readApiUrl` reemplaza a `src/config/api.ts`.
- La lista de modelos (`getModels` en `src/features/chat/api/chats.ts`) y la subida de documentos de proyectos usan `api` como el resto de las llamadas; `authHeaders` pasa a llamarse `apiHeaders` (el nombre de la web).

### Removed

- `apiPost` y `apiJson` (reemplazados por `api`), los tipos de Supabase copiados de la web y el código sin uso que la web también quitó (cálculo de límites de gasto, catálogo de conectores, `buildInstructions` de la batalla, `MANIFEST_TEMPLATE`…).

## [0.3.0] - 2026-10-08

### Changed

- Todo pasa por May-O Server: conversaciones, proyectos, skills, extensiones,
  conectores, perfil y Configuración llaman a sus rutas (`api` en
  `src/libs/api/`) en vez de hablar con Supabase. `EXPO_PUBLIC_API_URL` es
  obligatoria: sin ella la app no arranca.
- La sesión viene de May-O Server (`/api/auth/*`) y se guarda en el teléfono
  (`src/libs/session.ts`, que la renueva antes de vencer); "Entrar con Google"
  va y vuelve por el servidor.
- El inicio de sesión de los conectores MCP vuelve a la app
  (`mayo://mcp-oauth`) por May-O Server y se termina allá
  (`/api/mcp/oauth/finish`).
- `EXPO_PUBLIC_SITE_URL` (la web) ya solo sirve para los enlaces públicos:
  conversaciones compartidas y páginas legales.

### Removed

- `@supabase/supabase-js` y las variables `EXPO_PUBLIC_SUPABASE_URL` /
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: la app ya no habla con Supabase.
- Dependencias y código sin uso: `expo-auth-session`, `expo-device`, `nanoid`,
  `ComingSoon` y las copias de `url-guard` y `limit-tools` (viven en el servidor).

## [0.2.0] - 2026-10-07

### Added

- `EXPO_PUBLIC_API_URL` (opcional): el chat, la batalla, los títulos, las voces de la nube, los modelos, el perfil y los documentos de proyectos pueden ir a May-O Server (Express) en vez de la web. Sin la variable, todo sigue igual.

## [0.1.0] - 2026-10-07

Primera versión: May-O para iOS y Android con Expo (SDK 57) y React Native, con la misma cuenta, interfaz y funciones que la web de May-O (v0.13.0).

### Added

- **Cuenta:** iniciar sesión y crear cuenta con correo o Google (vuelve a la app por `mayo://auth/callback`), con la aceptación de términos de la web.
- **El marco de la web:** sidebar con conversaciones fijadas, proyectos y recientes (fijo desde 768 px, encima en el teléfono), menú de usuario y buscador.
- **Chat completo:** streaming con cualquier modelo de tus claves, modelo y esfuerzo, detener, regenerar (también con otro modelo), versiones, editar, cola, título escrito por la IA, adjuntos (fotos, cámara y PDF), comandos `/` de habilidades, conectores on/off, modo de permisos y tarjetas para permitir herramientas, hilo de trabajo, fuentes, artefactos (páginas y documentos), medidor de contexto y costo, y compartir por enlace.
- **Proyectos:** crear, editar y borrar; instrucciones, documentos, skills, memoria y chats que nacen en el proyecto.
- **Configuración completa:** General, Personalización (con memoria), Proveedores, Modelos, Uso con límites de gasto y Control de datos (exportar, importar de ChatGPT/Claude, archivadas, archivos y borrar todo).
- **Batalla de modelos:** hasta 8 modelos con el mismo reto, cifras en vivo, vista previa de páginas, podio, gráfica y tabla.
- **Extensiones y conectores:** marketplace (Mías / Descubrir), instalar con claves, crear y editar con formulario o YAML, publicar, revisión de admins y conexiones MCP (catálogo, servidor propio, OAuth que vuelve a la app, permisos).
- **Voz:** dictado, llamada con la IA (escucha, responde hablando y se calla si la interrumpes), leer en voz alta, idioma y voz (del sistema, OpenAI o ElevenLabs). En Expo Go avisa en vez de escuchar: el reconocimiento necesita un development build.
- **El orbe:** el mismo plasma de la web con `expo-gl`, que late con tu voz y la de la IA (sin GPU, un disco de respaldo).
- **Lógica compartida con la web:** `pnpm sync:shared` copia el código puro de `../may-o` y `pnpm sync:check` avisa si quedó viejo.
- **Publicación en GitHub:** licencia MIT, guías de contribución, seguridad y soporte, código de conducta, plantillas de issues y PR, y CI (tipos, lint, tests, formato y el bundle de Android e iOS).

### Security

- Las claves de los proveedores de IA nunca llegan al teléfono: las usa la web en su servidor (la app nunca lee `provider_keys.api_key`).
- La app solo lleva valores públicos (`EXPO_PUBLIC_*`); los datos se protegen con RLS en Supabase.

[Unreleased]: https://github.com/iangeldm/may-o/compare/mobile-v0.5.0...HEAD
[0.5.0]: https://github.com/iangeldm/may-o/compare/mobile-v0.4.0...mobile-v0.5.0
[0.4.0]: https://github.com/iangeldm/may-o/releases/tag/mobile-v0.4.0
[0.3.3]: https://github.com/iangeldm/may-o-app/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/iangeldm/may-o-app/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/iangeldm/may-o-app/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/iangeldm/may-o-app/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/iangeldm/may-o-app/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iangeldm/may-o-app/releases/tag/v0.1.0
