/*
 * May-O Server (../may-o-server): el backend en Express que va reemplazando
 * las rutas /api de la web. Mientras se prueba, solo algunas rutas van allá y
 * solo si `EXPO_PUBLIC_API_URL` tiene valor; sin él, todo sigue yendo a la
 * web. No vive en `site.ts` porque ese archivo es copia de la web.
 */

/** Las rutas que ya sirve May-O Server (las demás siguen en la web). */
const SERVER_ROUTES = [
  "/api/chat",
  "/api/battle",
  "/api/title",
  "/api/speech",
  "/api/models",
  "/api/profile",
  "/api/projects/"
]

function readApiUrl(): string | null {
  const raw = process.env.EXPO_PUBLIC_API_URL?.trim()
  if (!raw) return null
  const url = (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(
    /\/+$/,
    ""
  )
  if (!URL.canParse(url)) {
    throw new Error(
      `EXPO_PUBLIC_API_URL no es una URL válida: "${raw}". Usa p. ej. http://192.168.1.20:4000`
    )
  }
  return url
}

/** La URL de May-O Server, o `null` si la app usa solo la web. */
export const API_URL = readApiUrl()

/** ¿Esta ruta la sirve May-O Server? */
export function isServerRoute(path: string): boolean {
  return SERVER_ROUTES.some((route) => path === route || path.startsWith(route))
}
