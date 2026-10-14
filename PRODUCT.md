# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Profesionales que trabajan con IA a diario (escribir, programar, investigar) y quieren una herramienta sobria y seria. Uso frecuente en escritorio, pero la interfaz debe funcionar perfecto en el teléfono.

## Product Purpose

May-O es un asistente personal de IA al estilo de Jarvis y Viernes (los asistentes de Tony Stark), con chat y conversación por voz, que reúne muchos modelos de IA en una sola interfaz: los gratuitos de OpenRouter y, con las claves propias de cada persona, los de pago de OpenRouter, OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral, xAI y modelos locales. La persona conecta sus proveedores, elige un modelo y conversa. Es un asistente del día a día: para consultar, tomar acciones y tener la IA a mano rápido, por texto o por voz. Jarvis sirve como ejemplo de la idea, no como referencia constante. Éxito: cambiar de modelo y obtener una respuesta útil sin fricción.

## Positioning

Muchos modelos, una interfaz: lo central es poder elegir entre todos los modelos a los que la persona tiene acceso (gratis por defecto, de pago si lo activa) desde un solo lugar, o dejar que OpenRouter elija uno gratuito automáticamente.

## Roadmap

Ya existen (la landing los promociona como disponibles): la web, la app de escritorio (Windows completa; macOS y Linux sin acciones del sistema) con «Mayo» por voz y Work, la terminal `mayo` (TUI, `mayo -p`, `mayo serve`) y el canal de Telegram (`mayo gateway`).

Todavía no existe o no está publicado; en la landing se muestra como "Próximamente", nunca como algo disponible:

- App móvil en las tiendas (la app existe, falta publicarla).
- Generación de imágenes.
- Más canales de mensajería: WhatsApp, Discord, Slack y correo.

El proyecto está en fase experimental (tiene fallos); la landing lo dice con una barra fija en el color de advertencia.

## Capabilities and Constraints

- Next.js 16 (App Router), React 19, Tailwind CSS 4, AI SDK (`useChat` + `streamText`) con OpenRouter.
- Todo el chat vive en `/chat`; cada conversación guardada vive en `/chat/<id>`.
- Cuentas con Supabase (correo + contraseña o Google). Las conversaciones, la configuración y los adjuntos se guardan en la cuenta; cada conversación vive en `/chat/<id>` y solo su dueño la ve (RLS).
- El proyecto no trae clave de IA: las claves son de la persona (una por proveedor, tabla `provider_keys`), solo el servidor las usa y nunca vuelven al navegador.
- La persona puede contarle a la IA cómo llamarla, su ocupación y más sobre ella; ve su uso (tokens y costo por modelo) y controla sus datos (archivos enviados, borrar todo).
- Conversación por voz como una llamada, en el lugar del cuadro de texto: la persona habla (y puede interrumpir) y la IA responde en voz alta con las voces de su navegador (gratis) o, con su clave, con voces realistas de OpenAI o ElevenLabs.
- Modelos locales solo cuando May-O corre en el equipo de la persona (`NEXT_PUBLIC_ENABLE_LOCAL_MODELS`).
- Modelos en el navegador (WebLLM con WebGPU): se descargan una vez y responden en el equipo de la persona, sin clave y sin mandar los mensajes a otro servicio; solo en el chat y los proyectos, sin herramientas ni archivos.
- La lista de modelos se pide en vivo a cada proveedor conectado (OpenRouter publica la de los gratuitos).
- Se pueden adjuntar imágenes (solo en modelos que las ven) y PDF (leídos como texto con el motor gratuito `pdf-text` de OpenRouter). Sin generación de imágenes todavía.
- Dictado por voz con el reconocimiento del navegador (Chrome/Edge); en otros navegadores el botón queda desactivado.
- En los modelos que lo permiten se elige el esfuerzo de razonamiento (bajo, medio, alto) y el razonamiento se muestra plegado en la respuesta.
- **Proyectos:** agrupan conversaciones con instrucciones, documentos (búsqueda de texto completo y, con clave de OpenAI o Google, por significado) y una memoria que May-O actualiza al conversar.
- **Extensiones:** skills (instrucciones con comando `/`) y servidores MCP en manifiestos declarativos, sin código. Se crean con un formulario o en YAML, funcionan al instante como privadas y se publican con revisión de un administrador.
- **Herramientas:** con modelos que las soportan, May-O lee páginas, consulta la fecha, busca en documentos y usa las herramientas de sus conexiones MCP. Pide permiso antes de lo que puede cambiar algo (una vez, siempre o nunca), y cada conexión decide cuándo preguntar.
- Batalla de modelos: el mismo reto a varios modelos a la vez, con métricas.
- La lógica debe mantenerse simple y fácil de leer (base de aprendizaje para el dueño del proyecto).

## Brand Commitments

- Nombre actual: "May-O" (definido en `src/config/site.ts`).
- Interfaz y documentación en español (`es-CO`).
- Estructura convencional de chat (sidebar con conversaciones + conversación centrada), al nivel de ChatGPT o Claude. Se probó una rejilla tipo cartel suizo y se descartó por difícil de entender.

## Evidence on Hand

No hay testimonios, clientes, métricas ni capturas reales. No inventarlos.

## Product Principles

1. El modelo es la elección central: siempre visible y fácil de cambiar.
2. La conversación manda; todo lo demás se retira.
3. Honestidad: decir claramente qué falta (la clave) y por qué falla un modelo.
4. Simplicidad de código por encima de funcionalidades extra.

## Accessibility & Inclusion

- Móvil primero: todo usable con una mano en pantallas pequeñas.
- WCAG AA: contraste suficiente y navegación completa por teclado.
