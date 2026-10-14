import { type NextRequest, NextResponse } from "next/server"
import { SITE } from "@/config/site"
import {
  SESSION_COOKIES,
  cookieOptions,
  isExpired,
  renewSession
} from "./session"

// Rutas que exigen sesión y rutas solo para quien no la tiene.
const PRIVATE_ROUTES = [
  SITE.routes.chat,
  SITE.routes.battle,
  SITE.routes.projects,
  SITE.routes.extensions,
  SITE.routes.work,
  SITE.routes.pulse,
  SITE.routes.activity
]
const AUTH_ROUTES = [SITE.routes.signIn, SITE.routes.signUp]

/**
 * Si el token venció lo renueva con May-O Server (y guarda las cookies nuevas
 * antes de que la página las lea); luego redirige según haya sesión. Copia de
 * la web, con las rutas privadas del escritorio (Work y Pulso) y una
 * diferencia: sin red la sesión se conserva (Work funciona sin conexión).
 */
export async function updateSession(request: NextRequest) {
  const { access, refresh, expires } = SESSION_COOKIES
  const refreshToken = request.cookies.get(refresh)?.value
  const expiresAt = Number(request.cookies.get(expires)?.value ?? 0)

  let signedIn = Boolean(refreshToken)
  const renewed =
    refreshToken && isExpired(expiresAt)
      ? await renewSession(refreshToken)
      : null
  const fresh = renewed === "offline" ? null : renewed
  // Rechazada por el server: se cierra. Sin red: sigue la que había.
  if (refreshToken && isExpired(expiresAt) && renewed === null) {
    signedIn = false
  }

  if (fresh) {
    request.cookies.set(access, fresh.accessToken)
    request.cookies.set(refresh, fresh.refreshToken)
    request.cookies.set(expires, String(fresh.expiresAt))
  }

  const path = request.nextUrl.pathname
  const isPrivate = PRIVATE_ROUTES.some((route) => path.startsWith(route))
  const isAuthPage = AUTH_ROUTES.some((route) => path.startsWith(route))

  let response = NextResponse.next({ request })
  if (!signedIn && isPrivate) {
    response = NextResponse.redirect(new URL(SITE.routes.signIn, request.url))
  } else if (signedIn && isAuthPage) {
    response = NextResponse.redirect(new URL(SITE.routes.chat, request.url))
  }

  if (fresh) {
    response.cookies.set(access, fresh.accessToken, cookieOptions(false))
    response.cookies.set(refresh, fresh.refreshToken, cookieOptions(true))
    response.cookies.set(expires, String(fresh.expiresAt), cookieOptions(false))
  } else if (refreshToken && !signedIn) {
    // La sesión ya no sirve: se borra para no intentarlo en cada página.
    for (const name of [access, refresh, expires]) response.cookies.delete(name)
  }
  return response
}
