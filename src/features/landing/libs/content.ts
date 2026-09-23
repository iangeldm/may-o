import { SITE } from "@/config/site"

// Textos de la landing y guiones de las demos (ilustrativos: sin testimonios ni cifras).

export const NAV_LINKS = [
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "#modelos", label: "Modelos" },
  { href: "#tu-dia", label: "Tu día" },
  { href: "#lo-que-viene", label: "Lo que viene" }
] as const

// La misma petición por chat y por voz (la hablada es más corta).
export const DEMO = {
  request:
    "Escríbeme un mensaje corto para mover la reunión del viernes al lunes, a la misma hora.",
  chatAnswer:
    "Claro, aquí tienes:\n\n«Hola, equipo. ¿Podemos pasar la reunión del viernes al lunes, a la misma hora? Me surgió un cruce. ¡Gracias por la flexibilidad!»\n\n¿Quieres que suene más formal?",
  voiceAnswer:
    "Listo. Podrías decir: «Hola, equipo, ¿podemos pasar la reunión del viernes al lunes, a la misma hora?». ¿Te lo dejo más formal?"
}

// Tramos del scroll (0 a 1) de cada parte de la demo.
export const DEMO_TIMELINE = {
  ask: [0.12, 0.36],
  think: [0.36, 0.46],
  answer: [0.46, 0.86]
} as const

export const MOMENTS = [
  {
    time: "7:40",
    title: "Pregúntale lo que sea",
    text: "Una duda rápida antes de salir, explicada en simple y sin rodeos."
  },
  {
    time: "10:15",
    title: "Dale un PDF o una imagen",
    text: "Adjunta el documento y pídele un resumen, los puntos clave o lo que se te pasó."
  },
  {
    time: "13:30",
    title: "Que piense más cuando hace falta",
    text: "En los modelos que razonan eliges el esfuerzo, y ves cómo llegó a la respuesta."
  },
  {
    time: "18:20",
    title: "Háblale mientras haces otra cosa",
    text: "Una llamada en la que puedes interrumpirla; te responde en voz alta."
  },
  {
    time: "21:05",
    title: "Mira cuánto usaste",
    text: "Tokens y costo de cada conversación y de cada modelo, sin sorpresas."
  }
] as const

/** Lo que viene (se muestra como próximamente). */
export const ROADMAP = [
  {
    title: "Conexiones MCP",
    text: "Que tu asistente use tus herramientas y aplicaciones, no solo que hable de ellas."
  },
  {
    title: "Plugins",
    text: "Suma habilidades nuevas a tu asistente según lo que necesites."
  },
  {
    title: "Comandos con /",
    text: "Atajos para lo que haces siempre: resumir, traducir, redactar."
  },
  {
    title: "Comandos de voz",
    text: "Pídele acciones hablando, sin tocar el teclado."
  },
  {
    title: "App de escritorio",
    text: "Se activa con tu voz y controla tu computador, siempre pidiendo confirmación."
  },
  {
    title: "App móvil",
    text: "Tu asistente en el bolsillo, con las mismas conversaciones."
  }
] as const

export const SLASH_COMMANDS = [
  { command: "/resumir", hint: "Resume el texto o el archivo" },
  { command: "/traducir", hint: "Traduce a otro idioma" },
  { command: "/redactar", hint: "Escribe un correo o un mensaje" }
] as const

export const DESKTOP_CONCEPT = {
  heard: `Oye ${SITE.brand.name}, pon mi lista de enfoque y silencia las notificaciones por una hora.`,
  actions: [
    "Abrir Spotify y reproducir «Enfoque»",
    "Activar No molestar durante 1 hora"
  ]
}
