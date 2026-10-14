/*
 * La instancia remota: tu propio `mayo serve` (may-o-cli) en un VPS o en otro
 * equipo. Se habla con su agente desde Work y se une Telegram con un QR.
 */

export type {
  RemoteCredential,
  RemoteInstanceInput,
  RemoteInstanceSummary
} from "@/libs/remote-instance"

export type RemoteMode = "manual" | "auto" | "plan"

/** GET /v1/me de `mayo serve`. */
export interface RemoteMe {
  id: string
  name: string
  role: "admin" | "guest"
  settings: { model?: string; auxModel?: string; mode?: RemoteMode }
  keys: { provider: string; hint: string }[]
  shell: boolean
  localModels: boolean
}

/** Cómo está la conexión: versión del servidor y quién eres en él. */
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
