import type { ProviderId } from "./libs/providers"

export type { ProviderId }

export type Effort = "low" | "medium" | "high"

/** Un proveedor conectado. Nunca trae la clave: solo sus últimos 4 caracteres. */
export interface ConnectedProvider {
  id: ProviderId
  keyHint: string
  baseUrl: string | null
}

/** El perfil que ve la interfaz. Nunca trae claves. */
export interface Profile {
  id: string
  email: string
  fullName: string
  /** Sin "@" y en minúsculas; `null` si aún no eligió. */
  username: string | null
  /** Cómo quiere que la IA le llame. */
  nickname: string
  occupation: string
  about: string
  systemPrompt: string
  defaultModel: string
  defaultEffort: Effort
  showPaidModels: boolean
  providers: ConnectedProvider[]
}

/** Credenciales con la clave completa. Solo servidor. */
export interface ProviderCredential {
  provider: ProviderId
  apiKey: string
  baseUrl: string | null
}

/** Lo que devuelve una action a su formulario. */
export interface ActionResult {
  error?: string
  warning?: string
  message?: string
  info?: string
  /** Lo escrito, para rellenar el formulario tras un error (nunca la contraseña). */
  fields?: Record<string, string>
}

export interface ModelOption {
  id: string
  name: string
}

export interface ModelUsage {
  model: string
  answers: number
  inputTokens: number
  outputTokens: number
  reasoningTokens: number
  /** En dólares; `null` si el proveedor no informó el precio. */
  cost: number | null
  lastUsedAt: string | null
}

export interface SentFile {
  chatId: string
  chatTitle: string
  filename: string
  mediaType: string
  /** URL firmada (vence en 1 hora). */
  url: string
  createdAt: string
}

export type SettingsTab =
  "general" | "personalization" | "providers" | "usage" | "data" | "account"
