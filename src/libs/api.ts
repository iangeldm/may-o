import { fetch as expoFetch } from "expo/fetch"
import { API_URL, isServerRoute } from "@/config/api"
import { SITE } from "@/config/site"
import { supabase } from "@/libs/supabase/client"

/*
 * Las rutas /api de la web (o de May-O Server, si está configurado: ver
 * `config/api.ts`). La app manda su sesión en `Authorization: Bearer <jwt>`
 * (la web usa cookies).
 */

/** "https://may-o.app/api/chat" para `SITE.routes.api.chat`. */
export function apiUrl(path: string): string {
  const base = API_URL && isServerRoute(path) ? API_URL : SITE.site.url
  return `${base}${path}`
}

/** El encabezado con el token de la sesión (vacío sin sesión). */
export async function authHeaders(): Promise<Record<string, string>> {
  const {
    data: { session }
  } = await supabase.auth.getSession()
  return session ? { Authorization: `Bearer ${session.access_token}` } : {}
}

/**
 * `fetch` a la web con el token. Usa el de Expo: entrega la respuesta en
 * streaming (el chat y los títulos la necesitan).
 */
export const apiFetch: typeof globalThis.fetch = async (input, init) => {
  const headers = new Headers(init?.headers)
  for (const [name, value] of Object.entries(await authHeaders())) {
    headers.set(name, value)
  }
  const target =
    typeof input === "string" && input.startsWith("/") ? apiUrl(input) : input
  return expoFetch(
    target as string,
    { ...init, headers } as Parameters<typeof expoFetch>[1]
  ) as unknown as Response
}

/**
 * POST de JSON a la web; devuelve lo que responda (o lanza si no hay red).
 * `headers` extra: p. ej. adónde vuelve un inicio de sesión.
 */
export async function apiPost<T>(
  path: string,
  body: unknown,
  headers: Record<string, string> = {}
): Promise<T> {
  const response = await apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body)
  })
  const text = await response.text()
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(text || `Error ${response.status}`)
  }
}

/** GET de JSON; `null` si falla (sin sesión, sin red o error del servidor). */
export async function apiJson<T>(path: string): Promise<T | null> {
  try {
    const response = await apiFetch(path)
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}
