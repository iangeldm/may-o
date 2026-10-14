import { fetch as expoFetch } from "expo/fetch"
import { getAccessToken } from "@/libs/session"
import { createApi, readApiUrl } from "./create-api"

/*
 * May-O Server desde la app, con el token de la sesión guardada en el teléfono
 * (`@/libs/session`). `api` es el cliente de JSON (`api.get`, `api.post`…,
 * igual que `api` de la web); `apiFetch` queda para lo que llega en streaming
 * (chat, batalla, títulos y voz), como `apiUrl` + `apiHeaders` en la web.
 */

const API_URL = readApiUrl()

/** "/api/chat" → "https://may-o-server.vercel.app/api/chat". */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`
}

/** El token de la sesión (vacío sin sesión); si venció, se renueva. */
export async function apiHeaders(): Promise<Record<string, string>> {
  const token = await getAccessToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/**
 * `fetch` a May-O Server con el token. Usa el de Expo: entrega la respuesta en
 * streaming (el chat y los títulos la necesitan).
 */
export const apiFetch: typeof globalThis.fetch = async (input, init) => {
  const headers = new Headers(init?.headers)
  for (const [name, value] of Object.entries(await apiHeaders())) {
    headers.set(name, value)
  }
  const target =
    typeof input === "string" && input.startsWith("/") ? apiUrl(input) : input
  return expoFetch(
    target as string,
    { ...init, headers } as Parameters<typeof expoFetch>[1]
  ) as unknown as Response
}

/** El cliente de JSON de May-O Server (mismo `createApi` de la web). */
export const api = createApi({
  baseUrl: `${API_URL}/api`,
  getHeaders: apiHeaders
})

export { apiError } from "./create-api"
