// Textos de la landing y guiones de las demos (ilustrativos: sin testimonios ni cifras).

export const NAV_LINKS = [
  // Con "/" delante: también llevan a la landing desde las páginas legales.
  { href: "/#como-funciona", label: "Cómo funciona" },
  { href: "/#modelos", label: "Modelos" },
  { href: "/#escritorio", label: "Escritorio" },
  { href: "/#terminal", label: "Terminal" },
  { href: "/#servidor", label: "Servidor" },
  { href: "/#lo-que-viene", label: "Lo que viene" }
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

/** Dónde vive May-O hoy (y lo que falta). */
export const SURFACES = [
  {
    id: "web",
    title: "Web",
    text: "El chat completo en el navegador: modelos, voz, proyectos y extensiones.",
    detail: "Cualquier navegador"
  },
  {
    id: "desktop",
    title: "Escritorio",
    text: "Todo lo de la web, más «Mayo» por voz desde cualquier app y Work, el agente de tu PC.",
    detail: "Windows · macOS · Linux"
  },
  {
    id: "terminal",
    title: "Terminal",
    text: "mayo: el mismo agente en una TUI o en tus scripts, con tus claves o con modelos locales.",
    detail: "Node 22"
  },
  {
    id: "server",
    title: "Tu servidor",
    text: "Instálalo en un VPS para tu familia o tu equipo, y háblale desde Telegram.",
    detail: "VPS · Docker · Telegram"
  },
  {
    id: "mobile",
    title: "Teléfono",
    text: "La misma cuenta en iOS y Android. Ya funciona; falta publicarla en las tiendas.",
    detail: "iOS · Android"
  }
] as const

export type SurfaceId = (typeof SURFACES)[number]["id"]

export const MOMENTS = [
  {
    id: "artifacts",
    title: "Te arma páginas y documentos",
    text: "Pídele una calculadora, un juego o un informe: lo ves funcionando al lado de la conversación y lo descargas en HTML, PDF o Word."
  },
  {
    id: "versions",
    title: "Otra opinión, con otro modelo",
    text: "¿No te convenció la respuesta? Regenérala con otro modelo y compara las versiones sin perder ninguna."
  },
  {
    id: "voice",
    title: "Una llamada, no un dictado",
    text: "Le hablas, te responde en voz alta y puedes interrumpirla. Con voces del navegador gratis, o realistas con tu clave."
  },
  {
    id: "memory",
    title: "Te conoce, y tú decides qué",
    text: "Recuerda cómo te llamas, a qué te dedicas y lo que le has contado. Tú lees esa memoria, la corriges o la apagas."
  },
  {
    id: "import",
    title: "Trae tu historial",
    text: "Importa tus conversaciones de ChatGPT y Claude, y sigue donde ibas con el modelo que quieras."
  },
  {
    id: "spend",
    title: "Un límite para no llevarte sustos",
    text: "Ves lo que cuesta cada conversación y cada modelo, y pones un tope al mes. Te avisa antes de llegar."
  }
] as const

export type MomentId = (typeof MOMENTS)[number]["id"]

/** "Más que un chat": lo que se arma alrededor de la conversación. */
export const WORKSPACE = [
  {
    id: "projects",
    title: "Proyectos",
    text: "Agrupa conversaciones con sus instrucciones, tus documentos y una memoria que se actualiza sola mientras conversas."
  },
  {
    id: "skills",
    title: "Skills con /",
    text: "Instala una extensión y escribe “/” en el chat: corregir, cambiar el tono, practicar un idioma. O crea la tuya sin código."
  },
  {
    id: "connectors",
    title: "Conectores",
    text: "Conecta tus herramientas por MCP. Antes de cambiar algo te pregunta: una vez, siempre o nunca."
  },
  {
    id: "battle",
    title: "Batalla de modelos",
    text: "El mismo reto a varios modelos a la vez, con su velocidad, su tiempo y su costo lado a lado.",
    credit: { name: "midudev", href: "https://x.com/midudev" }
  }
] as const

export type WorkspaceId = (typeof WORKSPACE)[number]["id"]

// Comandos reales de las extensiones oficiales (se instalan en Extensiones).
export const SLASH_COMMANDS = [
  { command: "/corregir", hint: "Corrige ortografía y claridad" },
  { command: "/tono", hint: "Reescribe en el tono que pidas" },
  { command: "/practicar", hint: "Practica otro idioma" },
  { command: "/repo", hint: "Explica un repositorio de GitHub" }
] as const

export const DESKTOP_VOICE = {
  heard:
    "Mayo, pon mi lista de enfoque y silencia las notificaciones por una hora.",
  actions: [
    "Abrir Spotify y reproducir «Enfoque»",
    "Activar No molestar durante 1 hora"
  ]
}

export const DESKTOP_POWERS = [
  {
    title: "Tu voz se queda en tu PC",
    text: "Di «Mayo» o pulsa Ctrl+Alt+Espacio. Whisper te transcribe en tu equipo, sin claves; al modelo que elegiste solo le llega el texto, y te responde en voz alta."
  },
  {
    title: "Actúa en tu PC",
    text: "Abre apps, páginas y carpetas; maneja ventanas, música, volumen y brillo; pone recordatorios. Lo delicado lo confirma de viva voz."
  },
  {
    title: "Su propio navegador",
    text: "Busca, hace clic, escribe y cambia de pestaña. Nunca escribe contraseñas ni tarjetas, y antes de pagar, enviar o borrar te pregunta."
  }
] as const

/** Lo que hace Work en la demo (dicho como lo diría una persona). */
export const WORK_STEPS = [
  "Leyó 12 facturas en Descargas",
  "Creó la carpeta Facturas/2026",
  "Movió 12 archivos, uno por mes"
] as const

export const WORK_COMMAND = {
  command: "(Get-ChildItem Facturas/2026 -Recurse).Count",
  output: "12"
}

/** La sesión de `mayo` de la demo, línea por línea. */
export const TERMINAL_SESSION = [
  { kind: "step", text: "Leyó src/fechas.test.ts" },
  { kind: "fail", text: "Ejecutó pnpm test", meta: "código 1" },
  { kind: "edit", text: "Editó src/fechas.ts", meta: "+3 −1" },
  { kind: "ok", text: "Ejecutó pnpm test", meta: "ok" }
] as const

export const TERMINAL_PROMPT = 'mayo "arregla el test que falla"'

export const TERMINAL_ANSWER =
  "Listo. El test esperaba la fecha en UTC y la función usaba la hora local."

export const TERMINAL_MODES = [
  {
    command: "mayo",
    title: "En tu carpeta",
    text: "Lee, edita y ejecuta en el proyecto donde lo abras. Pide permiso antes de cambiar algo y /undo lo deshace."
  },
  {
    command: 'git diff | mayo -p "revisa"',
    title: "Sin interfaz",
    text: "La respuesta por stdout, para tus scripts, tuberías y CI."
  },
  {
    command: "mayo setup",
    title: "El modelo que quieras",
    text: "Tu clave de cualquier proveedor, tu cuenta de May-O o un modelo local con Ollama, LM Studio o vLLM, sin internet."
  }
] as const

export const CHANNELS = [
  { id: "telegram", name: "Telegram", ready: true },
  { id: "whatsapp", name: "WhatsApp", ready: false },
  { id: "discord", name: "Discord", ready: false },
  { id: "slack", name: "Slack", ready: false },
  { id: "email", name: "Correo", ready: false }
] as const

export const SERVER_FACTS = [
  {
    title: "Varias personas, cada una en lo suyo",
    text: "Cada quien con su carpeta, sus conversaciones, su memoria y sus claves cifradas. Las invitadas trabajan en un contenedor aparte y nunca ven lo de las demás."
  },
  {
    title: "En un VPS, con Docker",
    text: "Una imagen lista con HTTPS por Caddy. Sin cuentas de terceros: tus datos se quedan en tu máquina."
  },
  {
    title: "API compatible con OpenAI",
    text: "Conecta cualquier app que ya hable con OpenAI y apúntala a tu servidor."
  }
] as const

export const SERVER_PEOPLE = [
  { name: "Tú", role: "Admin" },
  { name: "Ana", role: "Invitada" },
  { name: "Luis", role: "Invitado" }
] as const

export const ROADMAP = [
  {
    title: "App en las tiendas",
    text: "La app de iOS y Android ya existe; falta publicarla en App Store y Google Play."
  },
  {
    title: "Generación de imágenes",
    text: "Pídele una imagen y créala con el modelo que elijas."
  },
  {
    title: "Más canales",
    text: "WhatsApp, Discord, Slack y correo, con el mismo código para unirlos."
  }
] as const
