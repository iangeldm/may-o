import { createHmac, timingSafeEqual } from "node:crypto"
import {
  type Buttons,
  type Channel,
  type ChannelHandlers,
  type IncomingFile,
  logError,
  split
} from "./channel"
import { setMeta, takeInbox } from "./links"

/*
 * WhatsApp con la Cloud API oficial de Meta (no Baileys: nada de sesiones
 * de WhatsApp Web ni riesgo de baneo). Meta manda cada mensaje por webhook a
 * `mayo serve` (POST /v1/whatsapp/webhook, firmado con X-Hub-Signature-256 =
 * HMAC-SHA256 del cuerpo con el secreto de la app); `serve` lo verifica y lo
 * deja en la bandeja de gateway.db, y este canal lo saca de ahí. Para
 * responder: POST /<phone-number-id>/messages con el token de acceso.
 *
 * Límites de WhatsApp: hasta 3 botones por mensaje (títulos de 20
 * caracteres), sin editar mensajes (no hay mensaje de progreso) y solo se
 * puede escribir dentro de las 24 h desde el último mensaje de la persona
 * (fuera de esa ventana Meta exige plantillas: un trabajo programado puede
 * no llegar).
 * https://developers.facebook.com/docs/whatsapp/cloud-api
 */

const MAX_TEXT = 4000

export interface WhatsAppOptions {
  token: string
  phoneNumberId: string
  /** Graph API con versión (https://graph.facebook.com/v23.0). */
  apiUrl: string
  /** El número para el enlace wa.me (opcional). */
  number?: string
  /** Cada cuánto se mira la bandeja (ms). */
  pollMs?: number
}

/** ¿La firma de Meta es de este cuerpo? (comparación en tiempo constante) */
export function verifyMetaSignature(
  raw: Buffer,
  header: string | undefined,
  appSecret: string
): boolean {
  const given = /^sha256=([a-f0-9]{64})$/i.exec(header ?? "")?.[1]
  if (!given) return false
  const expected = createHmac("sha256", appSecret).update(raw).digest()
  const received = Buffer.from(given, "hex")
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  )
}

interface WaMessage {
  from: string
  id: string
  type: string
  text?: { body: string }
  interactive?: {
    type: string
    button_reply?: { id: string; title: string }
    list_reply?: { id: string; title: string }
  }
  button?: { payload?: string; text?: string }
  image?: { id: string; caption?: string; mime_type?: string }
  video?: { id: string; caption?: string; mime_type?: string }
  document?: { id: string; caption?: string; filename?: string }
  audio?: { id: string; voice?: boolean; mime_type?: string }
}

interface WaPayload {
  object?: string
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string }
        contacts?: { wa_id: string; profile?: { name?: string } }[]
        messages?: WaMessage[]
      }
    }[]
  }[]
}

export class WhatsAppChannel implements Channel {
  readonly id = "whatsapp" as const
  readonly label = "WhatsApp"
  readonly maxButtons = 3
  readonly pairHint = "el CODIGO"
  readonly replyToStrangers = true
  private timer: NodeJS.Timeout | null = null
  private busy = false

  constructor(private readonly options: WhatsAppOptions) {}

  async start(handlers: ChannelHandlers) {
    // Que el token sirva antes de decir que está listo.
    const phone = await this.call<{ display_phone_number?: string }>(
      "GET",
      `${this.options.phoneNumberId}?fields=display_phone_number`
    )
    const number =
      this.options.number ??
      (phone.display_phone_number ?? "").replace(/\D/g, "")
    if (number) setMeta("whatsappNumber", number)
    this.timer = setInterval(
      () => void this.drain(handlers),
      this.options.pollMs ?? 1000
    )
    return { name: number ? `+${number}` : this.options.phoneNumberId }
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Lo que `serve` recibió (también lo usan las pruebas). */
  async drain(handlers: ChannelHandlers) {
    if (this.busy) return
    this.busy = true
    try {
      for (const payload of takeInbox("whatsapp")) {
        for (const task of this.translate(payload as WaPayload, handlers)) {
          // Cada mensaje por su lado: un turno largo no frena a los demás.
          void task().catch((error) => logError("whatsapp", error))
        }
      }
    } catch (error) {
      logError("whatsapp", error)
    } finally {
      this.busy = false
    }
  }

  private translate(payload: WaPayload, handlers: ChannelHandlers) {
    const tasks: (() => Promise<unknown>)[] = []
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value
        // Otro número de la misma app: no es nuestro.
        if (
          value?.metadata?.phone_number_id &&
          value.metadata.phone_number_id !== this.options.phoneNumberId
        ) {
          continue
        }
        for (const message of value?.messages ?? []) {
          const name =
            value?.contacts?.find((contact) => contact.wa_id === message.from)
              ?.profile?.name ?? `+${message.from}`
          const reply =
            message.interactive?.button_reply?.id ??
            message.interactive?.list_reply?.id ??
            message.button?.payload
          if (reply) {
            tasks.push(() =>
              handlers.press({
                senderId: message.from,
                chatId: message.from,
                data: reply,
                ack: async () => undefined
              })
            )
            continue
          }
          const media =
            message.image ?? message.video ?? message.document ?? null
          const files: IncomingFile[] = media
            ? [
                {
                  name:
                    message.document?.filename ??
                    `${message.type}.${extension(media as { mime_type?: string })}`,
                  download: () => this.download(media.id)
                }
              ]
            : message.audio && !message.audio.voice
              ? [
                  {
                    name: `audio.${extension(message.audio)}`,
                    download: () => this.download(message.audio!.id)
                  }
                ]
              : []
          tasks.push(() =>
            handlers.message({
              senderId: message.from,
              chatId: message.from,
              senderName: name,
              private: true,
              text:
                message.text?.body ??
                (media as { caption?: string } | null)?.caption ??
                "",
              voice: message.audio?.voice
                ? {
                    name: "nota.ogg",
                    download: () => this.download(message.audio!.id)
                  }
                : undefined,
              files: files.length ? files : undefined
            })
          )
        }
      }
    }
    return tasks
  }

  async send(chatId: string, text: string, buttons?: Buttons) {
    const pieces = split(text || "…", MAX_TEXT)
    const flat = buttons?.flat() ?? []
    let last = ""
    for (const [index, piece] of pieces.entries()) {
      const withButtons = flat.length > 0 && index === pieces.length - 1
      const body = withButtons
        ? {
            type: "interactive",
            interactive: {
              type: "button",
              body: { text: piece.slice(0, 1024) },
              action: {
                buttons: flat.slice(0, 3).map((button) => ({
                  type: "reply",
                  reply: { id: button.data, title: button.text.slice(0, 20) }
                }))
              }
            }
          }
        : { type: "text", text: { body: piece, preview_url: false } }
      const sent = await this.call<{ messages?: { id: string }[] }>(
        "POST",
        `${this.options.phoneNumberId}/messages`,
        {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: chatId,
          ...body
        }
      )
      last = sent.messages?.[0]?.id ?? last
    }
    return last
  }

  /** Un archivo: primero su URL (dura 5 minutos), luego los bytes. */
  private async download(mediaId: string): Promise<Buffer> {
    const media = await this.call<{ url: string; file_size?: number }>(
      "GET",
      mediaId
    )
    if ((media.file_size ?? 0) > 50_000_000) {
      throw new Error("El archivo es muy grande (máximo 50 MB).")
    }
    const response = await fetch(media.url, {
      headers: { Authorization: `Bearer ${this.options.token}` },
      signal: AbortSignal.timeout(60_000)
    })
    if (!response.ok) throw new Error("No pude bajar el archivo de WhatsApp.")
    return Buffer.from(await response.arrayBuffer())
  }

  private async call<T>(method: string, pathname: string, body?: unknown) {
    const response = await fetch(
      `${this.options.apiUrl.replace(/\/+$/, "")}/${pathname}`,
      {
        method,
        headers: {
          Authorization: `Bearer ${this.options.token}`,
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000)
      }
    )
    const data = (await response.json().catch(() => ({}))) as T & {
      error?: { message?: string }
    }
    if (!response.ok) {
      // El token nunca va en el error.
      throw new Error(`WhatsApp: ${data.error?.message ?? response.status}`)
    }
    return data
  }
}

function extension(media: { mime_type?: string }) {
  const sub = (media.mime_type ?? "").split("/")[1]?.split(";")[0]
  return sub ? sub.replace("jpeg", "jpg").replace("mpeg", "mp3") : "bin"
}
