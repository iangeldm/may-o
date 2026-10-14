import {
  type Buttons,
  type Channel,
  type ChannelHandlers,
  type Inbound,
  type Press,
  logError,
  split as splitText
} from "./channel"
import { COMMANDS } from "./core"
import { setMeta } from "./links"

/*
 * Lo poco que usamos de la API de bots de Telegram, con fetch (sin
 * librerías): long polling con getUpdates (no hace falta HTTPS ni IP
 * pública), mensajes, botones, ediciones y archivos.
 * https://core.telegram.org/bots/api
 */

export interface TgUser {
  id: number
  first_name: string
  username?: string
}

export interface TgMessage {
  message_id: number
  chat: { id: number; type: string }
  from?: TgUser
  text?: string
  caption?: string
  voice?: { file_id: string; mime_type?: string; file_size?: number }
  audio?: { file_id: string; mime_type?: string; file_name?: string }
  photo?: { file_id: string; file_size?: number; width: number }[]
  document?: {
    file_id: string
    file_name?: string
    mime_type?: string
    file_size?: number
  }
}

export interface TgCallback {
  id: string
  from: TgUser
  message?: TgMessage
  data?: string
}

export interface TgUpdate {
  update_id: number
  message?: TgMessage
  callback_query?: TgCallback
}

export type { Buttons } from "./channel"

/** El tope de Telegram es 4096; dejamos margen. */
export const MAX_TEXT = 4000

export class TelegramBot {
  constructor(
    private readonly token: string,
    private readonly apiBase = "https://api.telegram.org"
  ) {}

  async call<T>(method: string, params: Record<string, unknown> = {}) {
    const response = await fetch(`${this.apiBase}/bot${this.token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(method === "getUpdates" ? 60_000 : 30_000)
    })
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean
      result?: T
      description?: string
    }
    if (!data.ok) {
      // El token nunca va en el error.
      throw new Error(
        `Telegram (${method}): ${data.description ?? response.status}`
      )
    }
    return data.result as T
  }

  getMe() {
    return this.call<TgUser & { username: string }>("getMe")
  }

  getUpdates(offset: number, timeout = 25) {
    return this.call<TgUpdate[]>("getUpdates", {
      offset,
      timeout,
      allowed_updates: ["message", "callback_query"]
    })
  }

  /** Un texto largo va en varios mensajes; devuelve el id del último. */
  async send(chatId: number, text: string, buttons?: Buttons) {
    const pieces = split(text || "…")
    let last = 0
    for (const [index, piece] of pieces.entries()) {
      const sent = await this.call<TgMessage>("sendMessage", {
        chat_id: chatId,
        text: piece,
        link_preview_options: { is_disabled: true },
        ...(buttons &&
          index === pieces.length - 1 && {
            reply_markup: keyboard(buttons)
          })
      })
      last = sent.message_id
    }
    return last
  }

  edit(chatId: number, messageId: number, text: string, buttons?: Buttons) {
    return this.call("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: split(text || "…")[0],
      link_preview_options: { is_disabled: true },
      ...(buttons ? { reply_markup: keyboard(buttons) } : {})
    }).catch(() => undefined) // "message is not modified" no es un error.
  }

  answer(callbackId: string, text?: string) {
    return this.call("answerCallbackQuery", {
      callback_query_id: callbackId,
      ...(text && { text })
    }).catch(() => undefined)
  }

  typing(chatId: number) {
    return this.call("sendChatAction", {
      chat_id: chatId,
      action: "typing"
    }).catch(() => undefined)
  }

  setCommands(commands: { command: string; description: string }[]) {
    return this.call("setMyCommands", { commands }).catch(() => undefined)
  }

  /** Descarga un archivo (hasta 20 MB, el tope de los bots). */
  async download(fileId: string): Promise<{ data: Buffer; path: string }> {
    const file = await this.call<{ file_path: string; file_size?: number }>(
      "getFile",
      { file_id: fileId }
    )
    const response = await fetch(
      `${this.apiBase}/file/bot${this.token}/${file.file_path}`,
      { signal: AbortSignal.timeout(60_000) }
    )
    if (!response.ok) throw new Error("No pude bajar el archivo de Telegram.")
    return {
      data: Buffer.from(await response.arrayBuffer()),
      path: file.file_path
    }
  }
}

function keyboard(buttons: Buttons) {
  return {
    inline_keyboard: buttons.map((row) =>
      row.map((button) => ({ text: button.text, callback_data: button.data }))
    )
  }
}

/** Corta en trozos de hasta MAX_TEXT, mejor en un salto de línea. */
export function split(text: string, max = MAX_TEXT): string[] {
  return splitText(text, max)
}

/**
 * Telegram como canal del gateway: long polling con getUpdates (sin URL
 * pública), botones en línea, ediciones (progreso) y archivos.
 */
export class TelegramChannel implements Channel {
  readonly id = "telegram" as const
  readonly label = "Telegram"
  readonly maxButtons = 100
  readonly pairHint = "/start CODIGO"
  readonly replyToStrangers = true
  private offset = 0
  private stopped = false

  constructor(readonly bot: TelegramBot) {}

  async start(handlers: ChannelHandlers) {
    const me = await this.bot.getMe()
    setMeta("telegramBot", me.username)
    await this.bot.setCommands(COMMANDS)
    void this.poll(handlers)
    return { name: `@${me.username}` }
  }

  stop() {
    this.stopped = true
  }

  private async poll(handlers: ChannelHandlers) {
    while (!this.stopped) {
      try {
        const updates = await this.bot.getUpdates(this.offset)
        for (const update of updates) {
          this.offset = update.update_id + 1
          // Cada actualización por su lado: un turno largo no frena a los demás.
          void this.dispatch(
            handlers,
            update.message,
            update.callback_query
          ).catch((error) => logError("telegram", error))
        }
      } catch (error) {
        if (this.stopped) return
        logError("telegram", error)
        await new Promise((resolve) => setTimeout(resolve, 3000))
      }
    }
  }

  /** Una actualización de Telegram, traducida. */
  async dispatch(
    handlers: ChannelHandlers,
    message?: TgMessage,
    callback?: TgCallback
  ) {
    if (callback) {
      const press = this.toPress(callback)
      if (!press) return this.bot.answer(callback.id)
      return handlers.press(press)
    }
    if (message?.from) return handlers.message(this.toInbound(message))
  }

  toInbound(message: TgMessage): Inbound {
    const from = message.from!
    const voice = message.voice ?? message.audio
    const attachment = message.document ?? message.photo?.at(-1)
    return {
      senderId: String(from.id),
      chatId: String(message.chat.id),
      senderName: from.username ? `@${from.username}` : from.first_name,
      private: message.chat.type === "private",
      text: message.text ?? message.caption ?? "",
      voice: voice
        ? {
            name: "nota.ogg",
            download: async () => (await this.bot.download(voice.file_id)).data
          }
        : undefined,
      files: attachment
        ? [
            {
              name: message.document?.file_name ?? "",
              download: async () =>
                (await this.bot.download(attachment.file_id)).data
            }
          ]
        : undefined
    }
  }

  private toPress(callback: TgCallback): Press | null {
    const chatId = callback.message?.chat.id
    if (!chatId || !callback.data) return null
    return {
      senderId: String(callback.from.id),
      chatId: String(chatId),
      messageId: String(callback.message!.message_id),
      data: callback.data,
      ack: (text) => this.bot.answer(callback.id, text)
    }
  }

  async send(chatId: string, text: string, buttons?: Buttons) {
    return String(await this.bot.send(Number(chatId), text, buttons))
  }

  edit(chatId: string, messageId: string, text: string) {
    return this.bot.edit(Number(chatId), Number(messageId), text)
  }

  typing(chatId: string) {
    return this.bot.typing(Number(chatId))
  }
}
