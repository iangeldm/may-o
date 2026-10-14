import { freshAccessToken } from "@/libs/session-token"
import { readApiUrl } from "./create-api"

/*
 * May-O Server desde el navegador: los streams (chat, batalla, títulos y voz)
 * van directo al servidor con el token de la sesión. Lo demás pasa por las
 * server actions (`./server.ts`).
 */

const API_URL = readApiUrl()

// Las cookies que guarda `@/libs/session` y el navegador puede leer.
const ACCESS = "mayo-access"
const EXPIRES = "mayo-expires"

/** "/api/chat" → "https://may-o-server.vercel.app/api/chat". */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`
}

/** El token de la sesión (vacío sin sesión); si venció, se renueva. */
export async function apiHeaders(): Promise<Record<string, string>> {
  const expiresAt = Number(readCookie(EXPIRES) ?? 0)
  const current = readCookie(ACCESS)
  const token =
    current && expiresAt - 60 > Date.now() / 1000
      ? current
      : await freshAccessToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function readCookie(name: string): string | null {
  const match = document.cookie
    .split("; ")
    .find((item) => item.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null
}
