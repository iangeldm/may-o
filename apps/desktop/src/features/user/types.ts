import type { ExtensionsScope } from "@/features/plugins"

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

/** Lo sumado de Work del escritorio (Uso → May-O Work). */
export type WorkUsage = Omit<ModelUsage, "model">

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
  "models",
  "usage",
  "data",
  "desktop",
  "assistant",
  "remote",
  "skills",
  "connectors",
  "extensions"
] as const

export type SettingsTab = (typeof SETTINGS_TABS)[number]

/** En Habilidades, Conectores y Extensiones: lo tuyo o descubrir. */
export type SettingsScope = ExtensionsScope

/** Configuración abierta: la sección (`null` = cerrada) y, en el marketplace, Mías o Descubrir. */
export interface SettingsView {
  tab: SettingsTab | null
  scope: SettingsScope
}
