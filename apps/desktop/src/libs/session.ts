import { cookies } from "next/headers"
import "server-only"
import { SITE } from "@/config/site"
import { readApiUrl } from "@/libs/api/create-api"

/*
 * La sesión de la web: la da May-O Server (`/api/auth/*`) y aquí solo se
 * guarda en cookies. `mayo-access` (el token que va como Bearer) la lee
 * también el navegador para sus streams; `mayo-refresh` no sale del servidor.
 * Cuando el token vence se pide otro con `refreshToken` (lo hace el proxy en
 * cada página, `getAccessToken` en las actions y `freshAccessToken` en el
 * navegador).
 */

/** Lo que devuelve May-O Server al iniciar sesión o renovarla. */
export interface AuthSession {
  accessToken: string
  refreshToken: string
  /** Segundos (Unix). */
  expiresAt: number
  user: { id: string; email: string }
}

/** Quién tiene la sesión (leído del token; el servidor lo valida al usarlo). */
interface SessionUser {
  id: string
  email: string
}

export const NO_SESSION = "Tu sesión terminó. Vuelve a iniciar sesión."

export const SESSION_COOKIES = {
  access: "mayo-access",
  refresh: "mayo-refresh",
  expires: "mayo-expires"
} as const

// La sesión dura lo que dure el refresh token (Supabase lo renueva al usarlo).
const MAX_AGE = 60 * 60 * 24 * 30
// Se renueva un minuto antes de vencer.
const MARGIN_SECONDS = 60

/** Cómo se guarda cada cookie (`httpOnly` solo la de renovar). */
export function cookieOptions(httpOnly: boolean) {
  return {
    httpOnly,
    sameSite: "lax" as const,
    secure: SITE.site.url.startsWith("https://"),
    path: "/",
    maxAge: MAX_AGE
  }
}

/** La persona de la sesión guardada, o `null`. Mismo uso que antes en el escritorio. */
export async function getSession(): Promise<{ user: SessionUser | null }> {
  const token = (await cookies()).get(SESSION_COOKIES.access)?.value
  return { user: token ? userOfToken(token) : null }
}

/** Guarda la sesión (en actions y route handlers: allí se pueden escribir cookies). */
export async function saveSession(session: AuthSession): Promise<void> {
  const store = await cookies()
  store.set(SESSION_COOKIES.access, session.accessToken, cookieOptions(false))
  store.set(SESSION_COOKIES.refresh, session.refreshToken, cookieOptions(true))
  store.set(
    SESSION_COOKIES.expires,
    String(session.expiresAt),
    cookieOptions(false)
  )
}

export async function clearSession(): Promise<void> {
  const store = await cookies()
  for (const name of Object.values(SESSION_COOKIES)) store.delete(name)
}

/**
 * El token para May-O Server; si venció, lo renueva (y lo guarda si se puede:
 * en una página no, pero el proxy ya lo habrá hecho). `null` sin sesión.
 */
export async function getAccessToken(): Promise<string | null> {
  const store = await cookies()
  const token = store.get(SESSION_COOKIES.access)?.value ?? null
  const expiresAt = Number(store.get(SESSION_COOKIES.expires)?.value ?? 0)
  if (token && !isExpired(expiresAt)) return token

  const refreshToken = store.get(SESSION_COOKIES.refresh)?.value
  if (!refreshToken) return token
  const session = await refreshSession(refreshToken)
  if (!session) return null
  await saveSession(session).catch(() => undefined)
  return session.accessToken
}

/** Pide a May-O Server una sesión nueva; `null` si ya no sirve. */
export async function refreshSession(
  refreshToken: string
): Promise<AuthSession | null> {
  const result = await renewSession(refreshToken)
  return result === "offline" ? null : result
}

/**
 * Como `refreshSession`, pero distingue "sin red" (o el server caído) de una
 * sesión rechazada: sin conexión la sesión se conserva (Work sigue con un
 * modelo local) y se renueva cuando vuelva la red.
 */
export async function renewSession(
  refreshToken: string
): Promise<AuthSession | null | "offline"> {
  try {
    const response = await fetch(`${readApiUrl()}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store"
    })
    if (response.status >= 500) return "offline"
    const result = (await response.json()) as { session?: AuthSession }
    return result.session ?? null
  } catch {
    return "offline"
  }
}

/** ¿Venció (o está por vencer)? `expiresAt` en segundos. */
export function isExpired(expiresAt: number): boolean {
  return expiresAt - MARGIN_SECONDS < Date.now() / 1000
}

/** El id y el correo del token (JWT) sin validarlo: eso lo hace el servidor. */
function userOfToken(token: string): SessionUser | null {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString()
    ) as { sub?: string; email?: string }
    return payload.sub ? { id: payload.sub, email: payload.email ?? "" } : null
  } catch {
    return null
  }
}
