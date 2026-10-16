import { log } from "../logs"

/*
 * Lo común a todos los canales de `mayo gateway` (como los adaptadores de
 * Hermes, gateway/platforms/): cada plataforma traduce lo suyo a estos
 * mensajes y el núcleo (core.ts) hace lo demás: emparejar, correr el turno,
 * permisos, preguntas, comandos y trabajos programados.
 *
 * Un canal sabe recibir (texto, archivos, notas de voz), mandar texto y, si
 * puede, botones. Sin botones (correo) o con pocos (WhatsApp, 3 por mensaje),
 * el núcleo pregunta con texto: «responde sí, siempre o no» o un número.
 */

export type ChannelId = "telegram" | "whatsapp" | "discord" | "slack" | "email"

export const CHANNEL_IDS: ChannelId[] = [
  "telegram",
  "whatsapp",
  "discord",
  "slack",
  "email"
]

export const CHANNEL_LABELS: Record<ChannelId, string> = {
  telegram: "Telegram",
  whatsapp: "WhatsApp",
  discord: "Discord",
  slack: "Slack",
  email: "Correo"
}

export function isChannelId(value: string): value is ChannelId {
  return (CHANNEL_IDS as string[]).includes(value)
}

/** Filas de botones: `data` es lo que vuelve al pulsarlo. */
export type Buttons = { text: string; data: string }[][]

/** Un archivo que llegó (se baja solo si hace falta). */
export interface IncomingFile {
  name: string
  download: () => Promise<Buffer>
}

/** Un mensaje de alguien, ya traducido. */
export interface Inbound {
  /** Quién (id en la plataforma: Telegram, número de WhatsApp, correo…). */
  senderId: string
  /** Dónde se responde (chat, canal de DM, la dirección de correo). */
  chatId: string
  senderName: string
  /** Solo los chats privados cuentan (nada de grupos). */
  private: boolean
  text: string
  voice?: IncomingFile
  files?: IncomingFile[]
  /** Dónde buscar el código de emparejamiento (por defecto, el texto). */
  codeIn?: string[]
}

/** Alguien pulsó un botón. */
export interface Press {
  senderId: string
  chatId: string
  /** El mensaje del botón (para marcarlo), si la plataforma lo dice. */
  messageId?: string
  data: string
  /** Avisa a la plataforma que se recibió (con un texto corto, opcional). */
  ack: (text?: string) => Promise<unknown>
}

export interface ChannelHandlers {
  message: (message: Inbound) => Promise<unknown>
  press: (press: Press) => Promise<unknown>
}

export interface Channel {
  readonly id: ChannelId
  readonly label: string
  /**
   * Cuántos botones caben en un mensaje (0 = ninguno). Si una pregunta
   * necesita más, va con texto y números.
   */
  readonly maxButtons: number
  /** Cómo se escribe el código para unirse (lo que se le explica a quien no está unido). */
  readonly pairHint: string
  /** A quien no está unido: ¿se le contesta? (el correo nunca, para no rebotar spam). */
  readonly replyToStrangers: boolean
  /** Se conecta y empieza a recibir; devuelve el nombre de la cuenta (bot). */
  start: (handlers: ChannelHandlers) => Promise<{ name: string }>
  stop: () => void
  /** Manda un texto (largo: en varios); devuelve el id del último mensaje. */
  send: (chatId: string, text: string, buttons?: Buttons) => Promise<string>
  /** Cambia un mensaje ya mandado (sin esto, no hay mensaje de progreso). */
  edit?: (chatId: string, messageId: string, text: string) => Promise<unknown>
  /** «Escribiendo…». */
  typing?: (chatId: string) => Promise<unknown>
}

/** Corta en trozos de hasta `max`, mejor en un salto de línea. */
export function split(text: string, max: number): string[] {
  const pieces: string[] = []
  let rest = text
  while (rest.length > max) {
    const cut = rest.lastIndexOf("\n", max)
    const at = cut > max / 2 ? cut : max
    pieces.push(rest.slice(0, at))
    rest = rest.slice(at).replace(/^\n/, "")
  }
  pieces.push(rest)
  return pieces
}

/** Un nombre de archivo que se puede guardar. */
export function safeFileName(original: string) {
  return original.replace(/[^\w.\-áéíóúñÁÉÍÓÚÑ ]/g, "_").slice(-80) || "archivo"
}

/** Espera con un tope (reconexiones). */
export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms))

/** Un error de red sin el token adentro. */
export function logError(channel: string, error: unknown) {
  const text = `gateway (${channel}): ${(error as Error)?.message ?? String(error)}`
  process.stderr.write(`${text}\n`)
  log("gateway", "error", text)
}
