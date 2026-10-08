import "server-only"
import { SITE } from "@/config/site"
import { getAccessToken } from "@/libs/session"
import { createApi, readApiUrl } from "./create-api"

/*
 * May-O Server desde el servidor de Next (actions, páginas, route handlers):
 * manda el token de la sesión guardada en las cookies (`@/libs/session`).
 */
export const api = createApi({
  baseUrl: `${readApiUrl()}/api`,
  getHeaders: async (): Promise<Record<string, string>> => {
    const token = await getAccessToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
  }
})

/**
 * Al iniciar sesión en un conector, el servidor reenvía el código a esta
 * dirección. En el escritorio el inicio de sesión va en el navegador del
 * sistema (Google no lo deja en una ventana de la app), así que vuelve por
 * `mayo://` y electron/main.ts lo pasa al route handler, que lo termina con la
 * sesión de la persona.
 */
export const OAUTH_RETURN = {
  headers: { "x-app-return": SITE.desktop.connectorReturn }
}

export { apiError } from "./create-api"
