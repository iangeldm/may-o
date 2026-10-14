import {
  type Buttons,
  type Channel,
  type ChannelHandlers,
  type IncomingFile,
  logError,
  sleep,
  split
} from "./channel"
import { setMeta } from "./links"

/*
 * Slack con Socket Mode (WebSocket, sin URL pública) y la Web API, sin
 * librerías. Solo mensajes directos a la app (`message.im`). Botones = Block
 * Kit (`actions`); cada sobre del socket se confirma enseguida con su
 * `envelope_id` (si no, Slack lo reintenta). Slack se queda con los mensajes
 * que empiezan con «/»: los comandos del gateway también van con «!»
 * (`!new`, `!status`).
 *
 * Hace falta: un token del bot (xoxb-, con chat:write, im:history,
 * files:read, users:read) y uno de la app (xapp-, con connections:write).
 * https://api.slack.com/apis/socket-mode
 */

const MAX_TEXT = 3500
const MAX_SECTION = 2900

export interface SlackOptions {
  token: string
  appToken: string
  /** Web API (https://slack.com/api). */
  apiUrl: string
}

interface SlackFile {
  name?: string
  mimetype?: string
  url_private_download?: string
  size?: number
}

interface SlackEnvelope {
  envelope_id?: string
  type: string
  reason?: string
  payload?: {
    event?: {
      type: string
      channel_type?: string
      subtype?: string
      bot_id?: string
      user?: string
      channel?: string
      text?: string
      files?: SlackFile[]
    }
    type?: string
    user?: { id: string; name?: string }
    channel?: { id: string }
    container?: { message_ts?: string; channel_id?: string }
    actions?: { action_id: string; value?: string }[]
  }
}

export class SlackChannel implements Channel {
  readonly id = "slack" as const
  readonly label = "Slack"
  readonly maxButtons = 25
  readonly pairHint = "el CODIGO por mensaje directo"
  readonly replyToStrangers = true
  private socket: WebSocket | null = null
  private stopped = false
  private botUserId = ""
  private readonly names = new Map<string, string>()

  constructor(private readonly options: SlackOptions) {}

  async start(handlers: ChannelHandlers) {
    const auth = await this.api<{
      user: string
      user_id: string
      team_id: string
      bot_id?: string
    }>("auth.test", {})
    this.botUserId = auth.user_id
    setMeta("slackBot", auth.user)
    setMeta("slackTeam", auth.team_id)
    if (auth.bot_id) {
      const info = await this.api<{ bot?: { app_id?: string } }>("bots.info", {
        bot: auth.bot_id
      }).catch(() => null)
      if (info?.bot?.app_id) setMeta("slackAppId", info.bot.app_id)
    }
    await this.connect(handlers)
    return { name: auth.user }
  }

  stop() {
    this.stopped = true
    this.socket?.close(1000)
  }

  /** Pide una URL de socket (con el token de la app) y se conecta. */
  private async connect(handlers: ChannelHandlers): Promise<void> {
    const { url } = await this.api<{ url: string }>(
      "apps.connections.open",
      {},
      this.options.appToken
    )
    await new Promise<void>((resolve, reject) => {
      const socket = new WebSocket(url)
      this.socket = socket
      let hello = false
      const timer = setTimeout(() => {
        if (!hello) reject(new Error("Slack no saludó por el socket."))
      }, 30_000)
      socket.addEventListener("message", (event) => {
        let envelope: SlackEnvelope
        try {
          envelope = JSON.parse(String(event.data))
        } catch {
          return
        }
        if (envelope.type === "hello") {
          hello = true
          clearTimeout(timer)
          resolve()
          return
        }
        if (envelope.type === "disconnect") {
          // Slack rota los sockets: se abre otro.
          socket.close(1000)
          return
        }
        if (envelope.envelope_id) {
          socket.send(JSON.stringify({ envelope_id: envelope.envelope_id }))
        }
        this.dispatch(handlers, envelope)
      })
      socket.addEventListener("close", () => {
        clearTimeout(timer)
        if (!hello) reject(new Error("Slack cerró el socket."))
        if (this.stopped || !hello) return
        void this.reconnect(handlers)
      })
      socket.addEventListener("error", () => undefined)
    })
  }

  private async reconnect(handlers: ChannelHandlers) {
    for (let attempt = 0; !this.stopped; attempt++) {
      await sleep(Math.min(30_000, 1000 * 2 ** attempt))
      try {
        await this.connect(handlers)
        return
      } catch (error) {
        logError("slack", error)
      }
    }
  }

  private dispatch(handlers: ChannelHandlers, envelope: SlackEnvelope) {
    const payload = envelope.payload
    if (envelope.type === "events_api" && payload?.event) {
      const event = payload.event
      if (
        event.type !== "message" ||
        event.channel_type !== "im" ||
        event.bot_id ||
        !event.user ||
        event.user === this.botUserId ||
        (event.subtype && event.subtype !== "file_share")
      ) {
        return
      }
      const user = event.user
      const files = event.files ?? []
      const voice = files.find((file) =>
        (file.mimetype ?? "").startsWith("audio/")
      )
      const others = files.filter((file) => file !== voice)
      void this.nameOf(user)
        .then((name) =>
          handlers.message({
            senderId: user,
            chatId: event.channel ?? "",
            senderName: name,
            private: true,
            text: event.text ?? "",
            voice: voice ? this.file(voice) : undefined,
            files: others.length
              ? others.map((file) => this.file(file))
              : undefined
          })
        )
        .catch((error) => logError("slack", error))
      return
    }
    if (envelope.type === "interactive" && payload?.type === "block_actions") {
      const action = payload.actions?.[0]
      const user = payload.user?.id
      const chatId = payload.channel?.id ?? payload.container?.channel_id
      if (!action || !user || !chatId) return
      void handlers
        .press({
          senderId: user,
          chatId,
          messageId: payload.container?.message_ts,
          data: action.value ?? action.action_id,
          // El sobre ya se confirmó; un aviso va como mensaje efímero.
          ack: async (text) =>
            text
              ? this.api("chat.postEphemeral", {
                  channel: chatId,
                  user,
                  text
                }).catch(() => undefined)
              : undefined
        })
        .catch((error) => logError("slack", error))
    }
  }

  private file(file: SlackFile): IncomingFile {
    return {
      name: file.name ?? "archivo",
      download: async () => {
        if (!file.url_private_download)
          throw new Error("Slack no dio el archivo.")
        if ((file.size ?? 0) > 50_000_000) {
          throw new Error("El archivo es muy grande (máximo 50 MB).")
        }
        const response = await fetch(file.url_private_download, {
          headers: { Authorization: `Bearer ${this.options.token}` },
          signal: AbortSignal.timeout(60_000)
        })
        if (!response.ok) throw new Error("No pude bajar el archivo de Slack.")
        return Buffer.from(await response.arrayBuffer())
      }
    }
  }

  private async nameOf(user: string) {
    const known = this.names.get(user)
    if (known) return known
    const info = await this.api<{
      user?: { name?: string; real_name?: string }
    }>("users.info", { user }).catch(() => null)
    const name = info?.user?.real_name || info?.user?.name || user
    this.names.set(user, name)
    return name
  }

  async send(chatId: string, text: string, buttons?: Buttons) {
    const max = buttons ? MAX_SECTION : MAX_TEXT
    const pieces = split(text || "…", max)
    let last = ""
    for (const [index, piece] of pieces.entries()) {
      const withButtons = buttons && index === pieces.length - 1
      const sent = await this.api<{ ts: string }>("chat.postMessage", {
        channel: chatId,
        text: piece,
        unfurl_links: false,
        ...(withButtons && {
          blocks: [
            { type: "section", text: { type: "plain_text", text: piece } },
            ...buttons.map((row, rowIndex) => ({
              type: "actions",
              block_id: `fila${rowIndex}`,
              elements: row.map((button) => ({
                type: "button",
                text: { type: "plain_text", text: button.text.slice(0, 75) },
                action_id: button.data.slice(0, 255),
                value: button.data,
                ...(button.text === "Sí" && { style: "primary" }),
                ...(button.text === "No" && { style: "danger" })
              }))
            }))
          ]
        })
      })
      last = sent.ts
    }
    return last
  }

  edit(chatId: string, messageId: string, text: string) {
    return this.api("chat.update", {
      channel: chatId,
      ts: messageId,
      text: split(text || "…", MAX_TEXT)[0],
      blocks: []
    }).catch(() => undefined)
  }

  private async api<T = unknown>(
    method: string,
    body: Record<string, unknown>,
    token = this.options.token
  ): Promise<T> {
    // Formulario: todos los métodos lo aceptan (JSON, solo los que escriben).
    const form = new URLSearchParams()
    for (const [key, value] of Object.entries(body)) {
      if (value === undefined) continue
      form.set(
        key,
        typeof value === "object" ? JSON.stringify(value) : String(value)
      )
    }
    const response = await fetch(
      `${this.options.apiUrl.replace(/\/+$/, "")}/${method}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: AbortSignal.timeout(30_000)
      }
    )
    const data = (await response.json().catch(() => ({}))) as T & {
      ok?: boolean
      error?: string
    }
    if (!data.ok) {
      // El token nunca va en el error.
      throw new Error(`Slack (${method}): ${data.error ?? response.status}`)
    }
    return data
  }
}
