/*
 * La instancia remota: tu propio `mayo serve` (may-o-cli) en un VPS o en otro
 * equipo. Mismos tipos que en el escritorio (may-o-desktop/src/features/remote).
 */

export type RemoteMode = "manual" | "auto" | "plan"

/** La instancia guardada en el teléfono (el token va cifrado en el llavero). */
export interface RemoteCredential {
  url: string
  token: string
  name: string
}

/** GET /v1/me de `mayo serve`. */
export interface RemoteMe {
  id: string
  name: string
  role: "admin" | "guest"
  settings: { model?: string; auxModel?: string; mode?: RemoteMode }
}

export type RemoteStatus =
  { ok: true; version: string; me: RemoteMe } | { ok: false; error: string }

export interface RemoteThread {
  id: string
  title: string
  permissionMode: RemoteMode
  updatedAt: string
}

export interface TelegramPairing {
  code: string
  expiresAt: string
  bot: string | null
  link: string | null
}

export interface TelegramStatus {
  bot: string | null
  linked: { name: string; home: boolean; linkedAt: string }[]
}
