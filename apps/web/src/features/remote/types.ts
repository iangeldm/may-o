/*
 * Tu servidor: un `mayo serve` propio (en un VPS o en otro equipo). La web
 * habla con él directo desde el navegador con la dirección y el token que
 * guardaste aquí. Mismos tipos que en el escritorio y el teléfono.
 */

export type RemoteMode = "manual" | "auto" | "plan"

/** Lo que se guarda en este navegador. */
export interface RemoteCredential {
  url: string
  token: string
  name: string
}

/** GET /v1/me de `mayo serve`. */
export interface RemoteMe {
  id: string
  name: string
  role: "admin" | "user"
  settings: { model?: string; auxModel?: string; mode?: RemoteMode }
}

/** Cómo está la conexión: la versión del servidor y quién eres en él. */
export type RemoteStatus =
  { ok: true; version: string; me: RemoteMe } | { ok: false; error: string }

/** Una conversación del servidor (GET /v1/threads). */
export interface RemoteThread {
  id: string
  title: string
  permissionMode: RemoteMode
  updatedAt: string
}

/** POST /v1/telegram/pair: el código y el enlace para el QR. */
export interface TelegramPairing {
  code: string
  expiresAt: string
  bot: string | null
  link: string | null
}

/** GET /v1/telegram: el bot del servidor y tus chats de Telegram unidos. */
export interface TelegramStatus {
  bot: string | null
  linked: { name: string; home: boolean; linkedAt: string }[]
}
