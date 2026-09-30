import { SITE } from "@/config/site"
import { SETTINGS_TABS, type SettingsTab, type SettingsView } from "../types"

/*
 * Configuración se abre también desde una URL: /chat?settings=connectors&scope=mine
 * (+ &connected=Notion o &oauth_error=… al volver de iniciar sesión en un servicio).
 */

/** La dirección que abre Configuración en esa sección. */
export function settingsUrl(view: SettingsView) {
  const query = new URLSearchParams({
    settings: view.tab ?? "general",
    scope: view.scope
  })
  if (view.notice?.connected) query.set("connected", view.notice.connected)
  if (view.notice?.error) query.set("oauth_error", view.notice.error)
  return `${SITE.routes.chat}?${query}` as const
}

/** Lo que pide la URL, o Configuración cerrada si no pide nada válido. */
export function settingsFromParams(params: {
  get: (name: string) => string | null
}): SettingsView {
  const tab = SETTINGS_TABS.find((item) => item === params.get("settings"))
  const connected = params.get("connected") ?? undefined
  const error = params.get("oauth_error") ?? undefined

  return {
    tab: tab ?? null,
    scope: params.get("scope") === "discover" ? "discover" : "mine",
    notice: connected || error ? { connected, error } : undefined
  }
}

/** La sección pedida (para la página de Extensiones, que ahora vive aquí). */
export function isSettingsTab(value: string | undefined): value is SettingsTab {
  return SETTINGS_TABS.some((item) => item === value)
}
