import {
  type Buttons,
  type Channel,
  type ChannelHandlers,
  logError,
  sleep,
  split
} from "./channel"
import { setMeta } from "./links"

/*
 * Discord con su Gateway (WebSocket, el global de Node 22) y la API REST,
 * sin librerías. Solo mensajes directos (DMs) al bot: el intent
 * DIRECT_MESSAGES no es privilegiado y en un DM el contenido llega sin pedir
 * MESSAGE_CONTENT. Botones = components; al pulsarlos se responde a la
 * interacción (tipo 6: «ya lo vi») y se edita el mensaje.
 * https://discord.com/developers/docs/events/gateway
 */

const MAX_TEXT = 2000
const INTENTS = 1 << 12 // DIRECT_MESSAGES
/** Cierres sin arreglo: token malo, intents no permitidos… */
const FATAL = new Set([4004, 4010, 4011, 4012, 4013, 4014])

export interface DiscordOptions {
  token: string
  /** REST con versión (https://discord.com/api/v10). */
  apiUrl: string
}

interface DiscordUser {
  id: string
  username: string
  global_name?: string | null
  bot?: boolean
}

interface DiscordMessage {
  id: string
  channel_id: string
  guild_id?: string
  author: DiscordUser
  content: string
  attachments?: {
    url: string
    filename: string
    content_type?: string
    size?: number
  }[]
  flags?: number
}

interface DiscordInteraction {
  id: string
  token: string
  type: number
  channel_id?: string
  user?: DiscordUser
  member?: { user: DiscordUser }
  message?: { id: string }
  data?: { custom_id?: string }
}

export class DiscordChannel implements Channel {
  readonly id = "discord" as const
  readonly label = "Discord"
  readonly maxButtons = 25
  readonly pairHint = "el CODIGO por mensaje directo"
  readonly replyToStrangers = true
  private socket: WebSocket | null = null
  private heartbeat: NodeJS.Timeout | null = null
  private seq: number | null = null
  private sessionId = ""
  private resumeUrl = ""
  private gatewayUrl = ""
  private stopped = false
  private acked = true
  private me: DiscordUser | null = null

  constructor(private readonly options: DiscordOptions) {}

  async start(handlers: ChannelHandlers) {
    this.me = await this.rest<DiscordUser>("GET", "/users/@me")
    setMeta("discordBot", this.me.username)
    setMeta("discordBotId", this.me.id)
    const gateway = await this.rest<{ url: string }>("GET", "/gateway/bot")
    this.gatewayUrl = gateway.url
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Discord no respondió (READY).")),
        30_000
      )
      let settled = false
      this.connect(handlers, false, (error) => {
        if (settled) {
          if (error) logError("discord", error)
          return
        }
        settled = true
        clearTimeout(timer)
        if (error) reject(error)
        else resolve()
      })
    })
    return { name: this.me.username }
  }

  stop() {
    this.stopped = true
    if (this.heartbeat) clearInterval(this.heartbeat)
    this.socket?.close(1000)
  }

  private connect(
    handlers: ChannelHandlers,
    resume: boolean,
    ready?: (error?: Error) => void
  ) {
    const base = resume && this.resumeUrl ? this.resumeUrl : this.gatewayUrl
    const socket = new WebSocket(
      `${base.replace(/\/+$/, "")}/?v=10&encoding=json`
    )
    this.socket = socket
    const sendOp = (op: number, d: unknown) =>
      socket.readyState === WebSocket.OPEN &&
      socket.send(JSON.stringify({ op, d }))

    socket.addEventListener("message", (event) => {
      let packet: { op: number; d: unknown; s?: number | null; t?: string }
      try {
        packet = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (packet.s != null) this.seq = packet.s
      switch (packet.op) {
        case 10: {
          // Hello: latidos y presentarse (o retomar).
          const every = (packet.d as { heartbeat_interval: number })
            .heartbeat_interval
          if (this.heartbeat) clearInterval(this.heartbeat)
          this.acked = true
          this.heartbeat = setInterval(() => {
            if (!this.acked) {
              // Sin respuesta al latido anterior: conexión muerta.
              socket.close(4900)
              return
            }
            this.acked = false
            sendOp(1, this.seq)
          }, every)
          if (resume && this.sessionId) {
            sendOp(6, {
              token: this.options.token,
              session_id: this.sessionId,
              seq: this.seq
            })
          } else {
            sendOp(2, {
              token: this.options.token,
              intents: INTENTS,
              properties: {
                os: process.platform,
                browser: "mayo",
                device: "mayo"
              }
            })
          }
          break
        }
        case 11:
          this.acked = true
          break
        case 1:
          sendOp(1, this.seq)
          break
        case 7:
          // Discord pide reconectar: se retoma la sesión.
          socket.close(4901)
          break
        case 9: {
          // Sesión inválida: si se puede, retomar; si no, de nuevo.
          if (!packet.d) {
            this.sessionId = ""
            this.seq = null
          }
          socket.close(4902)
          break
        }
        case 0:
          this.dispatch(handlers, packet.t ?? "", packet.d, ready)
          break
      }
    })

    socket.addEventListener("close", (event) => {
      if (this.heartbeat) clearInterval(this.heartbeat)
      this.heartbeat = null
      if (this.stopped) return
      if (FATAL.has(event.code)) {
        const error = new Error(
          `Discord cerró la conexión (${event.code}): revisa el token y los intents del bot.`
        )
        if (ready) ready(error)
        else logError("discord", error)
        return
      }
      // Reconectar (retomando la sesión si se puede).
      void sleep(1000 + Math.random() * 2000).then(() => {
        if (!this.stopped)
          this.connect(handlers, Boolean(this.sessionId), ready)
      })
    })
    socket.addEventListener("error", () => undefined)
  }

  private dispatch(
    handlers: ChannelHandlers,
    type: string,
    data: unknown,
    ready?: (error?: Error) => void
  ) {
    if (type === "READY") {
      const d = data as { session_id: string; resume_gateway_url?: string }
      this.sessionId = d.session_id
      this.resumeUrl = d.resume_gateway_url ?? ""
      ready?.()
      return
    }
    if (type === "RESUMED") {
      ready?.()
      return
    }
    if (type === "MESSAGE_CREATE") {
      const message = data as DiscordMessage
      // Solo DMs de personas (nada de servidores ni de bots, ni de sí mismo).
      if (message.guild_id || message.author.bot) return
      if (message.author.id === this.me?.id) return
      const attachments = message.attachments ?? []
      const voice = attachments.find(
        (item) =>
          ((message.flags ?? 0) & (1 << 13)) !== 0 ||
          (item.content_type ?? "").startsWith("audio/ogg")
      )
      const files = attachments.filter((item) => item !== voice)
      void handlers
        .message({
          senderId: message.author.id,
          chatId: message.channel_id,
          senderName: message.author.global_name ?? message.author.username,
          private: true,
          text: message.content ?? "",
          voice: voice
            ? { name: voice.filename, download: () => this.download(voice) }
            : undefined,
          files: files.length
            ? files.map((item) => ({
                name: item.filename,
                download: () => this.download(item)
              }))
            : undefined
        })
        .catch((error) => logError("discord", error))
      return
    }
    if (type === "INTERACTION_CREATE") {
      const interaction = data as DiscordInteraction
      const user = interaction.user ?? interaction.member?.user
      const customId = interaction.data?.custom_id
      if (interaction.type !== 3 || !user || !customId) return
      void handlers
        .press({
          senderId: user.id,
          chatId: interaction.channel_id ?? "",
          messageId: interaction.message?.id,
          data: customId,
          ack: (text) =>
            this.rest(
              "POST",
              `/interactions/${interaction.id}/${interaction.token}/callback`,
              text
                ? { type: 4, data: { content: text, flags: 64 } }
                : { type: 6 }
            ).catch((error) => logError("discord", error))
        })
        .catch((error) => logError("discord", error))
    }
  }

  private async download(file: { url: string; size?: number }) {
    if ((file.size ?? 0) > 50_000_000) {
      throw new Error("El archivo es muy grande (máximo 50 MB).")
    }
    const response = await fetch(file.url, {
      signal: AbortSignal.timeout(60_000)
    })
    if (!response.ok) throw new Error("No pude bajar el archivo de Discord.")
    return Buffer.from(await response.arrayBuffer())
  }

  async send(chatId: string, text: string, buttons?: Buttons) {
    const pieces = split(text || "…", MAX_TEXT)
    let last = ""
    for (const [index, piece] of pieces.entries()) {
      const sent = await this.rest<{ id: string }>(
        "POST",
        `/channels/${chatId}/messages`,
        {
          content: piece,
          allowed_mentions: { parse: [] },
          ...(buttons &&
            index === pieces.length - 1 && { components: components(buttons) })
        }
      )
      last = sent.id
    }
    return last
  }

  edit(chatId: string, messageId: string, text: string) {
    return this.rest("PATCH", `/channels/${chatId}/messages/${messageId}`, {
      content: split(text || "…", MAX_TEXT)[0],
      components: []
    }).catch(() => undefined)
  }

  typing(chatId: string) {
    return this.rest("POST", `/channels/${chatId}/typing`).catch(
      () => undefined
    )
  }

  private async rest<T = unknown>(
    method: string,
    pathname: string,
    body?: unknown,
    retry = true
  ): Promise<T> {
    const response = await fetch(
      `${this.options.apiUrl.replace(/\/+$/, "")}${pathname}`,
      {
        method,
        headers: {
          Authorization: `Bot ${this.options.token}`,
          "User-Agent":
            "DiscordBot (https://github.com/iangelmanuel/may-o-cli, 0.1)",
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000)
      }
    )
    if (response.status === 429 && retry) {
      const data = (await response.json().catch(() => ({}))) as {
        retry_after?: number
      }
      await sleep(Math.min(10, data.retry_after ?? 1) * 1000)
      return this.rest(method, pathname, body, false)
    }
    if (response.status === 204) return undefined as T
    const data = (await response.json().catch(() => ({}))) as T & {
      message?: string
    }
    if (!response.ok) {
      // El token nunca va en el error.
      throw new Error(
        `Discord (${method} ${pathname.split("/")[1]}): ${data.message ?? response.status}`
      )
    }
    return data
  }
}

/** Filas de botones de Discord: hasta 5 filas de 5. */
function components(buttons: Buttons) {
  const flat = buttons.flat()
  const rows: Buttons =
    buttons.every((row) => row.length <= 5) && buttons.length <= 5
      ? buttons
      : Array.from({ length: Math.ceil(flat.length / 5) }, (_, index) =>
          flat.slice(index * 5, index * 5 + 5)
        ).slice(0, 5)
  return rows.map((row) => ({
    type: 1,
    components: row.map((button) => ({
      type: 2,
      style: button.text === "No" ? 4 : button.text === "Sí" ? 3 : 2,
      label: button.text.slice(0, 80),
      custom_id: button.data.slice(0, 100)
    }))
  }))
}
