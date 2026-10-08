# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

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

[Unreleased]: https://github.com/iangelmanuel/may-o-app/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/iangelmanuel/may-o-app/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iangelmanuel/may-o-app/releases/tag/v0.1.0
