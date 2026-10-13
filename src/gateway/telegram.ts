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

export type Buttons = { text: string; data: string }[][]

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
