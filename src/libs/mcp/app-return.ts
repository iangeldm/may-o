import { headers } from "next/headers"
import "server-only"
import { getBearerToken } from "@/libs/supabase/server"

/*
 * El inicio de sesión de un conector empezado desde la app (móvil o
 * escritorio). El servicio vuelve a la web, que no tiene la sesión de la app:
 * por eso el `state` lleva marcado que es de la app y adónde volver, y la web
 * solo reenvía el código a la app, que lo termina en /api/mcp/oauth/finish.
 *
 * state de la app: "app.<uuid>.<dirección de vuelta en base64url>"
 */

const PREFIX = "app."

/** La app dice adónde volver con este encabezado (p. ej. "mayo://mcp-oauth"). */
export const APP_RETURN_HEADER = "x-app-return"

// Solo los esquemas de la app: nada de redirigir a páginas de otros.
const APP_SCHEMES = ["mayo:", "exp:", "exps:"]

/** Una dirección de vuelta segura (de la app), o `null`. */
export function safeAppReturn(value: string | null): string | null {
  if (!value || value.length > 300) return null
  try {
    const url = new URL(value)
    return APP_SCHEMES.includes(url.protocol) ? value : null
  } catch {
    return null
  }
}

/** Si la petición viene de la app: adónde debe volver su inicio de sesión. */
export async function appReturnOfRequest(): Promise<string | null> {
  if (!(await getBearerToken())) return null
  return safeAppReturn((await headers()).get(APP_RETURN_HEADER))
}

/** El `state` de un inicio de sesión de la app. */
export function appState(returnTo: string): string {
  const encoded = Buffer.from(returnTo).toString("base64url")
  return `${PREFIX}${crypto.randomUUID()}.${encoded}`
}

/** Adónde vuelve un `state` de la app; `null` si es de la web. */
export function appReturnOfState(state: string): string | null {
  if (!state.startsWith(PREFIX)) return null
  const encoded = state.split(".")[2]
  if (!encoded) return null
  return safeAppReturn(Buffer.from(encoded, "base64url").toString())
}
