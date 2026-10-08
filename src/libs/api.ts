import { getBrowserClient } from "@/libs/supabase/client"

/*
 * May-O Server (../may-o-server): el backend en Express que va reemplazando
 * las rutas /api de la web. Si `NEXT_PUBLIC_API_URL` tiene valor, el chat, la
 * batalla, los títulos y las voces de la nube van allá con el token de la
 * sesión; si no, todo sigue en el Next local. Work y el asistente de voz
 * (/api/work) siempre son locales: tocan archivos de este equipo.
 */

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "") || null

/** "http://127.0.0.1:4000/api/chat" con May-O Server; "/api/chat" sin él. */
export function apiUrl(path: string): string {
  return API_URL ? `${API_URL}${path}` : path
}

/**
 * El token de la sesión para May-O Server (vacío sin él: el Next local lee
 * las cookies).
 */
export async function apiHeaders(): Promise<Record<string, string>> {
  if (!API_URL) return {}
  const {
    data: { session }
  } = await getBrowserClient().auth.getSession()
  return session ? { Authorization: `Bearer ${session.access_token}` } : {}
}
