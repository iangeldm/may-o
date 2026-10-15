import { z } from "zod"

/*
 * Las herramientas del computador: una sola lista para los tres lados.
 *
 * - El servidor (/api/chat con `desktop: true`) se las ofrece al modelo sin
 *   `execute`: el modelo las pide y la respuesta se pausa.
 * - La ventana del asistente (onToolCall) las manda al proceso principal.
 * - electron/actions.ts vuelve a validar la entrada con el mismo esquema y
 *   las ejecuta (lista blanca: nada fuera de aquí llega al sistema).
 */

const media = z.enum([
  "play_pause",
  "next",
  "previous",
  "volume_up",
  "volume_down",
  "mute"
])

// Las páginas de Configuración que se pueden abrir (ms-settings: en Windows; en macOS y Linux, libs/pc-commands.ts).
export const SETTINGS_PAGES = {
  wifi: "network-wifi",
  bluetooth: "bluetooth",
  pantalla: "display",
  sonido: "sound",
  notificaciones: "notifications",
  energia: "powersleep",
  actualizaciones: "windowsupdate",
  apps: "appsfeatures",
  privacidad: "privacy",
  red: "network-status",
  fondo: "personalization-background",
  idioma: "regionlanguage",
  fecha: "dateandtime",
  impresoras: "printers",
  almacenamiento: "storagesense",
  mouse: "mousetouchpad",
  teclado: "typing"
} as const

const settingsPage = z.enum(
  Object.keys(SETTINGS_PAGES) as [keyof typeof SETTINGS_PAGES]
)

const POWER_LABELS: Record<string, string> = {
  sleep: "suspender el equipo",
  restart: "reiniciar el equipo",
  shutdown: "apagar el equipo",
  signout: "cerrar la sesión"
}

function hostOf(url: string | undefined) {
  try {
    return new URL(url ?? "").host || "una página"
  } catch {
    return url ?? "una página"
  }
}

export const DESKTOP_TOOLS = {
  pc_open_app: {
    description:
      "Abre una aplicación instalada en el computador por su nombre (p. ej. «Spotify», «Visual Studio Code», «Calculadora»). Busca en el menú Inicio.",
    input: z.object({ name: z.string().min(1).max(80) }),
    label: (input: { name?: string }) => `abrir ${input.name ?? "una app"}`,
    approval: false
  },
  pc_find_apps: {
    description:
      "Lista las aplicaciones instaladas cuyo nombre contiene el texto (para saber el nombre exacto antes de abrir).",
    input: z.object({ query: z.string().max(80) }),
    label: () => "buscar aplicaciones",
    approval: false
  },
  pc_open_url: {
    description: "Abre una página web en el navegador predeterminado.",
    input: z.object({ url: z.url().max(2000) }),
    label: (input: { url?: string }) => `abrir ${input.url ?? "una página"}`,
    approval: false
  },
  pc_open_path: {
    description:
      "Abre una carpeta o un documento (no programas) del computador. Rutas como «Descargas», «Documentos», «Escritorio» o una ruta completa.",
    input: z.object({ path: z.string().min(1).max(500) }),
    label: (input: { path?: string }) => `abrir ${input.path ?? "un archivo"}`,
    approval: false
  },
  pc_search_files: {
    description:
      "Busca archivos por nombre en las carpetas del usuario (Escritorio, Documentos, Descargas, Imágenes, Música, Videos). Devuelve hasta 20 rutas.",
    input: z.object({
      query: z.string().min(2).max(80),
      extension: z.string().max(10).optional()
    }),
    label: (input: { query?: string }) => `buscar «${input.query ?? ""}»`,
    approval: false
  },
  pc_media: {
    description:
      "Controla la música y el volumen del sistema: reproducir/pausar, siguiente, anterior, subir o bajar el volumen, silenciar.",
    input: z.object({
      action: media,
      /** Cuántas veces (para el volumen: cada paso es un 2%). */
      times: z.number().int().min(1).max(50).optional()
    }),
    label: () => "controlar el sonido",
    approval: false
  },
  pc_set_volume: {
    description: "Pone el volumen del sistema en un porcentaje (0 a 100).",
    input: z.object({ level: z.number().int().min(0).max(100) }),
    label: (input: { level?: number }) =>
      `poner el volumen en ${input.level ?? ""}%`,
    approval: false
  },
  pc_system_info: {
    description:
      "Estado del computador: batería, memoria, procesador, disco, red, tiempo encendido y la hora local.",
    input: z.object({}),
    label: () => "revisar el equipo",
    approval: false
  },
  pc_clipboard_read: {
    description: "Lee el texto que está copiado en el portapapeles.",
    input: z.object({}),
    label: () => "leer el portapapeles",
    approval: false
  },
  pc_clipboard_write: {
    description: "Copia un texto al portapapeles para que la persona lo pegue.",
    input: z.object({ text: z.string().max(20_000) }),
    label: () => "copiar al portapapeles",
    approval: false
  },
  pc_screenshot: {
    description:
      "Toma una captura de la pantalla principal y la guarda en Imágenes/May-O. Devuelve la ruta.",
    input: z.object({}),
    label: () => "tomar una captura",
    approval: false
  },
  pc_look: {
    description:
      "Mira la pantalla: toma una captura del monitor principal y te la muestra. Úsala cuando pregunten por lo que tienen abierto o por un error que ven. La imagen no se guarda en sus archivos.",
    input: z.object({}),
    label: () => "ver tu pantalla",
    approval: true
  },
  pc_timer: {
    description:
      "Pone un temporizador: al terminar, May-O avisa en voz alta y con una notificación.",
    input: z.object({
      seconds: z
        .number()
        .int()
        .min(1)
        .max(24 * 3600),
      label: z.string().max(120).optional()
    }),
    label: () => "poner un temporizador",
    approval: false
  },
  pc_reminder: {
    description:
      "Programa un recordatorio para una fecha y hora (ISO 8601, hora local). May-O lo dice en voz alta y lo notifica.",
    input: z.object({
      at: z.string().max(40),
      text: z.string().min(1).max(200)
    }),
    label: () => "programar un recordatorio",
    approval: false
  },
  pc_list_reminders: {
    description: "Lista los temporizadores y recordatorios pendientes.",
    input: z.object({}),
    label: () => "revisar los recordatorios",
    approval: false
  },
  pc_lock: {
    description: "Bloquea la sesión del equipo.",
    input: z.object({}),
    label: () => "bloquear el equipo",
    approval: true
  },
  pc_known_folders: {
    description:
      "Las rutas reales de las carpetas de la persona (Escritorio, Documentos, Descargas, Imágenes, Música, Videos), con OneDrive si Windows las movió.",
    input: z.object({}),
    label: () => "revisar tus carpetas",
    approval: false
  },
  pc_windows: {
    description:
      "Lista las ventanas abiertas (app y título). Úsala antes de traer una al frente o de escribir en ella.",
    input: z.object({}),
    label: () => "revisar las ventanas abiertas",
    approval: false
  },
  pc_focus_window: {
    description:
      "Trae al frente una ventana abierta por el nombre de su app o parte de su título (p. ej. «Bloc de notas», «chrome», «Excel»).",
    input: z.object({ name: z.string().min(1).max(80) }),
    label: (input: { name?: string }) =>
      `traer al frente ${input.name ?? "una ventana"}`,
    approval: false
  },
  pc_close_window: {
    description:
      "Cierra una ventana abierta (como darle a la X: si hay algo sin guardar, la app pregunta). Por el nombre de su app o parte del título.",
    input: z.object({ name: z.string().min(1).max(80) }),
    label: (input: { name?: string }) =>
      `cerrar ${input.name ?? "una ventana"}`,
    approval: true
  },
  pc_show_desktop: {
    description: "Minimiza todo y muestra el escritorio (o lo restaura).",
    input: z.object({}),
    label: () => "mostrar el escritorio",
    approval: false
  },
  pc_type_text: {
    description:
      "Escribe un texto en la ventana que está al frente, como si lo tecleara la persona. Antes trae al frente la app correcta (pc_focus_window). Los saltos de línea son Enter.",
    input: z.object({ text: z.string().min(1).max(2000) }),
    label: () => "escribir un texto",
    approval: false
  },
  pc_press_keys: {
    description:
      "Pulsa un atajo de teclado en la ventana que está al frente: «ctrl+s», «ctrl+shift+t», «alt+tab», «enter», «esc», «f5», «ctrl+c»… Teclas: letras, números, f1-f12, enter, tab, esc, backspace, delete, home, end, pageup, pagedown, up, down, left, right, space; modificadores ctrl, shift, alt.",
    input: z.object({
      keys: z
        .string()
        .min(1)
        .max(40)
        .regex(/^[a-z0-9+ ]+$/i),
      times: z.number().int().min(1).max(20).optional()
    }),
    label: (input: { keys?: string }) => `pulsar ${input.keys ?? "teclas"}`,
    approval: false
  },
  pc_brightness: {
    description:
      "Pone el brillo de la pantalla del portátil en un porcentaje (no funciona con monitores externos).",
    input: z.object({ level: z.number().int().min(0).max(100) }),
    label: (input: { level?: number }) =>
      `poner el brillo en ${input.level ?? ""}%`,
    approval: false
  },
  pc_open_settings: {
    description:
      "Abre una página de Configuración del sistema: wifi, bluetooth, pantalla, sonido, notificaciones, energía, actualizaciones, apps, privacidad, red, fondo, idioma, fecha, impresoras, almacenamiento, mouse, teclado.",
    input: z.object({ page: settingsPage }),
    label: (input: { page?: string }) =>
      `abrir la configuración de ${input.page ?? "el sistema"}`,
    approval: false
  },
  pc_power: {
    description:
      "Suspende, reinicia, apaga o cierra la sesión del equipo. Siempre pide permiso; en Windows reiniciar y apagar esperan 10 segundos.",
    input: z.object({
      action: z.enum(["sleep", "restart", "shutdown", "signout"])
    }),
    label: (input: { action?: string }) =>
      POWER_LABELS[input.action ?? ""] ?? "apagar el equipo",
    approval: true
  },
  pc_empty_recycle_bin: {
    description: "Vacía la Papelera de reciclaje (no se puede deshacer).",
    input: z.object({}),
    label: () => "vaciar la Papelera",
    approval: true
  },
  pc_notify: {
    description:
      "Muestra una notificación del sistema (para dejar algo escrito a la vista: un dato, un número, un enlace).",
    input: z.object({
      title: z.string().min(1).max(80),
      body: z.string().max(300)
    }),
    label: () => "mostrar una notificación",
    approval: false
  },

  // --- El navegador de Mayo o el Chrome de la persona (electron/browser/) -----
  browser_navigate: {
    description:
      "Abre una página en el navegador de Mayo (una ventana propia que Mayo puede leer y manejar; guarda las sesiones) o, si está conectado (browser_connect), en el Chrome de la persona. `url` para ir a una dirección o `query` para buscar en internet (DuckDuckGo). `newTab` abre otra ventana. En Chrome nunca cambia una pestaña de la persona: abre una nueva. Devuelve la página leída.",
    input: z.object({
      url: z.string().max(2000).optional(),
      query: z.string().max(300).optional(),
      newTab: z.boolean().optional()
    }),
    label: (input: { url?: string; query?: string }) =>
      input.query ? `buscar «${input.query}»` : `abrir ${hostOf(input.url)}`,
    approval: false
  },
  browser_snapshot: {
    description:
      "Lee la página abierta en el navegador de Mayo: título, dirección, texto visible y los elementos con los que se puede interactuar, numerados ([3] button «Buscar»). Usa esos números en browser_click y browser_type.",
    input: z.object({}),
    label: () => "leer la página",
    approval: false
  },
  browser_click: {
    description:
      "Hace clic en un elemento de la página por su número (de browser_snapshot). Devuelve la página después del clic. Si el botón compra, paga, envía o borra algo, la herramienta lo rechaza: confirma con la persona y vuelve a llamar con `confirm: true`.",
    input: z.object({
      ref: z.number().int().min(1),
      /** El texto del elemento (para decir en voz alta en qué hace clic). */
      name: z.string().max(80).optional(),
      confirm: z.boolean().optional()
    }),
    label: (input: { ref?: number; name?: string }) =>
      input.name ? `hacer clic en «${input.name}»` : "hacer clic en la página",
    approval: (input: { confirm?: boolean }) => input.confirm === true
  },
  browser_click_point: {
    description:
      "Hace clic en un punto de la última captura (browser_screenshot), en píxeles de esa imagen: para lo que no tiene número (mapas, gráficos, juegos, lienzos). Si tiene número, usa browser_click. Pagar, enviar o borrar pide `confirm: true` como browser_click.",
    input: z.object({
      x: z.number().min(0).max(10_000),
      y: z.number().min(0).max(10_000),
      /** Lo que hay en ese punto (para decir en voz alta en qué hace clic). */
      name: z.string().max(80).optional(),
      confirm: z.boolean().optional()
    }),
    label: (input: { name?: string }) =>
      input.name ? `hacer clic en «${input.name}»` : "hacer clic en la página",
    approval: (input: { confirm?: boolean }) => input.confirm === true
  },
  browser_type: {
    description:
      "Escribe en un campo de la página por su número (de browser_snapshot). `submit` pulsa Enter al final. No escribe contraseñas ni datos de tarjetas.",
    input: z.object({
      ref: z.number().int().min(1),
      text: z.string().max(5000),
      submit: z.boolean().optional()
    }),
    label: () => "escribir en la página",
    approval: false
  },
  browser_scroll: {
    description: "Desplaza la página del navegador de Mayo.",
    input: z.object({ direction: z.enum(["up", "down", "top", "bottom"]) }),
    label: () => "desplazar la página",
    approval: false
  },
  browser_back: {
    description: "Vuelve a la página anterior en el navegador de Mayo.",
    input: z.object({}),
    label: () => "volver atrás",
    approval: false
  },
  browser_tabs: {
    description:
      "Lista las ventanas (pestañas) abiertas del navegador de Mayo con su número.",
    input: z.object({}),
    label: () => "revisar las pestañas",
    approval: false
  },
  browser_switch_tab: {
    description: "Pasa a otra pestaña del navegador de Mayo por su número.",
    input: z.object({ index: z.number().int().min(1).max(50) }),
    label: () => "cambiar de pestaña",
    approval: false
  },
  browser_close_tab: {
    description:
      "Cierra una pestaña (sin número: la actual). En Chrome solo las que abrió Mayo.",
    input: z.object({ index: z.number().int().min(1).max(50).optional() }),
    label: () => "cerrar la pestaña",
    approval: false
  },
  browser_screenshot: {
    description:
      "Mira la página como imagen (para lo que el texto no muestra: gráficos, diseño, mapas, captchas). Con `marks` (por defecto) cada elemento lleva dibujado su número de browser_snapshot para usarlo en browser_click; sin marcas, para ver la página tal cual o usar browser_click_point.",
    input: z.object({ marks: z.boolean().optional() }),
    label: () => "mirar la página",
    approval: false
  },
  browser_wait: {
    description:
      "Espera unos segundos a que la página termine de cargar o de cambiar, y la vuelve a leer.",
    input: z.object({ seconds: z.number().min(1).max(10) }),
    label: () => "esperar a la página",
    approval: false
  },
  browser_console: {
    description:
      "Lo que la página escribió en su consola (errores de JavaScript, avisos, logs, recursos que fallaron) desde que Mayo la está mirando. Para entender por qué una página no funciona. `clear` la vacía después de leerla.",
    input: z.object({
      errorsOnly: z.boolean().optional(),
      clear: z.boolean().optional()
    }),
    label: () => "revisar la consola de la página",
    approval: false
  },
  browser_dialog: {
    description:
      "Responde el diálogo que la página tiene abierto (confirm, prompt, «¿salir de la página?»): `accept` true = Aceptar, false = Cancelar; `text` es la respuesta de un prompt. Los avisos (alert) se aceptan solos. Si el diálogo paga, envía o borra algo, pide `confirm: true` como browser_click.",
    input: z.object({
      accept: z.boolean(),
      text: z.string().max(500).optional(),
      confirm: z.boolean().optional()
    }),
    label: (input: { accept?: boolean }) =>
      input.accept ? "aceptar el diálogo de la página" : "cancelar el diálogo",
    approval: (input: { confirm?: boolean }) => input.confirm === true
  },
  browser_connect: {
    description:
      "Elige en qué navegador trabajan las herramientas browser_*: `mayo` (el navegador de Mayo, por defecto) o `chrome` (el Chrome, Edge o Brave de la persona, con sus sesiones abiertas). Para `chrome` la persona tiene que haber activado chrome://inspect/#remote-debugging y aceptar el aviso de Chrome. Úsalo solo si la persona lo pide o si hace falta una sesión que solo tiene en su Chrome.",
    input: z.object({ browser: z.enum(["mayo", "chrome"]) }),
    label: (input: { browser?: string }) =>
      input.browser === "chrome"
        ? "conectarme a tu Chrome"
        : "volver al navegador de Mayo",
    approval: (input: { browser?: string }) => input.browser === "chrome"
  }
} as const

export type DesktopToolName = keyof typeof DESKTOP_TOOLS

export function isDesktopToolName(name: string): name is DesktopToolName {
  return Object.hasOwn(DESKTOP_TOOLS, name)
}

/** "Abriendo Spotify" para el HUD y la confirmación por voz. */
export function desktopToolLabel(name: string, input: unknown): string {
  if (!isDesktopToolName(name)) return name
  const label = DESKTOP_TOOLS[name].label as (
    input: Record<string, unknown>
  ) => string
  return label((input ?? {}) as Record<string, unknown>)
}
