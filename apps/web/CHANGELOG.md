# Changelog

Todos los cambios relevantes de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto sigue [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Changed

- Titular y responsable de los datos: Verlun, con su correo. Versión legal 2026-12-24.
- La descarga del escritorio apunta a los releases del repo de May-O.
- Firma «Developed by Verlun» en el pie, a la izquierda, debajo del logo.
- Dependencias a su última versión compatible.

## [0.16.0] - 2026-10-16

### Added

- **Tu servidor (`/remoto`, Configuración → Tu servidor):** conecta tu propio `mayo serve` con su dirección y token y habla con tu agente allá, directo desde el navegador (el servidor debe permitir esta web: `mayo serve --cors <origen>`, y HTTPS si no es este equipo). El token queda en el navegador sin cifrar: la pantalla lo avisa. Incluye probar la conexión, elegir el modelo de allá y unir Telegram con un QR. Aún sin regenerar, editar, adjuntos ni preguntas `clarify`/plan (esas se responden desde la terminal o el escritorio).
- **`/cli`: autorizar `mayo` en una terminal.** Muestra el código y el equipo que lo pide; se entra con Google o con la contraseña y esa sesión nueva va solo a la terminal (la del navegador no cambia). «No fui yo» cancela el código.

## [0.15.0] - 2026-10-15

### Added

- **Uso de May-O Work:** Configuración → Uso tiene una sección «May-O Work» con las respuestas, los tokens y el costo de Work del escritorio (también la voz y sus tareas). Cuenta desde esta versión; los modelos locales no pasan por la cuenta.
- **Skills Hub en la web:** Extensiones → Habilidades → Descubrir tiene «Desde GitHub». Busca skills por `dueño/repo`, una ruta o una URL, muestra la revisión (veredicto, hallazgos, archivos y licencia) y las instala en tu cuenta para el chat. Se pueden actualizar a la última versión de su rama o quitar, y «Mis skills» dice de qué repo vino cada una.
- La página `/share/<id>` también abre las conversaciones de Work compartidas desde el escritorio (los pasos del agente se ven como frases en el hilo).
- **Archivos de apoyo en las skills**: en el editor de extensiones cada skill tiene «Archivos de apoyo» (guías, plantillas y ejemplos que la IA lee solo cuando las instrucciones lo piden) y sugerencias para que la IA la siga mejor. La página de una extensión los muestra y «Mis skills» dice cuántas guías trae cada una. Guía de autoría nueva en `docs/skills.md`.
- Extensiones oficiales v2: todas sus skills reescritas con más método, reglas y conocimiento de consulta.
- **Landing nueva para todo May-O**: secciones «Donde estés» (web, escritorio, terminal, Telegram y teléfono), «Más que un chat» (proyectos, skills, conectores y batalla), la app de escritorio («Mayo» por voz y Work) con botón de descarga, la terminal `mayo` y «Tu propio May-O, en tu servidor» (`mayo serve` con Telegram; los demás canales como «Próximamente»). «Hace más de lo que esperas de un chat» muestra artefactos, otra respuesta con otro modelo, la llamada de voz, la memoria, importar desde ChatGPT y Claude y el límite de gasto. La batalla de modelos da crédito a midudev.

### Changed

- **Sidebar más compacto** (filas de 32px, 1px entre ellas) y **Configuración reorganizada**: cada sección agrupa sus ajustes en tarjetas con filas (nombre, pista y control a la derecha) y acordeones que guardan los formularios y muestran el valor actual cerrados (perfil, usuario, sobre ti, instrucciones, memoria, claves de cada proveedor, exportar, archivadas, archivos enviados, poner un límite). La memoria se prende y apaga al tocar el switch.
- «Lo que viene» ya no muestra como futuro lo que existe: quedan la app en las tiendas, la generación de imágenes y más canales de mensajería.

## [0.14.3] - 2026-10-08

### Changed

- **Política de privacidad:** dice que tus datos pasan por el servidor de May-O (alojado en Vercel) entre la web, el escritorio, el teléfono y los demás servicios, además de Supabase.

## [0.14.2] - 2026-10-08

### Changed

- **Política de cookies al día:** nombra las cookies propias de la sesión (`mayo-access`, `mayo-expires`, `mayo-refresh`) y la de «Continuar con Google» que pone May-O Server (`mayo_oauth`), en vez de las de Supabase. Los documentos legales pasan a la versión `2026-10-08` (`SITE.legal.version`).
- Dependencias al día: Next.js 16.3.8, React 19.3, TypeScript 6, `@ai-sdk/react`, `lucide-react`, `motion`, `cn`, Prettier, Vitest y las acciones de GitHub (`checkout` 7, `setup-node` 6, `pnpm/action-setup` 6).

### Removed

- Dependabot (`.github/dependabot.yml`): las dependencias se actualizan a mano.

## [0.14.1] - 2026-10-08

Limpieza después de la mudanza a May-O Server, para que la web, el escritorio
y la app tengan la misma forma de llamar al servidor.

### Changed

- `src/libs/api/create-api.ts` es el mismo archivo en la web, el escritorio y la app (la app lo copia con `pnpm sync:shared`). `readApiUrl` acepta `NEXT_PUBLIC_API_URL` sin protocolo (toma `https://`) y avisa con un mensaje claro si no es una URL.

### Removed

- Código que quedó de cuando la web era su propio backend y ya nadie usaba: el cálculo de los límites de gasto (`checkSpend`, `spendByScope`, `spendStatuses`, `isFreeModel`, `monthStart` y sus mensajes; los aplica el servidor), el catálogo de conectores (`CONNECTORS`; lo da `GET /api/connectors`), `PLUGIN_COLUMNS` y `toPluginDetail`, `storageType`, `ProjectChunk`, `toTranscript`, `WEB_INSTRUCTIONS` y `buildInstructions` de la batalla, `MANIFEST_TEMPLATE` y los tipos generados de Supabase (`src/libs/supabase/database.types.ts`).
- Las migraciones de Supabase (`supabase/migrations/`): se mudaron a May-O Server, el dueño de la base de datos.

## [0.14.0] - 2026-10-08

La web deja de ser su propio backend: todo pasa por May-O Server, el mismo
servidor que usan la app de teléfono y la de escritorio.

### Changed

- **Todo el backend vive en May-O Server** (`../may-o-server`): las server actions ya no hablan con la base de datos, llaman al servidor con `api` (`src/libs/api/server.ts`, creado por `createApi` en `src/libs/api/create-api.ts`), y el chat, la batalla, los títulos y la voz de la nube van directo allá desde el navegador con `apiUrl` + `apiHeaders` (`src/libs/api/index.ts`). Nueva variable obligatoria `NEXT_PUBLIC_API_URL`; el `ALLOWED_ORIGINS` del servidor debe incluir la dirección de la web. Las claves de los conectores (`GOOGLE_MCP_*`, `SLACK_MCP_*`) pasan al `.env` del servidor.
- **La sesión también pasa por May-O Server:** entrar, crear la cuenta, salir y "Entrar con Google" (va y vuelve por el servidor a `/auth/callback`, que ahora es una página: lee la sesión del fragmento de la dirección y la guarda con `finishSignIn`, después de comprobarla con el servidor). La sesión se guarda en cookies propias (`src/libs/session.ts`) y el proxy la renueva (`src/libs/session-proxy.ts`). La web ya no usa Supabase ni sus variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
- **Conectores con inicio de sesión:** May-O Server recibe el código del servicio y lo reenvía a `/api/mcp/oauth/callback`, que lo termina en el servidor (`POST /mcp/oauth/finish`) con la sesión de la persona y vuelve a Conectores con el resultado.
- El perfil (`getProfile`) se pide a May-O Server en una sola petición por render.

### Removed

- Las rutas `/api/chat`, `/api/battle`, `/api/title`, `/api/speech`, `/api/models`, `/api/profile`, `/api/projects/:id/files`, `/api/app/:action` y `/api/mcp/oauth/finish` (ahora son de May-O Server), y el route handler `app/auth/callback/route.ts` (reemplazado por la página).
- La lógica de servidor que se mudó a May-O Server, con sus tests: armado del contexto del asistente (prompt, herramientas, artefactos, límite de herramientas), proyectos (fragmentos, embeddings, búsqueda, memoria), skills, herramientas MCP y web, guardas de URL y red de MCP, OAuth de conectores, memoria de la persona, voces de la nube, credenciales, límites de gasto y registro de uso (`src/libs/ai/server/`, `src/libs/mcp/`, `src/libs/supabase/` y los `server.ts` de chat, projects, skills, tools, user, voice y battle-ai).
- La vuelta del OAuth de un conector hacia la app (`app-return`): ahora la maneja May-O Server.
- Dependencias que ya no usa la web: `@supabase/ssr`, `@supabase/supabase-js`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/mcp`, `@ai-sdk/openai`, `@ai-sdk/openai-compatible`, `@openrouter/ai-sdk-provider` y `unpdf`.

## [0.13.0] - 2026-10-04

La web se abre a las apps: lo necesario para que la app de teléfono y la de
escritorio usen la misma cuenta, el mismo chat y los mismos datos.

### Added

- **Sesión de las apps con token:** las rutas `/api` y las actions aceptan `Authorization: Bearer <jwt>` (la sesión de Supabase de la app) además de las cookies de la web. Con token no se lee ni se escribe ninguna cookie, y las políticas RLS valen igual. `getBearerToken()` vive en `src/libs/supabase/server.ts`, y `getSession()` valida el token directamente.
- **Rutas para las apps**, que no pueden llamar server actions. Usan las mismas funciones y validaciones de la web:
  - `GET /api/models`: los modelos de todas tus claves.
  - `GET /api/profile`: tu perfil, sin claves (solo sus últimos 4 caracteres).
  - `POST /api/projects/[id]/files`: subir un documento a un proyecto (multipart, campo `file`).
  - `POST /api/app/[action]`: las acciones de Extensiones, Conectores y voces de la nube (`getPlugins`, `installPlugin`, `connectCatalog`, `testConnection`, `getCloudVoices`…), con los argumentos en JSON. Solo responde a las acciones de una lista fija.
  - `POST /api/mcp/oauth/finish`: la app termina aquí el inicio de sesión de un conector.
- **Conectores con inicio de sesión desde la app:** si la app empieza el OAuth (con el encabezado `x-app-return`), el `state` queda marcado como suyo (`app.<uuid>.<vuelta>`), y al volver del servicio la web le reenvía el código a la app (`mayo://mcp-oauth`) en vez de terminarlo con las cookies del navegador. Lógica en `src/libs/mcp/app-return.ts`, con tests.

### Changed

- Terminar el OAuth de un conector (cambiar el código por tokens, probar la conexión y refrescar Extensiones) vive en una sola función, `completeOAuth` (`src/libs/mcp/complete-oauth.ts`), que comparten la vuelta de la web (`/api/mcp/oauth/callback`) y la de la app. No cambia nada para quien usa la web.

### Security

- La vuelta del OAuth hacia la app solo acepta los esquemas de la app (`mayo:`, `exp:`, `exps:`) y direcciones de hasta 300 caracteres: no se puede usar para redirigir a otra página. Solo se marca como de la app un inicio de sesión que llegó con token.
- `/api/app/[action]` no ejecuta cualquier action: solo las de su lista, con las mismas validaciones y la misma revisión de sesión que en la web. Las claves de los proveedores nunca vuelven a la app.

## [0.12.0] - 2026-10-01

Lo legal en orden, un acceso nuevo y una landing que muestra la app tal
como es hoy.

### Added

- **Páginas legales** en `/privacidad`, `/terminos` y `/cookies`, con la cabecera y el pie de la landing:
  - **Política de tratamiento de datos personales** (Ley 1581 de 2012 y Decreto 1377 de 2013): quién es el responsable, qué datos se tratan y para qué, con quién se comparten (infraestructura, Google y los proveedores de IA que eliges), transferencias internacionales, tus derechos, plazos de consultas (10 días hábiles) y reclamos (15 días hábiles), seguridad, conservación y menores.
  - **Términos y condiciones** (Ley 527 de 1999 y Ley 1480 de 2011): fase experimental, tu cuenta, tus claves y sus costos, uso permitido, respuestas de la IA, conectores y extensiones, propiedad intelectual, responsabilidad y ley colombiana.
  - **Política de cookies**: solo cookies necesarias para la sesión, con una tabla de lo que se guarda en tu navegador.

  Cada documento trae "En pocas palabras", un índice y secciones numeradas. Se enlazan desde el pie de la landing y están en el sitemap. Los datos del responsable, la versión vigente y la edad mínima (18 años) viven en `SITE.legal`.

- **Autorización de datos al registrarte:** con correo, una casilla obligatoria (mayoría de edad, términos y política de datos). La versión aceptada y la fecha quedan en tu perfil como prueba (`profiles.terms_version` y `terms_accepted_at`, migración `terms_consent`); con Google se guardan al volver del inicio de sesión.
- **Contraseña visible al escribirla:** el botón del ojo en los campos de contraseña del acceso.

### Changed

- **Acceso nuevo:** en escritorio, a la izquierda un panel con el orbe, "Muchos modelos, una sola conversación." y tres datos reales (muchos modelos, texto y voz, tus claves seguras); a la derecha el formulario. Los campos son más altos y tienen ícono, el botón de Google y el de enviar son más grandes, y la casilla de autorización está rediseñada. El enlace a la otra página ("Crear cuenta" / "Iniciar sesión") va arriba a la derecha. En el teléfono, solo el formulario con un orbe pequeño.
- **Pie de la landing nuevo:** la marca con su correo y ciudad, tres columnas (Producto, Cuenta y Legal) y una franja con el © y el responsable del tratamiento de datos.
- **Las demos de la landing son como la app de hoy**, hechas con las mismas piezas del chat:
  - **Chat:** el cuadro de texto con "+", el selector con la marca del modelo, la pastilla de voz y el botón de enviar; la firma de cada respuesta; y la fila de copiar, leer en voz alta y regenerar con sus cifras (⚡ y ⏱).
  - **Llamada:** el panel real en el lugar del cuadro de texto, con la conversación a la vista. La fila de botones ya no se parte en dos en la columna estrecha.
  - **"Tu día":** ya no muestra horas (7:40, 10:15…), que no decían nada; cada momento tiene su título, su descripción y la pieza de la app al lado. Los documentos se ven como en el chat, con el hilo de trabajo ("Leyó 1 archivo", "Pensó"), el esfuerzo dentro del selector de modelos y las cifras de uso.
  - **Otras secciones:** "Ahora responde…" como pastilla, los estados de Proveedores en color, los modelos en tu navegador en la sección de modelos, y los enlaces compartidos y la memoria en lo que cuida tus datos.
- **Los documentos que envías se ven como los artefactos:** una fila con la miniatura, el nombre, "Documento · PDF" y un botón **Descargar** que baja el archivo de una vez, con el mismo ancho que una tarjeta de artefacto. Ya no se abre un cuadro para descargarlo. Los artefactos, los documentos y la landing usan el mismo componente, `FileRow` (`src/components/file-row.tsx`).
- `EffortMeter` (las tres barras del esfuerzo) pasa a la base y lo comparten el selector de modelos y la landing.

### Fixed

- El sitemap tenía páginas que no existen (`/servicios` y `/contacto`); ahora lista la landing y las páginas legales.
- Los enlaces del menú de la landing ("Cómo funciona", "Modelos"…) también funcionan desde las páginas legales.

### Security

- La autorización de tratamiento de datos se pide antes de crear la cuenta y se revisa también en el servidor. Queda guardada la versión aceptada como prueba, como pide el artículo 9 de la Ley 1581.

## [0.11.1] - 2026-09-30

Auditoría de código: lo repetido vive en un solo lugar, hay menos archivos
y todo sigue las reglas del proyecto. Casi nada cambia para quien usa la app.

### Changed

- **Un solo lugar para lo que estaba repetido.** Helpers de la base: `useSyncedState` (5 copias), `useCopy` (4), `downloadBlob` (3), `createSpeedMeter` (las cifras de velocidad del chat, la batalla y los modelos del navegador), `plural` (8 textos "1 X / N X"), `usesKey` y `HEADER_NAME` (6 sitios), y el tipo `Supabase`. `formatMs` y `formatSpeed` pasan a `src/libs/format.ts`, con el resto de los formatos. Helpers de las features: `AnswerFacts`, `toTranscript`, `chatArtifacts` y `TurnTrigger` (chat), `isRunning`, `costLabel` y `codeMarkdown` (batalla), `readManifestText` y el nombre del autor armado una sola vez (extensiones), y `AutoSaveSwitch` (Configuración).
- **`PageBar`** recibe el título y la página de arriba (`parent`). Reemplaza 5 barras armadas a mano, entre ellas la de la batalla.
- **`ConfirmDialog`** maneja solo su estado de "ocupado", su error y el cierre. Sus 6 usos ya no repiten ese código.
- **"Mover a proyecto"** usa el mismo camino que arrastrar la conversación, así que el sidebar se actualiza al instante.
- **Menos archivos:** se unieron 8 que solo usaba un archivo: el menú `/`, los ajustes de voz, las pestañas de tema, los archivos enviados y las tres piezas del panel de la batalla. La lógica del hilo de trabajo pasa a `chat/libs/message-blocks.ts`. `ExperimentalPhaseMessage` y `JsonLd` pasan a kebab-case, y la barra experimental decide sola si se muestra.
- **Reglas de `AGENTS.md`:** la marca, las rutas y los límites vienen de `SITE`: el manifiesto, las instrucciones de la batalla, el throttle de la batalla y el timeout de las voces. Las actions de revisar y desinstalar extensiones, la de skills del proyecto y la de nombre siguen la plantilla. Revisar una extensión ya no carga tu perfil con todas tus claves solo para saber si eres administrador. Se corrigieron comentarios que ya no eran verdad.
- `AGENTS.md` y `docs/arquitectura.md` explican los helpers nuevos y dónde está cada cosa.

### Removed

- Exports, tipos y campos que nadie usaba: las skills ya no mandan sus instrucciones al navegador, y se quitaron `normalizeCommand` y `ModelOption`.
- Los componentes generados sin uso `ui/carousel` y `ui/progress`, y la dependencia `embla-carousel-react`.

### Fixed

- Si falla borrar una extensión, el error se ve dentro del cuadro de confirmación, como en los demás.
- Si no se puede guardar tu nombre en Configuración → General, lo que escribiste ya no se borra.
- Quitar una extensión instalada ahora avisa si algo no se pudo borrar, en vez de decir siempre "Extensión desinstalada".
- Las skills de un proyecto revisan la lista que reciben antes de guardarla.

## [0.11.0] - 2026-09-30

Tus modelos, a tu manera: elige cuáles ves en el selector y usa modelos
que corren en tu propio navegador, sin clave y sin costo.

### Added

- **Modelos que corren en tu navegador** (Configuración → Proveedores → En tu navegador): Qwen2.5, Llama 3.2, SmolLM2, Gemma 2 y Phi 3.5 se descargan una vez (de 0,9 a 3,7 GB, con barra de avance) y responden en tu equipo con WebGPU, sin clave, gratis y sin mandar tus mensajes a otro servicio. Aparecen en el selector en el grupo "Navegador" y se borran con un botón. Funcionan en el chat y en los proyectos: la conversación se guarda como siempre y la IA conoce tus instrucciones y las del proyecto. No usan herramientas ni archivos, el nombre del chat es el inicio de tu mensaje y no están en la Batalla. Necesitan Chrome o Edge en un computador. Nueva dependencia: `@mlc-ai/web-llm`, que se carga solo al usarlos.
- **Elige qué modelos ves** en Configuración → Modelos (nueva sección, después de Proveedores). Cada proveedor conectado es un grupo plegable con "12 de 40 visibles", Mostrar todos / Ocultar todos, un buscador y un switch por modelo, con lo que sabe hacer cada uno. Los modelos apagados dejan de salir en el selector del chat, de los proyectos y de "Regenerar con otro modelo". Un switch decide si también se ocultan en la Batalla de modelos. Se guardan en tu cuenta. Los modelos nuevos de un proveedor aparecen encendidos, y si ocultas todos queda Automático. Las respuestas viejas de un modelo oculto siguen mostrando su nombre.

### Changed

- La preparación de cada respuesta (crear la conversación, guardar la pregunta, leer el historial y armar las instrucciones) vive en una sola función, `prepareTurn`, que comparten `/api/chat` y los modelos del navegador. No cambia nada para quien usa la app.
- La lista de lo que sabe hacer cada modelo ("262K contexto · Ve imágenes · Razona") es un solo helper, `modelTraits`, para el selector y la sección Modelos.

### Security

- Los modelos del navegador corren en tu equipo: tus mensajes no salen hacia otro servicio de IA. La conversación se guarda en tu cuenta como siempre, con RLS, y no se puede guardar una clave para el proveedor "Navegador".
- Los modelos ocultos se guardan en tu perfil (`hidden_models`, `hide_models_in_battle`), que ya tiene RLS: solo tú los ves y los cambias.

## [0.10.0] - 2026-09-30

Control del gasto: límites mensuales en dólares, en total o por proveedor,
con aviso al 80% y pausa al 100%, y una Configuración más ordenada.

### Added

- **Límites de gasto** en Configuración → Uso: un tope mensual en dólares para todo lo que gastas con tus claves o para un proveedor (OpenAI, Anthropic, OpenRouter…). Muestra cuánto llevas este mes y una barra por límite. Desde el 80%, el chat avisa bajo la respuesta; al 100%, el chat, la batalla y los títulos dejan de usar esos modelos hasta el mes siguiente. Los modelos gratis y los locales siguen funcionando. El mes se cuenta en la hora de Colombia.

### Changed

- **Configuración más ordenada:** el diálogo es más compacto (56rem × 42rem) y tiene un encabezado fijo con el nombre de la sección y una línea que explica para qué sirve. Cuenta desaparece como pestaña: cerrar sesión ahora está al final de General. En Control de datos van primero exportar e importar y las archivadas. En Uso aparece primero "Gasto de este mes", con lo gastado, la barra del límite mensual, los límites por proveedor y un formulario en una sola fila para poner un límite. El uso de siempre queda debajo.
- La barra de **fase experimental** también se ve arriba del chat, no solo en la landing. Es un solo componente para las dos.

### Security

- Los límites de gasto tienen RLS: cada persona solo ve y cambia los suyos. Lo gastado en el mes se suma con los permisos de quien consulta (`spend_by_model`, security invoker), y el tope se revisa en el servidor antes de cada respuesta, no en el navegador.

## [0.9.0] - 2026-09-30

Respuestas más claras: cifras de cada respuesta, bloques de código limpios,
artefactos que se ven avanzar sin congelar la página, y la página de
Extensiones de vuelta.

### Added

- **Cifras de cada respuesta** junto a sus botones: la velocidad (⚡ tokens por segundo) y el tiempo total (⏱), medidos en el servidor. Al pasar el mouse, una lista gris con cuánto tardó en empezar a escribir, cuánto estuvo escribiendo, el tiempo total, la velocidad, los tokens escritos y el costo en dólares ("$0.00" si fue gratis). Las versiones anteriores de una respuesta guardan sus propias cifras.

### Changed

- **Bloques de código más limpios**: cada bloque es una sola superficie (sin tarjeta dentro de otra ni números de línea) con el lenguaje por su nombre ("TypeScript", "Terminal") y un botón de copiar. Un comando suelto es una sola fila con `$` y copiar; el HTML cambia entre Código y Vista previa dentro del mismo bloque. Las tablas van sin marco, solo con líneas entre filas. Lo mismo en el panel de artefactos, la página de cada extensión y la batalla.
- El código de las respuestas usa el tema que traen AI Elements y Streamdown: GitHub claro y oscuro (antes, Tokyo Night en oscuro).
- **Vuelve la página de Extensiones** (`/extensions`, en el sidebar), tal como estaba, además del marketplace dentro de Configuración.
- **Se nota que el artefacto avanza**: mientras la IA lo escribe, el panel muestra el código siguiendo la última línea, con "● Escribiendo · N líneas"; la vista previa queda bloqueada (el código a medias fallaría) y se abre sola al terminar, con la página funcionando. Si aún no llega nada, muestra "Preparando…" con los segundos que lleva. La tarjeta del chat también dice cuántas líneas lleva.
- Se quitaron los componentes de AI Elements que ya no se usan (Snippet, Terminal, Web Preview) y la dependencia `ansi-to-react`.

### Fixed

- La página ya no se congela mientras la IA escribe un artefacto largo: el código se muestra como texto simple mientras llega y se colorea una sola vez al terminar (antes se volvía a colorear todo en cada letra: con ~800 líneas bloqueaba el navegador 13 de cada 20 segundos; ahora, 0,05 s). El chat también se redibuja como mucho cada 50 ms mientras llega una respuesta.
- Una página que el modelo escribe sin la etiqueta de artefacto (en un bloque ```html con la página completa, o suelta con `<style>`, `<script>` o `<canvas>`) ahora se abre en el panel igual: código mientras escribe y vista previa al terminar, en vez de quedar como HTML crudo en el chat. Un artefacto que el modelo olvida cerrar queda listo al terminar la respuesta. Los ejemplos cortos de código siguen en el chat.
- Con muchos conectores (p. ej. Canva y Notion, 80 herramientas) la IA ya no falla con "AI_NoSuchToolError": cada conector entra completo o no entra (antes se cortaba a la mitad y el modelo pedía las que faltaban), el tope sube de 40 a 128 herramientas y, si alguno no cabe, la IA sabe cuál y te lo dice. Si aun así pide una que no existe, el aviso explica cuál y qué hacer.

## [0.8.0] - 2026-09-30

Un chat más completo: buscar, editar, fijar, archivar y compartir
conversaciones, versiones de respuesta, memoria entre conversaciones,
exportar e importar desde ChatGPT o Claude, atajos de teclado y nombres
escritos por la IA.

### Added

- **Buscar conversaciones** (`Ctrl + K` o "Buscar" en el sidebar): por título y por lo que se dijo en ellas, con el pedazo del mensaje resaltado. Encuentra también las archivadas.
- **Editar tu mensaje**: el lápiz bajo tu pregunta la abre para cambiarla; al enviarla se borra lo que venía después y la IA responde de nuevo (los adjuntos se conservan).
- **Regenerar con otro modelo**: el botón de regenerar ofrece "Otra vez con…" o "Con otro modelo…", sin cambiar el modelo elegido en el cuadro de texto.
- **Fijar y archivar conversaciones** desde su menú "⋯". Las fijadas van en su propia sección arriba del sidebar; las archivadas salen del sidebar y se abren, desarchivan o eliminan en Configuración → Control de datos.
- **Memoria**: May-O recuerda lo importante de ti entre conversaciones (tus gustos, tu trabajo, tus proyectos) y lo usa sin que lo repitas. Se escribe sola después de responder (como la de los proyectos) y en Configuración → Personalización se lee, se corrige, se borra o se apaga. Nunca guarda claves ni datos de pago.
- **Compartir una conversación por enlace** desde su menú "⋯": cualquiera con el enlace la lee sin iniciar sesión, con sus artefactos. Los adjuntos y lo que devolvieron las herramientas no se muestran, y "Dejar de compartir" corta el enlace.
- **Versiones de respuesta**: al regenerar, la respuesta anterior se guarda y "‹ 1/2 ›" pasa entre ellas (hasta 5), cada una con su modelo. El costo de la conversación las cuenta todas.
- **Exportar e importar** en Configuración → Control de datos: descarga tus conversaciones en JSON o en Markdown (un .zip), y trae las de ChatGPT o Claude (su `conversations.json` o el .zip de la exportación), en tandas y con el avance a la vista.
- **Atajos de teclado**: `Ctrl + K` buscar, `Ctrl + Shift + O` nueva conversación, `Shift + Esc` escribir en el cuadro de texto, `Esc` detener la respuesta y `Ctrl + /` ver la lista (⌘ en Mac).

### Changed

- **Nombre de cada conversación con IA**: al terminar la primera respuesta, el mismo modelo le pone un título corto que resume de qué trata (un pedido largo para una landing page queda como "Detalles para landing page") y se ve escribirse en el sidebar y en el encabezado. Si no puede, queda el inicio de tu mensaje, como antes.
- **Extensiones vive solo en Configuración** (Habilidades, Conectores y Extensiones, en el menú de tu usuario): sale del sidebar y ya no hay una página aparte. Los enlaces a `/extensions` y la vuelta de iniciar sesión en un servicio abren Configuración en la sección que toca, con su aviso. Los admins ven **Revisar extensiones** ahí mismo, y la tarjeta de Skills de un proyecto abre Habilidades sin salir de la página.

### Security

- Un enlace compartido es aleatorio y solo muestra esa conversación: la base de datos entrega únicamente la del enlace, sin tus adjuntos ni lo que devolvieron tus conectores. "Dejar de compartir" lo corta al instante.
- El buscador corre con tus permisos (RLS): solo encuentra tus conversaciones.
- Lo que se importa se valida en el servidor antes de guardarse, y la memoria tiene la regla de no guardar claves, datos de pago ni temas de salud.

## [0.7.0] - 2026-09-27

Un hilo de trabajo propio en cada respuesta, un "+" con habilidades y
conectores, modo de permisos por conversación y el marketplace dentro de
Configuración.

### Added

- El **"+"** del cuadro de texto ahora tiene **Habilidades** (tus skills con comando: al elegir una escribe `/comando`; y enlaces para administrarlas o explorar nuevas), **Conectores** (explorar, administrar y un interruptor para activar o apagar cada conexión) y **Agregar extensiones**. Los enlaces abren la sección exacta de Configuración.
- **Modo de permisos por conversación**, junto al cuadro de texto (solo en modelos que usan herramientas): **Manual** (por defecto: pregunta antes de lo que puede cambiar algo, según cada conexión) o **Automático** (usa las herramientas sin preguntar). Queda guardado en la conversación.
- **Habilidades, Conectores y Extensiones dentro de Configuración** (y en el menú de tu usuario): el mismo marketplace de `/extensions`, con Mías / Descubrir, buscador, filtros y Agregar; cada tipo es una sección del menú del modal en lugar de una pestaña.

### Changed

- El **razonamiento** se elige dentro del selector de modelos (solo en los que razonan) y el cuadro de texto queda más limpio; el botón del modelo muestra el nivel con tres barras.
- **Tarjetas de artefacto** con su hoja en miniatura, "Código · HTML" o "Documento · MD" y un botón **Descargar** (los documentos, con PDF, Word o Markdown). Con varios en una respuesta aparece **Descargar todo** (un .zip).
- Los **documentos que envías** se ven como tarjetas con su nombre y extensión; al tocarlas se abre un cuadro para descargarlos.
- Los botones de cada mensaje (copiar, leer en voz alta, regenerar) aparecen al pasar el mouse, con la **fecha corta** al lado ("3:05 p. m." si fue hoy, "17 sept" si no); en el celular y en la última respuesta se ven siempre. Tus mensajes también se pueden copiar.
- **Hilo de trabajo** propio en cada respuesta: el razonamiento, las herramientas y los archivos leídos se juntan en una sola línea plegable con la marca de May-O (un punto de su orbe que respira mientras trabaja). Mientras trabaja dice qué hace ("Cargando la skill «Corregir»…", "Leyendo ejemplo.com…"); al terminar, un resumen ("Pensó y usó 2 herramientas", con "· 1 falló" si algo falló). Cada paso se cuenta en palabras, sin JSON; solo los conectores muestran "Ver detalles" con lo que enviaron y recibieron como campos legibles. El permiso para una herramienta también muestra campos en vez de JSON.
- Las fuentes se ven como chips con el dominio de cada página.
- **Código más simple de leer** (sin cambios visibles): el marco de la app (sidebar, menú de usuario, Configuración y modelos) es su propia feature, `shell`; los componentes reciben menos props, agrupadas en objetos con nombre (`frame`, `choice`, `chatActions` / `projectActions`, `lane` / `standing` en la batalla); los archivos pequeños que iban juntos se unieron; y los datos se cargan siempre por el mismo camino. La guía `docs/arquitectura.md` lo explica.

### Fixed

- El código de las respuestas tiene colores otra vez: tema de Vercel en claro y Tokyo Night en oscuro (`@streamdown/code`).

## [0.6.0] - 2026-09-26

Artefactos: páginas, juegos y documentos completos en un panel con vista
previa, código y descarga, también como PDF o Word.

### Added

- **Artefactos**: cuando pides algo completo —una landing, un juego, una app interactiva o un documento largo— May-O lo abre en un panel a la derecha (a pantalla completa en el celular) con **Vista previa** y **Código**, copiar, descargar y pantalla completa (sin recargar la página: un juego sigue donde iba; Esc para salir). Mientras lo escribe ves el código; al terminar, la página funcionando. Queda guardado en la conversación como una tarjeta que lo vuelve a abrir. Los ejemplos de código y las respuestas cortas siguen como siempre, en el chat.
- **Documentos en PDF y Word**: un documento se ve como una hoja (blanca y en negro, sin importar el tema) y se descarga como PDF (desde la impresión del navegador: "Guardar como PDF"), Word (.docx) o Markdown. Se arma en tu navegador, con títulos, listas, tablas, citas, código y enlaces; pídele a May-O "hazme un PDF…" o "un Word con…".
- Funciona con todos los modelos: los que usan herramientas entregan el artefacto con la herramienta `artifact` (en streaming); los demás lo escriben en su respuesta. Si una llamada llega vacía o cortada, el modelo la repite en vez de fallar. En el modo voz no se usan.
- Nuevas dependencias: `marked` (leer el Markdown de un documento) y `docx` (crear el archivo de Word; se carga solo al descargarlo).

### Changed

- Para una página, un juego o un documento, May-O lo crea como artefacto en vez de usar herramientas de diseño de un conector (Canva, Figma…), salvo que se lo pidas con ese servicio.

### Security

- La vista previa corre aislada: la página del modelo no puede leer tu sesión ni la app, y si guarda datos (por ejemplo, el récord de un juego) no se rompe. Un documento no ejecuta scripts, ni al verlo ni al imprimirlo.

### Fixed

- Cuando una herramienta de un conector falla, el chat dice cuál y por qué ("Canva tardó más de 30 s en responder") en vez de "El modelo no pudo responder".
- Las herramientas de los conectores tienen hasta 30 s para responder (antes 10 s, poco para generar un diseño).

## [0.5.0] - 2026-09-25

Conectores con inicio de sesión (Notion, Canva, Figma…), 13 extensiones
oficiales con 46 skills profesionales, estados con color y un código más
simple de leer.

### Added

- **Catálogo de conectores** con inicio de sesión (OAuth 2.1 del estándar MCP): Notion, Canva, Figma, Miro, Webflow, Linear, Asana, monday.com, Jira y Confluence, Todoist, Airtable, Vercel, Sentry, Stripe, PayPal e Intercom se conectan pulsando **Conectar** e iniciando sesión en el servicio, sin copiar claves; los tokens se renuevan solos y, si vencen, la conexión pide **Conectar** de nuevo. Gmail, Google Calendar, Drive, Docs y Sheets, y Slack, aparecen cuando el despliegue configura su cliente OAuth (`GOOGLE_MCP_CLIENT_ID`, `SLACK_MCP_CLIENT_ID`). GitHub y HubSpot con token, y Microsoft 365 y miles de apps más por Zapier. Los servidores propios y las extensiones también pueden usar `auth: oauth`.
- 13 extensiones oficiales con 46 skills de nivel profesional, cada una con un método de trabajo real: **Marketing** (`/campana`, `/copy`, `/seo`, `/redes`), **Productividad** (`/prioridades`, `/acta`, `/correo`, `/resumen`), **Finanzas** (`/presupuesto`, `/analizar-finanzas`, `/flujo-caja`, `/evaluar-inversion`), **Ventas** (`/prospectar`, `/descubrimiento`, `/objeciones`, `/propuesta`), **Operaciones** (`/sop`, `/okr`, `/riesgos`, `/postmortem`), **Legal** (`/revisar-contrato`, `/lenguaje-claro`, `/privacidad`), **Diseño** (`/critica-ux`, `/ux-copy`, `/paleta`, `/brief`), **Ingeniería** (`/revisar-codigo`, `/depurar`, `/adr`, `/tests` + Context7), **Aprender** (`/explicar`, `/quiz`, `/plan-estudio`, `/tarjetas`), **Lector de PDF** (`/pdf-resumen`, `/pdf-datos`, `/pdf-preguntas`, `/comparar`), **Escritura** (`/corregir`, `/tono`, `/simplificar`), **Tutor de idiomas** (`/practicar`, `/gramatica`, `/vocabulario`) y **DeepWiki** (`/repo`). Nuevas categorías: Marketing, Ventas, Finanzas, Operaciones, Legal, Diseño y Documentos. Revisión en `/extensions/review` para administradores (el rol solo se cambia desde la base de datos).
- Estados con color en todas partes: conectores (Conectada en verde, Falta iniciar sesión en ámbar, Con error en rojo, también en Descubrir), extensiones y skills instaladas (Instalada / Activa en verde, con el botón en check verde) y proveedores (Conectado en verde, No responde en rojo cuando su lista de modelos falla).
- Cuadro de la página del proyecto igual al del chat: modelo, razonamiento, adjuntos, comandos `/` y dictado. Al enviar, se abre una conversación nueva dentro del proyecto con tu mensaje, tus archivos y el modelo elegido (antes era un cuadro rápido solo de texto).
- Variables de entorno opcionales `GOOGLE_MCP_CLIENT_ID` / `_SECRET` y `SLACK_MCP_CLIENT_ID` / `_SECRET` (ver `.env.example` y el README).

### Changed

- Código más simple de leer: una base compartida (`src/components`, `src/libs`, `src/types`) y features que se usan entre sí solo por su puerta (`index.ts`, `server.ts` o una acción); cada pantalla envuelve su propio marco. Las piezas pequeñas de un solo uso viven dentro de su archivo, las acciones y rutas siguen los mismos pasos y los comentarios son más cortos. `pnpm lint` y un test hacen cumplir la regla; la guía está en `docs/arquitectura.md`. No cambia nada para quien usa la app.
- `docs/arquitectura.md` y `AGENTS.md` reescritos más cortos: la regla de imports, qué hay en una feature, la plantilla de una acción y por dónde empezar a leer.

### Fixed

- Al volver de Descubrir a Mías ya no se abre sola la ventana de un conector que no pediste.
- Descubrir → Conectores muestra como conectados los servicios que ya conectaste (antes Canva seguía pidiendo conectarse).

### Security

- Los tokens de inicio de sesión de los conectores (OAuth) se guardan en una tabla propia (`mcp_oauth`) con RLS, solo los lee el servidor y nunca vuelven al navegador. Las peticiones de OAuth pasan por la misma guarda de red (solo servidores públicos por https).
- Los clientes OAuth de Google y Slack viven en variables de entorno del servidor, nunca en `NEXT_PUBLIC_`.

## [0.4.0] - 2026-09-24

May-O deja de solo conversar: proyectos con documentos y memoria,
extensiones con skills y comandos `/`, y herramientas con conexiones MCP
que piden permiso antes de cambiar algo.

### Added

- **Extensiones** en `/extensions`: un solo lugar para sumarle habilidades a May-O, con pestañas Skills · Conectores · Extensiones, un cambio Mías / Descubrir, buscador, filtros e instalación en un clic desde cada tarjeta. Una extensión reúne skills (instrucciones con comando `/` opcional) y, si quieres, servidores MCP; no ejecuta código.
- **Crear extensiones** con un formulario (nombre, categoría, ícono, skills con instrucciones en Markdown y vista previa, servidores MCP con su autenticación) o escribiendo su código YAML; las dos pestañas muestran siempre lo mismo y validan en vivo en español. Al guardar queda **Privada** y funciona al instante en tu cuenta.
- **Publicar** una extensión la envía a revisión; un administrador la aprueba (aparece en Descubrir) o la rechaza con una nota que ves en su página, con "Enviar de nuevo". Editar una publicada la vuelve privada hasta publicarla otra vez; quien la instaló conserva su versión.
- La página de cada extensión muestra todo antes de instalar: **Contenido** (skills con sus instrucciones, servidores con su dirección) y **Código** (su YAML completo, con resaltado y botón para copiar). Instalar pide la clave de los servidores que la necesitan; desinstalar quita todo; si hay versión nueva aparece "Actualizar".
- **Comandos con `/`** en el cuadro de texto: al escribir `/` aparece el menú de las skills de tus extensiones (flechas, Enter o Tab); el mensaje usa esa skill completa. Sin comando, la IA ve la lista de skills y carga la que le sirve.
- **Conexiones MCP** en Mías → Conectores: conecta servidores remotos (sin clave, con token o con un header propio) y May-O usa sus herramientas. Al guardar se prueba la conexión; con dos servidores públicos sugeridos (DeepWiki y Context7). Los servidores de tus extensiones aparecen ahí con la marca "Extensión".
- Tres extensiones oficiales: Escritura (`/corregir`, `/tono`), Tutor de idiomas (`/practicar`, `/gramatica`) y DeepWiki (`/repo` + su servidor MCP). Revisión en `/extensions/review` para administradores (el rol solo se cambia desde la base de datos).
- Guías en `docs/`: extensiones, skills, conexiones y el formato (`plugins.md`), más el esquema en `/plugins/schema.json` para autocompletar en el editor.

- **Herramientas**: con los modelos que las soportan, May-O puede leer una página web, consultar la fecha y la hora, buscar en los documentos del proyecto y guardar un dato en su memoria. Cada herramienta usada aparece en la respuesta con lo que envió y lo que recibió.
- Las herramientas que pueden cambiar algo fuera del chat piden permiso antes, con **No / Sí, siempre / Sí** en la respuesta; al responder, la IA sigue sola. "Sí, siempre" se recuerda por herramienta y se quita en Conectores → **Permisos**. Cada conexión elige cuándo preguntar: solo si cambia algo (por defecto), siempre o nunca. En el modo voz solo se ofrecen las que no piden permiso.
- Un mensaje escrito mientras la IA responde conserva su comando `/`, y espera si la respuesta quedó pidiendo un permiso.
- El selector de modelos marca cuáles "Usan herramientas".

- **Proyectos** en `/projects`: agrupan conversaciones que comparten instrucciones, documentos y memoria. Cada proyecto tiene su página con sus conversaciones, un acceso para empezar una nueva dentro de él y un panel con instrucciones, documentos y memoria editables.
- Documentos del proyecto: sube PDF, Markdown, CSV, JSON o código (arrastrando o eligiendo, hasta 20 de 10 MB). May-O los lee en segundo plano, busca en ellos lo relacionado con cada mensaje y cita la fuente como [archivo · parte n]. La búsqueda es de texto completo y, si conectaste OpenAI o Google, también por significado.
- Memoria del proyecto: tras la primera respuesta y luego cada 4, May-O anota decisiones, datos y pendientes, y los tiene presentes en todas las conversaciones del proyecto. Se puede corregir o borrar.
- Los proyectos aparecen en el sidebar como ramas: la flecha despliega sus conversaciones, "+" abre una nueva dentro del proyecto y "⋯" lo renombra o lo elimina. Las conversaciones de un proyecto viven en su rama; abajo quedan las sueltas.
- Arrastra una conversación sobre un proyecto para meterla en él (la rama se abre sola), o a la lista de conversaciones para sacarla. También con "Mover a proyecto" en el menú de cada conversación.
- Cuadro rápido en la página del proyecto: escribe, pulsa Enter y se abre una conversación nueva dentro del proyecto con tu mensaje ya enviado.
- Selector de proyecto arriba de la conversación, en cuanto tiene una respuesta: para meterla en un proyecto, cambiarla, sacarla o abrir su proyecto.
- El nombre del proyecto junto a cada chat en el sidebar y la ruta "Proyecto › Chat" arriba de la conversación.

### Changed

- Código ordenado en tres capas: la base compartida (`src/components`, `src/libs`, `src/types`), las features (que ya no se importan entre sí) y los conectores (`src/connectors`) que las unen. `pnpm lint` hace cumplir la regla; la guía está en `docs/arquitectura.md`. No cambia nada para quien usa la app.
- La batalla de modelos queda aislada: cada modelo responde solo con el reto, sin skills, herramientas, proyectos ni extensiones (un test lo revisa).
- Auditoría del código: se borró lo que nadie usaba (componentes generados sin uso, el cliente de Supabase del navegador, `@streamdown/code`, exports sueltos), los diálogos de eliminar y renombrar son uno solo (`ConfirmDialog`, `RenameDialog`), la lógica del chat vive en `useConversation`, y las partes más enredadas (guardar conexiones y extensiones, errores de proveedores, la gráfica de la batalla, las conexiones MCP) se dividieron en pasos y piezas pequeñas. Guía para empezar en `docs/arquitectura.md`.

### Security

- May-O solo se conecta a servidores públicos por https (revisa también a qué IP apunta el nombre y no sigue redirecciones); las claves de las conexiones nunca vuelven al navegador.
- La revisión de extensiones no se puede saltar. Cambiar el contenido de una extensión (incluso sin el editor) la devuelve a privada; el administrador solo aprueba la versión que revisó, e instalar vuelve a validar el manifiesto.
- Todas las tablas nuevas (proyectos, documentos, skills, conexiones, extensiones y permisos) tienen RLS: cada persona solo ve y cambia lo suyo; el rol de administrador solo se cambia desde la base de datos.

## [0.3.0] - 2026-09-23

Batalla de modelos: un mismo reto a varios modelos a la vez, con sus
respuestas, métricas y un análisis de la ronda lado a lado.

### Added

- **Batalla de modelos** en `/battle`: escribe un reto y mándalo a la vez a los modelos que elijas (usa el mismo sidebar, menú y configuración que el chat). Panel de control con los modelos, **instrucciones avanzadas** editables (el prompt de competencia, con "Restablecer") y el reto con ideas y atajo Ctrl+Enter. Al pelear, la página baja sola a los resultados.
- Batalla: una card por modelo con su color, estado, cifras en chips con icono y tooltip (tiempo total, primer token, razonamiento, respuesta, tokens de entrada y salida, tokens/s y costo; el mejor de cada una resaltado) y el resultado sin marcos. Una barra cambia todas las cards entre Respuesta, Código y Vista previa, y sincroniza su scroll. Cada card se puede ampliar, abrir la página en otra pestaña (aislada: el código del modelo no puede leer tu sesión) o reintentar si falla.
- Batalla: **análisis de la ronda** con una gráfica en vivo de tokens por tiempo (guía y tooltip al pasar el mouse, leyenda), totales, quién terminó y respondió primero, el más veloz y una tabla con todas las cifras. Opción "Página web" para pedir un solo documento HTML. El uso cuenta en la pestaña Uso.
- Interruptor (switch) compartido: "Página web" en la batalla explica lo que hace y "Mostrar también los modelos de pago" usa el mismo componente.
- Batalla: si un modelo falla a la mitad, lo que alcanzó a escribir se conserva con el error encima; una respuesta vacía cuenta como fallo; y se avisa cuando una respuesta llegó al límite de tokens o dejó un bloque de código sin cerrar.
- Batalla: la gráfica termina justo en los tokens reales de cada modelo (sin salto al final) y guarda como mucho 80 puntos por línea.
- Batalla con identidad propia: cada card tiene una pista de su color que avanza frente al que va primero, su puesto al terminar (1.º en tinta) y un marcador con tres cifras grandes (total, primer token y velocidad, con "Mejor" en la mejor de la ronda). Arriba, un botón para enlazar el scroll y un segmento por modelo que se llena al terminar. El análisis abre con el podio y la ventaja de cada uno sobre el primero.
- Gráfica de la batalla: al pasar el mouse marca cada línea y muestra, para cada modelo en ese instante, si esperaba, escribía o terminó, sus tokens, el costo (en vivo con los precios de OpenRouter) y la velocidad.

### Fixed

- Batalla: el scroll enlazado ahora también mueve las vistas previas (antes solo el texto).
- El código en línea de las respuestas (`así`) ya no se pinta como bloque dentro de un párrafo, lo que causaba errores de hidratación.
- Batalla: ya no aparece "Maximum update depth exceeded" ni entra en un bucle de renders, aunque varios modelos escriban rápido (las actualizaciones se agrupan cada 50 ms).
- Batalla: un modelo que falla ya no se reintenta solo 2 veces más. Así no gasta el cupo gratis de OpenRouter (20 por minuto) ni satura a los demás modelos que corren a la vez, y muestra el error al instante.
- Batalla: los empates no dan insignia (dos modelos a $0 ya no hacen "más barato" a uno).
- Errores de proveedores sin capacidad (p. ej. "ResourceExhausted" de NVIDIA) se explican como proveedor saturado; los que no se reconocen muestran el motivo real en vez de un mensaje genérico.
- Detener (en el chat y en la batalla) ahora corta también la petición al proveedor: ya no sigue generando ni gastando tokens.
- La batalla envía una sola petición por modelo (en desarrollo se enviaban dos y gastaban el cupo gratis el doble).
- Mensajes claros para los límites de OpenRouter: límite diario de modelos gratis (por cuenta, no por clave), límite por minuto y proveedor saturado.
- La batalla ya no se queda en "Pensando…": en desarrollo el primer envío se cancelaba y no se repetía. Detener antes de la primera palabra ahora marca el carril como detenido.
- El selector de voces ya no repite voces del navegador (error de keys duplicadas en Edge).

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

[Unreleased]: https://github.com/iangeldm/may-o/compare/web-v0.16.0...HEAD
[0.16.0]: https://github.com/iangeldm/may-o/compare/web-v0.15.0...web-v0.16.0
[0.15.0]: https://github.com/iangeldm/may-o/releases/tag/web-v0.15.0
[0.14.3]: https://github.com/iangeldm/may-o/compare/v0.14.2...v0.14.3
[0.14.2]: https://github.com/iangeldm/may-o/compare/v0.14.1...v0.14.2
[0.14.1]: https://github.com/iangeldm/may-o/compare/v0.14.0...v0.14.1
[0.14.0]: https://github.com/iangeldm/may-o/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/iangeldm/may-o/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/iangeldm/may-o/compare/v0.11.1...v0.12.0
[0.11.1]: https://github.com/iangeldm/may-o/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/iangeldm/may-o/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/iangeldm/may-o/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/iangeldm/may-o/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/iangeldm/may-o/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/iangeldm/may-o/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/iangeldm/may-o/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/iangeldm/may-o/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/iangeldm/may-o/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/iangeldm/may-o/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/iangeldm/may-o/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iangeldm/may-o/releases/tag/v0.1.0
