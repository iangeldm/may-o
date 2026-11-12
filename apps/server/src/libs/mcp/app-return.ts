import { ENV } from "@/config/env"

/*
 * Copia de may-o-desktop/src/libs/mcp/app-return.ts. El servicio del conector
 * vuelve al servidor (/api/mcp/oauth/callback), que no tiene la sesión de
 * nadie: por eso el `state` lleva adónde volver, y el servidor solo reenvía el
 * código a ese cliente, que lo termina en POST /api/mcp/oauth/finish con su
 * token.
 *
 * state: "app.<uuid>.<dirección de vuelta en base64url>"
 */

const PREFIX = "app."

/** El cliente dice adónde volver con este encabezado (p. ej. "mayo://mcp-oauth"). */
export const APP_RETURN_HEADER = "x-app-return"

/*
 * Los esquemas de la app nativa; la web y el escritorio vuelven a su origen.
 * `exp:`/`exps:` (Expo Go) solo en desarrollo: abren el proyecto de cualquier
 * host, así que en producción un enlace con `returnTo=exp://otro-host/…` le
 * daría la sesión de quien entra con Google a ese proyecto.
 */
const APP_SCHEMES =
  ENV.NODE_ENV === "production" || ENV.VERCEL
    ? ["mayo:"]
    : ["mayo:", "exp:", "exps:"]

/** Una dirección de vuelta segura (de la app o de un origen permitido), o `null`. */
export function safeAppReturn(value: string | null | undefined): string | null {
  if (!value || value.length > 300) return null
  try {
    const url = new URL(value)
    if (APP_SCHEMES.includes(url.protocol)) return value
    return ENV.ALLOWED_ORIGINS.includes(url.origin) ? value : null
  } catch {
    return null
  }
}

/** El `state` de un inicio de sesión que vuelve a `returnTo`. */
export function appState(returnTo: string): string {
  const encoded = Buffer.from(returnTo).toString("base64url")
  return `${PREFIX}${crypto.randomUUID()}.${encoded}`
}

/** Adónde vuelve un `state`; `null` si no lo dice. */
export function appReturnOfState(state: string): string | null {
  if (!state.startsWith(PREFIX)) return null
  const encoded = state.split(".")[2]
  if (!encoded) return null
  return safeAppReturn(Buffer.from(encoded, "base64url").toString())
}
