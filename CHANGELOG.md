# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

## [0.2.0] - 2026-09-22

May-O: asistente de IA por texto y por voz, con cuentas, conversaciones
guardadas y los proveedores de IA de cada persona.

### Added

#### Chat

- Chat en `/chat` con respuestas en streaming (AI SDK y componentes de AI Elements integrados al diseño).
- Selector de modelos con buscador dentro del cuadro de texto, agrupado por servicio (OpenRouter gratis, OpenRouter de pago y cada proveedor conectado) y con lo que sabe hacer cada modelo (contexto, imágenes, razonamiento). Si la lista de un proveedor no carga, el selector lo avisa.
- Cada respuesta lleva la firma del modelo que la escribió y una línea marca cuando responde otro modelo.
- Esfuerzo de razonamiento (bajo, medio, alto) en los modelos que lo permiten; el razonamiento se muestra por pasos (Chain of Thought).
- Adjuntar imágenes (en modelos que ven imágenes) y PDF: con el botón “+”, pegando, soltando el archivo o con una captura de pantalla.
- Cola de mensajes: lo que escribes mientras la IA responde espera su turno.
- Respuestas con Markdown: enlaces como citas, comandos (Snippet y Terminal), vista previa de HTML, fuentes y los archivos que leyó la IA.
- Botones para copiar y regenerar respuestas, “Reintentar” en los errores y sugerencias para empezar.
- Menú “⋯” en cada conversación (sidebar y cabecera) para renombrarla o eliminarla, con cuadros de confirmación.
- Contador de la conversación en la cabecera: contexto usado (en k/M) y costo, que arranca en $0.00 y solo sube si un modelo cobra (costo real de OpenRouter; estimado para los demás proveedores).

#### Cuentas y datos

- Cuentas de usuario con Supabase: registro e inicio de sesión con correo y contraseña o con Google (`/signin`, `/signup`). `/chat` exige sesión.
- Las conversaciones se guardan en la cuenta y cada una tiene su dirección `/chat/<id>`, que se aplica cuando llega la primera respuesta; solo su dueño puede abrirla.
- Los adjuntos se guardan en un bucket privado de Supabase Storage.
- Menú de usuario al pie del sidebar y modal de **Configuración** con pestañas: General (nombre, @usuario y tema Sistema/Claro/Oscuro), Personalización (cómo quieres que te llame la IA, tu ocupación, más sobre ti, instrucciones propias, modelo y esfuerzo por defecto), Proveedores, Uso (tokens y costo en total y por modelo; se conserva aunque borres chats), Control de datos (imágenes y documentos enviados y borrar todas las conversaciones) y Cuenta.
- Tras un error al iniciar sesión, registrarse o elegir usuario, lo escrito no se borra.
- Tests de la lógica con Vitest (`pnpm test`), también en CI.
- Ícono de la app y imagen para compartir enlaces con el orbe de May-O (antes el SEO apuntaba a imágenes que no existían).
- Variables de entorno `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `NEXT_PUBLIC_ENABLE_LOCAL_MODELS`.

#### Proveedores de IA

- Proveedores propios en **Configuración → Proveedores**: OpenRouter, OpenAI, Anthropic, Google (Gemini), Groq, DeepSeek, Mistral y xAI con la clave de cada persona, y modelos locales (Ollama, LM Studio, llama.cpp, vLLM, LocalAI) cuando May-O corre en el propio equipo. Las claves solo las usa el servidor; la interfaz muestra sus últimos 4 caracteres.
- Opción para ver también los modelos de pago de OpenRouter (por defecto, solo los gratuitos).
- Logos de las empresas de IA con sus colores (selector de modelos, proveedores y uso).

#### Voz

- Dictado por voz en el cuadro de texto (Speech Input y Mic Selector en un solo grupo).
- **Modo voz** como una llamada: un panel en el lugar del cuadro de texto. Hablas, la IA responde en voz alta mientras escribe (frase por frase) y vuelve a escucharte; si hablas mientras responde, se calla y te escucha. Tu frase se envía tras 1,8 s de silencio. Opciones: idioma (Español de Colombia por defecto), micrófono, voz, silenciar, detener la respuesta y terminar.
- En el modo voz la IA responde en texto plano, corto, y razona en modo rápido.
- Voces del navegador (gratis), de OpenAI y de ElevenLabs (con la clave del usuario, en el servidor). Botón “Leer en voz alta” en cada respuesta.
- El dictado y el modo voz comparten micrófono e idioma (se guardan en el navegador) y escuchan directamente del micrófono elegido.

#### May-O

- **Nombre y personalidad de May-O**: un asistente personal al estilo de Jarvis y Viernes (los asistentes de Tony Stark), en la interfaz, el SEO, la documentación y las instrucciones del modelo.
- **El orbe de May-O**, hecho con three.js y shaders propios: una esfera de energía azul que se adapta al tema, respira en reposo, fluye al pensar, reacciona a tu micrófono al escuchar y se mueve con su voz al hablar. Variantes `plasma` (predeterminada), `core` y `sphere`; prop `size` para cualquier tamaño; deja de animarse fuera de la pantalla.
- **Landing** en `/`: el orbe sobre una esfera de puntos, una demostración con scroll del chat y la llamada, un selector de modelos para tocar, lo que puedes hacer en tu día, cómo se cuidan tus claves y lo que viene (marcado como próximamente). Barra de fase experimental y una sola acción: probar el chat.

### Changed

- Diseño en blanco, negro y gris oscuro, casi sin bordes (las superficies se separan por tono y sombra), con modo claro, oscuro o del sistema.
- Nueva tipografía: Funnel Sans para la interfaz y Funnel Display para la marca, el saludo y los títulos.
- Avisos con color según su tipo: rojo (error), amarillo (advertencia), verde (listo) y azul (información); las acciones de borrar van en rojo.
- Código organizado por features: `actions/` (server actions, una función por archivo), `libs/` (lógica; las de servidor marcadas con `server-only`), `hooks/`, `components/` por áreas y `sections/` (pantallas que solo juntan piezas). Solo quedan como rutas `/api/chat` (streaming) y `/api/speech` (audio).
- `CLAUDE.md` pasa a ser `AGENTS.md`.
- Todos los datos fijos (marca, rutas, límites, almacenamiento, voz y SEO) viven en `src/config/site.ts` como `SITE.<categoría>.<dato>`.
- Plantillas de GitHub al día: rama `master`, nuevas áreas en el reporte de bugs y `pnpm check` / `pnpm test` en el checklist del PR.

### Removed

- Restos de Create Next App: el favicon de Next.js y los SVG de ejemplo de `public/`.

### Fixed

- Las pestañas Uso y Control de datos avisan si no pudieron cargar, en lugar de quedarse en “Cargando…”.
- El build ya no falla si `NEXT_PUBLIC_SITE_URL` está vacía o sin `https://`.
- El contador de tokens y la pestaña Uso muestran las cifras igual (p. ej. “123k”).

## [0.1.0] - 2026-09-16

Primera versión: base del proyecto sobre la que se construirá el asistente de IA.

### Added

#### Base del proyecto

- Proyecto inicial con Next.js 16 (App Router), React 19, TypeScript 5 (modo estricto) y Tailwind CSS 4.
- Alias de importación `@/*` apuntando a `src/`.
- Estructura de carpetas `src/` con `components/`, `config/`, `libs/` y `styles/`.
- Estilos globales en `src/styles/globals.css` con tema oscuro por defecto.
- Configuración de Next.js con `typedRoutes`, `reactStrictMode`, cabecera `X-Powered-By` desactivada y formatos de imagen AVIF/WebP.
- Gestión de dependencias con pnpm.

#### Configuración y SEO

- Configuración centralizada del sitio en `src/config/site.ts` (información, contacto, navegación, redes sociales y SEO).
- Variable de entorno `NEXT_PUBLIC_SITE_URL` para la URL pública del sitio.
- Utilidad `buildMetadata` para generar metadatos por página: canonical, `hreflang`, robots, Open Graph y Twitter Cards.
- Datos estructurados JSON-LD (organización, sitio web y breadcrumbs) con el componente `JsonLd`.
- Rutas de metadatos `manifest.ts` (PWA), `robots.ts` y `sitemap.ts`.
- Colores de tema claro/oscuro en el `viewport`.

#### Calidad de código

- ESLint 9 con `eslint-config-next` (Core Web Vitals y TypeScript) y compatibilidad con Prettier.
- Prettier 3 con ordenamiento automático de imports y de clases de Tailwind.
- Scripts `lint`, `prettier` y `prettier:check`.
- Workflow de CI en GitHub Actions para verificar calidad de código y build.
- Configuración de Dependabot para dependencias npm y GitHub Actions.

#### Documentación y comunidad

- `README.md` con descripción del proyecto, instalación, variables de entorno, scripts y hoja de ruta.
- Guía de contribución (`CONTRIBUTING.md`), código de conducta (`CODE_OF_CONDUCT.md`), política de seguridad (`SECURITY.md`) y soporte (`SUPPORT.md`).
- Licencia MIT.
- Archivo `.env.example` con las variables de entorno documentadas.
- Plantillas de issues (bug y solicitud de función), plantilla de pull request y `CODEOWNERS`.
- `CLAUDE.md` con guía para agentes de IA que trabajan en el repositorio.

[Unreleased]: https://github.com/iangelmanuel/may-o/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/iangelmanuel/may-o/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iangelmanuel/may-o/releases/tag/v0.1.0
