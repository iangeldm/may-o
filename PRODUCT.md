# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Las mismas personas de la web (`../may-o/PRODUCT.md`): profesionales que trabajan con IA a diario (escribir, programar, investigar) y quieren una herramienta sobria y seria. En la app, el uso es en el teléfono, en vertical y muchas veces con una sola mano, de pie o en movimiento; también en tabletas y en horizontal.

## Product Purpose

El mismo producto que la web, no una versión recortada: May-O, un asistente personal de IA con chat y voz que reúne muchos modelos en una sola interfaz. La app lo lleva al teléfono con la misma cuenta (lo que se hace en una se ve en la otra). Éxito: abrir la app, elegir modelo y obtener una respuesta útil más rápido que en la web del teléfono.

## Positioning

Muchos modelos, una interfaz, ahora en el bolsillo. La app no copia la web: es el mismo producto adaptado al teléfono, como hacen ChatGPT y Claude con sus apps.

## Operating Context

- Una mano, pulgar abajo: lo frecuente (escribir, enviar, cambiar de modelo, nueva conversación) va al alcance del pulgar.
- Interrupciones: se abre y se cierra a ratos; la conversación debe retomarse donde quedó.
- Voz: dictado y llamada con la IA (necesitan un development build; en Expo Go avisan).
- Teléfonos en vertical primero; tabletas y horizontal con el menú lateral fijo desde 768 de ancho.

## Capabilities and Constraints

- Todo lo de la web: chat con streaming y cualquier modelo, proyectos, configuración completa, batalla de modelos, extensiones y conectores MCP, voz.
- Expo SDK 57 / React Native 0.86, expo-router. JS puro, `react-native-svg` y `Animated`; nada de Reanimated ni Skia.
- Estilos con `StyleSheet` y `useTheme()`; los tokens vienen de la web (`src/theme/`).
- Backend compartido: May-O Server (`EXPO_PUBLIC_API_URL`, producción `https://may-o-server.vercel.app`), sus rutas `/api` con `Authorization: Bearer`. La app no habla con Supabase.
- Adaptativa: cada sistema conserva lo suyo. iOS: gesto de volver deslizando desde el borde, hojas que suben desde abajo, áreas seguras. Android: botón y gesto Atrás del sistema, borde a borde con sus barras, respuesta táctil al tocar.

## Brand Commitments

- Nombre "May-O", interfaz en español (`es-CO`).
- Misma identidad que la web (`../may-o/DESIGN.md`): Funnel Display y Funnel Sans, paleta neutra, el orbe. La app puede verse distinta a la web; la identidad no cambia.
- Estructura de chat convencional, al nivel de ChatGPT o Claude.

## Evidence on Hand

No hay testimonios, clientes, métricas ni capturas reales. No inventarlos.

## Product Principles

1. El modelo es la elección central: siempre visible y fácil de cambiar, también con el pulgar.
2. La conversación manda; todo lo demás se retira.
3. Honestidad: decir claramente qué falta (la clave, el permiso, el development build) y por qué falla algo.
4. Nativo antes que portado: si la web hace algo de una forma y el teléfono tiene una mejor, gana el teléfono.
5. Simplicidad de código por encima de funcionalidades extra.

## Accessibility & Inclusion

Obligatorio (confirmado):

- **Texto que crece con Ajustes** (Dynamic Type en iOS, tamaño de fuente en Android) sin cortes ni solapes.
- **Lectores de pantalla**: todo usable con VoiceOver y TalkBack; cada control dice qué hace y en qué estado está, y el orden de lectura tiene sentido.
- **Toques grandes y una mano**: objetivos de al menos 44 pt (iOS) / 48 dp (Android), con aire entre ellos; lo frecuente abajo.
- **Menos movimiento**: con "Reducir movimiento" activo, las animaciones se cambian por fundidos o cortes.

Añadido a pedido ("añade más cosas"):

- Contraste WCAG AA en claro y oscuro (texto ≥ 4.5:1, texto grande e íconos ≥ 3:1).
- Nada se comunica solo con color: estados con texto o ícono también.
- El teclado nunca tapa el cuadro de texto ni los botones de un formulario.
- Respuesta táctil discreta en acciones clave (enviar, detener, confirmar), apagable.
- Los anuncios importantes (respuesta lista, error, grabando) llegan al lector de pantalla.
