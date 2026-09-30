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

export const SETTINGS_TABS = [
  "general",
  "personalization",
  "providers",
  "usage",
  "data",
  "account",
  "skills",
  "connectors",
  "extensions"
] as const

export type SettingsTab = (typeof SETTINGS_TABS)[number]

/** En Habilidades, Conectores y Extensiones: lo tuyo o descubrir. */
export type SettingsScope = "mine" | "discover"

/** Configuración abierta: la sección (`null` = cerrada) y, en el marketplace, Mías o Descubrir. */
export interface SettingsView {
  tab: SettingsTab | null
  scope: SettingsScope
}
