/** Las secciones de Configuración (las mismas de la web). */
export const SETTINGS_TABS = [
  "general",
  "personalization",
  "providers",
  "models",
  "usage",
  "data",
  "remote",
  "skills",
  "connectors",
  "extensions"
] as const

export type SettingsTab = (typeof SETTINGS_TABS)[number]
